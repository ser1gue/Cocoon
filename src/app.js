'use strict';
const { config, unread: setBadge, focus: focusWindow, zoom, startup } = window.bureau;
const db = window.supabase.createClient(config.url, config.key, { auth: { detectSessionInUrl: false } });

const $app = document.getElementById('app');
const $dialog = document.getElementById('dialog');
const $toast = document.getElementById('toast');
const PAGE = 50;
const COLONNES = 'id, author_id, body, created_at, deleted_at, audio_ms, image_w, image_h, reactions, poll_id, robot, bot_name, bot_emoji, edited_by_admin, quoted:reply_to(id, author_id, body, deleted_at, audio_ms, image_w, robot, bot_name)';
const RESEAUX = [
  ['facebook', 'Facebook'], ['instagram', 'Instagram'], ['whatsapp', 'WhatsApp'], ['snapchat', 'Snapchat'],
  ['tiktok', 'TikTok'], ['x', 'X (Twitter)'], ['linkedin', 'LinkedIn'], ['discord', 'Discord'],
];
const REACTIONS = ['❤️', '👍', '😂', '😮', '😢', '🎉'];

/* ---------- Réglages de l'administrateur ---------- */
const DEFAUTS = { title: 'Cocoon', salon: 'Le salon de la famille', soustitre: 'Tchat familial', annonce: '', accent: 'ambre', fond: 'nuit', police: 'moderne', taille: 'normale', symbole: '🏠', logo: null, demarrage: true, reseaux: RESEAUX.map(([k]) => k) };
const ACCENTS = { ambre: ['Ambre', '#ffc24b', '#2a1c00'], bleu: ['Bleu', '#7cc4ff', '#06213a'], vert: ['Vert', '#86e3a0', '#08260f'], rose: ['Rose', '#ff9ec4', '#3a0a20'], violet: ['Violet', '#c3a6ff', '#1e0e3f'], corail: ['Corail', '#ff9a7a', '#3a1206'] };
// fond, cartes, survol, traits
const FONDS = { gris: ['Gris', '#232427', '#303238', '#3b3e46', '#4a4d56'], nuit: ['Bleu nuit', '#161d2b', '#222c40', '#2e3a53', '#3f4d6b'], noir: ['Noir', '#0f0f10', '#1d1e20', '#2a2b2f', '#3b3d42'], foret: ['Vert forêt', '#17221c', '#223229', '#2e4237', '#40594b'], prune: ['Prune', '#241a26', '#342637', '#443249', '#5b4561'] };
const POLICES = { moderne: ['Moderne', 'Manrope, "Segoe UI", system-ui, sans-serif'], systeme: ['Celle de l’ordinateur', '"Segoe UI", system-ui, sans-serif'], lisible: ['Très lisible', 'Verdana, "DejaVu Sans", sans-serif'], classique: ['Classique', 'Georgia, "Times New Roman", serif'], ronde: ['Amusante', '"Comic Sans MS", "Comic Neue", cursive'] };
const TAILLES = { petite: ['Petite', 0.9], normale: ['Normale', 1], grande: ['Grande', 1.15], tresgrande: ['Très grande', 1.3] };
const SYMBOLES = ['🏠', '💬', '❤️', '🌳', '☀️', '⭐', '🎉', '🐶'];
const pick = (table, key, fallback) => table[Object.hasOwn(table, key) ? key : fallback];
const isPicture = (v) => typeof v === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v);
const setting = (key) => {
  const v = S?.settings?.[key];
  if (key === 'reseaux') return Array.isArray(v) ? v : DEFAUTS.reseaux;
  if (key === 'logo' || key === 'marque') return isPicture(v) ? v : null;
  if (key === 'demarrage') return v !== false;
  if (key === 'annonce') return typeof v === 'string' ? v.trim() : '';
  // Le médaillon du salon : le cocon, sauf si l'administrateur a choisi un symbole ou une image.
  if (key === 'medaillon') return v === 'symbole' || v === 'image' ? v : 'cocon';
  return typeof v === 'string' && v.trim() ? v.trim() : DEFAUTS[key];
};
const networks = () => RESEAUX.filter(([k]) => setting('reseaux').includes(k));
function applySettings() {
  const root = document.documentElement.style;
  const [, accent, onAccent] = pick(ACCENTS, setting('accent'), 'ambre');
  const [, fond, carte, survol, trait] = pick(FONDS, setting('fond'), DEFAUTS.fond);
  for (const [k, v] of Object.entries({ '--accent': accent, '--sur-accent': onAccent, '--fond': fond, '--carte': carte, '--barre': carte, '--survol': survol, '--trait': trait, '--police': pick(POLICES, setting('police'), 'moderne')[1] })) root.setProperty(k, v);
  zoom(pick(TAILLES, setting('taille'), 'normale')[1]);
  if (S?.settingsStamp) startup(setting('demarrage'));
}

let S = null; // état de la personne connectée
const freshState = (me) => ({
  me, admin: false, people: new Map(), convs: [], view: 'home', current: null,
  msgs: new Map(), drafts: new Map(), replies: new Map(), live: false, online: true, known: new Map(), channel: null, timer: null,
  mood: readMood(me), presence: new Map(), presenceReady: false, presenceChannel: null, vocal: new Set(), watcher: null, retry: null,
  settings: {}, settingsStamp: null, photos: new Map(), polls: new Map(), open: [], picking: null, announced: undefined,
  cache: new Map(), pending: [], alerted: new Set(), seen: new Map(), seenAt: 0, beat: 0, newPolls: new Set(), newNotice: false,
  recent: [], weather: null, weatherFor: '', weatherAt: 0, edit: false,
  places: new Map(), salle: ARRIVEE, salleLe: 0, maPlace: null, vues: new Map(), maVue: null, bulles: new Map(),
  passage: null, vuSalonLe: 0, vuHisto: 0, tiroir: false, robotARedire: false, glisse: null,
});

/* ---------- Petits outils ---------- */
// Tout texte passe par des nœuds texte : rien de ce qu'écrit un membre n'est interprété comme du HTML.
function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k in el && k !== 'list') el[k] = v;
    else el.setAttribute(k, v);
  }
  el.append(...kids.flat().filter((x) => x !== null && x !== undefined && x !== false));
  return el;
}
function glyph(name) {
  const paths = {
    menu: 'M4 7h16M4 12h16M4 17h16',
    retour: 'M15 5l-7 7 7 7',
    photo: 'M4 7h4l2-2h4l2 2h4v12H4ZM12 16a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z',
    micro: 'M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3ZM5 11a7 7 0 0 0 14 0M12 18v3',
    crayon: 'M4 20l4-1L19 8l-3-3L5 16ZM14 7l3 3',
    telephone: 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2',
    lecture: 'M8 5l11 7-11 7Z',
    pause: 'M8 5v14M16 5v14',
    maison: 'M3 11 12 4l9 7M5.5 9.5V20h13V9.5M10 20v-6h4v6',
    groupe: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM2.5 20c.4-4 3-6 6.5-6s6.1 2 6.5 6M16 4.5a3.2 3.2 0 0 1 0 6M18 14.5c2 .8 3.2 2.7 3.5 5.5',
    bulle: 'M21 12a8 8 0 0 1-8 8H5l-2 1.5V12a8 8 0 0 1 8-8h2a8 8 0 0 1 8 8z',
    bulles: 'M14 9a5 5 0 0 1-5 5H6l-3 2.5V9a5 5 0 0 1 5-5h1a5 5 0 0 1 5 5ZM17 9.5a5 5 0 0 1 4 5V20l-3-2h-3a5 5 0 0 1-4-2',
    personne: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5',
    plus: 'M12 5v14M5 12h14', coche: 'M4 12.5l5 5L20 6.5', croix: 'M6 6l12 12M18 6 6 18',
    cadenas: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3M12 15v2',
    mail: 'M3 6h18v12H3zM3 7l9 7 9-7',
    pin: 'M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21ZM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z',
    poste: 'M4 7h16v12H4zM8 11h5M8 15h3M15 10h2v3h-2z',
    gateau: 'M4 20h16M5 20v-7h14v7M5 16c2 1.5 3.5 1.5 5 0s2.5-1.5 4 0 3.5 1.5 5 0M12 13V9M12 6.5v.01',
    horloge: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 7v5l3 2',
    calendrier: 'M4 6h16v14H4zM4 10h16M8 3v5M16 3v5',
    partage: 'M7 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM23 5a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM23 19a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM6.8 10.7l10.5-4.5M6.8 13.3l10.5 4.5',
    lien: 'M10 14a4 4 0 0 0 6 .5l3-3a4 4 0 0 0-5.7-5.7l-1.5 1.5M14 10a4 4 0 0 0-6-.5l-3 3a4 4 0 0 0 5.7 5.7l1.5-1.5',
    alerte: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM12 8v5M12 16v.01',
    barres: 'M5 20V11M12 20V4M19 20v-6',
    loupe: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM16 16l4.5 4.5',
    corbeille: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5',
    sortie: 'M10 4H5v16h5M15 8l4 4-4 4M9 12h10',
    arobase: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM16 8v5.5a2.5 2.5 0 0 0 5 0V12a9 9 0 1 0-4 7.5',
    repondre: 'M9 7l-5 5 5 5M4 12h9a7 7 0 0 1 7 7',
    envoyer: 'M4 12l17-8-6 17-3-7zM12 14l9-10',
    smiley: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM8 14c1 1.6 2.4 2.4 4 2.4s3-.8 4-2.4M9 9.5v.3M15 9.5v.3',
    oeil: 'M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12ZM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
    aide: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7M12 17h.01',
    cible: 'M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16ZM12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4Z',
    robot: 'M7 9h10a3 3 0 0 1 3 3v5a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3v-5a3 3 0 0 1 3-3ZM12 9V5M12 5a1 1 0 1 0 0-2 1 1 0 0 0 0 2ZM9 14h.01M15 14h.01',
    reglages: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1',
    annonce: 'M3 10v4h4l8 5V5L7 10zM18 9a4 4 0 0 1 0 6',
  };
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'trace');
  const p = document.createElementNS(ns, 'path');
  for (const [k, v] of Object.entries({ d: paths[name], fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })) p.setAttribute(k, v);
  svg.append(p);
  return svg;
}
const icon = (name) => h('span', { class: 'embleme', 'aria-hidden': 'true' }, glyph(name));
// Petite icône au trait posée devant un texte.
function ico(name) {
  const svg = glyph(name);
  svg.classList.add('ico');
  return svg;
}
function avecIco(el, name) { el.prepend(ico(name)); return el; }
let toastTimer;
function toast(text) {
  $toast.textContent = text; $toast.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { $toast.hidden = true; }, 4000);
}
function explain(error) {
  const m = String(error?.message || error || '');
  if (/fetch|network|load failed/i.test(m)) return 'Impossible de joindre le serveur. Vérifiez votre connexion Internet.';
  if (/invalid login/i.test(m)) return 'Identifiant ou mot de passe incorrect.';
  if (/profiles_pseudo_key/.test(m)) return 'Ce pseudo est déjà pris.';
  if (/different from the old/i.test(m)) return "Le nouveau mot de passe doit être différent de l'ancien.";
  if (/rate limit/i.test(m)) return "Trop d'essais. Patientez quelques minutes.";
  if (/refusé|introuvable|caractères/i.test(m)) return m;
  return "L'action n'a pas abouti. Réessayez dans un instant.";
}
async function ask(query) {
  const { data, error } = await query;
  if (error) throw error;
  return data;
}
const rpc = (name, args) => ask(db.rpc(name, args));
async function server(body) {
  const { data, error } = await db.functions.invoke('famille', { body });
  if (error) throw new Error('fetch');
  if (data.error) throw new Error(data.error);
  return data;
}
// Exécute une action de bouton ou de formulaire : bloque le double-clic et montre l'erreur.
async function run(button, action, $error) {
  if (button) button.disabled = true;
  if ($error) $error.textContent = '';
  try { await action(); } catch (e) {
    const text = e.ready ? e.message : explain(e);
    if ($error) $error.textContent = text; else toast(text);
  } finally { if (button) button.disabled = false; }
}
const problem = (message) => Object.assign(new Error(message), { ready: true });
const person = (id) => S.people.get(id);
const nameOf = (id) => person(id)?.pseudo || 'Ancien membre';
// Photos au format portrait (3 × 4). Sans photo : la tête de son avatar, sinon les initiales, sur un fond de couleur.
const TEINTES = ['#8a5a2b', '#2f6385', '#6d4a85', '#3d6e45', '#8c4644', '#4a548c'];
const teinteDe = (p) => TEINTES[[...(p.id || '')].reduce((a, c) => a + c.charCodeAt(0), 0) % TEINTES.length];
function avatar(p, size = '') {
  if (p?.avatar) return h('img', { class: `avatar ${size}`, src: p.avatar, alt: '' });
  if (p?.look) {
    const img = h('img', { class: `avatar pixel ${size}`, src: imageAvatar(p.look, size === 'portrait' || size === 'grand' ? 'carte' : 'tete'), alt: '' });
    img.style.backgroundColor = teinteDe(p);
    return img;
  }
  const initials = p ? (p.full_name || p.pseudo).trim().split(/\s+/).slice(0, 2).map((w) => [...w][0].toUpperCase()).join('') : '?';
  const el = h('span', { class: `avatar ${size}`, 'aria-hidden': 'true' }, initials);
  el.style.background = p ? teinteDe(p) : '#55575d';
  return el;
}
const fullName = (p) => p.full_name || p.pseudo;
const byName = (a, b) => fullName(a).localeCompare(fullName(b), 'fr');
const others = () => [...S.people.values()].filter((p) => p.id !== S.me).sort(byName);
const hour = (d) => new Date(d).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
function dayLabel(d) {
  const day = new Date(d), today = new Date(), y = new Date(); y.setDate(y.getDate() - 1);
  if (day.toDateString() === today.toDateString()) return "Aujourd'hui";
  if (day.toDateString() === y.toDateString()) return 'Hier';
  return day.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}
const convName = (c) => (c.kind === 'direct' ? nameOf(c.member_ids.find((id) => id !== S.me)) : c.name);
// Le salon général porte le même signe que le médaillon de l'accueil.
function signeSalon() {
  const kind = setting('medaillon'), image = setting('logo');
  return kind === 'image' && image ? h('img', { src: image, alt: '' }) : kind === 'symbole' ? setting('symbole') : h('span', { class: 'tete-robot' });
}
const convIcon = (c) => (c.kind === 'direct' ? avatar(person(c.member_ids.find((id) => id !== S.me)))
  : c.kind === 'general' ? h('span', { class: 'embleme salon-signe', 'aria-hidden': 'true' }, signeSalon()) : icon('groupe'));

function openDialog(title, ...content) {
  $dialog.classList.remove('large-robot', 'large-perso');
  $dialog.replaceChildren(h('div', { class: 'bloc' }, h('h2', {}, title), ...content));
  $dialog.firstChild.style.paddingBottom = 0;
  if (!$dialog.open) $dialog.showModal();
}
const closeDialog = () => $dialog.close();
const fermer = (label = 'Fermer', onclick = closeDialog) => h('button', { type: 'button', class: 'bouton second', onclick }, ico('croix'), label);
$dialog.addEventListener('click', (e) => { if (e.target === $dialog) closeDialog(); });
$dialog.addEventListener('close', () => $dialog.classList.remove('large-robot', 'large-perso'));
function confirmDialog(title, text, label, action, cancel = closeDialog) {
  const err = h('p', { class: 'erreur', role: 'alert' });
  openDialog(title, h('p', {}, text), err, h('div', { class: 'fin' },
    fermer('Annuler', () => cancel()),
    h('button', { class: 'bouton', onclick: (e) => run(e.target, async () => { await action(); }, err) }, label)));
}

/* ---------- Statuts : en ligne (logiciel ouvert, même réduit), ne pas déranger, hors ligne (logiciel fermé) ---------- */
const STATUS = { online: 'En ligne', dnd: 'Ne pas déranger', offline: 'Hors ligne', unknown: '' };
const libelle = (s) => (s === 'unknown' ? '' : mot(`statut.${s}`, STATUS[s]));
const readMood = (me) => (localStorage.getItem(`statut:${me}`) === 'dnd' ? 'dnd' : 'online');
// Pour soi : le statut choisi. Pour les autres : ce que leur logiciel annonce, sinon hors ligne.
function statusOf(id) {
  if (id === S.me) return S.mood;
  if (!S.presenceReady) return 'unknown';
  return S.presence.get(id) || 'offline';
}
const clockTime = (d) => `${d.getHours()} h ${String(d.getMinutes()).padStart(2, '0')}`;
function daysAgo(d) {
  const midnight = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate());
  return Math.round((midnight(new Date()) - midnight(d)) / 86400000);
}
// « short » tient sous une photo ; la version longue va sur la fiche.
function lastSeen(at, short) {
  const d = new Date(at), ago = daysAgo(d);
  if (ago > 6) { const day = d.toLocaleDateString('fr-FR', { day: 'numeric', month: short ? 'short' : 'long' }); return short ? `Le ${day}` : `Le ${day}`; }
  const weekday = d.toLocaleDateString('fr-FR', { weekday: 'long' });
  const day = ago <= 0 ? (short ? '' : "Aujourd'hui") : ago === 1 ? 'Hier' : weekday[0].toUpperCase() + weekday.slice(1);
  if (!day) return `À ${clockTime(d)}`;
  return short ? `${day}, ${clockTime(d)}` : `${day} à ${clockTime(d)}`;
}
// Hors ligne, on dit depuis quand, si on le sait.
function statusText(id) {
  const s = statusOf(id);
  return s === 'offline' && S.seen.has(id) ? lastSeen(S.seen.get(id), true) : libelle(s);
}
function status(id, label = true) {
  const s = statusOf(id), text = statusText(id);
  return h('span', { class: `statut ${s}`, 'data-statut': id, title: label ? '' : text }, h('i', { 'aria-hidden': 'true' }), h('span', { class: label ? '' : 'cache' }, text));
}
function refreshStatuses() {
  if (!S) return;
  for (const el of document.querySelectorAll('[data-statut]')) {
    const s = statusOf(el.dataset.statut), text = statusText(el.dataset.statut);
    el.className = `statut ${s}`;
    if (el.title) el.title = text;
    el.lastChild.textContent = text;
  }
  paintSalon();
  // L'en-tête du salon général montre qui est là, et la pièce aussi.
  if (S.view === 'chat' && S.current === generalId()) { renderHead(); peindrePiece(); }
}
// Le serveur coupe la liaison au-delà de 5 annonces de présence en 30 secondes (appels compris).
const sent = [];
function presenceWait() {
  while (sent.length && Date.now() - sent[0] > 31000) sent.shift();
  return sent.length < 4 ? 0 : 31000 - (Date.now() - sent[0]);
}
async function announce() {
  const channel = S?.presenceChannel;
  if (!channel || !S.presenceReady) return;
  // On n'annonce que ce qui a changé, et pas trop vite. Avec le statut : ma salle, ma place et comment je m'y montre.
  clearTimeout(S.retry);
  const moi = { status: S.mood, salle: S.salle, salleLe: S.salleLe, ...S.maPlace, ...S.maVue }, texte = JSON.stringify(moi);
  if (texte === S.announced) return;
  const wait = presenceWait();
  if (wait) { S.retry = setTimeout(announce, wait); return; }
  S.announced = texte; sent.push(Date.now());
  await channel.track(moi);
}
async function listenPresence() {
  const state = S;
  await db.realtime.setAuth();
  if (S !== state) return;
  const channel = db.channel('presence-famille', { config: { private: true, presence: { key: state.me } } });
  state.presenceChannel = channel;
  channel.on('presence', { event: 'sync' }, () => {
    if (S !== state) return;
    state.presence = new Map(Object.entries(channel.presenceState()).map(([id, list]) => [id, list.some((x) => x.status === 'dnd') ? 'dnd' : 'online']));
    // La salle et la place de chacun (le dernier choix, s'il est connecté sur deux ordinateurs).
    const choisiLe = (x) => Math.max(x.salleLe || 0, x.since || 0);
    state.places = new Map(Object.entries(channel.presenceState()).map(([id, list]) => [id, list.filter((x) => x.salle || Number.isInteger(x.place)).sort((a, b) => choisiLe(b) - choisiLe(a))[0]]).filter(([, x]) => x));
    state.vues = new Map(Object.entries(channel.presenceState()).map(([id, list]) => [id, list.filter((x) => x.vue).sort((a, b) => b.vueLe - a.vueLe)[0]]).filter(([, x]) => x));
    refreshStatuses();
    // Quelqu'un vient de partir : on va chercher son heure de départ.
    syncSeen(true).then((changed) => { if (changed && S === state) refreshStatuses(); }).catch(() => {});
  });
  channel.subscribe((s) => {
    if (S !== state || state.presenceChannel !== channel) return;
    state.presenceReady = s === 'SUBSCRIBED';
    refreshStatuses();
    if (state.presenceReady) { state.announced = undefined; announce(); }
    // Liaison coupée par le serveur : on la rétablit une fois la limite passée.
    else if (s === 'CLOSED') {
      state.presenceChannel = null;
      db.removeChannel(channel);
      setTimeout(() => { if (S === state) listenPresence(); }, 31000);
    }
  });
  watchVocal();
}
/* Qui est dans le vocal du salon général : on écoute l'appel sans s'y annoncer. */
function watchVocal() {
  const state = S, cid = generalId();
  if (!state || !cid || state.watcher || call?.cid === cid) return;
  const channel = db.channel(`appel:${cid}`, { config: { private: true, presence: { key: state.me } } });
  state.watcher = channel;
  channel.on('presence', { event: 'sync' }, () => {
    if (S !== state || state.watcher !== channel) return;
    state.vocal = new Set(Object.keys(channel.presenceState()));
    paintSalon();
  });
  channel.subscribe();
}
function unwatchVocal() {
  if (!S?.watcher) return;
  leaving = Promise.all([leaving, db.removeChannel(S.watcher)]);
  S.watcher = null;
}
function setMood(mood) {
  S.mood = mood;
  localStorage.setItem(`statut:${S.me}`, mood);
  closeDialog(); refreshStatuses(); announce();
  S.beat = 0; syncSeen().catch(() => {});
  paintBadge();
  alertNotice();
}
function moodDialog() {
  const choice = (mood, text) => h('button', { class: `choix-statut ${S.mood === mood ? 'actif' : ''}`, 'aria-pressed': String(S.mood === mood), onclick: () => setMood(mood) },
    h('span', { class: `statut ${mood}` }, h('i', { 'aria-hidden': 'true' }), h('strong', {}, libelle(mood))), h('span', { class: 'doux' }, text));
  openDialog(mot('menu.statut', 'Mon statut'),
    choice('online', 'La famille voit que vous êtes là, même logiciel réduit.'),
    choice('dnd', 'La famille voit que vous êtes occupé. Aucune notification.'),
    h('p', { class: 'doux petit' }, '« Hors ligne » s’affiche tout seul quand le logiciel est fermé.'),
    h('div', { class: 'fin' }, fermer()));
}

/* ---------- Première connexion (code familial, puis inscription), connexion, attente ---------- */
function field(label, props, hint, icone) {
  const input = h(props.rows ? 'textarea' : 'input', props);
  return h('label', { class: props.large ? 'large' : '' }, icone && ico(icone), label, input, hint && h('span', { class: 'doux petit' }, hint));
}
// Mot de passe, avec l'œil pour relire ce qu'on tape.
function secretField(label, props, hint) {
  const input = h('input', { type: 'password', ...props });
  const eye = h('button', { type: 'button', class: 'oeil', 'aria-label': 'Afficher le mot de passe', 'aria-pressed': 'false', onclick: () => {
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    eye.setAttribute('aria-pressed', String(show));
    eye.setAttribute('aria-label', show ? 'Masquer le mot de passe' : 'Afficher le mot de passe');
  } }, ico('oeil'));
  return h('label', {}, ico('cadenas'), label, h('span', { class: 'secret' }, input, eye), hint && h('span', { class: 'aide-champ' }, hint));
}
// Un numéro réduit à ses chiffres : « 06 12 34 56 78 » et « +33 6 12 34 56 78 » se valent. (Même règle sur le serveur.)
function numero(text) {
  let n = text.replace(/[^\d+]/g, '');
  if (n.startsWith('+')) n = n.slice(1);
  else if (n.startsWith('00')) n = n.slice(2);
  else if (/^0\d{9}$/.test(n)) n = `33${n.slice(1)}`;
  n = n.replace(/^330(?=\d{9}$)/, '33');
  return /^\d{8,15}$/.test(n) ? n : '';
}
// Ce que la personne tape : une adresse e-mail, ou un numéro. Un numéro devient une adresse interne, à laquelle rien n'est jamais envoyé.
function identifiant(text) {
  const t = text.trim();
  if (t.includes('@')) return { email: t.toLowerCase(), phone: '' };
  const n = /^[\d\s.()+-]+$/.test(t) ? numero(t) : '';
  return n ? { email: `tel-${n}@cocoon.invalid`, phone: t } : null;
}
const IDENTIFIANT = 'Écrivez une adresse e-mail ou un numéro de téléphone.';
const contactField = (hint) => field('E-mail ou numéro de téléphone', { name: 'contact', required: true, maxLength: 120, autocomplete: 'username' }, null, 'mail');

// Ce que ce PC sait : quelqu'un s'y est-il déjà connecté ?
const DEJA = 'cocoon:deja-connecte';
let pendingTimer = null;
const ecusson = () => h('div', { class: 'marque' }, h('span', { class: 'cocon', 'aria-hidden': 'true' }),
  h('div', {}, h('h1', {}, 'Cocoon'), h('p', { class: 'soustitre' }, 'Tchat familial')));
const ecranAccueil = (classe, content) => $app.replaceChildren(h('main', { class: `connexion ${classe}` }, h('div', {}, ecusson(), content)));
function showWelcome() {
  clearInterval(pendingTimer);
  if (localStorage.getItem(DEJA)) showLogin(); else showCode();
}
function showCode() {
  const err = h('p', { class: 'erreur', role: 'alert' });
  const input = h('input', { name: 'code', class: 'code', required: true, maxLength: 60, autocomplete: 'off', spellcheck: false, placeholder: 'Code familial', 'aria-label': 'Code familial' });
  const ok = h('button', { class: 'bouton', type: 'submit' }, 'Continuer');
  const form = h('form', { class: 'carte centre', onsubmit: (e) => { e.preventDefault(); run(ok, async () => {
    const code = input.value.trim();
    try { await server({ action: 'check_code', code }); }
    catch (x) { throw x.message === 'fetch' ? x : problem(x.message); }
    showRegister(code);
  }, err); } },
  h('span', { class: 'rond' }, ico('cadenas')), h('h2', {}, 'Bienvenue'), h('p', { class: 'doux petit' }, 'Entrez le code que la famille vous a envoyé.'), input, err, ok);
  ecranAccueil('premiere', form);
  input.focus();
}
function showRegister(code, saisi = {}) {
  const err = h('p', { class: 'erreur', role: 'alert' });
  const ok = h('button', { class: 'bouton', type: 'submit' }, 'Continuer');
  const contact = contactField();
  contact.querySelector('input').value = saisi.contact || '';
  contact.append(h('span', { class: 'aide-champ' }, 'Un des deux suffit.'));
  const form = h('form', { class: 'carte', onsubmit: (e) => { e.preventDefault(); run(ok, async () => {
    const f = Object.fromEntries(new FormData(form));
    const id = identifiant(f.contact);
    if (!id) throw problem(IDENTIFIANT);
    inscriptionAvatar(code, f, id, saisi.look);
  }, err); } },
  h('h2', {}, 'Créer mon compte'), h('p', { class: 'ok' }, ico('coche'), 'Code accepté'),
  field('Prénom et nom', { name: 'full_name', required: true, minLength: 2, maxLength: 80, autocomplete: 'name', value: saisi.full_name || '' }, null, 'personne'),
  contact,
  secretField('Mot de passe', { name: 'password', required: true, minLength: 8, maxLength: 72, autocomplete: 'new-password', value: saisi.password || '' }, '8 caractères minimum.'),
  champNaissance(saisi.birthday),
  err, ok,
  h('button', { type: 'button', class: 'lien deja', onclick: showLogin }, "J'ai déjà un compte"));
  ecranAccueil('inscription', form);
  form.querySelector('input').focus();
}
// Après le formulaire : l'avatar, puis « Oui, je valide » qui crée le compte.
function inscriptionAvatar(code, f, id, depart) {
  const retour = (look) => showRegister(code, { ...f, look });
  creerAvatar({
    prenom: premierPrenom(f.full_name), depart, retour, infos: retour,
    valider: async (look) => {
      try { await server({ action: 'register', code, full_name: f.full_name, email: id.phone ? '' : id.email, phone: id.phone, password: f.password, birthday: f.birthday, look }); }
      catch (x) { throw x.message === 'fetch' ? x : problem(x.message); }
      const { data, error } = await db.auth.signInWithPassword({ email: id.email, password: f.password });
      if (error) throw error;
      await enter(data.session, true);
    },
  });
}
function showLogin() {
  const err = h('p', { class: 'erreur', role: 'alert' });
  const ok = h('button', { class: 'bouton', type: 'submit' }, 'Me connecter');
  const form = h('form', { class: 'carte', onsubmit: (e) => { e.preventDefault(); run(ok, async () => {
    const f = Object.fromEntries(new FormData(form));
    const id = identifiant(f.contact);
    if (!id) throw problem(IDENTIFIANT);
    const { data, error } = await db.auth.signInWithPassword({ email: id.email, password: f.password });
    if (error && id.phone && /invalid login/i.test(error.message)) throw problem('Numéro ou mot de passe incorrect. Si vous vous êtes inscrit avec un e-mail, écrivez l’e-mail.');
    if (error) throw error;
    await enter(data.session, false);
  }, err); } },
  h('h2', {}, 'Connexion'), contactField(),
  secretField('Mot de passe', { name: 'password', required: true, maxLength: 72, autocomplete: 'current-password' }),
  err, ok,
  h('button', { type: 'button', class: 'lien premiere-fois', onclick: showCode }, 'Première fois ici ? Créer mon compte'),
  h('p', { class: 'doux petit' }, 'Mot de passe oublié ? Demandez un mot de passe provisoire à la personne qui vous a envoyé le logiciel.'));
  ecranAccueil('retour-chez-soi', form);
  form.querySelector('input').focus();
}

// Inscription pas encore acceptée : rien d'autre ne s'affiche.
function showPending(session) {
  clearInterval(pendingTimer);
  const err = h('p', { class: 'erreur', role: 'alert' });
  let checking = false;
  const check = async () => {
    if (checking) return;
    checking = true;
    try {
      const access = await rpc('my_access');
      if (access === 'ok') { clearInterval(pendingTimer); await enter(session, true); }
      else if (access === 'none') { localStorage.removeItem(DEJA); await db.auth.signOut({ scope: 'local' }); showWelcome(); toast("Votre inscription n'a pas été acceptée."); }
      else err.textContent = '';
    } catch (e) { err.textContent = explain(e); } finally { checking = false; }
  };
  ecranAccueil('attente', h('div', { class: 'carte' },
    h('span', { class: 'rond' }, ico('horloge')),
    h('h2', {}, 'Votre inscription est envoyée'),
    h('p', {}, 'L’administrateur de la famille doit l’accepter. Ensuite seulement vous verrez les membres et les discussions.'),
    h('p', { class: 'doux' }, 'Vous pouvez laisser cette fenêtre ouverte : elle s’actualise toute seule.'),
    err,
    h('button', { class: 'bouton', onclick: (e) => run(e.currentTarget, check) }, ico('coche'), 'Vérifier maintenant'),
    h('button', { class: 'lien', onclick: async () => { clearInterval(pendingTimer); await db.auth.signOut({ scope: 'local' }); showWelcome(); } }, 'Me déconnecter')));
  pendingTimer = setInterval(check, 8000);
}

/* ---------- Entrée, sortie, synchronisation ---------- */
async function enter(session, isNew) {
  const access = await rpc('my_access');
  if (access !== 'none') localStorage.setItem(DEJA, '1');
  if (access === 'pending') return showPending(session);
  if (access !== 'ok') { await db.auth.signOut({ scope: 'local' }); throw problem("Ce compte n'a plus accès au logiciel."); }
  clearInterval(pendingTimer);
  if (await porteAvatar(session)) return;
  const state = freshState(session.user.id);
  S = state;
  try {
    await syncPeople();
    await syncSettings();
    if (!person(S.me)) { await db.auth.signOut({ scope: 'local' }); throw problem("Ce compte n'a plus accès au logiciel."); }
    S.admin = await rpc('am_admin');
    await syncConversations(true);
    await syncPolls();
    await syncSeen(true);
    await syncRecent();
  } catch (e) { S = null; throw e; }
  S.current = S.convs.find((c) => c.kind === 'general')?.id;
  S.salleLe = Date.now();
  S.maPlace = lirePlace(S.salle);
  S.maVue = lireVue();
  if (isNew) S.view = 'profile';
  renderShell();
  // Après l'animation de démarrage : les alertes du jour, puis, s'il le faut, la date de naissance.
  S.demarrage = true;
  introFinie.then(() => (S === state ? alertesDuDemarrage() : null)).then(() => {
    if (S !== state) return;
    state.demarrage = false;
    inviterNaissance();
  });
  listen();
  listenPresence();
  listenRing();
  schedule();
  alertPending();
  await alertPolls().catch(() => {});
  alertNotice();
  syncWeather();
}
function leave() {
  if (S) {
    clearTimeout(S.timer); clearTimeout(S.retry);
    hangUp(); stopRinging(); cancelRecording(); stopVoice();
    for (const channel of [S.channel, S.presenceChannel, S.ringChannel, S.watcher]) if (channel) db.removeChannel(channel);
  }
  S = null; setBadge(0, false, null); applySettings(); paintEdition(); if ($dialog.open) closeDialog();
  showWelcome();
}
function listen() {
  const state = S;
  let pending;
  const poke = () => { clearTimeout(pending); pending = setTimeout(() => { if (S === state) sync(); }, 120); };
  state.channel = db.channel('famille');
  for (const table of ['messages', 'conversations', 'conversation_members', 'profiles', 'app_settings', 'polls']) {
    state.channel.on('postgres_changes', { event: '*', schema: 'public', table }, poke);
  }
  state.channel.subscribe((status) => {
    if (S !== state) return;
    state.live = status === 'SUBSCRIBED';
    schedule(state.live ? 0 : undefined);
  });
}
// Filet de sécurité : si le temps réel est coupé, on vérifie toutes les 4 secondes.
function schedule(delay) {
  const state = S;
  clearTimeout(state.timer);
  state.timer = setTimeout(async () => { if (S !== state) return; await sync(); if (S === state) schedule(); }, delay ?? (state.live ? 45000 : 4000));
}
let syncing = false, again = false;
async function sync() {
  if (syncing) { again = true; return; }
  syncing = true;
  const state = S;
  try {
    const people = await syncPeople();
    if (S !== state) return;
    if (!person(S.me)) { await db.auth.signOut({ scope: 'local' }); return; }
    const convs = await syncConversations(false);
    if (S !== state) return;
    const looks = await syncSettings();
    if (S !== state) return;
    if (!S.convs.some((c) => c.id === S.current)) {
      S.current = S.convs.find((c) => c.kind === 'general').id;
      if (S.view === 'chat') { openConversation(S.current); return; }
    }
    if (!S.online) { S.online = true; renderBanner(); }
    if (S.view === 'chat' && S.current) await loadMessages(S.current);
    if (S !== state) return;
    if (looks && salonAffiche()) { peindrePiece(); renderHead(); }
    // Après les messages : la carte du fil se met à jour avant le bandeau de l'accueil.
    const polls = await syncPolls();
    if (S !== state) return;
    const recent = await syncRecent();
    if (S !== state) return;
    if (await syncSeen() && S === state) refreshStatuses();
    if (S !== state) return;
    alertPending();
    await alertPolls();
    if (S !== state) return;
    alertNotice();
    syncWeather();
    paintToday();
    if (people && $dialog.open && $dialog.querySelector('.inscriptions')) pendingDialog();
    if (polls && $dialog.open && $dialog.querySelector('.sondages-encours')) pollsDialog();
    // Pas « Mon avatar » : on ne perd pas ce qui est en cours de choix.
    if (looks && !['chat', 'admin', 'avatar'].includes(S.view)) renderPage();
    if (people || convs || looks || polls || (recent && S.view === 'home')) { refresh(); if (people && S.view === 'admin') renderPage(); if (people && S.view === 'chat') renderThread(); }
  } catch (e) {
    if (S === state && state) { S.online = false; renderBanner(); }
  } finally {
    syncing = false;
    if (again) { again = false; if (S) sync(); }
  }
}
async function syncPeople() {
  const state = S;
  const stamps = await ask(db.from('profiles').select('id, updated_at'));
  if (S !== state) return false;
  const stale = stamps.filter((p) => S.cache.get(p.id)?.updated_at !== p.updated_at).map((p) => p.id);
  const ids = new Set(stamps.map((p) => p.id));
  let changed = stale.length > 0;
  for (const id of S.cache.keys()) if (!ids.has(id)) { S.cache.delete(id); changed = true; }
  if (stale.length) {
    const rows = await ask(db.from('profiles').select('*').in('id', stale));
    if (S !== state) return false;
    for (const p of rows) S.cache.set(p.id, p);
  }
  if (changed) {
    // Seul l'administrateur reçoit les comptes en attente : ils restent à part de la famille.
    const all = [...S.cache.values()];
    S.people = new Map(all.filter((p) => p.approved).map((p) => [p.id, p]));
    S.pending = all.filter((p) => !p.approved).sort((a, b) => a.created_at.localeCompare(b.created_at));
  }
  return changed;
}
// Note ma dernière connexion et lit celle des autres.
async function syncSeen(force) {
  const state = S;
  if (!state) return false;
  if (Date.now() - S.beat > 40000) { S.beat = Date.now(); await rpc('seen'); }
  if (S !== state || (!force && Date.now() - S.seenAt < 40000)) return false;
  S.seenAt = Date.now();
  const rows = await ask(db.from('last_seen').select('user_id, at'));
  if (S !== state) return false;
  const next = new Map(rows.map((x) => [x.user_id, x.at]));
  const changed = rows.some((x) => S.seen.get(x.user_id) !== x.at);
  S.seen = next;
  return changed;
}
// Les trois derniers messages du salon général, pour l'accueil.
async function syncRecent() {
  const state = S, cid = generalId();
  if (!cid) return false;
  const rows = (await ask(db.from('messages').select('id, author_id, body, deleted_at, audio_ms, image_w, robot, bot_name, bot_emoji').eq('conversation_id', cid).order('id', { ascending: false }).limit(3))).reverse();
  if (S !== state) return false;
  const changed = JSON.stringify(rows) !== JSON.stringify(S.recent);
  S.recent = rows;
  return changed;
}
// La météo est relue toutes les demi-heures, ou dès que la ville change. Sans Internet, elle disparaît.
async function syncWeather() {
  const state = S, me = state && person(state.me);
  if (!me) return;
  const key = `${me.city}|${me.postcode}`;
  if (key === state.weatherFor && Date.now() - state.weatherAt < 30 * 60000) return;
  if (key !== state.weatherFor) state.weather = null;
  state.weatherFor = key; state.weatherAt = Date.now();
  let weather = null;
  if (me.city || me.postcode) {
    try { const place = await findPlace(me.city, me.postcode); if (place) weather = await readWeather(place); } catch { state.weatherAt = Date.now() - 25 * 60000; }
  }
  if (S !== state || state.weatherFor !== key) return;
  const changed = JSON.stringify(weather) !== JSON.stringify(state.weather);
  state.weather = weather;
  if (changed && S.view === 'home') renderPage();
}

/* ---------- Alertes : sons, notifications et pastille ---------- */
function paintBadge() {
  if (!S) return;
  const count = personalUnread(S.convs) + (S.admin ? S.pending.length : 0) + S.newPolls.size + (S.newNotice ? 1 : 0);
  setBadge(count, S.mood === 'dnd', count ? badgeImage(count) : null);
}
function announceAlert(title, body, tag, sound, open) {
  if (S.mood === 'dnd') return;
  sound();
  // La notification est muette : c'est le son de Cocoon qu'on entend.
  const n = new Notification(title, { body, tag, silent: true });
  n.onclick = () => { focusWindow(); if (S) open(); };
}
function alertPending() {
  if (S.admin) {
    for (const p of S.pending) {
      if (S.alerted.has(p.id)) continue;
      S.alerted.add(p.id);
      announceAlert('Nouvelle inscription à valider', fullName(p), p.id, soundMessage, pendingDialog);
    }
  }
  paintBadge();
}
// Un nouveau sondage sonne chez tout le monde, sauf chez la personne qui l'a lancé.
async function alertPolls() {
  const state = S, key = `sondage-signale:${S.me}`;
  const told = Number(localStorage.getItem(key)) || 0;
  const fresh = S.open.filter((id) => id > told && !S.polls.get(id)?.voted);
  if (S.open.length) localStorage.setItem(key, String(Math.max(told, ...S.open)));
  if (fresh.length) {
    const rows = await ask(db.from('messages').select('poll_id, author_id').in('poll_id', fresh));
    if (S !== state) return;
    for (const { poll_id: id, author_id: author } of rows) {
      if (author === S.me) continue;
      S.newPolls.add(id);
      announceAlert('Nouveau sondage', S.polls.get(id)?.question || '', `sondage-${id}`, soundPoll, pollsDialog);
    }
  }
  for (const id of S.newPolls) if (!S.open.includes(id) || S.polls.get(id)?.voted) S.newPolls.delete(id);
  paintBadge();
}

// Une annonce envoyée « avec notification » sonne chez tout le monde, sauf chez la personne qui l'a écrite.
// Logiciel fermé à ce moment-là, ou « Ne pas déranger » : l'alerte attend.
function alertNotice() {
  const id = S.settings?.annonce_notif, text = setting('annonce'), key = `annonce-signalee:${S.me}`;
  if (!text && S.newNotice) { S.newNotice = false; paintBadge(); }
  if (!id || !text || S.mood === 'dnd' || S.settings.annonce_par === S.me || localStorage.getItem(key) === id) return;
  localStorage.setItem(key, id);
  if (!(S.view === 'home' && document.hasFocus())) S.newNotice = true;
  announceAlert('Annonce de la famille', text, 'annonce', soundNotice, () => go('home'));
  if (!S.demarrage) grandeAnnonce();
  paintBadge();
}
function seenNotice() {
  if (!S?.newNotice || S.view !== 'home' || !document.hasFocus()) return;
  S.newNotice = false;
  paintBadge();
}

async function syncSettings() {
  const state = S;
  const { updated_at: stamp } = await ask(db.from('app_settings').select('updated_at').single());
  if (S !== state || stamp === S.settingsStamp) return false;
  const { data } = await ask(db.from('app_settings').select('data').single());
  if (S !== state) return false;
  S.settings = data; S.settingsStamp = stamp;
  applySettings();
  return true;
}
async function syncConversations(first) {
  const state = S;
  const rows = await rpc('my_conversations');
  if (S !== state) return false;
  rows.sort((a, b) => (b.kind === 'general') - (a.kind === 'general') || new Date(b.last_at) - new Date(a.last_at));
  const before = JSON.stringify(S.convs);
  for (const c of rows) {
    const reading = c.id === S.current && S.view === 'chat' && document.hasFocus();
    const seen = S.known.get(c.id) || 0;
    if (!first && c.unread > seen && !reading) notify(c);
    if (reading) c.unread = 0;
    S.known.set(c.id, c.unread);
  }
  S.convs = rows;
  paintBadge();
  return before !== JSON.stringify(rows);
}
// Ni le salon général ni les groupes ne déclenchent de notification : seulement un message personnel.
const personalUnread = (convs) => convs.reduce((n, c) => n + (c.kind === 'direct' ? c.unread : 0), 0);
function notify(c) {
  if (c.kind !== 'direct' || S.mood === 'dnd' || c.last_author === S.me || c.last_deleted) return;
  announceAlert(`Message de ${nameOf(c.last_author)}`, c.last_body, c.id, soundMessage, () => openConversation(c.id));
}
window.addEventListener('focus', () => { reprendreSalon(); if (S?.view === 'chat' && S.current) { markRead(S.current); } seenNotice(); });
// L'historique du salon compte depuis mon dernier passage : on note ce que j'ai vu tant que je suis devant.
window.addEventListener('blur', () => { noterSiPresent(); });
setInterval(async () => { if (salonAffiche() && document.hasFocus() && await devantLOrdinateur()) reprendreSalon(); }, 30000);
window.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || e.defaultPrevented || !S || $dialog.open) return;
  if (menuVue()) basculerMenuVue(false);
  else if (S.tiroir && e.target.tagName !== 'TEXTAREA') basculerHistorique(false);
});
// Un clic ailleurs referme le choix « Comment me montrer ? ».
window.addEventListener('pointerdown', (e) => { if (menuVue() && !e.target.closest('.menu-vue, .piece-zone.moi')) basculerMenuVue(false); }, true);
window.addEventListener('resize', () => { if (salonAffiche()) peindrePiece(); });
window.addEventListener('online', () => { if (S) sync(); });
async function markRead(cid) {
  const c = S.convs.find((x) => x.id === cid);
  if (!c || !document.hasFocus()) return;
  if (c.kind === 'general' && S.newPolls.size) { S.newPolls.clear(); paintBadge(); }
  try { await rpc('mark_read', { cid }); } catch { return; }
  if (!S) return;
  const now = S.convs.find((x) => x.id === cid);
  if (now?.unread) { now.unread = 0; S.known.set(cid, 0); paintBadge(); refresh(); }
}

/* ---------- Cadre général : pas de barre, un bouton « Menu » et un retour vers l'accueil ---------- */
const unreadCount = () => S.convs.reduce((n, c) => n + c.unread, 0);
const badge = (n) => n > 0 && h('span', { class: 'pastille', title: 'Messages non lus' }, n > 99 ? '99+' : String(n));
function renderShell() {
  $app.replaceChildren(h('main', { class: 'page', id: 'page' }));
  renderPage();
}
function go(view) {
  cancelRecording(); stopVoice();
  if (view !== 'chat') { noterPassage(); S.tiroir = false; }
  if (view === 'chat') return openConversation(S.current || S.convs.find((c) => c.kind === 'general').id);
  S.view = view; renderPage();
}
function menuButton() {
  return h('button', { class: 'contour menu', 'data-edit': 'texte:menu', onclick: menuDialog }, glyph('menu'), mot('menu', 'Menu'), badge(unreadCount()));
}
function menuDialog() {
  const me = person(S.me);
  const entry = (view, name, ...content) => h('button', { class: `entree ${S.view === view ? 'actif' : ''}`, 'aria-current': S.view === view ? 'page' : null, onclick: () => { closeDialog(); go(view); } }, ico(name), ...content);
  const label = (key, def) => ecrit('span', `menu.${key}`, def);
  const face = avatar(me);
  openDialog(mot('menu', 'Menu'),
    h('div', { class: 'compte-menu' }, face, h('div', {}, h('strong', {}, fullName(me)), h('span', { class: 'qui-je-suis' }, S.admin ? 'Administrateur' : 'Membre de la famille'))),
    h('div', { class: 'menu-liste' },
      entry('home', 'maison', label('accueil', 'Accueil')),
      entry('messages', 'bulle', label('messages', 'Messages'), badge(unreadCount())),
      entry('profile', 'personne', label('profil', 'Mon profil')),
      entry('avatar', 'smiley', label('avatar', 'Mon avatar')),
      h('button', { class: 'entree', onclick: moodDialog }, ico('cible'), label('statut', 'Mon statut'), status(S.me)),
      entry('help', 'aide', label('aide', 'Aide')),
      S.admin && h('button', { class: `entree mode-edition ${S.edit ? 'actif' : ''}`, 'aria-pressed': String(S.edit), onclick: toggleEdition }, ico('crayon'), label('edition', 'Mode édition'), S.edit && h('span', { class: 'etat doux' }, 'Activé')),
      S.admin && entry('bots', 'robot', label('bot', 'Créer un bot')),
      S.admin && entry('admin', 'reglages', label('admin', 'Administration'))),
    h('button', { class: `entree urgence ${S.view === 'urgence' ? 'actif' : ''}`, onclick: () => { closeDialog(); go('urgence'); } }, ico('alerte'), label('urgence', 'Urgence')),
    h('div', { class: 'fin' }, fermer()));
}
const backButton = () => h('button', { class: 'contour retour', 'data-edit': 'texte:menu.accueil', onclick: () => go('home') }, glyph('retour'), mot('menu.accueil', 'Accueil'));
const TITLES = { messages: ['messages', 'Messages', 'bulles'], profile: ['profil', 'Mon profil', 'personne'], avatar: ['avatar', 'Mon avatar', 'smiley'], urgence: ['urgence', 'Urgence', 'alerte'], help: ['aide', 'Aide', 'aide'], admin: ['admin', 'Administration', 'reglages'], bots: ['bots', 'Mes bots', 'robot'] };
function renderTop() {
  const [key, def, name] = TITLES[S.view];
  document.getElementById('top')?.replaceChildren(backButton(), avecIco(ecrit('h1', `menu.${key}`, def), name), menuButton());
}
// Met à jour ce qui dépend des conversations et des fiches, selon l'écran affiché.
function refresh() {
  if (S.view === 'home') return renderPage();
  if (S.view === 'chat') return renderHead();
  renderTop();
  if (S.view === 'messages') renderList();
}
function renderList() {
  const list = document.getElementById('liste');
  if (!list) return;
  const row = (c) => {
    const preview = c.last_deleted ? 'Message supprimé' : c.last_body
      ? (c.last_author === S.me ? 'Vous : ' : c.kind === 'direct' ? '' : c.kind === 'general' && !c.last_author && S.recent.at(-1)?.robot ? `${sender(S.recent.at(-1))} : ` : `${nameOf(c.last_author)} : `) + sansMention(c.last_body) : 'Aucun message';
    const other = c.kind === 'direct' && c.member_ids.find((id) => id !== S.me);
    return h('button', { class: 'ligne', onclick: () => openConversation(c.id) },
      convIcon(c), h('span', { class: 'texte' }, h('span', { class: 'nom' }, other && status(other, false), convName(c)), h('span', { class: 'apercu' }, preview)),
      badge(c.unread));
  };
  const of = (kind) => S.convs.filter((c) => c.kind === kind).map(row);
  const groups = of('group'), directs = of('direct');
  list.replaceChildren(
    ...of('general'),
    h('div', { class: 'titre' }, avecIco(ecrit('h2', 'liste.prives', 'Messages privés'), 'personne'), avecIco(ecrit('button', 'liste.ecrire', 'Écrire', { class: 'contour', onclick: directDialog }), 'crayon')),
    ...(directs.length ? directs : [ecrit('p', 'liste.aucun-prive', 'Aucune conversation privée', { class: 'doux' })]),
    h('div', { class: 'titre' }, avecIco(ecrit('h2', 'liste.groupes', 'Groupes'), 'groupe'), avecIco(ecrit('button', 'liste.creer', 'Créer', { class: 'contour', onclick: groupDialog }), 'plus')),
    ...(groups.length ? groups : [ecrit('p', 'liste.aucun-groupe', 'Aucun groupe pour le moment', { class: 'doux' })]));
}
function renderPage() {
  const page = document.getElementById('page');
  if (S.view === 'home') {
    const scroll = page.querySelector('.grille')?.scrollTop || 0;
    page.replaceChildren(h('div', { id: 'banner' }), homePage());
    page.querySelector('.grille').scrollTop = scroll;
    paintSalon();
    seenNotice();
    return renderBanner();
  }
  if (S.view === 'chat') {
    const conversation = h('section', { class: `conversation ${S.current === generalId() ? 'grand-salon' : 'colonne'}` });
    page.replaceChildren(conversation);
    return renderChat(conversation);
  }
  const body = S.view === 'messages' ? h('div', { class: 'contenu liste', id: 'liste' })
    : { profile: profilePage, avatar: avatarPage, urgence: urgencePage, help: helpPage, admin: adminPage, bots: botsPage }[S.view]();
  page.replaceChildren(h('header', { class: 'tete colonne', id: 'top' }), h('div', { id: 'banner' }), h('div', { class: 'defile' }, h('div', { class: 'colonne' }, body)));
  renderTop();
  if (S.view === 'messages') renderList();
  renderBanner();
}
function renderBanner() {
  document.getElementById('banner')?.replaceChildren(...(S.online ? [] : [h('p', { class: 'coupure', role: 'status' }, 'Connexion perdue. Nouvelle tentative en cours…')]));
}

/* ---------- Messages vocaux ---------- */
const MAX_VOICE = 120000; // deux minutes
const clock = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;
async function microphone() {
  try { return await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
  catch { throw problem('Le micro est introuvable ou bloqué. Vérifiez qu’il est branché et autorisé.'); }
}
const stopTracks = (stream) => stream.getTracks().forEach((t) => t.stop());
const asDataUrl = (blob) => new Promise((done, fail) => {
  const reader = new FileReader();
  reader.onload = () => done(reader.result); reader.onerror = () => fail(reader.error);
  reader.readAsDataURL(blob);
});
let recording = null;
// L'enregistrement remplace la zone de saisie : un bouton pour annuler, un pour envoyer.
async function startRecording(cid, form) {
  if (recording) return;
  recording = { cid }; // réservé tout de suite, contre le double-clic
  let stream;
  try { stream = await microphone(); } catch (e) { recording = null; throw e; }
  if (!recording || S?.current !== cid || S.view !== 'chat' || !form.isConnected) { stopTracks(stream); recording = null; return; }
  const recorder = new MediaRecorder(stream, { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 24000 });
  const chunks = [], started = Date.now();
  const time = h('span', { class: 'duree' }, '0:00');
  const stop = (send) => {
    if (!recording || recording.recorder !== recorder) return;
    const ms = Math.min(Date.now() - started, MAX_VOICE);
    clearInterval(recording.tick);
    recording = null;
    recorder.onstop = async () => {
      stopTracks(stream);
      bar.remove(); form.classList.remove('enregistre');
      if (!send || !chunks.length) return;
      try {
        const to = S.replies.get(cid);
        const mid = await rpc('send_voice', { cid, data: await asDataUrl(new Blob(chunks, { type: 'audio/webm;codecs=opus' })), ms: Math.max(ms, 1) });
        await attachReply(cid, mid, to);
        await sync();
      } catch (e) { toast(explain(e)); }
    };
    recorder.stop();
  };
  const bar = h('div', { class: 'enregistrement' }, h('i', { 'aria-hidden': 'true' }), h('strong', {}, 'Parlez, je vous écoute'), time, h('span', { class: 'espace' }),
    h('button', { type: 'button', class: 'bouton second', onclick: () => stop(false) }, 'Annuler'),
    h('button', { type: 'button', class: 'bouton envoyer-vocal', onclick: () => stop(true) }, 'Envoyer le vocal'));
  recording = { cid, recorder, stop, tick: setInterval(() => { const ms = Date.now() - started; time.textContent = clock(ms); if (ms >= MAX_VOICE) stop(true); }, 250) };
  recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  recorder.start();
  form.classList.add('enregistre'); form.append(bar);
}
const cancelRecording = () => { if (recording?.stop) recording.stop(false); else recording = null; };

// Un seul vocal joue à la fois ; l'affichage est retrouvé après chaque mise à jour des messages.
let player = null;
function paintVoice() {
  for (const el of document.querySelectorAll('[data-vocal]')) {
    const mine = player && String(player.id) === el.dataset.vocal;
    const playing = mine && !player.audio.paused;
    const done = mine ? Math.min(1, (player.audio.currentTime * 1000) / player.ms) : 0;
    el.classList.toggle('joue', playing);
    el.querySelector('button').setAttribute('aria-label', playing ? 'Mettre en pause' : 'Écouter le message vocal');
    el.querySelector('button').replaceChildren(glyph(playing ? 'pause' : 'lecture'));
    el.querySelector('.avance i').style.width = `${done * 100}%`;
    el.querySelector('.duree').textContent = clock(mine && done > 0 ? player.audio.currentTime * 1000 : Number(el.dataset.ms));
  }
}
function stopVoice() { if (player) { player.audio.pause(); player = null; paintVoice(); } }
async function playVoice(m) {
  if (player?.id === m.id) { if (player.audio.paused) await player.audio.play(); else player.audio.pause(); return paintVoice(); }
  const row = await ask(db.from('message_audio').select('data').eq('message_id', m.id).single());
  stopVoice();
  const audio = new Audio(row.data);
  player = { id: m.id, audio, ms: m.audio_ms };
  audio.addEventListener('timeupdate', paintVoice);
  audio.addEventListener('ended', () => { if (player?.audio === audio) stopVoice(); });
  await audio.play();
  paintVoice();
}
function voiceBubble(m) {
  return h('span', { class: 'vocal', 'data-vocal': String(m.id), 'data-ms': String(m.audio_ms) },
    h('button', { type: 'button', class: 'jouer', 'aria-label': 'Écouter le message vocal', onclick: (e) => run(e.currentTarget, () => playVoice(m)) }, glyph('lecture')),
    h('span', { class: 'avance', 'aria-hidden': 'true' }, h('i')),
    h('span', { class: 'duree' }, clock(m.audio_ms)));
}

/* ---------- Appels en direct ---------- */
// Le son passe directement d'un ordinateur à l'autre (WebRTC) ; le serveur ne sert qu'à se trouver.
const ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];
let call = null, ringing = null, leaving = Promise.resolve();
async function listenRing() {
  const state = S;
  await db.realtime.setAuth();
  if (S !== state) return;
  const channel = db.channel(`sonnerie:${state.me}`, { config: { private: true } });
  state.ringChannel = channel;
  channel.on('broadcast', { event: 'appel' }, ({ payload }) => { if (S === state) incoming(payload); });
  channel.subscribe();
}
async function ringOthers(conv) {
  for (const id of conv.member_ids) {
    if (id === S.me) continue;
    const channel = db.channel(`sonnerie:${id}`, { config: { private: true } });
    try { await channel.httpSend('appel', { conversation: conv.id, from: S.me }); } catch { /* la personne verra le message « Appel vocal » */ }
    db.removeChannel(channel);
  }
}
function incoming({ conversation, from }) {
  const conv = S.convs.find((c) => c.id === conversation);
  if (!conv) return sync().then(() => { if (S?.convs.some((c) => c.id === conversation)) incoming({ conversation, from }); });
  if (S.mood === 'dnd' || ringing || call?.cid === conversation) return;
  if (call) return toast(`${nameOf(from)} vous appelle`);
  const $ring = document.getElementById('ring');
  const audio = new AudioContext();
  const beep = () => {
    const osc = audio.createOscillator(), gain = audio.createGain();
    osc.frequency.value = 660; gain.gain.value = 0.12;
    osc.connect(gain).connect(audio.destination); osc.start(); osc.stop(audio.currentTime + 0.6);
  };
  beep();
  ringing = { cid: conversation, tick: setInterval(beep, 1600), end: setTimeout(stopRinging, 30000), audio };
  const who = person(from);
  $ring.replaceChildren(h('div', { class: 'sonnerie' }, avatar(who, 'grand'),
    h('h2', {}, `${nameOf(from)} vous appelle`), conv.kind !== 'direct' && h('p', { class: 'doux' }, convName(conv)),
    h('div', { class: 'rang' }, h('button', { class: 'bouton second', onclick: stopRinging }, 'Refuser'),
      h('button', { class: 'bouton appeler', onclick: (e) => { stopRinging(); openConversation(conversation); run(e.target, () => joinCall(conversation, false)); } }, glyph('telephone'), 'Répondre'))));
  $ring.showModal();
  focusWindow();
}
function stopRinging() {
  if (!ringing) return;
  clearInterval(ringing.tick); clearTimeout(ringing.end); ringing.audio.close();
  ringing = null;
  document.getElementById('ring').close();
}
async function joinCall(cid, starting) {
  if (call?.cid === cid) return;
  if (call) hangUp();
  const me = S.me;
  const current = { cid, muted: false, peers: new Map(), joined: Date.now(), stream: null, channel: null, ready: false };
  call = current;
  renderCall();
  if (cid === generalId()) unwatchVocal();
  try {
    current.stream = await microphone();
    await db.realtime.setAuth();
    await leaving; // rappeler tout de suite après avoir raccroché
  } catch (e) { if (call === current) hangUp(); throw e; }
  if (call !== current) return stopTracks(current.stream);
  const channel = db.channel(`appel:${cid}`, { config: { private: true, presence: { key: me } } });
  current.channel = channel;
  const send = (to, data) => channel.send({ type: 'broadcast', event: 'signal', payload: { to, from: me, ...data } });
  const drop = (id) => {
    const peer = current.peers.get(id);
    if (!peer) return;
    peer.pc.close(); peer.audio.srcObject = null;
    current.peers.delete(id); renderCall();
  };
  const connect = (id) => {
    const pc = new RTCPeerConnection({ iceServers: ICE });
    const peer = { pc, audio: new Audio(), candidates: [], state: 'new' };
    peer.audio.autoplay = true;
    for (const track of current.stream.getTracks()) pc.addTrack(track, current.stream);
    pc.onicecandidate = (e) => { if (e.candidate) send(id, { candidate: e.candidate.toJSON() }); };
    pc.ontrack = (e) => { peer.audio.srcObject = e.streams[0]; peer.audio.play().catch(() => {}); };
    pc.onconnectionstatechange = () => { peer.state = pc.connectionState; if (call === current) renderCall(); };
    current.peers.set(id, peer);
    renderCall();
    return peer;
  };
  // Le dernier arrivé propose la connexion à ceux qui sont déjà là.
  channel.on('presence', { event: 'sync' }, async () => {
    if (call !== current) return;
    const there = channel.presenceState();
    if (cid === generalId()) { S.vocal = new Set(Object.keys(there)); paintSalon(); }
    for (const id of current.peers.keys()) if (!there[id]) drop(id);
    for (const [id, list] of Object.entries(there)) {
      if (id === me || current.peers.has(id)) continue;
      const theirs = list[0].joined;
      if (current.joined < theirs || (current.joined === theirs && me < id)) continue;
      const { pc } = connect(id);
      await pc.setLocalDescription(await pc.createOffer());
      send(id, { description: pc.localDescription.toJSON() });
    }
  });
  channel.on('broadcast', { event: 'signal' }, async ({ payload }) => {
    if (call !== current || payload.to !== me) return;
    try {
      let peer = current.peers.get(payload.from);
      if (payload.description?.type === 'offer') {
        if (peer) drop(payload.from);
        peer = connect(payload.from);
      }
      if (!peer) return;
      if (payload.description) {
        await peer.pc.setRemoteDescription(payload.description);
        for (const c of peer.candidates.splice(0)) await peer.pc.addIceCandidate(c);
        if (payload.description.type === 'offer') {
          await peer.pc.setLocalDescription(await peer.pc.createAnswer());
          send(payload.from, { description: peer.pc.localDescription.toJSON() });
        }
      } else if (peer.pc.remoteDescription) await peer.pc.addIceCandidate(payload.candidate);
      else peer.candidates.push(payload.candidate);
    } catch (e) { console.warn('appel', e.message); }
  });
  channel.subscribe(async (s) => {
    if (call !== current) return;
    if (s === 'SUBSCRIBED') {
      current.ready = true;
      sent.push(Date.now());
      await channel.track({ joined: current.joined });
      renderCall();
      if (starting) {
        // On ne fait sonner que si personne n'est déjà en ligne sur cet appel.
        setTimeout(async () => {
          if (call !== current || Object.keys(channel.presenceState()).some((id) => id !== me)) return;
          const conv = S.convs.find((c) => c.id === cid);
          if (!conv) return;
          try { await ask(db.from('messages').insert({ conversation_id: cid, body: 'Appel vocal' })); await sync(); } catch { /* l'appel continue */ }
          ringOthers(conv);
        }, 800);
      }
    } else if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT') { toast("L'appel n'a pas pu démarrer. Vérifiez votre connexion."); hangUp(); }
  });
}
function hangUp() {
  if (!call) return;
  const old = call;
  call = null;
  for (const peer of old.peers.values()) { peer.pc.close(); peer.audio.srcObject = null; }
  if (old.stream) stopTracks(old.stream);
  if (old.channel) leaving = db.removeChannel(old.channel);
  if (S && old.cid === generalId()) {
    S.vocal.delete(S.me);
    leaving.then(watchVocal);
  }
  renderCall();
}
function toggleMute() {
  call.muted = !call.muted;
  for (const track of call.stream?.getAudioTracks() || []) track.enabled = !call.muted;
  renderCall();
}
// Bandeau d'appel : visible sur tous les écrans tant que l'appel dure.
function renderCall() {
  const bar = document.getElementById('call');
  bar.hidden = !call;
  paintSalon();
  if (!call || !S) return bar.replaceChildren();
  const conv = S.convs.find((c) => c.id === call.cid);
  const others = [...call.peers].map(([id, p]) => `${nameOf(id)}${p.state === 'failed' ? ' (connexion impossible)' : p.state === 'connected' ? '' : ' (connexion…)'}`);
  bar.replaceChildren(glyph('telephone'),
    h('span', { class: 'texte' }, h('strong', {}, conv ? `Appel : ${convName(conv)}` : 'Appel'),
      h('span', {}, others.length ? `Avec ${others.join(', ')}` : 'En attente d’une réponse…')),
    h('button', { class: `bouton second ${call.muted ? 'coupe' : ''}`, 'aria-pressed': String(call.muted), onclick: toggleMute }, glyph('micro'), call.muted ? 'Micro coupé' : 'Couper le micro'),
    h('button', { class: 'bouton raccrocher', onclick: hangUp }, 'Raccrocher'));
}

/* ---------- Tchat ---------- */
function openConversation(id) {
  if (id !== S.current) { noterPassage(); S.tiroir = false; cancelRecording(); stopVoice(); }
  S.current = id; S.view = 'chat';
  renderPage();
  const state = S;
  loadMessages(id).then(() => markRead(id)).catch(() => { if (S === state) { S.online = false; renderBanner(); } });
}
async function loadMessages(cid, older) {
  const state = S;
  const box = S.msgs.get(cid) || { list: [], end: false, loaded: false };
  let q = db.from('messages').select(COLONNES).eq('conversation_id', cid).order('id', { ascending: false }).limit(PAGE);
  if (older) q = q.lt('id', box.list[0].id);
  const rows = (await ask(q)).reverse();
  if (S !== state) return;
  const before = JSON.stringify(box.list);
  const merged = new Map(box.list.map((m) => [m.id, m]));
  // Trou possible après une longue coupure : on repart alors de la page la plus récente.
  if (!older && rows.length === PAGE && box.list.length && box.list.at(-1).id < rows[0].id) { merged.clear(); box.end = false; }
  for (const m of rows) merged.set(m.id, m);
  if (rows.length < PAGE && (older || !box.loaded)) box.end = true;
  const newest = box.list.at(-1)?.id;
  box.list = [...merged.values()].sort((a, b) => a.id - b.id);
  const wasLoaded = box.loaded;
  box.loaded = true;
  S.msgs.set(cid, box);
  const voted = await loadPolls(box.list);
  if (S !== state) return;
  const auSalon = cid === generalId() && S.view === 'chat' && S.current === cid;
  if (auSalon && wasLoaded && !older) direDansLaPiece(box.list.filter((m) => m.id > (newest ?? 0)));
  if (S.view === 'chat' && S.current === cid && (!wasLoaded || voted || before !== JSON.stringify(box.list) || older)) {
    renderThread(older);
    if (box.list.at(-1)?.id !== newest) { markRead(cid); if (auSalon) renderHead(); }
  }
  if (auSalon) { redireRobot(); if (document.hasFocus()) noterSiPresent(); }
}
// Salon général : les photos de ceux qui sont connectés, et leurs noms.
function herePile(here) {
  return h('span', { class: 'pile' }, here.slice(0, 4).map((p) => h('button', { type: 'button', class: `pile-photo ${statusOf(p.id)}`, title: nameOf(p.id), onclick: () => showPerson(p.id) }, avatar(p))),
    here.length > 4 && h('span', { class: 'pile-plus' }, `+${here.length - 4}`));
}
function renderHead() {
  const c = S.convs.find((x) => x.id === S.current);
  const head = document.getElementById('head');
  if (!c || !head) return;
  const general = c.kind === 'general';
  const other = c.kind === 'direct' && person(c.member_ids.find((id) => id !== S.me));
  const here = general && S.presenceReady ? others().filter((p) => statusOf(p.id) !== 'offline') : [];
  // Dans le salon général, on dit aussi dans quelle salle est chacun.
  const names = here.map((p) => `${p.pseudo} (${SALLES[salleDe(p.id)].ou})`).join(', ');
  const sub = general ? (!S.presenceReady ? 'Toute la famille lit ce salon' : here.length ? `${here.length} en ligne : ${names}` : 'Personne d’autre en ligne pour le moment')
    : c.kind === 'group' ? c.member_ids.map(nameOf).sort((a, b) => a.localeCompare(b, 'fr')).join(', ') : 'Vous seuls voyez ces messages dans le logiciel';
  const link = other ? h('button', { class: 'lien', onclick: () => showPerson(other.id) }, 'Voir la fiche')
    : c.kind === 'group' ? h('button', { class: 'lien', onclick: () => manageGroup(c) }, 'Gérer le groupe') : null;
  const autres = S.convs.reduce((n, x) => n + (x.id === c.id ? 0 : x.unread), 0);
  head.replaceChildren(h('div', { class: 'cote-tete' }, backButton(), h('button', { class: 'contour autres', title: mot('chat.conversations', 'Conversations'), 'data-edit': 'texte:chat.conversations', onclick: () => go('messages') }, ico('bulles'), h('span', { class: 'libelle' }, mot('chat.conversations', 'Conversations')), badge(autres))),
    h('div', { class: `qui ${general ? 'salon-general' : ''}` }, here.length ? herePile(here) : convIcon(c), h('div', {}, h('h2', general ? { 'data-edit': 'reglage:salon' } : {}, other ? fullName(other) : convName(c)),
      h('p', { class: 'doux petit' }, other ? status(other.id) : [here.length > 0 && h('i', { class: 'point-vert', 'aria-hidden': 'true' }), h('span', { class: 'qui-lit', title: sub }, sub)], link))),
    h('button', { class: 'contour bouton-chercher', title: 'Chercher dans les messages', 'aria-label': 'Chercher dans les messages', 'data-edit': 'texte:chat.chercher', onclick: rechercheDialog }, ico('loupe'), h('span', { class: 'libelle' }, mot('chat.chercher', 'Chercher'))),
    ...(general ? [h('button', { class: 'contour bouton-place', 'aria-expanded': String(!(document.querySelector('.places-menu')?.hidden ?? true)), 'data-edit': 'texte:chat.place', onclick: () => basculerPlaces() }, ico('pin'), mot('chat.place', 'Place')),
    h('button', { class: 'contour bouton-histo', 'aria-expanded': String(Boolean(S.tiroir)), onclick: () => basculerHistorique() }, ico('bulles'), 'Historique', !S.tiroir && badge(nouveauxHisto()))] : []),
    h('button', { class: 'bouton appeler', 'data-edit': 'texte:chat.appeler', onclick: (e) => run(e.currentTarget, () => joinCall(c.id, true)) }, glyph('telephone'), call?.cid === c.id ? 'En appel' : mot('chat.appeler', 'Appeler')));
}
function renderChat(page) {
  const cid = S.current;
  const input = h('textarea', { rows: 1, maxLength: 4000, placeholder: mot('chat.saisie', 'Écrire un message'), 'data-edit': 'texte:chat.saisie', 'aria-label': 'Écrire un message', value: S.drafts.get(cid) || '' });
  const grow = () => { input.style.height = 'auto'; input.style.height = `${input.scrollHeight + 2}px`; };
  const libelle = (key, def) => h('span', { class: 'libelle' }, mot(key, def));
  const send = h('button', { class: 'bouton envoyer', type: 'submit', title: mot('chat.envoyer', 'Envoyer'), 'data-edit': 'texte:chat.envoyer' }, ico('envoyer'), h('span', { class: 'envoyer-texte' }, mot('chat.envoyer', 'Envoyer')));
  const submit = () => {
    const body = input.value.trim();
    if (!body || send.disabled) return;
    fermerSmileys();
    run(send, async () => {
      const to = S.replies.get(cid);
      await ask(db.from('messages').insert({ conversation_id: cid, body, ...(to ? { reply_to: to.id } : {}) }));
      if (!S) return;
      if (to) clearReply(cid, to);
      if (input.value.trim() === body) { input.value = ''; S.drafts.delete(cid); grow(); }
      await sync();
    });
  };
  input.addEventListener('input', () => { S.drafts.set(cid, input.value); grow(); });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); submit(); }
    if (e.key === 'Escape') clearReply(cid);
  });
  const smiley = h('button', { class: 'bouton second smiley-bouton', type: 'button', 'aria-expanded': 'false', title: 'Smileys', onclick: () => basculerSmileys(form, input), 'data-edit': 'texte:chat.smiley' }, ico('smiley'), libelle('chat.smiley', 'Smiley'));
  const vocal = h('button', { class: 'bouton second vocal-bouton', type: 'button', onclick: (e) => run(e.currentTarget, () => startRecording(cid, form)), 'data-edit': 'texte:chat.vocal' }, ico('micro'), libelle('chat.vocal', 'Vocal'));
  const file = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: () => { const [f] = file.files; file.value = ''; if (f) run(photo, () => offerPhoto(cid, f)); } });
  const photo = h('button', { class: 'bouton second photo-bouton', type: 'button', onclick: () => file.click(), 'data-edit': 'texte:chat.photo' }, ico('photo'), libelle('chat.photo', 'Photo'));
  const form = h('form', { class: 'ecrire', onsubmit: (e) => { e.preventDefault(); submit(); } }, input, file, smiley, photo, vocal, send);
  const fil = [h('section', { class: 'fil', id: 'thread', 'aria-label': 'Messages', onscroll: (e) => { const el = e.target; stuck = el.scrollHeight - el.scrollTop - el.clientHeight < 80; } }),
    h('div', { class: 'reponse-a', id: 'reponse', hidden: true })];
  // Le salon général : la pièce sur tout l'écran ; l'historique ne s'ouvre qu'à la demande.
  const general = cid === generalId();
  if (general) arriverAuSalon();
  const tete = h('header', { class: 'tete', id: 'head' }), bandeau = h('div', { id: 'banner' });
  page.replaceChildren(...(general
    ? [h('div', { class: `salon-corps ${S.tiroir ? 'avec-historique' : ''}` }, pieceSalon(), tete, bandeau, panneauHistorique(fil[0]), menuPlaces(), h('div', { class: 'salon-bas' }, fil[1], form))]
    : [tete, bandeau, ...fil, form]));
  grow(); renderHead(); renderBanner(); renderThread(); paintReply(); stuck = true; input.focus();
  if (general) peindrePiece();
}
// Quand la fenêtre change de taille, on reste sur les derniers messages si on y était.
let stuck = true;
window.addEventListener('resize', () => { const el = document.getElementById('thread'); if (el && stuck) el.scrollTop = el.scrollHeight; });
function renderThread(older) {
  const el = document.getElementById('thread');
  if (!el) return;
  const box = S.msgs.get(S.current);
  if (!box) return el.replaceChildren(h('div', { class: 'vide' }, 'Chargement…'));
  const atEnd = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  const fromBottom = el.scrollHeight - el.scrollTop;
  if (!box.list.length) return el.replaceChildren(h('div', { class: 'vide' }, h('h3', {}, 'Aucun message pour le moment'), h('p', {}, 'Écrivez le premier ci-dessous.')));
  const out = [];
  const general = S.current === generalId();
  // Au salon général : seulement ce qui s'est dit depuis mon dernier passage.
  const liste = general ? box.list.filter(depuisPassage) : box.list;
  if (general && S.tiroir && document.hasFocus()) S.vuHisto = box.list.at(-1).id;
  const plusAnciens = !box.end && (!general || depuisPassage(box.list[0]));
  if (plusAnciens) out.push(h('button', { class: 'lien plus', onclick: (e) => run(e.target, () => loadMessages(S.current, true)) }, 'Voir les messages plus anciens'));
  else if (general && (liste.length < box.list.length || !box.end)) out.push(h('p', { class: 'doux petit avant' }, S.passage ? 'Les messages d’avant votre dernier passage ne sont pas affichés.' : 'Les messages de plus de 24 heures ne sont pas affichés.'));
  if (!liste.length) out.push(h('div', { class: 'vide' }, h('h3', {}, 'Rien de nouveau'), h('p', {}, S.passage ? 'Aucun message depuis votre dernier passage.' : 'Aucun message ces dernières 24 heures.')));
  let last = null;
  for (const m of liste) {
    const newDay = !last || new Date(last.created_at).toDateString() !== new Date(m.created_at).toDateString();
    if (newDay) out.push(h('p', { class: 'jour' }, dayLabel(m.created_at)));
    const start = newDay || last.author_id !== m.author_id || last.robot !== m.robot || last.bot_name !== m.bot_name || new Date(m.created_at) - new Date(last.created_at) > 5 * 60000;
    const mine = m.author_id === S.me;
    const content = m.deleted_at ? 'Message supprimé' : m.robot ? robotContent(m) : m.poll_id ? pollCard(m.poll_id, m.body) : m.image_w ? photoBubble(m) : m.audio_ms ? voiceBubble(m) : m.body === 'Appel vocal' ? [glyph('telephone'), 'Appel vocal'] : linkify(m.edited_by_admin ? sansMention(m.body) : m.body);
    // Ce que le mode édition peut réécrire : ses messages, ceux des bots, et tout le salon général.
    const editable = !m.deleted_at && !m.poll_id && !m.image_w && !m.audio_ms && m.body !== 'Appel vocal' && (mine || m.robot || general);
    const quote = !m.deleted_at && m.quoted && h('button', { type: 'button', class: 'citation', title: 'Voir le message', onclick: () => showQuoted(m.quoted.id) },
      h('strong', {}, sender(m.quoted)), h('span', {}, excerpt(m.quoted)));
    out.push(h('article', { class: `msg ${start ? 'debut' : ''} ${mine ? 'moi' : ''} ${m.robot ? 'robot' : ''}`, 'data-id': m.id },
      !start ? h('span', { class: 'vide-photo' }) : m.robot ? teteBot(m.bot_emoji) : h('span', { class: 'porte-photo', 'data-edit': person(m.author_id) ? `photo:${m.author_id}` : null }, avatar(person(m.author_id))),
      h('div', { class: 'message' },
        start && h('div', { class: 'entete' }, h('button', { disabled: !person(m.author_id), 'data-edit': person(m.author_id) && !m.robot ? `fiche:${m.author_id}` : null, onclick: () => showPerson(m.author_id) }, sender(m)), h('time', { class: 'doux petit' }, hour(m.created_at))),
        h('div', { class: `corps ${m.deleted_at ? 'efface' : ''} ${m.image_w ? 'image' : ''} ${!m.deleted_at && m.poll_id ? 'sondage' : ''}`, 'data-edit': editable ? `message:${m.id}` : null, title: hour(m.created_at) }, quote, content),
        !m.deleted_at && m.edited_by_admin && h('p', { class: 'retouche' }, 'modifié par l’administrateur'),
        !m.deleted_at && reactionRow(m)),
      !m.deleted_at && (mine || (S.admin && general)) ? h('button', {
        class: 'lien suppr', onclick: () => confirmDialog('Supprimer ce message ?', 'Il disparaîtra pour tout le monde.', 'Supprimer', async () => { await rpc('delete_message', { mid: m.id }); if (player?.id === m.id) stopVoice(); closeDialog(); await sync(); }),
      }, 'Supprimer') : null));
    last = m;
  }
  el.replaceChildren(...out);
  paintVoice();
  el.scrollTop = older ? el.scrollHeight - fromBottom : atEnd ? el.scrollHeight : el.scrollHeight - fromBottom;
}

/* ---------- Sondages ---------- */
// Les totaux et mon vote viennent du serveur ; les noms n'arrivent que chez l'administrateur.
async function loadPolls(messages) {
  const state = S;
  const ids = [...new Set(messages.map((m) => m.poll_id).filter(Boolean))];
  if (!ids.length) return false;
  const rows = await rpc('get_polls', { ids });
  if (S !== state) return false;
  let changed = false;
  for (const p of rows) {
    if (JSON.stringify(S.polls.get(p.id)) !== JSON.stringify(p)) changed = true;
    S.polls.set(p.id, p);
  }
  return changed;
}
// Les sondages encore ouverts, pour le bandeau de l'accueil.
async function syncPolls() {
  const state = S;
  const { data, error } = await db.from('polls').select('id').eq('closed', false).order('id');
  if (error) throw error;
  const rows = data.length ? await rpc('get_polls', { ids: data.map((p) => p.id) }) : [];
  if (S !== state) return false;
  const before = JSON.stringify(S.open.map((id) => S.polls.get(id)));
  for (const p of rows) S.polls.set(p.id, p);
  S.open = rows.map((p) => p.id);
  return JSON.stringify(rows) !== before;
}
const partDe = (p, i) => (p.counts && p.total ? Math.round((100 * p.counts[i]) / p.total) : null);
// Le vote est définitif : on le fait confirmer, pour éviter un clic par erreur.
const voter = (p, i, done, back) => confirmDialog(`Voter « ${p.options[i]} » ?`, 'Votre vote est secret. Il ne pourra plus être changé.', 'Voter', async () => { await rpc('vote', { poll: p.id, pick: i }); await done(); }, back);
// Après un vote ou une clôture : on relit, puis on redessine l'écran affiché.
async function apresSondage(id, back = closeDialog) {
  await loadPolls([{ poll_id: id }]); await syncPolls();
  if (S?.view === 'chat') renderThread(); else if (S?.view === 'home') renderPage();
  paintBadge();
  back();
}
// « inWindow » : la carte est dans la fenêtre des sondages en cours, où l'on revient après chaque action.
// Après le vote (ou la clôture), plus rien à toucher : les choix sont de simples lignes.
function pollCard(id, fallback, inWindow) {
  const p = S.polls.get(id);
  if (!p) return fallback;
  const back = inWindow ? pollsDialog : closeDialog;
  const done = () => apresSondage(p.id, back);
  const fini = p.closed || p.voted;
  const jauge = (share) => { const el = h('i', { class: 'jauge' }); el.style.width = `${share || 0}%`; return el; };
  const choice = (label, i) => {
    const share = partDe(p, i);
    const dedans = [share !== null && jauge(share), h('span', {}, label), share !== null && h('span', { class: 'voix' }, `${share} %`)];
    return fini ? h('li', {}, dedans) : h('button', { type: 'button', class: 'choix-sondage', onclick: () => voter(p, i, done, back) }, dedans);
  };
  const count = p.total > 1 ? `${p.total} votes` : p.total ? '1 vote' : 'Aucun vote pour le moment';
  const note = p.counts || p.closed ? count : p.voted ? `${count}. Les pourcentages s’affichent à partir de 3 votes.` : `${count}. Les pourcentages s’affichent après votre vote.`;
  return h('div', { class: 'sondage-carte', 'data-edit': p.closed ? null : `sondage:${p.id}` },
    h('p', { class: 'doux petit avec-ico' }, ico('barres'), p.closed ? 'Sondage terminé' : p.voted ? 'Sondage' : 'Sondage : touchez votre choix'),
    h('h3', {}, p.question),
    p.voted && !p.closed && h('p', { class: 'ok a-vote' }, ico('coche'), 'Vous avez voté'),
    fini ? h('ul', { class: 'resultats-sondage' }, p.options.map(choice)) : p.options.map(choice),
    h('p', { class: 'doux petit' }, note),
    h('p', { class: 'doux petit avis' }, 'Vote secret : personne ne voit qui a voté quoi.'),
    S.admin && h('div', { class: 'gerer-sondage' },
      !p.closed && h('button', { type: 'button', class: 'lien', onclick: () => confirmDialog('Terminer ce sondage ?', 'Plus personne ne pourra voter. Les pourcentages restent visibles.', 'Terminer', async () => { await rpc('close_poll', { poll: p.id }); await done(); }, back) }, ico('coche'), 'Terminer'),
      !p.closed && h('button', { type: 'button', class: 'lien modifier-sondage', onclick: () => editSondage(p.id) }, ico('crayon'), 'Modifier'),
      h('button', { type: 'button', class: 'lien suppr-sondage', onclick: () => supprimerSondage(p.id, back) }, ico('corbeille'), 'Supprimer')));
}
// Supprimer un sondage, c'est supprimer son message : la question et les votes partent avec.
function supprimerSondage(id, back) {
  confirmDialog('Supprimer ce sondage ?', 'La question et les votes seront effacés pour tout le monde.', 'Supprimer', async () => {
    const row = await ask(db.from('messages').select('id').eq('poll_id', id).limit(1).single());
    await rpc('delete_message', { mid: row.id });
    await sync(); await syncPolls(); redraw(); back();
  }, back);
}
function pollsDialog() {
  if (!S.open.length) return closeDialog();
  openDialog(S.open.length > 1 ? 'Sondages en cours' : 'Sondage en cours',
    h('div', { class: 'sondages-encours' }, S.open.map((id) => pollCard(id, null, true))),
    h('div', { class: 'fin' }, fermer()));
}
// Sur l'accueil : la question et ses choix, pour voter sans ouvrir de fenêtre.
function carteSondage() {
  const polls = S.open.map((id) => S.polls.get(id)).filter(Boolean);
  if (!polls.length) return null;
  // Celui qui attend encore mon vote passe devant.
  const p = polls.find((x) => !x.voted) || polls[0];
  const others_ = polls.length - 1;
  const choices = p.options.length > 4 ? p.options.slice(0, 3) : p.options;
  // Voté : de simples lignes, rien qui ressemble à un bouton.
  const bar = (label, i) => {
    const share = partDe(p, i), dedans = [h('span', { class: 'nom' }, label), share !== null && h('span', {}, `${share} %`)];
    if (p.voted) return h('span', { class: 'barre-lue', title: label }, dedans);
    return h('button', { type: 'button', class: 'barre a-voter', title: `Voter « ${label} »`, onclick: () => voter(p, i, () => apresSondage(p.id), closeDialog) }, dedans);
  };
  const hint = p.voted ? (p.counts ? ' · vous avez voté' : ' · voté, résultats à partir de 3 votes') : ' · touchez pour voter';
  return h('div', { class: 'carte-sondage' },
    h('button', { type: 'button', class: 'question', title: 'Voir le sondage en entier', onclick: pollsDialog },
      h('span', { class: 'etq' }, mot(others_ ? 'sondage.plusieurs' : 'sondage.un', others_ ? 'Sondages en cours' : 'Sondage en cours'), others_ ? ` (+${others_})` : hint),
      h('span', { class: 'q', 'data-edit': `sondage:${p.id}` }, p.question)),
    h('div', { class: 'barres' }, choices.map(bar),
      p.options.length > choices.length && h('button', { type: 'button', class: 'barre autres-choix', onclick: pollsDialog }, `+${p.options.length - choices.length} choix`)));
}
// Un nouveau sondage, ouvert à toute la famille : la question, les choix, et c'est publié dans le salon.
function pollDialog() {
  const err = h('p', { class: 'erreur', role: 'alert' });
  const choices = h('div', { class: 'choix-saisie' });
  const add = h('button', { type: 'button', class: 'lien ajouter-choix', onclick: () => addChoice().focus() }, 'Ajouter un choix');
  function addChoice() {
    const label = field(`Choix ${choices.children.length + 1}`, { name: 'option', maxLength: 80 });
    choices.append(label);
    add.hidden = choices.children.length >= 12;
    return label.querySelector('input');
  }
  addChoice(); addChoice();
  const ok = h('button', { class: 'bouton', type: 'submit' }, 'Publier dans le salon général');
  const form = h('form', { class: 'bloc', onsubmit: (e) => { e.preventDefault(); run(ok, async () => {
    const question = form.elements.question.value.trim();
    const options = new FormData(form).getAll('option').map((o) => o.trim()).filter(Boolean);
    if (!question) throw problem('Écrivez la question.');
    if (options.length < 2) throw problem('Il faut au moins deux choix.');
    await rpc('create_poll', { question, options });
    closeDialog(); stuck = true; openConversation(generalId()); await sync();
  }, err); } },
  field('Question', { name: 'question', maxLength: 200 }), choices, h('div', {}, add),
  h('p', { class: 'doux petit' }, 'Le vote est secret : personne, pas même vous, ne voit qui a voté quoi. La famille voit les pourcentages.'),
  err, h('div', { class: 'fin' }, h('button', { type: 'button', class: 'bouton second', onclick: closeDialog }, 'Annuler'), ok));
  openDialog('Nouveau sondage', form);
}

/* ---------- Répondre à un message ---------- */
const sender = (m) => (m.robot ? m.bot_name || 'Robot Cocoon' : m.author_id === S.me ? 'Vous' : nameOf(m.author_id));
// Un bot propose de compléter la fiche à qui n'a pas encore donné sa ville.
function robotContent(m) {
  const me = person(S.me);
  const missing = m.body.includes('compléter votre profil') && !(me.city && me.postcode);
  return [m.body, missing && h('button', { type: 'button', class: 'bouton completer', onclick: () => go('profile') }, 'Compléter mon profil')].filter(Boolean);
}
const excerpt = (m) => (m.deleted_at ? 'Message supprimé' : m.audio_ms ? 'Message vocal' : m.image_w ? 'Photo' : sansMention(m.body));
function paintReply() {
  const bar = document.getElementById('reponse');
  if (!bar) return;
  const to = S.replies.get(S.current);
  bar.hidden = !to;
  if (!to) return bar.replaceChildren();
  bar.replaceChildren(h('p', { class: 'texte' }, h('strong', {}, `Réponse à ${to.author_id === S.me ? 'vous-même' : sender(to)} : `), excerpt(to)),
    h('button', { type: 'button', class: 'lien', onclick: () => clearReply(S.current) }, 'Annuler'));
}
function replyTo(m) {
  S.replies.set(S.current, m);
  paintReply();
  document.querySelector('.ecrire textarea')?.focus();
}
// « only » : ne pas effacer une autre réponse commencée pendant l'envoi.
function clearReply(cid, only) {
  if (only && S.replies.get(cid) !== only) return;
  S.replies.delete(cid);
  paintReply();
}
async function attachReply(cid, mid, to) {
  if (!to || !S) return;
  clearReply(cid, to);
  await rpc('set_reply', { mid, parent: to.id });
}
function showQuoted(id) {
  const el = document.querySelector(`.msg[data-id="${Number(id)}"]`);
  if (!el) return toast(S.current === generalId() ? 'Ce message date d’avant votre dernier passage.' : 'Ce message est plus ancien : utilisez « Voir les messages plus anciens ».');
  el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  el.classList.add('repere');
  setTimeout(() => el.classList.remove('repere'), 1800);
}

/* ---------- Photos ---------- */
function photoData(id) {
  const cache = S.photos;
  if (!cache.has(id)) cache.set(id, ask(db.from('message_image').select('data').eq('message_id', id).single()).then((r) => r.data).catch((e) => { cache.delete(id); throw e; }));
  return cache.get(id);
}
function photoBubble(m) {
  const scale = Math.min(1, 340 / m.image_w, 320 / m.image_h);
  const img = h('img', { alt: 'Photo', width: Math.round(m.image_w * scale), height: Math.round(m.image_h * scale) });
  photoData(m.id).then((data) => { img.src = data; }, () => { img.alt = 'Photo indisponible'; });
  return h('button', { type: 'button', class: 'vignette', 'aria-label': 'Agrandir la photo', onclick: (e) => run(e.currentTarget, () => showPhoto(m.id)) }, img);
}
async function showPhoto(id) {
  const data = await photoData(id);
  openDialog('Photo', h('img', { class: 'grande-photo', src: data, alt: 'Photo' }),
    h('div', { class: 'fin' }, h('a', { class: 'bouton second', href: data, download: 'photo-famille.jpg' }, 'Enregistrer sur mon ordinateur'), h('button', { class: 'bouton', onclick: closeDialog }, 'Fermer')));
  $dialog.classList.add('large-photo');
}
$dialog.addEventListener('close', () => $dialog.classList.remove('large-photo'));
// Réduit la photo avant l'envoi : l'offre gratuite du serveur a une place limitée.
async function shrinkPhoto(file) {
  let img;
  try { img = await createImageBitmap(file); } catch { throw problem('Cette image ne peut pas être lue. Essayez une photo JPG ou PNG.'); }
  let side = 1280, quality = 0.82, data, w, h_;
  do {
    const scale = Math.min(1, side / Math.max(img.width, img.height));
    w = Math.max(1, Math.round(img.width * scale)); h_ = Math.max(1, Math.round(img.height * scale));
    const canvas = h('canvas', { width: w, height: h_ });
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h_);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, w, h_);
    data = canvas.toDataURL('image/jpeg', quality);
    side = Math.round(side * 0.85); quality = Math.max(0.6, quality - 0.06);
  } while (data.length > 420000 && side > 300);
  return { data, w, h: h_ };
}
async function offerPhoto(cid, file) {
  const photo = await shrinkPhoto(file);
  const err = h('p', { class: 'erreur', role: 'alert' });
  openDialog('Envoyer cette photo ?', h('img', { class: 'grande-photo', src: photo.data, alt: '' }), err,
    h('div', { class: 'fin' }, fermer('Annuler'),
      h('button', { class: 'bouton envoyer-photo', onclick: (e) => run(e.currentTarget, async () => { const to = S.replies.get(cid); const mid = await rpc('send_photo', { cid, ...photo }); await attachReply(cid, mid, to); closeDialog(); stuck = true; await sync(); }, err) }, ico('envoyer'), 'Envoyer la photo')));
}

/* ---------- Réactions ---------- */
async function reactTo(m, emoji) {
  const mine = m.reactions?.[S.me];
  const next = mine === emoji ? null : emoji;
  await rpc('react', { mid: m.id, emoji: next });
  if (!S) return;
  const reactions = { ...m.reactions };
  if (next) reactions[S.me] = next; else delete reactions[S.me];
  m.reactions = reactions; S.picking = null;
  renderThread();
}
function reactionRow(m) {
  const given = new Map();
  for (const [id, emoji] of Object.entries(m.reactions || {})) if (REACTIONS.includes(emoji)) given.set(emoji, [...(given.get(emoji) || []), id]);
  const open = S.picking === m.id;
  return h('div', { class: 'reactions' },
    [...given].map(([emoji, ids]) => h('button', { type: 'button', class: `reaction ${ids.includes(S.me) ? 'mienne' : ''}`, title: ids.map((id) => (id === S.me ? 'Vous' : nameOf(id))).join(', '), onclick: (e) => run(e.currentTarget, () => reactTo(m, emoji)) }, `${emoji} ${ids.length}`)),
    h('button', { type: 'button', class: 'repondre', onclick: () => replyTo(m) }, ico('repondre'), 'Répondre'),
    open ? h('span', { class: 'palette' }, REACTIONS.map((emoji) => h('button', { type: 'button', 'aria-label': `Réagir ${emoji}`, onclick: (e) => run(e.currentTarget, () => reactTo(m, emoji)) }, emoji))) : null,
    h('button', { type: 'button', class: 'reagir', 'aria-expanded': String(open), 'aria-label': 'Réagir à ce message', title: 'Réagir', onclick: () => { S.picking = open ? null : m.id; renderThread(); } }, open ? '✕' : '☺'));
}
function linkify(text) {
  return text.split(/(https?:\/\/[^\s<>"]+)/g).map((part, i) => {
    if (i % 2 === 0) return part;
    const tail = part.match(/[.,;:!?)]+$/)?.[0] || '';
    const url = tail ? part.slice(0, -tail.length) : part;
    return [h('a', { href: url, target: '_blank', rel: 'noreferrer' }, url), tail];
  }).flat();
}

/* ---------- Groupes et messages privés ---------- */
function picker(list) {
  return h('div', { class: 'choix' }, list.map((p) => h('label', {}, h('input', { type: 'checkbox', name: 'm', value: p.id }), avatar(p, 'mini'), p.pseudo)));
}
const picked = (form) => new FormData(form).getAll('m');
const ALONE = "Personne d'autre n'est encore inscrit. Partagez le logiciel et le code familial pour inviter la famille.";
async function startDirect(id) {
  const cid = await rpc('open_direct', { other: id });
  await syncConversations(true);
  if ($dialog.open) closeDialog();
  openConversation(cid);
}
function directDialog() {
  const list = others();
  openDialog('Écrire à qui ?', list.length ? h('div', { class: 'choix' }, list.map((p) => h('button', { onclick: (e) => run(e.currentTarget, () => startDirect(p.id)) }, avatar(p, 'mini'), h('span', {}, p.pseudo), status(p.id)))) : h('p', {}, ALONE),
    h('div', { class: 'fin' }, fermer()));
}
function groupDialog() {
  const list = others();
  const err = h('p', { class: 'erreur', role: 'alert' });
  const ok = h('button', { class: 'bouton', type: 'submit' }, 'Créer le groupe');
  const form = h('form', { onsubmit: (e) => { e.preventDefault(); run(ok, async () => {
    const name = form.elements.name.value.trim(), members = picked(form);
    if (!name) throw problem('Donnez un nom au groupe.');
    if (!members.length) throw problem('Choisissez au moins une personne.');
    const cid = await rpc('create_group', { group_name: name, members });
    await syncConversations(true); closeDialog(); openConversation(cid);
  }, err); } },
  field('Nom du groupe', { name: 'name', maxLength: 40, required: true, placeholder: 'Anniversaire de Mamie' }),
  h('div', {}, h('h3', {}, 'Participants'), picker(list)), err,
  h('div', { class: 'fin' }, h('button', { class: 'bouton second', type: 'button', onclick: closeDialog }, 'Annuler'), ok));
  openDialog('Nouveau groupe', list.length ? form : [h('p', {}, ALONE), h('div', { class: 'fin' }, h('button', { class: 'bouton second', onclick: closeDialog }, 'Fermer'))]);
}
function manageGroup(c) {
  const absent = others().filter((p) => !c.member_ids.includes(p.id));
  const err = h('p', { class: 'erreur', role: 'alert' });
  const ok = h('button', { class: 'bouton', type: 'submit' }, 'Enregistrer');
  const form = h('form', { onsubmit: (e) => { e.preventDefault(); run(ok, async () => {
    const name = form.elements.name.value.trim(), members = picked(form);
    if (!name) throw problem('Donnez un nom au groupe.');
    if (name !== c.name) await rpc('rename_group', { cid: c.id, new_name: name });
    if (members.length) await rpc('add_to_group', { cid: c.id, members });
    closeDialog(); await sync();
  }, err); } },
  field('Nom du groupe', { name: 'name', maxLength: 40, required: true, value: c.name }),
  absent.length > 0 && h('div', {}, h('h3', {}, 'Ajouter des personnes'), h('p', { class: 'doux petit' }, 'Elles pourront lire tous les anciens messages du groupe.'), picker(absent)),
  err,
  h('div', { class: 'fin' }, h('button', { class: 'bouton second', type: 'button', onclick: closeDialog }, 'Annuler'), ok),
  h('button', { class: 'lien danger', type: 'button', onclick: () => confirmDialog(`Quitter «\u00a0${c.name}\u00a0» ?`, 'Vous ne verrez plus ses messages. Un autre participant pourra vous rajouter.', 'Quitter le groupe', async () => { await rpc('leave_group', { cid: c.id }); closeDialog(); await sync(); }) }, 'Quitter ce groupe'));
  openDialog('Gérer le groupe', form);
}

/* ---------- Accueil et fiches ---------- */
// Conversation privée qui attend une réponse de ma part, avec cette personne.
const unreadFrom = (id) => S.convs.find((c) => c.kind === 'direct' && c.unread > 0 && c.member_ids.includes(id));
const generalId = () => S?.convs.find((c) => c.kind === 'general')?.id;
const plural = (n) => (n > 1 ? `${n > 99 ? '99+' : n} nouveaux messages` : '1 nouveau message');
// Au milieu de la carte : le cocon, sauf si l'administrateur a choisi un symbole ou une image.
function medaillon() {
  return h('span', { class: 'medaille', 'data-edit': 'image:salon', 'aria-hidden': 'true' }, signeSalon());
}
// La famille en ronde autour du médaillon : la moitié de chaque côté. Plus il y a de monde, plus on se serre.
function ronde() {
  const family = [...S.people.values()].sort(byName);
  const shown = family.length > 12 ? family.slice(0, 11) : family;
  const bubbles = shown.map((p) => h('button', { type: 'button', class: `proche ${statusOf(p.id)}`, 'data-proche': p.id, title: fullName(p), 'aria-label': fullName(p), onclick: () => showPerson(p.id) }, avatar(p)));
  if (family.length > shown.length) bubbles.push(h('span', { class: 'proche plus' }, `+${family.length - shown.length}`));
  const tight = bubbles.length > 6, size = bubbles.length > 10 ? 28 : tight ? 30 : 38, left = Math.ceil(bubbles.length / 2);
  bubbles.forEach((el, i) => {
    const side = i < left ? -1 : 1, count = side < 0 ? left : bubbles.length - left;
    const rank = side < 0 ? left - 1 - i : i - left; // 0 : tout contre le médaillon
    const first = bubbles.length > 10 ? 56 : tight ? 58 : 66, last = bubbles.length > 10 ? 154 : 150;
    const step = count > 1 ? Math.min(46, (last - first) / (count - 1)) : 0;
    const rise = count > 1 ? (tight ? 34 : 20) * rank / (count - 1) : 0;
    el.style.marginLeft = `${side * (first + rank * step) - size / 2}px`;
    el.style.top = `${2 + rise - size / 2}px`;
    el.style.width = el.style.height = `${size}px`;
    el.style.zIndex = String(count - rank);
  });
  return h('div', { class: `ronde ${tight ? 'ronde-serree' : ''}` }, bubbles);
}
function salonPanel() {
  const c = S.convs.find((x) => x.kind === 'general');
  // Les trois derniers messages ; ceux que je n'ai pas lus sont en gras.
  let unread = c.unread;
  const fresh = new Set([...S.recent].reverse().filter((m) => m.author_id !== S.me && !m.deleted_at && unread-- > 0).map((m) => m.id));
  const line = (m) => {
    const face = m.robot ? teteBot(m.bot_emoji) : avatar(person(m.author_id));
    face.classList.add('mini-tete');
    return h('p', { class: `dit ${fresh.has(m.id) ? 'neuf' : ''}` }, face, h('span', { class: 'txt' }, h('b', {}, `${sender(m)} :`), ` ${excerpt(m)}`));
  };
  return h('section', { class: 'salon', 'aria-label': c.name },
    medaillon(), ronde(), h('h2', { 'data-edit': 'reglage:salon' }, c.name),
    c.unread ? h('p', { class: 'compte neuf' }, ico('bulle'), plural(c.unread)) : avecIco(ecrit('p', 'salon.aucun', 'Aucun nouveau message', { class: 'compte' }), 'bulle'),
    h('div', { class: 'apercu' }, S.recent.length ? S.recent.map(line) : h('p', { class: 'dit' }, 'Aucun message pour le moment')),
    avecIco(ecrit('button', 'salon.ouvrir', 'Ouvrir la discussion', { class: 'bouton ouvrir', onclick: () => openConversation(c.id) }), 'bulles'),
    h('div', { class: 'salon-actions' },
      h('button', { class: 'bouton appeler vocal-salon', 'data-edit': 'texte:salon.vocal', onclick: (e) => run(e.currentTarget, () => joinCall(c.id, true)) }),
      avecIco(ecrit('button', 'salon.sondage', 'Sondage +', { type: 'button', class: 'bouton sondage-plus', title: 'Poser une question à la famille', onclick: pollDialog }), 'barres')),
    h('p', { class: 'qui-parle doux petit' }));
}
// Tient à jour le bouton vocal du salon général sans redessiner l'accueil.
function paintSalon() {
  const button = S && document.querySelector('.vocal-salon');
  if (!button) return;
  for (const el of document.querySelectorAll('[data-proche]')) el.className = `proche ${statusOf(el.dataset.proche)}`;
  const inside = call?.cid === generalId();
  const there = [...S.vocal].filter((id) => id !== S.me);
  button.disabled = inside;
  button.replaceChildren(ico('micro'), inside ? 'Vous êtes dans le vocal' : there.length ? `Rejoindre le vocal (${there.length})` : mot('salon.vocal', 'Parler en vocal'));
  button.classList.toggle('actif', there.length > 0);
  document.querySelector('.qui-parle').textContent = there.length ? `En vocal : ${there.map(nameOf).join(', ')}` : '';
}
const today = () => new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
// Le logiciel reste souvent ouvert plusieurs jours : la date de l'accueil suit.
function greeting() {
  const me = person(S.me), w = S.weather;
  return h('div', { class: `bonjour ${w ? `meteo ${w.kind}` : ''}` },
    w && weatherScene(w.kind),
    h('div', { class: 'salut' }, h('strong', {}, ecrit('span', 'bonjour', 'Bonjour'), ' ', h('span', { 'data-edit': `fiche:${S.me}` }, fullName(me))),
      h('span', { class: 'date-jour' }, ico('calendrier'), h('span', {}, today())), h('span', { class: 'heure-jour' }, ico('horloge'), h('span', {}, hour(Date.now()))),
      !me.city && !me.postcode && ecrit('button', 'accueil.ma-ville', 'Ajouter ma ville pour la météo', { type: 'button', class: 'lien ma-ville', onclick: () => go('profile') })),
    w && h('div', { class: 'temps', title: `${METEOS[w.kind]} à ${w.place}` }, weatherIcon(w.kind), h('strong', {}, `${w.temp} °C`), h('span', {}, w.place), h('span', { class: 'cache' }, METEOS[w.kind])));
}
function paintToday() {
  for (const [name, text] of [['date-jour', today], ['heure-jour', () => hour(Date.now())]]) {
    const el = document.querySelector(`.entete-accueil .${name} > span`);
    if (el && el.textContent !== text()) el.textContent = text();
  }
}
// L'heure de l'accueil avance toute seule.
setInterval(() => { if (S) paintToday(); }, 5000);
// L'annonce de la famille. Elle porte « Nouveau » pendant deux jours.
const DEUX_JOURS = 48 * 3600000;
function carteAnnonce() {
  const notice = setting('annonce');
  // Une annonce qui répète la phrase sous le titre ne s'affiche pas deux fois.
  if (!notice || notice.toLocaleLowerCase('fr') === setting('soustitre').toLocaleLowerCase('fr')) {
    return S.edit ? h('div', { class: 'carte-annonce a-ajouter', 'data-edit': 'reglage:annonce' }, 'Emplacement de l’annonce (vide pour le moment)') : null;
  }
  const at = Date.parse(S.settings.annonce_date);
  const signe = signatureAnnonce();
  return h('div', { class: 'carte-annonce' }, h('span', { class: 'rond' }, ico('annonce')),
    h('div', { class: 'texte' },
      h('p', { class: 'etq' }, ecrit('span', 'annonce.titre', 'Annonce'), at && Date.now() - at < DEUX_JOURS ? h('span', { class: 'neuf' }, 'Nouveau') : null),
      h('p', { class: 'gros', 'data-edit': 'reglage:annonce' }, linkify(notice))),
    signe && h('div', { class: 'de' }, signe.qui && rondDe(signe.qui), h('p', {}, signe.qui && h('span', {}, signe.qui.pseudo), h('span', {}, signe.date))));
}
function homePage() {
  const waiting = S.convs.filter((c) => c.unread > 0);
  const total = unreadCount();
  const read = () => (waiting.length === 1 ? openConversation(waiting[0].id) : go('messages'));
  const card = (p) => {
    const conv = p.id !== S.me && unreadFrom(p.id);
    const age = anniversaire(p);
    return h('button', { class: `membre ${age !== null ? 'fete' : ''}`, onclick: () => (conv ? openConversation(conv.id) : showPerson(p.id)) },
      h('span', { class: 'photo', 'data-edit': `photo:${p.id}` }, avatar(p, 'portrait'), age !== null && h('span', { class: 'ruban' }, `🎂 ${age} ans`), conv && h('span', { class: 'nouveau' }, conv.unread > 1 ? 'Nouveaux messages' : 'Nouveau message')),
      h('span', { class: 'plaque' }, h('strong', { 'data-edit': `fiche:${p.id}` }, fullName(p)), status(p.id)));
  };
  // Le salon général au milieu, la famille répartie de chaque côté.
  const family = [...S.people.values()].sort(byName);
  const half = Math.ceil(family.length / 2);
  const marque = setting('marque');
  const cards = [carteAnnonce(), carteAnniversaire(), carteSondage()].filter(Boolean);
  return h('div', { class: 'accueil' },
    h('header', { class: 'entete-accueil' },
      greeting(),
      h('div', { class: 'marque' }, marque ? h('img', { class: 'marque-image', src: marque, alt: '', 'data-edit': 'image:marque' }) : h('span', { class: 'cocon', 'aria-hidden': 'true', 'data-edit': 'image:marque' }),
        h('div', {}, h('h1', { 'data-edit': 'reglage:title' }, setting('title')), h('p', { class: 'soustitre', 'data-edit': 'reglage:soustitre' }, setting('soustitre')))),
      h('div', { class: 'commandes' },
        total > 0 && h('button', { class: 'bouton second lire', onclick: read }, ico('bulle'),
          total > 1 ? [`${total > 99 ? '99+' : total} `, h('span', { class: 'long' }, 'nouveaux '), 'messages'] : ['1 ', h('span', { class: 'long' }, 'nouveau '), 'message']),
        h('button', { class: 'contour mon-statut', onclick: moodDialog, title: 'Changer mon statut' }, status(S.me)),
        h('button', { class: 'bouton menu', 'data-edit': 'texte:menu', onclick: menuDialog }, ico('menu'), mot('menu', 'Menu')))),
    h('div', { class: 'zone' }, pendingStrip(), cards.length > 0 && h('div', { class: 'cartes' }, cards)),
    h('div', { class: 'grille' }, h('div', { class: `famille ${family.length > 4 ? 'nombreuse' : ''} ${family.length > 8 ? 'foule' : ''}` },
      h('div', { class: 'cote' }, family.slice(0, half).map(card)), salonPanel(), h('div', { class: 'cote' }, family.slice(half).map(card)))));
}
function showPerson(id) {
  const p = person(id);
  if (!p) return;
  const out = (href, label) => h('a', { href, target: '_blank', rel: 'noreferrer' }, label);
  const list = (rows) => h('dl', {}, rows.map(([k, v, name = 'lien']) => h('div', {}, h('dt', {}, ico(name), k), h('dd', {}, v))));
  const social = networks().map(([k, label]) => { const v = typeof p.socials[k] === 'string' ? p.socials[k] : ''; return [label, /^https?:\/\//i.test(v) ? out(v, v) : v]; }).filter(([, v]) => v);
  const birthday = p.birthday && new Date(`${p.birthday}T12:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
  const emergency = [
    ['Téléphone', p.phone && out(`tel:${p.phone.replace(/[^\d+]/g, '')}`, p.phone), 'telephone'],
    ['E-mail', p.contact_email && out(`mailto:${encodeURIComponent(p.contact_email).replace('%40', '@')}`, p.contact_email), 'mail'],
  ].filter(([, v]) => v);
  const about = [
    ['Dernière connexion', statusOf(p.id) === 'offline' && S.seen.has(p.id) && lastSeen(S.seen.get(p.id)), 'horloge'],
    ['Ville', `${p.postcode} ${p.city}`.trim(), 'pin'],
  ].filter(([, v]) => v);
  openDialog(fullName(p), h('div', { class: 'rang' }, h('span', { class: 'porte-photo', 'data-edit': `photo:${p.id}` }, avatar(p, 'grand')), h('div', {}, status(p.id), p.full_name ? h('p', { class: 'doux', 'data-edit': `fiche:${p.id}` }, p.pseudo) : null)),
    about.length ? list(about) : null,
    avecIco(ecrit('h3', 'fiche.reseaux', 'Réseaux sociaux'), 'partage'),
    social.length ? list(social) : h('p', { class: 'doux' }, id === S.me ? "Vous n'en avez pas encore ajouté." : `${p.pseudo} n'en a pas encore ajouté.`),
    birthday ? list([['Anniversaire', birthday, 'gateau']]) : null,
    id === S.me ? h('button', { class: 'bouton', onclick: () => { closeDialog(); go('profile'); } }, ico('crayon'), 'Modifier ma fiche')
      : avecIco(ecrit('button', 'fiche.ecrire', 'Écrire un message', { class: 'bouton', onclick: (e) => run(e.currentTarget, () => startDirect(id)) }), 'bulle'),
    emergency.length ? h('div', { class: 'urgence' }, avecIco(ecrit('h3', 'urgence', 'En cas d’urgence'), 'alerte'), list(emergency)) : null,
    h('div', { class: 'fin' }, fermer()));
  $dialog.querySelector('h2').dataset.edit = `fiche:${p.id}`;
}

/* ---------- Inscriptions à valider (administrateur) ---------- */
function pendingStrip() {
  if (!S.admin || !S.pending.length) return null;
  return h('button', { type: 'button', class: 'encours a-valider', onclick: pendingDialog },
    h('span', { class: 'etiquette' }, 'À valider'),
    h('strong', {}, S.pending.length > 1 ? `${S.pending.length} inscriptions attendent votre accord` : `${fullName(S.pending[0])} attend votre accord`),
    h('span', { class: 'agir' }, 'Voir'));
}
function pendingRows() {
  const answer = async (action) => { await action(); await sync(); if (S && S.view !== 'chat') renderPage(); };
  return S.pending.map((p) => h('div', { class: 'demande' },
    h('div', {}, h('strong', {}, fullName(p)), h('p', { class: 'doux petit' }, [p.contact_email, p.phone, `${p.postcode} ${p.city}`.trim()].filter(Boolean).join(' · '))),
    h('div', { class: 'rang' },
      h('button', { type: 'button', class: 'bouton accepter', onclick: (e) => run(e.currentTarget, () => answer(async () => { await rpc('admin_approve', { member: p.id }); toast(`${fullName(p)} fait maintenant partie de la famille`); })) }, ico('coche'), 'Accepter'),
      h('button', { type: 'button', class: 'bouton second refuser', onclick: () => confirmDialog(`Refuser ${fullName(p)} ?`, 'Ce compte sera effacé. Si cette personne ne fait pas partie de la famille, changez aussi le code familial.', 'Refuser', async () => { await server({ action: 'remove_member', member: p.id }); await sync(); if (S && S.view !== 'chat') renderPage(); closeDialog(); }) }, ico('croix'), 'Refuser'))));
}
function pendingDialog() {
  if (!S.pending.length) return closeDialog();
  openDialog('Inscriptions à valider', h('div', { class: 'inscriptions' }, pendingRows()),
    h('div', { class: 'fin' }, fermer()));
}

/* ---------- Mon profil ---------- */
async function shrink(file) {
  let img;
  try { img = await createImageBitmap(file); } catch { throw problem("Cette image ne peut pas être lue. Essayez une photo JPG ou PNG."); }
  const W = 300, H = 400, scale = Math.max(W / img.width, H / img.height);
  const canvas = h('canvas', { width: W, height: H });
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, (W - img.width * scale) / 2, (H - img.height * scale) / 2, img.width * scale, img.height * scale);
  // Le serveur limite la taille : on baisse la qualité si la photo est très détaillée.
  let quality = 0.85, data = canvas.toDataURL('image/jpeg', quality);
  while (data.length > 115000 && quality > 0.3) data = canvas.toDataURL('image/jpeg', quality -= 0.1);
  return data;
}
function profilePage() {
  const p = person(S.me);
  let picture = p.avatar;
  const err = h('p', { class: 'erreur', role: 'alert' });
  const preview = h('div', {}, avatar(p, 'grand'));
  const show = () => preview.replaceChildren(avatar({ ...p, avatar: picture }, 'grand'));
  const file = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: () => { if (file.files[0]) run(null, async () => { picture = await shrink(file.files[0]); file.value = ''; show(); }, err); } });
  const save = avecIco(ecrit('button', 'profil.enregistrer', 'Enregistrer mon profil', { class: 'bouton', type: 'submit' }), 'coche');
  const form = h('form', { class: 'bloc', onsubmit: (e) => { e.preventDefault(); run(save, async () => {
    const f = Object.fromEntries(new FormData(form));
    const pseudo = f.pseudo.trim();
    if ([...pseudo].length < 2) throw problem('Le pseudo doit faire au moins 2 caractères.');
    if (!f.phone.trim() && !f.contact_email.trim()) throw problem('Indiquez au moins un numéro de téléphone ou une adresse e-mail.');
    // Les réseaux masqués par l'administrateur gardent leur valeur.
    const socials = { ...person(S.me).socials };
    for (const [k] of networks()) { const v = f[`s_${k}`].trim(); if (v) socials[k] = v; else delete socials[k]; }
    await ask(db.from('profiles').update({
      pseudo, avatar: picture, full_name: f.full_name.trim(), phone: f.phone.trim(), contact_email: f.contact_email.trim(),
      city: f.city.trim(), postcode: f.postcode.trim(), birthday: f.birthday || null, socials,
    }).eq('id', S.me));
    await syncPeople(); toast('Profil enregistré'); syncWeather();
  }, err); } },
  h('div', { class: 'rang' }, preview, h('button', { type: 'button', class: 'bouton second', onclick: () => file.click() }, ico('crayon'), 'Choisir une image'), file,
    h('button', { type: 'button', class: 'lien', onclick: () => { picture = null; show(); } }, "Retirer l'image")),
  h('p', { class: 'doux petit' }, 'Sans image, c’est votre avatar qui s’affiche.'),
  h('div', { class: 'deux' }, field('Pseudo', { name: 'pseudo', value: p.pseudo, required: true, maxLength: 24 }, null, 'arobase'), field('Prénom et nom', { name: 'full_name', value: p.full_name, maxLength: 80 }, null, 'personne')),
  h('div', { class: 'deux' }, champNaissance(p.birthday)),
  h('div', {}, avecIco(ecrit('h3', 'profil.chez', 'Chez moi'), 'pin'), ecrit('p', 'profil.chez-aide', 'Pour la météo de chez vous. La famille voit la ville sur votre fiche.', { class: 'doux petit' })),
  h('div', { class: 'deux' }, field('Ville', { name: 'city', value: p.city, maxLength: 80 }, null, 'pin'), field('Code postal', { name: 'postcode', value: p.postcode, maxLength: 10 }, null, 'poste')),
  h('div', {}, avecIco(ecrit('h3', 'urgence', 'En cas d’urgence'), 'alerte'), h('p', { class: 'doux petit' }, 'La famille les voit dans la partie « Urgence » de votre fiche. Il en faut au moins un. Les changer ici ne change pas la façon de vous connecter.')),
  h('div', { class: 'deux' },
    field('Téléphone', { name: 'phone', value: p.phone, maxLength: 40, type: 'tel' }, null, 'telephone'), field('E-mail', { name: 'contact_email', value: p.contact_email, type: 'email', maxLength: 120 }, null, 'mail')),
  h('div', {}, avecIco(ecrit('h3', 'profil.reseaux', 'Mes réseaux sociaux'), 'partage'), ecrit('p', 'profil.reseaux-aide', "Facultatif. Mettez un nom d'utilisateur ou un lien.", { class: 'doux petit' })),
  h('div', { class: 'deux' }, networks().map(([k, label]) => field(label, { name: `s_${k}`, value: p.socials[k] || '', maxLength: 200 }, null, 'lien'))),
  err, h('div', {}, save));

  const err2 = h('p', { class: 'erreur', role: 'alert' });
  const change = h('button', { class: 'bouton second', type: 'submit' }, ico('cadenas'), 'Changer le mot de passe');
  const pass = h('form', { class: 'bloc', onsubmit: (e) => { e.preventDefault(); run(change, async () => {
    const { password, again } = Object.fromEntries(new FormData(pass));
    if (password !== again) throw problem('Les deux mots de passe ne sont pas identiques.');
    await ask(db.auth.updateUser({ password })); pass.reset(); toast('Mot de passe changé');
  }, err2); } },
  avecIco(h('h3', {}, 'Mot de passe'), 'cadenas'),
  h('div', { class: 'deux' }, secretField('Nouveau mot de passe', { name: 'password', required: true, minLength: 8, maxLength: 72 }), secretField('Une deuxième fois', { name: 'again', required: true })),
  err2, h('div', {}, change));
  return h('div', { class: 'contenu' },
    S.admin && h('div', { class: 'bloc' }, h('div', {}, avecIco(ecrit('h3', 'profil.sondages', 'Sondages'), 'barres'), ecrit('p', 'profil.sondages-aide', 'Posez une question à toute la famille, dans le salon général.', { class: 'doux petit' })),
      h('div', {}, avecIco(ecrit('button', 'profil.nouveau-sondage', 'Nouveau sondage', { type: 'button', class: 'bouton nouveau-sondage', onclick: pollDialog }), 'barres'))),
    form, pass,
    h('div', { class: 'bloc' }, h('div', {}, h('button', { class: 'bouton second', onclick: () => db.auth.signOut({ scope: 'local' }) }, ico('sortie'), 'Me déconnecter')),
      !S.admin && h('div', {}, h('button', { class: 'lien danger', onclick: () => confirmDialog('Supprimer votre compte ?', 'Votre compte et votre fiche seront effacés définitivement. Vos messages resteront, sous le nom «\u00a0Ancien membre\u00a0».', 'Supprimer mon compte', async () => { await server({ action: 'delete_me' }); await db.auth.signOut({ scope: 'local' }); }) }, ico('corbeille'), 'Supprimer mon compte'))));
}

/* ---------- Aide ---------- */
function helpPage() {
  // Chaque phrase se réécrit en mode édition, sauf celles qui disent qui voit quoi : elles restent vraies.
  const li = (key, def) => ecrit('li', `aide.${key}`, def);
  const fixe = (text) => h('li', {}, text);
  const part = (key, title, ...items) => h('section', { class: 'bloc' }, ecrit('h3', `aide.${key}`, title), h('ul', {}, items));
  return h('div', { class: 'contenu aide' },
    part('parler', 'Parler avec la famille',
      li('salon', 'Le salon général est au milieu de l’accueil : «\u00a0Ouvrir la discussion\u00a0» pour écrire, «\u00a0Parler en vocal\u00a0» pour appeler toute la famille.'),
      li('ronde', 'Autour du cocon, les personnes inscrites. Une bordure verte : la personne est en ligne. Cliquez sur elle pour voir sa fiche.'),
      li('fiches', 'Sur l’accueil, cliquez sur une personne pour voir sa fiche et lui écrire.'),
      li('smileys', 'Le bouton «\u00a0Smiley\u00a0», à côté de la zone d’écriture, ouvre tous les smileys.'),
      li('photos', 'Le bouton «\u00a0Photo\u00a0» envoie une image. Cliquez sur une image reçue pour l’agrandir.'),
      li('reactions', 'Sous un message, le petit visage ☺ permet de réagir sans écrire.'),
      li('repondre', '«\u00a0Répondre\u00a0», sous un message, affiche ce message au-dessus de votre réponse : on sait à quoi vous répondez.'),
      li('annonce', '«\u00a0Annonce\u00a0», en haut de l’accueil, est le message important de la famille.'),
      li('chercher', '«\u00a0Chercher\u00a0», en haut d’une discussion, retrouve un mot dans tous les messages, même anciens.'),
      fixe('Au salon général, «\u00a0Historique\u00a0» montre seulement ce qui s’est dit depuis votre dernier passage.'),
      fixe('Sondage : «\u00a0Sondage +\u00a0», sur l’accueil, pose une question à toute la famille. Pour répondre, touchez votre choix puis confirmez. Le vote est secret et définitif, et les pourcentages s’affichent à partir de 3 votes.'),
      fixe('Personne ne voit si vous avez lu un message.'),
      li('absent', 'Sous la photo d’une personne absente, on lit sa dernière connexion.'),
      li('bots', 'Des bots écrivent parfois dans le salon général : bon appétit, rappel, nouveau sondage.'),
      li('meteo', 'La météo en haut à gauche est celle de chez vous : indiquez votre ville et votre code postal dans «\u00a0Mon profil\u00a0».'),
      li('nouveau', 'Si elle vous a écrit, «\u00a0Nouveau message\u00a0» apparaît sur sa photo\u00a0: cliquez dessus pour le lire.'),
      li('menu', 'Le bouton «\u00a0Menu\u00a0», en haut à droite, puis «\u00a0Messages\u00a0», ouvre le salon général et vos conversations.'),
      li('groupes', 'Pour parler à plusieurs, cliquez sur «\u00a0Créer\u00a0» à côté de «\u00a0Groupes\u00a0». Seuls les participants voient le groupe.'),
      li('entree', 'La touche Entrée envoie le message. Maj + Entrée passe à la ligne.'),
      li('supprimer', 'Pour retirer un de vos messages, passez la souris dessus puis cliquez sur «\u00a0Supprimer\u00a0».')),
    part('avatars', 'Les avatars et le salon',
      li('avatar', 'Chacun a son personnage. Pour le changer, ouvrez le «\u00a0Menu\u00a0», puis «\u00a0Mon avatar\u00a0». Sans photo de profil, c’est lui qui vous représente.'),
      li('piece', 'Dans le salon général, les personnes connectées sont dans le chalet : à l’accueil ou à la plage. Le bouton «\u00a0Place\u00a0» permet de choisir où vous mettre.'),
      li('salles', 'Pour changer de salle, cliquez sur la flèche près de la porte, ou faites-y glisser votre personnage. La discussion est la même dans les deux salles.'),
      li('glisser', 'Vous pouvez aussi déplacer votre personnage : gardez le bouton de la souris enfoncé dessus et lâchez-le sur une place libre.'),
      li('vues', 'Cliquez sur votre personnage pour choisir comment vous montrer : de face, de profil, de dos, en faisant coucou ou les bras en l’air.'),
      li('robot', 'Le robot du salon, à la réception de l’accueil, dit à voix haute les messages de la famille : bon appétit, rappels, nouveaux sondages.'),
      li('bulles', 'Ce que quelqu’un écrit apparaît un instant au-dessus de son personnage, ou près de la porte s’il est dans l’autre salle.')),
    part('grands-jours', 'Les grands jours et les urgences',
      li('anniversaires', 'Le jour d’un anniversaire ou d’une fête du prénom, Cocoon le rappelle à toute la famille.'),
      li('urgence', '«\u00a0Urgence\u00a0», tout en bas du Menu, affiche les numéros de secours et les coordonnées de la famille.')),
    part('vocal', 'Le vocal',
      li('vocal-envoyer', 'Dans une discussion, cliquez sur «\u00a0Vocal\u00a0», parlez, puis «\u00a0Envoyer le vocal\u00a0». Deux minutes au maximum.'),
      li('vocal-ecouter', 'Pour écouter un message vocal, cliquez sur le triangle.'),
      li('appeler', '«\u00a0Appeler\u00a0», en haut d’une discussion, fait sonner les participants. Pour rejoindre un appel déjà commencé, cliquez sur «\u00a0Appeler\u00a0» dans la même discussion.'),
      li('raccrocher', 'Terminez avec «\u00a0Raccrocher\u00a0». En mode «\u00a0Ne pas déranger\u00a0», les appels ne sonnent pas.')),
    part('statuts', 'Les statuts',
      li('cadre', 'La pastille de couleur, sous chaque nom, indique si la personne est là.'),
      li('vert', 'Vert, «\u00a0En ligne\u00a0» : la personne a le logiciel en marche, même réduit.'),
      li('rouge', 'Rouge, «\u00a0Ne pas déranger\u00a0» : elle est occupée et ne reçoit pas de notifications.'),
      li('gris', 'Gris, «\u00a0Hors ligne\u00a0» : son logiciel est fermé.'),
      li('changer', 'Pour mettre «\u00a0Ne pas déranger\u00a0», cliquez sur votre statut en haut à droite de l’accueil.')),
    part('fiche', 'Ma fiche et ma connexion',
      li('profil', "Ouvrez le «\u00a0Menu\u00a0», puis «\u00a0Mon profil\u00a0», pour changer votre photo, votre nom, vos réseaux sociaux et vos contacts d’urgence."),
      li('connexion', 'Vous vous connectez avec l’adresse e-mail ou le numéro de téléphone donné à l’inscription, et votre mot de passe.'),
      li('reseaux', 'Les réseaux sociaux sont facultatifs. Un champ vide ne s’affiche pas.')),
    h('section', { class: 'bloc' }, h('h3', {}, 'Qui peut voir quoi'), h('ul', {}, [
      'Toute la famille voit les fiches et le salon général.',
      'Dans le logiciel, seuls les participants voient une conversation privée ou un groupe.',
      "L’administrateur de la famille peut corriger les textes du logiciel, les fiches et les photos de profil. Un message d’une autre personne qu’il modifie dans le salon général porte la mention «\u00a0modifié par l'administrateur\u00a0».",
      "Les messages sont gardés sur un serveur en ligne et ne sont pas chiffrés de bout en bout. La personne qui gère ce serveur pourrait techniquement y accéder : n’envoyez pas de mots de passe ni de codes bancaires.",
      'La personne qui vous a envoyé le logiciel peut retirer un compte ou lui donner un mot de passe provisoire.',
    ].map(fixe))),
    part('souci', 'En cas de souci',
      li('oublie', 'Mot de passe oublié : demandez un mot de passe provisoire à la personne qui vous a envoyé le logiciel, puis changez-le dans «\u00a0Mon profil\u00a0».'),
      li('perdue', '«\u00a0Connexion perdue\u00a0» : vérifiez votre connexion Internet. Le logiciel se reconnecte tout seul.'),
      li('demarrage', 'Le logiciel s’ouvre tout seul quand l’ordinateur s’allume.'),
      li('maj', 'Sur Windows, les nouvelles versions arrivent toutes seules : cliquez sur «\u00a0Redémarrer maintenant\u00a0» quand le bandeau apparaît.'),
      li('sons', 'Un son et une pastille rouge signalent un message privé, un nouveau sondage (son plus fort) ou une annonce importante, tant que le logiciel est ouvert, même réduit. Rien pour les autres messages du salon général ni les groupes.'),
      li('manquee', 'Une annonce envoyée pendant que votre logiciel était fermé est signalée à son ouverture.'),
      li('silence', 'En mode «\u00a0Ne pas déranger\u00a0», aucun son.')),
    h('p', { class: 'doux petit' }, `Cocoon ${config.nomVersion} (version ${config.version}). Drapeaux des smileys : Twemoji (licence CC-BY 4.0).`));
}

/* ---------- Administration ---------- */
function adminPage() {
  const code = h('div', { class: 'code' }, '…');
  const err = h('p', { class: 'erreur', role: 'alert' });
  run(null, async () => { code.textContent = await rpc('admin_get_code'); }, err);
  const newCode = () => confirmDialog('Changer le code familial ?', "L'ancien code ne marchera plus. Les personnes déjà inscrites ne sont pas concernées.", 'Changer le code', async () => {
    const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 32 signes : tirage sans biais
    const c = [...crypto.getRandomValues(new Uint8Array(12))].map((n) => letters[n % 32]).join('').replace(/(.{4})(?=.)/g, '$1-');
    await rpc('admin_set_code', { new_code: c }); code.textContent = c; closeDialog(); toast('Nouveau code enregistré');
  });
  const reset = (p) => confirmDialog(`Donner un mot de passe provisoire à ${fullName(p)} ?`, 'Son mot de passe actuel ne marchera plus.', 'Créer le mot de passe', async () => {
    const { password } = await server({ action: 'reset_password', member: p.id });
    openDialog('Mot de passe provisoire', h('p', {}, `Transmettez-le à ${fullName(p)} par téléphone ou SMS. Il ne sera plus affiché ensuite.`), h('div', { class: 'code' }, password),
      h('p', { class: 'doux petit' }, 'À changer après la connexion, dans «\u00a0Mon profil\u00a0».'), h('div', { class: 'fin' }, h('button', { class: 'bouton', onclick: closeDialog }, "C'est noté")));
  });
  const remove = (p) => confirmDialog(`Retirer ${fullName(p)} ?`, "Son compte et sa fiche seront effacés définitivement. Ses messages resteront, sous le nom «\u00a0Ancien membre\u00a0». Pensez à changer le code familial si cette personne le connaît.", 'Retirer du logiciel', async () => {
    await server({ action: 'remove_member', member: p.id }); closeDialog(); await sync();
  });
  const used = h('p', {}, 'Calcul…');
  run(null, async () => {
    const s = await rpc('admin_stats');
    used.textContent = `${Math.round(s.octets / 1e6)} Mo utilisés sur 500 Mo gratuits, dont ${s.photos} photo(s) et ${s.vocaux} message(s) vocal(aux).`;
  }, err);
  return h('div', { class: 'contenu' },
    h('section', { class: 'bloc' }, h('h3', {}, `Inscriptions à valider (${S.pending.length})`),
      S.pending.length ? h('div', {}, pendingRows()) : h('p', { class: 'doux' }, 'Personne n’attend. Vous serez prévenu à la prochaine inscription.')),
    settingsForm(),
    h('section', { class: 'bloc' }, h('h3', {}, 'Place sur le serveur'), used),
    h('section', { class: 'bloc' }, h('p', { class: 'doux' }, 'Les autres membres ne voient pas cette page et ne savent pas qui la gère.'), h('h3', {}, 'Code familial'),
      h('p', {}, 'Il faut ce code pour créer un compte. Donnez-le seulement aux membres de la famille.'), code, err,
      h('div', { class: 'rang' }, h('button', { class: 'bouton', onclick: () => navigator.clipboard.writeText(code.textContent).then(() => toast('Code copié'), () => toast('Sélectionnez le code pour le copier')) }, 'Copier le code'), h('button', { class: 'bouton second', onclick: newCode }, 'Changer le code'))),
    h('section', { class: 'bloc' }, h('h3', {}, `Membres inscrits (${S.people.size})`),
      h('div', {}, [...S.people.values()].sort(byName).map((p) => h('div', { class: 'gestion' }, avatar(p, 'mini'), h('span', { class: 'nom' }, fullName(p) + (p.id === S.me ? ' (vous)' : '')),
        ...(p.id === S.me ? [] : [h('button', { class: 'lien', onclick: () => reset(p) }, 'Mot de passe provisoire'), h('button', { class: 'lien danger', onclick: () => remove(p) }, 'Retirer')]))))),
    h('section', { class: 'bloc aide' }, h('h3', {}, 'Mode d’emploi'), h('ol', {},
      ["Inviter quelqu'un : envoyez-lui le lien de téléchargement et le code familial. La personne s’inscrit avec son e-mail ou son numéro de téléphone, son nom, sa date de naissance et un mot de passe, puis crée son avatar.",
        "Après son inscription, cliquez sur «\u00a0Accepter\u00a0» (bandeau «\u00a0À valider\u00a0» sur l'accueil). Avant cela, elle ne voit rien.",
        "Mot de passe oublié : cliquez sur «\u00a0Mot de passe provisoire\u00a0» à côté de son nom et transmettez-lui le résultat.",
        "Prévenir toute la famille : écrivez une annonce et cochez «\u00a0Envoyer une notification\u00a0».",
        "Retirer quelqu'un : cliquez sur «\u00a0Retirer\u00a0», puis changez le code familial.",
        "Si le code circule en dehors de la famille : cliquez sur «\u00a0Changer le code\u00a0».",
        "Dans le salon général, vous pouvez supprimer le message de n'importe qui.",
        "Sondages : toute la famille peut en lancer. Vous seul pouvez les modifier, les terminer ou les supprimer. Changer les choix remet les votes à zéro.",
        "Fêtes des prénoms : pour que le robot les souhaite, cochez la case «\u00a0Fêtes des prénoms\u00a0» dans les réglages ci-dessus.",
        "Corriger un texte, une fiche, une photo ou un message : « Menu », puis « Mode édition », et cliquez sur le crayon.",
        "Ajouter un message automatique : « Menu », puis « Créer un bot ».",
        "Vous ne lisez pas les conversations privées des autres."].map((t) => h('li', {}, t)))));
}

// Ce que l'administrateur choisit s'applique à toute la famille.
function settingsForm() {
  let picture = setting('logo');
  const err = h('p', { class: 'erreur', role: 'alert' });
  const save = h('button', { class: 'bouton', type: 'submit' }, 'Enregistrer pour toute la famille');
  const option = (type, name, value, checked, ...content) => h('label', { class: 'option' }, h('input', { type, name, value, checked }), ...content);
  const select = (name, table, fallback) => {
    const el = h('select', { name }, Object.entries(table).map(([k, [label]]) => h('option', { value: k }, label)));
    el.value = Object.hasOwn(table, setting(name)) ? setting(name) : fallback;
    return el;
  };
  const swatch = (name, table, index, fallback) => h('div', { class: 'options' }, Object.entries(table).map(([k, row]) => {
    const dot = h('span', { class: 'pion', 'aria-hidden': 'true' });
    dot.style.background = row[index];
    return option('radio', name, k, k === (Object.hasOwn(table, setting(name)) ? setting(name) : fallback), dot, row[0]);
  }));
  const preview = h('div', { class: 'options symboles' });
  // Au milieu du salon : le cocon, un symbole ou une image.
  const show = (chosen) => preview.replaceChildren(...[
    option('radio', 'medaillon', 'cocon', chosen === 'cocon', h('span', { class: 'tete-robot petit-cocon' }), 'Le cocon'),
    ...SYMBOLES.map((s) => option('radio', 'medaillon', `symbole:${s}`, chosen === `symbole:${s}`, s)),
    picture && option('radio', 'medaillon', 'image', chosen === 'image', h('img', { class: 'logo', src: picture, alt: 'Mon image' }), 'Mon image'),
  ].filter(Boolean));
  const middle = setting('medaillon');
  show(middle === 'image' && picture ? 'image' : middle === 'symbole' ? `symbole:${setting('symbole')}` : 'cocon');
  const file = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: () => { if (file.files[0]) run(null, async () => { picture = await squareLogo(file.files[0]); file.value = ''; show('image'); }, err); } });
  const store = async (data) => {
    await rpc('admin_set_settings', { new_data: data });
    await sync(); renderPage(); toast('Réglages enregistrés pour toute la famille');
  };
  const form = h('form', { class: 'bloc reglages', onsubmit: (e) => { e.preventDefault(); run(save, async () => {
    const f = new FormData(form);
    const [medaillon, symbole] = String(f.get('medaillon')).split(':');
    // Les textes et l'image changés en mode édition sont gardés.
    await store({ ...S.settings, title: f.get('title').trim(), soustitre: f.get('soustitre').trim(), salon: f.get('salon').trim(), accent: f.get('accent'), fond: f.get('fond'),
      police: f.get('police'), taille: f.get('taille'), medaillon, symbole: symbole || setting('symbole'), logo: picture, reseaux: f.getAll('reseaux'), demarrage: f.has('demarrage'), fetes: f.has('fetes'),
      ...nouvelleAnnonce(f.get('annonce').trim(), f.has('notifier')) });
  }, err); } },
  h('h3', {}, 'Textes'),
  h('div', { class: 'deux' }, field('Titre de l’accueil', { name: 'title', value: setting('title'), maxLength: 40 }), field('Phrase sous le titre', { name: 'soustitre', value: setting('soustitre'), maxLength: 40 })),
  field('Nom du salon général', { name: 'salon', value: setting('salon'), maxLength: 40 }),
  champSmileys(field('Annonce affichée sur l’accueil', { name: 'annonce', rows: 2, maxLength: 300, value: setting('annonce'), placeholder: 'Repas dimanche chez Mamie à midi' }, 'Laissez vide pour ne rien afficher.', 'annonce')),
  caseNotifier(),
  h('h3', {}, 'Couleur des boutons'), swatch('accent', ACCENTS, 1, 'ambre'),
  h('h3', {}, 'Couleur du fond'), swatch('fond', FONDS, 2, 'gris'),
  h('div', { class: 'deux' }, h('label', {}, 'Police d’écriture', select('police', POLICES, 'moderne')), h('label', {}, 'Taille du texte', select('taille', TAILLES, 'normale'))),
  h('h3', {}, 'Au milieu du salon général'),
  preview,
  h('div', { class: 'rang' }, h('button', { type: 'button', class: 'bouton second', onclick: () => file.click() }, ico('crayon'), 'Choisir une image'), file,
    h('button', { type: 'button', class: 'lien', onclick: () => { picture = null; show('cocon'); } }, 'Retirer mon image')),
  h('h3', {}, 'Démarrage'),
  h('div', { class: 'options' }, option('checkbox', 'demarrage', 'oui', setting('demarrage'), 'Ouvrir le logiciel quand l’ordinateur s’allume')),
  h('h3', {}, 'Fêtes des prénoms'),
  h('div', { class: 'options' }, option('checkbox', 'fetes', 'oui', S.settings?.fetes === true, 'Le robot souhaite la bonne fête dans le salon général, à 9 h')),
  h('h3', {}, 'Réseaux sociaux proposés dans les fiches'),
  h('div', { class: 'options' }, RESEAUX.map(([k, label]) => option('checkbox', 'reseaux', k, setting('reseaux').includes(k), label))),
  err, h('div', { class: 'rang' }, save,
    h('button', { type: 'button', class: 'lien', onclick: () => confirmDialog('Revenir aux réglages d’origine ?', 'Titre, couleurs, police, taille, logo et textes modifiés reprendront leur apparence de départ.', 'Revenir', async () => { await store({ salon: DEFAUTS.salon, fetes: S.settings.fetes === true, ...(S.settings.robot ? { robot: S.settings.robot } : {}) }); closeDialog(); }) }, 'Réglages d’origine')));
  return form;
}
async function squareLogo(file, max = 55000) {
  let img;
  try { img = await createImageBitmap(file); } catch { throw problem('Cette image ne peut pas être lue. Essayez une photo JPG ou PNG.'); }
  const side = Math.min(img.width, img.height), canvas = h('canvas', { width: 192, height: 192 });
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 192, 192);
  let data = canvas.toDataURL('image/webp', 0.9);
  for (let q = 0.8; data.length > max && q > 0.1; q -= 0.1) data = canvas.toDataURL('image/webp', q);
  return data;
}

/* ---------- Démarrage ---------- */
// Fenêtre réduite : les animations s'arrêtent, pour ne pas fatiguer l'ordinateur.
window.bureau.asleep?.((asleep) => document.body.classList.toggle('endormi', asleep));
// Une nouvelle version est téléchargée : elle s'installe au redémarrage du logiciel.
window.bureau.update?.((version) => {
  document.getElementById('bandeau-maj')?.remove();
  document.getElementById('app').before(h('div', { id: 'bandeau-maj', role: 'status' },
    h('strong', {}, 'Nouvelle version'), h('span', {}, `Cocoon ${version} est prêt. Le redémarrage prend quelques secondes.`),
    h('button', { type: 'button', class: 'bouton', onclick: () => window.bureau.install() }, 'Redémarrer maintenant')));
});
db.auth.onAuthStateChange((event) => { if (event === 'SIGNED_OUT' && S) setTimeout(leave, 0); });
let retry = null, starting = false;
function waitForServer() {
  $app.replaceChildren(h('div', { class: 'vide' }, h('h2', {}, 'Le serveur ne répond pas'), h('p', {}, 'Vérifiez votre connexion Internet. Nouvel essai automatique dans quelques secondes.'), h('div', {}, h('button', { class: 'bouton', onclick: start }, 'Réessayer'))));
  clearTimeout(retry);
  retry = setTimeout(start, 5000);
}
async function start() {
  clearTimeout(retry);
  if (starting || S) return;
  starting = true;
  if (!$app.hasChildNodes()) $app.replaceChildren(h('div', { class: 'vide' }, h('p', {}, 'Connexion en cours…')));
  try {
    const { data, error } = await db.auth.getSession();
    // Session gardée mais impossible à renouveler faute de réseau : ce n'est pas une déconnexion.
    if (!data.session) return /retryable|fetch/i.test(`${error?.name} ${error?.message}`) ? waitForServer() : showWelcome();
    await enter(data.session, false);
  } catch (e) {
    if (e.ready) { showWelcome(); toast(e.message); } else waitForServer();
  } finally { starting = false; }
}
start();
