'use strict';
/* La loupe : chercher un mot dans toute une conversation, même dans les vieux messages.
   Les accents et les majuscules ne comptent pas. Chargé avant app.js : ici, seulement des déclarations. */

const LETTRES = { a: 'aàâäáã', e: 'eéèêë', i: 'iîïíì', o: 'oôöóòõ', u: 'uùûüú', c: 'cç', n: 'nñ', y: 'yÿý' };
const RESULTATS_MAX = 50;
// Le texte tapé devient un motif compris du serveur comme du logiciel.
function motifRecherche(texte) {
  const nu = texte.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ');
  return [...nu].map((c) => (LETTRES[c] ? `[${LETTRES[c]}]` : c === "'" || c === '’' ? "['’]" : c === ' ' ? '\\s+' : '\\^$.|?*+()[]{}'.includes(c) ? `\\${c}` : c)).join('');
}
// L'extrait du message autour du mot trouvé, le mot mis en évidence.
function extraitTrouve(body, motif) {
  const texte = sansMention(body).replace(/\s+/g, ' ').trim();
  const m = new RegExp(motif, 'iu').exec(texte);
  if (!m) return [texte.slice(0, 140)];
  const debut = m.index > 50 ? m.index - 40 : 0;
  const apres = texte.slice(m.index + m[0].length);
  return [debut ? '… ' : '', texte.slice(debut, m.index), h('mark', {}, m[0]), apres.length > 90 ? `${apres.slice(0, 90)}…` : apres];
}
const dateTrouvee = (d) => new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', ...(new Date(d).getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}) });

function rechercheDialog() {
  const cid = S.current, state = S;
  const liste = h('div', { class: 'trouves' });
  const info = h('p', { class: 'doux petit trouves-info', role: 'status' }, 'Tapez un mot : la recherche remonte jusqu’au premier message.');
  const champ = h('input', { type: 'search', name: 'mot', maxLength: 60, autocomplete: 'off', placeholder: 'Un mot, un prénom, un lieu…', 'aria-label': 'Mot à chercher' });
  let tour = 0, attente;
  async function chercher() {
    const moi = ++tour, motif = motifRecherche(champ.value);
    if (champ.value.trim().length < 2) { liste.replaceChildren(); info.textContent = 'Tapez au moins deux lettres.'; return; }
    info.textContent = 'Recherche…';
    let rows;
    try {
      rows = await ask(db.from('messages').select('id, author_id, body, created_at, robot, bot_name')
        .eq('conversation_id', cid).is('deleted_at', null).filter('body', 'imatch', motif)
        .order('id', { ascending: false }).limit(RESULTATS_MAX));
    } catch { if (moi === tour) info.textContent = 'La recherche n’a pas pu se faire. Vérifiez la connexion, puis réessayez.'; return; }
    if (moi !== tour || S !== state) return;
    info.textContent = !rows.length ? 'Aucun message trouvé.' : rows.length === 1 ? '1 message trouvé' : rows.length < RESULTATS_MAX ? `${rows.length} messages trouvés` : `Les ${RESULTATS_MAX} messages les plus récents. Précisez le mot pour remonter plus loin.`;
    // Au salon général, un message d'avant mon dernier passage se lit ici : on n'y retourne pas dans la discussion.
    const ouvrir = (m, el) => {
      if (cid !== generalId() || depuisPassage(m)) { closeDialog(); montrerMessage(cid, m.id); }
      else el.querySelector('.quoi').replaceChildren(sansMention(m.body));
    };
    liste.replaceChildren(...rows.map((m) => h('button', { type: 'button', class: 'trouve', 'data-trouve': m.id, onclick: (e) => ouvrir(m, e.currentTarget) },
      h('span', { class: 'qui' }, h('strong', {}, sender(m)), h('time', { class: 'doux petit' }, `${dateTrouvee(m.created_at)}, ${hour(m.created_at)}`)),
      h('span', { class: 'quoi' }, extraitTrouve(m.body, motif)))));
  }
  champ.addEventListener('input', () => { clearTimeout(attente); attente = setTimeout(chercher, 300); });
  const form = h('form', { class: 'recherche', onsubmit: (e) => { e.preventDefault(); clearTimeout(attente); chercher(); } }, champ);
  openDialog('Chercher dans les messages', form, info, liste, h('div', { class: 'fin' }, fermer()));
  champ.focus();
}
// Aller à un message : on remonte la discussion jusqu'à lui.
async function montrerMessage(cid, id) {
  const state = S;
  const charge = () => S.msgs.get(cid)?.list.some((m) => m.id === id);
  if (!charge()) toast('Je remonte jusqu’à ce message…');
  try {
    while (S === state && S.current === cid && !charge() && !S.msgs.get(cid)?.end) await loadMessages(cid, true);
  } catch { return toast('Impossible de remonter jusqu’à ce message. Vérifiez la connexion.'); }
  if (S !== state || S.current !== cid) return;
  if (cid === generalId()) basculerHistorique(true);
  stuck = false;
  showQuoted(id);
}
