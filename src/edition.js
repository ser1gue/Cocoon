'use strict';
/* Mode édition (administrateur) et page des bots. Chargé avant app.js : ici, seulement des déclarations.
   Le serveur revérifie à chaque fois que la personne est bien l'administrateur. */

// La mention est ajoutée par le serveur au bout des messages des autres que l'administrateur retouche.
const sansMention = (text) => String(text ?? '').replace(/\n?\(modifié par l'administrateur\)\s*$/, '');

/* ---------- Annonce ---------- */
// « Envoyer une notification » : une alerte avec un son chez toute la famille.
const caseNotifier = () => h('label', { class: 'coche-ligne' }, h('input', { type: 'checkbox', name: 'notifier' }), 'Envoyer une notification à toute la famille');
// Ce qui change quand l'annonce est enregistrée. La date sert à afficher « Nouveau » et à ne prévenir qu'une fois.
function nouvelleAnnonce(text, prevenir) {
  const now = new Date().toISOString();
  return {
    annonce: text,
    ...(text !== setting('annonce') ? { annonce_date: now } : {}),
    ...(prevenir && text ? { annonce_date: now, annonce_notif: now, annonce_par: S.me } : {}),
  };
}

/* ---------- Textes réécrits ---------- */
const DEFS = new Map();
// Le texte choisi par l'administrateur, sinon celui d'origine.
function mot(key, def) {
  DEFS.set(key, def);
  const v = S?.settings?.textes?.[key];
  return typeof v === 'string' && v.trim() ? v : def;
}
// Un élément dont le texte se modifie au crayon.
const ecrit = (tag, key, def, props = {}) => h(tag, { ...props, 'data-edit': `texte:${key}` }, mot(key, def));

/* ---------- Le crayon ---------- */
let crayon = null, vise = null;
const cacherCrayon = () => { crayon?.remove(); crayon = vise = null; };
// Le crayon se pose au bout du texte (ou sur le coin de l'image) de l'élément survolé.
function poserCrayon() {
  if (!crayon) return;
  if (!vise?.isConnected) { cacherCrayon(); return; }
  const inside = document.createRange();
  inside.selectNodeContents(vise);
  const text = inside.getBoundingClientRect(), box = text.width ? text : vise.getBoundingClientRect(), frame = vise.getBoundingClientRect();
  crayon.style.left = `${Math.max(4, Math.min(window.innerWidth - 40, Math.min(box.right, frame.right) - 16))}px`;
  crayon.style.top = `${Math.max(4, Math.min(window.innerHeight - 38, frame.top - 16))}px`;
}
function montrerCrayon(el) {
  if (!crayon) {
    crayon = h('button', { type: 'button', id: 'crayon', title: 'Modifier', 'aria-label': 'Modifier', onclick: () => { const k = crayon.dataset.cle; cacherCrayon(); modifier(k); } }, glyph('crayon'));
  }
  vise = el;
  crayon.dataset.cle = el.dataset.edit;
  // Dans une fenêtre ouverte, le crayon doit être dedans pour passer au-dessus.
  const home = el.closest('dialog') || document.body;
  if (crayon.parentNode !== home) home.append(crayon);
  poserCrayon();
}
document.addEventListener('mouseover', (e) => {
  if (!S?.edit || crayon?.contains(e.target)) return;
  const el = e.target.closest?.('[data-edit]');
  if (el) montrerCrayon(el); else cacherCrayon();
});
document.addEventListener('scroll', poserCrayon, true);

function paintEdition() {
  cacherCrayon();
  const on = Boolean(S?.edit);
  document.body.classList.toggle('edition', on);
  document.getElementById('bandeau-edition')?.remove();
  if (on) {
    document.getElementById('app').before(h('div', { id: 'bandeau-edition', role: 'status' },
      h('strong', {}, 'Mode édition'), h('span', {}, 'Passez la souris sur un texte ou une photo, puis cliquez sur le crayon.'),
      h('button', { type: 'button', class: 'bouton', onclick: () => toggleEdition() }, 'Terminer')));
  }
}
function toggleEdition() {
  if (!S?.admin) return;
  S.edit = !S.edit;
  if ($dialog.open) closeDialog();
  paintEdition();
  redraw();
}
function redraw() {
  if (!S) return;
  cacherCrayon();
  if (S.view === 'chat') { renderHead(); renderThread(); peindrePiece(); const input = document.querySelector('.ecrire textarea'); if (input) input.placeholder = mot('chat.saisie', 'Écrire un message'); } else renderPage();
}

function modifier(cle) {
  const [genre, ...rest] = cle.split(':'), id = rest.join(':');
  if (genre === 'texte') return editTexte(id);
  if (genre === 'reglage') return editReglage(id);
  if (genre === 'image') return editImage(id);
  if (genre === 'photo') return editPhoto(id);
  if (genre === 'fiche') return editFiche(id);
  if (genre === 'message') return editMessage(Number(id));
  if (genre === 'sondage') return editSondage(Number(id));
  return null;
}

// Une fenêtre avec un formulaire : « Annuler » et « Enregistrer », l'erreur affichée au-dessus.
function editDialog(title, fields, save, extra, annuler) {
  const err = h('p', { class: 'erreur', role: 'alert' });
  const ok = h('button', { class: 'bouton', type: 'submit' }, ico('coche'), 'Enregistrer');
  const form = h('form', { class: 'edition-fiche', onsubmit: (e) => { e.preventDefault(); run(ok, () => save(form), err); } },
    ...fields, err, h('div', { class: 'fin' }, extra, fermer('Annuler', annuler || closeDialog), ok));
  openDialog(title, form);
  form.querySelector('input:not([type=radio]):not([type=file]), textarea')?.focus();
  return err;
}

/* ---------- Réglages partagés : textes et images ---------- */
async function saveSettings(changes) {
  const general = S.convs.find((c) => c.kind === 'general');
  await rpc('admin_set_settings', { new_data: { ...S.settings, salon: S.settings.salon || general?.name || '', ...changes } });
  if ($dialog.open) closeDialog();
  await syncSettings();
  await syncConversations(false);
  redraw();
}
function editTexte(key) {
  const def = DEFS.get(key) ?? '';
  const put = async (value) => {
    const textes = { ...S.settings.textes };
    if (!value || value === def) delete textes[key]; else textes[key] = value;
    await saveSettings({ textes });
  };
  editDialog('Modifier ce texte', [champSmileys(field('Texte', { name: 'texte', rows: def.length > 50 ? 4 : 2, maxLength: 300, value: mot(key, def) }))],
    (form) => put(form.elements.texte.value.trim()),
    h('button', { type: 'button', class: 'lien origine', onclick: (e) => run(e.currentTarget, () => put('')) }, 'Texte d’origine'));
}
const REGLAGES = { title: ['Titre de l’accueil', 40], soustitre: ['Phrase sous le titre', 40], salon: ['Nom du salon général', 40], annonce: ['Annonce affichée sur l’accueil', 300] };
function editReglage(key) {
  const [label, max] = REGLAGES[key];
  const annonce = key === 'annonce';
  editDialog('Modifier', [champSmileys(field(label, { name: 'valeur', maxLength: max, value: setting(key), ...(max > 40 ? { rows: 3 } : {}) }, annonce ? 'Laissez vide pour ne rien afficher.' : null)), annonce && caseNotifier()],
    (form) => {
      const value = form.elements.valeur.value.trim();
      return saveSettings(annonce ? nouvelleAnnonce(value, form.elements.notifier.checked) : { [key]: value });
    });
}
function chooseFile(then) {
  const file = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: () => { const [f] = file.files; file.remove(); if (f) run(null, () => then(f)); } });
  file.addEventListener('cancel', () => file.remove());
  document.body.append(file);
  file.click();
}
// « salon » : le logo au milieu de l'accueil. « marque » : le cocon à côté du titre.
function editImage(which) {
  const key = which === 'salon' ? 'logo' : 'marque';
  const err = h('p', { class: 'erreur', role: 'alert' });
  // La place des réglages sur le serveur est limitée : les deux images restent petites.
  const upload = () => chooseFile(async (f) => saveSettings({ [key]: await squareLogo(f, which === 'salon' ? 55000 : 30000), ...(which === 'salon' ? { medaillon: 'image' } : {}) }));
  openDialog(which === 'salon' ? 'Image au milieu du salon' : 'Image à côté du titre',
    h('button', { type: 'button', class: 'bouton importer', onclick: upload }, ico('plus'), 'Importer une image'),
    which === 'salon' && h('p', { class: 'doux petit' }, 'Ou choisissez un symbole :'),
    which === 'salon' && h('div', { class: 'options symboles' }, SYMBOLES.map((s) => h('button', { type: 'button', class: 'option', onclick: (e) => run(e.currentTarget, () => saveSettings({ symbole: s, medaillon: 'symbole' }), err) }, s))),
    err,
    h('div', { class: 'fin' },
      h('button', { type: 'button', class: 'lien', onclick: (e) => run(e.currentTarget, () => saveSettings(which === 'salon' ? { medaillon: 'cocon' } : { marque: null }), err) }, 'Remettre le cocon'),
      fermer()));
}

/* ---------- Photos et fiches ---------- */
async function saveProfile(id, changes) {
  await rpc('admin_update_profile', { member: id, changes });
  if ($dialog.open) closeDialog();
  await syncPeople();
  redraw();
}
function editPhoto(id) {
  const p = person(id);
  if (!p) return;
  chooseFile(async (f) => {
    const picture = await shrink(f);
    const err = h('p', { class: 'erreur', role: 'alert' });
    openDialog(`Nouvelle photo de ${fullName(p)}`, h('div', { class: 'rang centre' }, avatar({ ...p, avatar: picture }, 'grand')), err,
      h('div', { class: 'fin' }, fermer('Annuler'),
        h('button', { type: 'button', class: 'bouton changer-photo', onclick: (e) => run(e.currentTarget, () => saveProfile(id, { avatar: picture }), err) }, 'Changer la photo')));
  });
}
function editFiche(id) {
  const p = person(id);
  if (!p) return;
  const input = (label, name, value, icone, props = {}) => field(label, { name, value: value || '', ...props }, null, icone);
  editDialog(`Fiche de ${fullName(p)}`, [
    h('div', { class: 'deux' }, input('Prénom et nom', 'full_name', p.full_name, 'personne', { maxLength: 80 }), input('Pseudo', 'pseudo', p.pseudo, 'arobase', { required: true, maxLength: 24 })),
    h('div', { class: 'deux' }, input('Ville', 'city', p.city, 'pin', { maxLength: 80 }), input('Code postal', 'postcode', p.postcode, 'poste', { maxLength: 10 })),
    h('div', { class: 'deux' }, input('Téléphone', 'phone', p.phone, 'telephone', { maxLength: 40, type: 'tel' }), input('E-mail', 'contact_email', p.contact_email, 'mail', { maxLength: 120, type: 'email' })),
    h('div', { class: 'deux' }, input('Date de naissance', 'birthday', p.birthday, 'gateau', { type: 'date' })),
    h('p', { class: 'doux petit' }, 'La photo se change avec le crayon posé sur la photo.'),
  ], async (form) => {
    const changes = Object.fromEntries(new FormData(form));
    if ([...changes.pseudo.trim()].length < 2) throw problem('Le pseudo doit faire au moins 2 caractères.');
    await saveProfile(id, changes);
  }, p.avatar && h('button', { type: 'button', class: 'lien danger', onclick: (e) => run(e.currentTarget, () => saveProfile(id, { avatar: null })) }, ico('corbeille'), 'Retirer la photo'));
}

/* ---------- Messages et sondages ---------- */
function editMessage(id) {
  const box = S.msgs.get(S.current), m = box?.list.find((x) => x.id === id);
  if (!m) return;
  const other = !m.robot && m.author_id !== S.me;
  editDialog('Modifier ce message', [champSmileys(field('Message', { name: 'texte', rows: 4, maxLength: 3900, required: true, value: sansMention(m.body) },
    other ? `La mention « modifié par l'administrateur » s'affichera sous le message.` : null))],
  async (form) => {
    await rpc('admin_edit_message', { mid: id, new_body: form.elements.texte.value.trim() });
    const row = await ask(db.from('messages').select(COLONNES).eq('id', id).single());
    const at = box.list.findIndex((x) => x.id === id);
    if (at >= 0) box.list[at] = row;
    closeDialog(); await syncRecent(); redraw();
  });
}
function editSondage(id) {
  const p = S.polls.get(id);
  if (!p) return;
  const choices = h('div', { class: 'choix-saisie' });
  const add = (value) => choices.append(field(`Choix ${choices.children.length + 1}`, { name: 'option', maxLength: 80, value: value || '' }));
  p.options.forEach(add);
  editDialog('Modifier le sondage', [champSmileys(field('Question', { name: 'question', maxLength: 200, value: p.question })), choices,
    h('div', {}, h('button', { type: 'button', class: 'lien', onclick: () => { if (choices.children.length < 12) add(); } }, 'Ajouter un choix')),
    p.total > 0 && h('p', { class: 'doux petit' }, 'Des votes sont déjà là : si vous changez les choix, ils repartent de zéro.')],
  async (form) => {
    const question = form.elements.question.value.trim();
    const options = new FormData(form).getAll('option').map((o) => o.trim()).filter(Boolean);
    if (!question) throw problem('Écrivez la question.');
    if (options.length < 2) throw problem('Il faut au moins deux choix.');
    await rpc('admin_edit_poll', { poll: id, new_question: question, new_options: options });
    closeDialog(); await loadPolls([{ poll_id: id }]); await syncPolls(); redraw();
  });
}

/* ---------- Les bots ---------- */
const TETES = ['', '🎂', '🍽️', '📣', '⭐', '❤️', '🎉', '🐶', '☀️', '🌙'];
const teteBot = (emoji) => (emoji ? h('span', { class: 'avatar tete-bot', 'aria-hidden': 'true' }, emoji) : h('span', { class: 'avatar tete-robot', 'aria-hidden': 'true' }));
const heureDite = (time) => { const [hh, mm] = time.split(':'); return `${Number(hh)} h${mm === '00' ? '' : ` ${mm}`}`; };
function quandBot(b) {
  if (b.on_poll) return 'Parle dès qu’un sondage est lancé';
  const times = b.times.map(heureDite);
  return `Parle tous les jours à ${times.length > 1 ? `${times.slice(0, -1).join(', ')} et ${times.at(-1)}` : times[0]}`;
}
// Ce que le serveur attend : les heures tombent de cinq en cinq minutes.
const arrondi = (time) => { const [hh, mm] = time.split(':'); return `${hh}:${String(Math.floor(Number(mm) / 5) * 5).padStart(2, '0')}`; };

function botsPage() {
  const list = h('div', { class: 'bots' }, h('p', { class: 'doux' }, 'Chargement…'));
  const err = h('p', { class: 'erreur', role: 'alert' });
  const reload = async () => {
    const rows = await ask(db.from('bots').select('*').order('id'));
    list.replaceChildren(...(rows.length ? rows.map(card) : [h('p', { class: 'doux' }, 'Aucun bot pour le moment.')]));
  };
  const card = (b) => h('article', { class: `bot-carte ${b.active ? '' : 'pause'}` }, teteBot(b.emoji),
    h('div', { class: 'texte' },
      h('strong', {}, b.name, !b.active && h('span', { class: 'doux' }, ' (en pause)')),
      h('p', { class: 'doux petit' }, quandBot(b)),
      h('p', { class: 'bot-dit' }, b.message),
      b.profile_reminder && h('p', { class: 'doux petit' }, 'L’après-midi, il rappelle aussi de compléter son profil.')),
    h('div', { class: 'rang' },
      h('button', { type: 'button', class: 'bouton second modifier-bot', onclick: () => botDialog(b) }, ico('crayon'), 'Modifier'),
      h('button', { type: 'button', class: 'lien', onclick: (e) => run(e.currentTarget, async () => { await rpc('admin_save_bot', { bot: { ...b, active: !b.active } }); await reload(); }, err) }, b.active ? 'Mettre en pause' : 'Réactiver'),
      h('button', { type: 'button', class: 'lien danger', onclick: () => confirmDialog(`Supprimer « ${b.name} » ?`, 'Il ne parlera plus. Ses anciens messages restent dans le salon.', 'Supprimer', async () => { await rpc('admin_delete_bot', { bot_id: b.id }); closeDialog(); await reload(); }) }, 'Supprimer')));
  run(null, reload, err);
  return h('div', { class: 'contenu' },
    h('section', { class: 'bloc' },
      h('p', {}, 'Un bot écrit tout seul dans le salon général : à des heures choisies, ou quand un sondage est lancé. Il parle même quand votre ordinateur est éteint.'),
      h('div', { class: 'rang' }, h('button', { type: 'button', class: 'bouton nouveau-bot', onclick: () => botDialog() }, ico('plus'), 'Nouveau bot'),
        h('button', { type: 'button', class: 'bouton second regler-robot', onclick: () => robotDialog() }, ico('robot'), 'Le robot du salon')),
      err, list));
}

// « retour » : revenir d'où l'on vient (le réglage du robot) au lieu de la page des bots. « nom » : le nom proposé à un nouveau bot.
function botDialog(b, retour, nom) {
  const radio = (name, value, checked, ...content) => h('label', { class: 'option' }, h('input', { type: 'radio', name, value, checked }), ...content);
  const times = h('div', { class: 'heures' });
  const addTime = (value) => times.append(h('input', { type: 'time', name: 'heure', value: value || '12:00', 'aria-label': 'Heure' }));
  (b?.times?.length ? b.times : ['12:00']).forEach(addTime);
  const more = h('button', { type: 'button', class: 'lien', onclick: () => { if (times.children.length < 6) addTime(); } }, 'Ajouter une heure');
  const hours = h('div', {}, times, h('div', {}, more));
  const show = (poll) => { hours.hidden = poll; };
  const when = h('div', { class: 'options' }, radio('quand', 'heures', !b?.on_poll, 'Tous les jours, à des heures choisies'), radio('quand', 'sondage', Boolean(b?.on_poll), 'Quand un sondage est lancé'));
  when.addEventListener('change', (e) => show(e.target.value === 'sondage'));
  show(Boolean(b?.on_poll));
  editDialog(b ? 'Modifier le bot' : 'Nouveau bot', [
    field('Nom du bot', { name: 'nom', required: true, maxLength: 24, value: b?.name || nom || '', placeholder: 'Anniversaires' }),
    h('div', {}, h('h3', {}, 'Son image'), h('div', { class: 'options tetes' }, TETES.map((s) => radio('tete', s, s === (b?.emoji || ''), teteBot(s))))),
    champSmileys(field('Ce qu’il écrit', { name: 'dit', rows: 3, required: true, maxLength: 500, value: b?.message || '' }, 'Pour un sondage, la question est ajoutée à la suite.')),
    h('div', {}, h('h3', {}, 'Quand parle-t-il ?'), when),
    hours,
  ], async (form) => {
    const f = new FormData(form), poll = f.get('quand') === 'sondage';
    const chosen = poll ? [] : [...new Set(f.getAll('heure').filter(Boolean).map(arrondi))];
    if (!poll && !chosen.length) throw problem('Choisissez au moins une heure.');
    await rpc('admin_save_bot', { bot: { ...(b ? { id: b.id, active: b.active } : {}), name: f.get('nom').trim(), emoji: f.get('tete') || '', message: f.get('dit').trim(), on_poll: poll, times: chosen } });
    toast(b ? 'Bot enregistré' : 'Bot créé');
    if (retour) return retour();
    closeDialog(); renderPage();
  }, undefined, retour);
}
