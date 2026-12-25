'use strict';
/* Le robot du salon : un personnage à une place, qui dit à voix haute ce que les bots écrivent. L'administrateur choisit son nom,
   son avatar et sa place (réglage partagé « robot »). Chargé avant app.js : ici, seulement des déclarations. */

const ROBOT = 'robot'; // son « compte » dans la répartition des places
const DUREE_ROBOT = 15000;
const ROBOT_PLACE = 9; // derrière le bar de la plage
const robotDOrigine = () => ({ ...Avatar.hasard(44), haut: 'gilet', bas: 'pantalon', chauss: 'ville', bcol: '#2c3350' });
function robot() {
  const r = S.settings.robot || {};
  return {
    nom: (typeof r.nom === 'string' && r.nom.trim().slice(0, 24)) || 'Robot Cocoon',
    look: Avatar.propre(r.look || robotDOrigine()),
    place: Number.isInteger(r.place) && r.place >= 0 && r.place < SALON.places.length ? r.place : ROBOT_PLACE,
  };
}
// En arrivant au salon, le robot redit son dernier message depuis mon passage.
function redireRobot() {
  if (!S.robotARedire) return;
  const box = S.msgs.get(generalId());
  if (!box?.loaded) return;
  S.robotARedire = false;
  const m = box.list.findLast((x) => x.robot && !x.deleted_at && depuisPassage(x));
  if (m) direDansLaPiece([m]);
}

/* ---------- Le réglage, pour l'administrateur ---------- */
const heureBot = (t) => String(t).slice(0, 5).replace(':', ' h ');
function robotDialog(brouillon) {
  if (!S.admin) return;
  const b = brouillon?.look ? brouillon : { ...robot(), dire: '' };
  const err = h('p', { class: 'erreur', role: 'alert' });
  const apercu = h('canvas', { class: 'robot-apercu', role: 'img', 'aria-label': 'Aperçu du robot' });
  const peindre = () => peindreApercu(apercu, b.look);
  const nom = h('input', { name: 'nom', maxLength: 24, value: b.nom, oninput: (e) => { b.nom = e.target.value; } });
  const place = h('select', { name: 'place', onchange: (e) => { b.place = Number(e.target.value); } },
    SALON.places.map((p, i) => h('option', { value: String(i), selected: i === b.place }, p.nom)));
  const dire = h('input', { name: 'dire', maxLength: 500, value: b.dire, placeholder: 'Repas de famille dimanche à midi !', 'aria-label': 'Message à dire maintenant',
    oninput: (e) => { b.dire = e.target.value; }, onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); envoyer.click(); } } });
  const envoyer = h('button', { type: 'button', class: 'bouton dire-maintenant', onclick: (e) => run(e.currentTarget, async () => {
    const texte = dire.value.trim();
    if (!texte) throw problem('Écrivez d’abord le message.');
    await rpc('admin_bot_say', { said: texte });
    closeDialog();
    toast('Le robot l’a dit dans le salon');
    await sync();
  }, err) }, ico('envoyer'), 'Dire maintenant');
  const programmes = h('div', { class: 'robot-programmes' }, h('div', { class: 'doux' }, 'Chargement…'));
  const revenir = () => robotDialog(b);
  run(null, async () => {
    const bots = await ask(db.from('bots').select('*').order('id'));
    programmes.replaceChildren(...(bots.length ? bots.map((bot) => h('div', { class: bot.active ? '' : 'pause' },
      h('strong', {}, bot.on_poll ? 'Sondage' : (bot.times || []).map(heureBot).join(', ')),
      h('span', {}, bot.message, !bot.active && h('em', { class: 'doux' }, ' (en pause)')),
      h('button', { type: 'button', class: 'lien', onclick: () => botDialog(bot, revenir) }, 'Modifier'))) : [h('div', { class: 'doux' }, 'Aucun message programmé.')]));
  }, err);
  const enregistrer = h('button', { type: 'submit', class: 'bouton' }, ico('coche'), 'Enregistrer');
  const form = h('form', { class: 'edition-fiche', onsubmit: (e) => {
    e.preventDefault();
    run(enregistrer, async () => {
      if (!b.nom.trim()) throw problem('Donnez-lui un nom.');
      await saveSettings({ robot: { nom: b.nom.trim(), look: b.look, place: b.place } });
      toast('Robot enregistré');
    }, err);
  } },
    h('p', { class: 'doux petit' }, 'Visible par vous seul, l’administrateur.'),
    h('div', { class: 'robot-reglage' },
      h('div', { class: 'robot-portrait' }, apercu,
        h('button', { type: 'button', class: 'bouton second robot-hasard', onclick: () => { b.look = Avatar.hasard(crypto.getRandomValues(new Uint32Array(1))[0]); peindre(); } }, '🎲 Au hasard'),
        h('button', { type: 'button', class: 'bouton second robot-choisir', onclick: () => robotAvatar(b) }, ico('crayon'), 'Choisir son avatar')),
      h('div', { class: 'robot-champs' },
        h('label', {}, 'Son nom', nom),
        h('label', {}, 'Sa place dans le salon', place),
        h('div', {}, h('h3', {}, 'Faire dire un message maintenant'), h('div', { class: 'robot-dire' }, dire, envoyer)),
        h('div', {}, h('h3', {}, 'Ses messages programmés'), programmes,
          h('button', { type: 'button', class: 'lien', onclick: () => botDialog(null, revenir, b.nom) }, '+ Ajouter un message')))),
    err, h('div', { class: 'fin' }, fermer('Annuler'), enregistrer));
  openDialog('Le robot du salon', form);
  $dialog.classList.add('large-robot');
  peindre();
}
function robotAvatar(b) {
  const editeur = editeurAvatar(b.look, [h('button', { type: 'button', class: 'lien', onclick: () => robotDialog(b) }, 'Retour'), h('span', { class: 'espace' }),
    h('button', { type: 'button', class: 'bouton garder-avatar', onclick: () => { b.look = editeur.look(); robotDialog(b); } }, ico('coche'), 'Garder cet avatar')]);
  openDialog('L’avatar du robot', editeur.element);
  $dialog.classList.add('large-perso');
}
