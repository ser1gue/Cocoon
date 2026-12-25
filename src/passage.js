'use strict';
/* L'historique du salon : il ne montre que ce qui s'est dit depuis mon dernier passage sur cet écran.
   Chargé avant app.js : ici, seulement des déclarations. */

const ABSENCE = 30 * 60000;          // au-delà, revenir au salon est un nouveau passage
const PREMIERE_FOIS = 24 * 3600000;  // à la toute première visite : la dernière journée
const INACTIF = 5 * 60;              // en secondes : sans toucher à l'ordinateur, on n'est plus devant
const clePassage = () => `passage:${S.me}`;
const salonAffiche = () => Boolean(S) && S.view === 'chat' && S.current === generalId();
// Gardé sur cet ordinateur : jusqu'où j'ai vu (id), quand (le), et le point de départ du passage en cours (avant).
function lirePassage() {
  try {
    const p = JSON.parse(localStorage.getItem(clePassage()));
    return Number.isFinite(p?.id) && Number.isFinite(p?.le) ? p : null;
  } catch { return null; }
}
// Un nouveau passage commence à l'ouverture du salon après une absence. Fermer puis rouvrir le logiciel aussitôt n'en est pas un.
function arriverAuSalon() {
  if (S.vuSalonLe && Date.now() - S.vuSalonLe < ABSENCE) return false;
  const p = lirePassage();
  const avant = p && (Date.now() - p.le < ABSENCE ? p.avant : p);
  S.passage = Number.isFinite(avant?.id) ? { id: avant.id, le: avant.le } : null;
  S.vuSalonLe = Date.now();
  S.vuHisto = S.passage?.id ?? 0;
  S.robotARedire = true;
  return true;
}
// « J'ai vu jusqu'ici ». Après une longue absence, rien n'est noté avant que le nouveau passage ait commencé.
function noterPassage() {
  if (!salonAffiche() || !S.vuSalonLe || Date.now() - S.vuSalonLe > ABSENCE) return;
  const box = S.msgs.get(S.current);
  if (!box?.loaded) return;
  S.vuSalonLe = Date.now();
  localStorage.setItem(clePassage(), JSON.stringify({ id: box.list.at(-1)?.id || 0, le: Date.now(), avant: S.passage }));
}
const devantLOrdinateur = async () => ((await window.bureau?.idle?.()) || 0) < INACTIF;
async function noterSiPresent() {
  if (salonAffiche() && await devantLOrdinateur()) noterPassage();
}
// Retour devant l'écran : après une longue absence, l'historique repart de ce qui avait été vu avant de partir.
function reprendreSalon() {
  if (!salonAffiche()) return;
  if (arriverAuSalon()) { peindreDepuis(); renderThread(); renderHead(); redireRobot(); }
  noterPassage();
}

const depuisPassage = (m) => (S.passage ? m.id > S.passage.id : Date.parse(m.created_at) > Date.now() - PREMIERE_FOIS);
function libellePassage() {
  if (!S.passage) return 'Les dernières 24 heures';
  const jour = dayLabel(S.passage.le);
  const quand = jour === 'Aujourd\'hui' ? 'aujourd’hui' : jour === 'Hier' ? 'hier' : `le ${new Date(S.passage.le).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}`;
  return `Depuis votre dernier passage, ${quand} à ${hour(S.passage.le).replace(':', '\u00a0h\u00a0')}`;
}
function peindreDepuis() {
  const el = document.querySelector('.tiroir .depuis');
  if (el) el.textContent = libellePassage();
}

/* ---------- Le tiroir « Historique » ---------- */
const tiroir = () => document.querySelector('.salon-messages.tiroir');
const nouveauxHisto = () => (S.msgs.get(generalId())?.list || []).filter((m) => m.id > S.vuHisto && depuisPassage(m) && m.author_id !== S.me && !m.deleted_at).length;
function basculerHistorique(ouvert) {
  const el = tiroir();
  if (!el) return;
  const voulu = ouvert ?? el.hidden;
  if (voulu) { basculerPlaces(false); basculerMenuVue(false); }
  el.hidden = !voulu;
  S.tiroir = voulu;
  el.parentElement.classList.toggle('avec-historique', voulu);
  if (voulu) {
    renderThread();
    const fil = document.getElementById('thread');
    fil.scrollTop = fil.scrollHeight;
    stuck = true;
  }
  renderHead();
}
// La partie droite du salon, fermée tant qu'on ne la demande pas.
function panneauHistorique(fil) {
  return h('aside', { class: 'salon-messages tiroir', hidden: !S.tiroir, 'aria-label': 'Historique' },
    h('div', { class: 'tiroir-tete' },
      h('div', {}, h('h3', {}, 'Historique'), h('p', { class: 'doux petit depuis' }, libellePassage())),
      h('button', { type: 'button', class: 'tiroir-fermer', title: 'Fermer', 'aria-label': 'Fermer l’historique', onclick: () => basculerHistorique(false) }, '×')),
    fil);
}
