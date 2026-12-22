'use strict';
const { config, unread: setBadge, focus: focusWindow } = window.bureau;
const db = window.supabase.createClient(config.url, config.key, { auth: { detectSessionInUrl: false } });

const $app = document.getElementById('app');
const $dialog = document.getElementById('dialog');
const $toast = document.getElementById('toast');
const PAGE = 50;
const RESEAUX = [
  ['facebook', 'Facebook'], ['instagram', 'Instagram'], ['whatsapp', 'WhatsApp'], ['snapchat', 'Snapchat'],
  ['tiktok', 'TikTok'], ['x', 'X (Twitter)'], ['linkedin', 'LinkedIn'], ['discord', 'Discord'],
];

let S = null; // état de la personne connectée
const freshState = (me) => ({
  me, admin: false, people: new Map(), convs: [], view: 'home', current: null,
  msgs: new Map(), drafts: new Map(), live: false, online: true, known: new Map(), channel: null, timer: null,
  mood: readMood(me), presence: new Map(), presenceReady: false, presenceChannel: null,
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
function icon(name) {
  const paths = {
    maison: 'M3 11 12 4l9 7M5.5 9.5V20h13V9.5M10 20v-6h4v6',
    groupe: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM2.5 20c.4-4 3-6 6.500-6s6.100 2 6.500 6M16 4.500a3.200 3.200 0 0 1 0 6M18 14.500c2 .8 3.200 2.700 3.500 5.500',
  };
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  const p = document.createElementNS(ns, 'path');
  for (const [k, v] of Object.entries({ d: paths[name], fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })) p.setAttribute(k, v);
  svg.append(p);
  return h('span', { class: 'embleme', 'aria-hidden': 'true' }, svg);
}
let toastTimer;
function toast(text) {
  $toast.textContent = text; $toast.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { $toast.hidden = true; }, 4000);
}
function explain(error) {
  const m = String(error?.message || error || '');
  if (/fetch|network|load failed/i.test(m)) return 'Impossible de joindre le serveur. Vérifiez votre connexion Internet.';
  if (/invalid login/i.test(m)) return 'E-mail ou mot de passe incorrect.';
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
// Photos au format portrait (3 × 4). Sans photo : les initiales sur un fond de couleur.
function avatar(p, size = '') {
  if (p?.avatar) return h('img', { class: `avatar ${size}`, src: p.avatar, alt: '' });
  const colors = ['#8a5a2b', '#2f6385', '#6d4a85', '#3d6e45', '#8c4644', '#4a548c'];
  const n = [...(p?.id || '')].reduce((a, c) => a + c.charCodeAt(0), 0);
  const initials = p ? (p.full_name || p.pseudo).trim().split(/\s+/).slice(0, 2).map((w) => [...w][0].toUpperCase()).join('') : '?';
  const el = h('span', { class: `avatar ${size}`, 'aria-hidden': 'true' }, initials);
  el.style.background = p ? colors[n % colors.length] : '#55575d';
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
const convIcon = (c) => (c.kind === 'direct' ? avatar(person(c.member_ids.find((id) => id !== S.me))) : icon(c.kind === 'general' ? 'maison' : 'groupe'));

function openDialog(title, ...content) {
  $dialog.replaceChildren(h('div', { class: 'bloc' }, h('h2', {}, title), ...content));
  $dialog.firstChild.style.paddingBottom = 0;
  if (!$dialog.open) $dialog.showModal();
}
const closeDialog = () => $dialog.close();
$dialog.addEventListener('click', (e) => { if (e.target === $dialog) closeDialog(); });
function confirmDialog(title, text, label, action) {
  const err = h('p', { class: 'erreur', role: 'alert' });
  openDialog(title, h('p', {}, text), err, h('div', { class: 'fin' },
    h('button', { class: 'bouton second', onclick: closeDialog }, 'Annuler'),
    h('button', { class: 'bouton', onclick: (e) => run(e.target, async () => { await action(); }, err) }, label)));
}

/* ---------- Statuts : en ligne, ne pas déranger, invisible, hors ligne ---------- */
const STATUS = { online: 'En ligne', dnd: 'Ne pas déranger', invisible: 'Invisible', offline: 'Hors ligne', unknown: '' };
function readMood(me) {
  const saved = localStorage.getItem(`statut:${me}`);
  return saved === 'dnd' || saved === 'invisible' ? saved : 'online';
}
// Pour soi : le statut choisi. Pour les autres : ce que leur logiciel annonce, sinon hors ligne.
function statusOf(id) {
  if (id === S.me) return S.mood;
  if (!S.presenceReady) return 'unknown';
  return S.presence.get(id) || 'offline';
}
function status(id, label = true) {
  const s = statusOf(id);
  return h('span', { class: `statut ${s}`, 'data-statut': id, title: label ? '' : STATUS[s] }, h('i', { 'aria-hidden': 'true' }), h('span', { class: label ? '' : 'cache' }, STATUS[s]));
}
function refreshStatuses() {
  if (!S) return;
  for (const el of document.querySelectorAll('[data-statut]')) {
    const s = statusOf(el.dataset.statut);
    el.className = `statut ${s}`;
    if (el.title) el.title = STATUS[s];
    el.lastChild.textContent = STATUS[s];
  }
}
// Un membre invisible écoute sans s'annoncer : personne ne peut savoir qu'il est là.
async function announce() {
  const channel = S?.presenceChannel;
  if (!channel || !S.presenceReady) return;
  if (S.mood === 'invisible') await channel.untrack(); else await channel.track({ status: S.mood });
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
    refreshStatuses();
  });
  channel.subscribe((s) => {
    if (S !== state) return;
    state.presenceReady = s === 'SUBSCRIBED';
    refreshStatuses();
    if (state.presenceReady) announce();
  });
}
function setMood(mood) {
  S.mood = mood;
  localStorage.setItem(`statut:${S.me}`, mood);
  closeDialog(); renderSide(); refreshStatuses(); announce();
  setBadge(S.convs.reduce((n, c) => n + c.unread, 0), mood === 'dnd');
}
function moodDialog() {
  const choice = (mood, text) => h('button', { class: `choix-statut ${S.mood === mood ? 'actif' : ''}`, 'aria-pressed': String(S.mood === mood), onclick: () => setMood(mood) },
    h('span', { class: `statut ${mood}` }, h('i', { 'aria-hidden': 'true' }), h('strong', {}, STATUS[mood])), h('span', { class: 'doux' }, text));
  openDialog('Mon statut',
    choice('online', 'La famille voit que vous êtes là.'),
    choice('dnd', 'La famille voit que vous êtes occupé. Aucune notification.'),
    choice('invisible', 'Vous paraissez hors ligne. Vous recevez quand même les messages.'),
    h('div', { class: 'fin' }, h('button', { class: 'bouton second', onclick: closeDialog }, 'Fermer')));
}

/* ---------- Connexion et inscription ---------- */
function field(label, props, hint) {
  const input = h(props.rows ? 'textarea' : 'input', props);
  return h('label', { class: props.large ? 'large' : '' }, label, input, hint && h('span', { class: 'doux petit' }, hint));
}
function showWelcome(mode = 'login') {
  const err = h('p', { class: 'erreur', role: 'alert' });
  const signup = mode === 'signup';
  const submit = h('button', { class: 'bouton', type: 'submit' }, signup ? 'Créer mon compte' : 'Me connecter');
  const form = h('form', {
    onsubmit: (e) => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(form));
      run(submit, async () => {
        if (signup) {
          if (f.password !== f.again) throw problem('Les deux mots de passe ne sont pas identiques.');
          try { await server({ action: 'register', code: f.code, pseudo: f.pseudo, email: f.email, password: f.password }); }
          catch (x) { throw x.message === 'fetch' ? x : problem(x.message); }
        }
        const { data, error } = await db.auth.signInWithPassword({ email: f.email.trim(), password: f.password });
        if (error) throw error;
        if (signup) await ask(db.from('profiles').update({ full_name: f.full_name.trim() }).eq('id', data.session.user.id));
        await enter(data.session, signup);
      }, err);
    },
  },
  h('h2', {}, signup ? 'Créer mon compte' : 'Connexion'),
  signup && field('Code familial', { name: 'code', required: true, autocomplete: 'off' }, "La personne qui vous a envoyé le logiciel vous l'a donné."),
  signup && field('Prénom et nom', { name: 'full_name', required: true, maxLength: 80, autocomplete: 'name' }, "Affichés sur l'accueil, sous votre photo."),
  signup && field('Pseudo', { name: 'pseudo', required: true, minLength: 2, maxLength: 24 }, 'Vous pourrez le changer plus tard.'),
  field('E-mail', { name: 'email', type: 'email', required: true, autocomplete: 'email' }, signup && 'Sert seulement à vous connecter. La famille ne le voit pas.'),
  field('Mot de passe', { name: 'password', type: 'password', required: true, minLength: signup ? 8 : 1, maxLength: 72 }, signup && '8 caractères minimum.'),
  signup && field('Mot de passe, une deuxième fois', { name: 'again', type: 'password', required: true }),
  err, submit,
  h('button', { type: 'button', class: 'lien', onclick: () => showWelcome(signup ? 'login' : 'signup') }, signup ? "J'ai déjà un compte" : 'Première fois ici ? Créer mon compte'),
  !signup && h('p', { class: 'doux petit' }, "Mot de passe oublié ? Demandez un mot de passe provisoire à la personne qui vous a envoyé le logiciel."));
  $app.replaceChildren(h('main', { class: 'connexion' }, h('div', {}, h('h1', {}, 'Logiciel Familial'), form)));
  form.querySelector('input').focus();
}

/* ---------- Entrée, sortie, synchronisation ---------- */
async function enter(session, isNew) {
  const state = freshState(session.user.id);
  S = state;
  try {
    await syncPeople();
    if (!person(S.me)) { await db.auth.signOut({ scope: 'local' }); throw problem("Ce compte n'a plus accès au logiciel."); }
    S.admin = await rpc('am_admin');
    await syncConversations(true);
  } catch (e) { S = null; throw e; }
  S.current = S.convs.find((c) => c.kind === 'general')?.id;
  if (isNew) S.view = 'profile';
  renderShell();
  listen();
  listenPresence();
  schedule();
}
function leave() {
  if (S) {
    clearTimeout(S.timer);
    for (const channel of [S.channel, S.presenceChannel]) if (channel) db.removeChannel(channel);
  }
  S = null; setBadge(0); if ($dialog.open) closeDialog();
  showWelcome();
}
function listen() {
  const state = S;
  let pending;
  const poke = () => { clearTimeout(pending); pending = setTimeout(() => { if (S === state) sync(); }, 120); };
  state.channel = db.channel('famille');
  for (const table of ['messages', 'conversations', 'conversation_members', 'profiles']) {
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
    if (!S.convs.some((c) => c.id === S.current)) {
      S.current = S.convs.find((c) => c.kind === 'general').id;
      if (S.view === 'chat') { openConversation(S.current); return; }
    }
    if (!S.online) { S.online = true; renderBanner(); }
    if (S.view === 'chat' && S.current) await loadMessages(S.current);
    if (S !== state) return;
    if (people || convs) { renderSide(); if (people && ['home', 'admin'].includes(S.view)) renderPage(); if (S.view === 'chat') { renderHead(); if (people) renderThread(); } }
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
  const stale = stamps.filter((p) => S.people.get(p.id)?.updated_at !== p.updated_at).map((p) => p.id);
  const ids = new Set(stamps.map((p) => p.id));
  let changed = stale.length > 0;
  for (const id of S.people.keys()) if (!ids.has(id)) { S.people.delete(id); changed = true; }
  if (stale.length) {
    const rows = await ask(db.from('profiles').select('*').in('id', stale));
    if (S !== state) return false;
    for (const p of rows) S.people.set(p.id, p);
  }
  return changed;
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
  setBadge(rows.reduce((n, c) => n + c.unread, 0), S.mood === 'dnd');
  return before !== JSON.stringify(rows);
}
function notify(c) {
  if (S.mood === 'dnd' || c.last_author === S.me || c.last_deleted) return;
  const who = nameOf(c.last_author);
  const n = new Notification(c.kind === 'direct' ? who : `${who} · ${convName(c)}`, { body: c.last_body, tag: c.id });
  n.onclick = () => { focusWindow(); if (S) openConversation(c.id); };
}
window.addEventListener('focus', () => { if (S?.view === 'chat' && S.current) { markRead(S.current); } });
window.addEventListener('online', () => { if (S) sync(); });
async function markRead(cid) {
  const c = S.convs.find((x) => x.id === cid);
  if (!c || !document.hasFocus()) return;
  try { await rpc('mark_read', { cid }); } catch { return; }
  if (!S) return;
  const now = S.convs.find((x) => x.id === cid);
  if (now?.unread) { now.unread = 0; S.known.set(cid, 0); setBadge(S.convs.reduce((n, x) => n + x.unread, 0), S.mood === 'dnd'); renderSide(); }
}

/* ---------- Cadre général ---------- */
function renderShell() {
  $app.replaceChildren(h('div', { class: 'cadre' }, h('header', { class: 'barre', id: 'top' }), h('main', { class: 'page', id: 'page' })));
  renderPage();
}
function go(view) {
  if (view === 'chat') return openConversation(S.current || S.convs.find((c) => c.kind === 'general').id);
  S.view = view; renderPage();
}
function renderTop() {
  const top = document.getElementById('top');
  if (!top) return;
  const unread = S.convs.reduce((n, c) => n + c.unread, 0);
  const nav = (view, ...content) => h('button', { class: `nav ${S.view === view ? 'actif' : ''}`, 'aria-current': S.view === view ? 'page' : null, onclick: () => go(view) }, ...content);
  top.replaceChildren(
    nav('home', 'Accueil'),
    nav('chat', 'Messages', unread > 0 && h('span', { class: 'pastille', title: 'Messages non lus' }, unread > 99 ? '99+' : String(unread))),
    h('span', { class: 'espace' }),
    S.admin && nav('admin', 'Administration'),
    nav('help', 'Aide'),
    h('button', { class: 'nav mon-statut', onclick: moodDialog, title: 'Changer mon statut' }, status(S.me)),
    h('button', { class: `nav moi ${S.view === 'profile' ? 'actif' : ''}`, onclick: () => go('profile') }, avatar(person(S.me), 'mini'), 'Mon profil'));
}
// Met à jour la barre du haut et, sur la page Messages, la liste des conversations.
function renderSide() {
  renderTop();
  const side = document.getElementById('side');
  if (!side) return;
  const top = side.querySelector('.liste')?.scrollTop || 0;
  const row = (c) => {
    const preview = c.last_deleted ? 'Message supprimé' : c.last_body
      ? (c.last_author === S.me ? 'Vous : ' : c.kind === 'direct' ? '' : `${nameOf(c.last_author)} : `) + c.last_body : 'Aucun message';
    const active = c.id === S.current;
    const other = c.kind === 'direct' && c.member_ids.find((id) => id !== S.me);
    return h('button', { class: `ligne ${active ? 'actif' : ''}`, 'aria-current': active ? 'page' : null, onclick: () => openConversation(c.id) },
      convIcon(c), h('span', { class: 'texte' }, h('span', { class: 'nom' }, other && status(other, false), convName(c)), h('span', { class: 'apercu' }, preview)),
      c.unread > 0 && h('span', { class: 'pastille', title: 'Messages non lus' }, c.unread > 99 ? '99+' : String(c.unread)));
  };
  const of = (kind) => S.convs.filter((c) => c.kind === kind).map(row);
  const groups = of('group'), directs = of('direct');
  side.replaceChildren(
    h('div', { class: 'liste' },
      of('general'),
      h('div', { class: 'titre' }, 'Groupes', h('button', { onclick: groupDialog }, 'Créer')),
      groups.length ? groups : h('p', { class: 'petit' }, 'Aucun groupe pour le moment'),
      h('div', { class: 'titre' }, 'Messages privés', h('button', { onclick: directDialog }, 'Écrire')),
      directs.length ? directs : h('p', { class: 'petit' }, 'Aucune conversation privée')));
  side.querySelector('.liste').scrollTop = top;
}
function renderPage() {
  const page = document.getElementById('page');
  if (S.view === 'chat') {
    const conversation = h('section', { class: 'conversation' });
    page.replaceChildren(h('div', { class: 'messagerie' }, h('nav', { class: 'cote', id: 'side' }), conversation));
    renderSide();
    return renderChat(conversation);
  }
  renderTop();
  const titles = { profile: 'Mon profil', help: 'Aide', admin: 'Administration' };
  const body = { home: homePage, profile: profilePage, help: helpPage, admin: adminPage }[S.view]();
  page.replaceChildren(h('div', { id: 'banner' }), ...(titles[S.view] ? [h('h1', { class: 'titre-page' }, titles[S.view])] : []), body);
  renderBanner();
}
function renderBanner() {
  document.getElementById('banner')?.replaceChildren(...(S.online ? [] : [h('p', { class: 'coupure', role: 'status' }, 'Connexion perdue. Nouvelle tentative en cours…')]));
}

/* ---------- Tchat ---------- */
function openConversation(id) {
  S.current = id; S.view = 'chat';
  renderPage();
  const state = S;
  loadMessages(id).then(() => markRead(id)).catch(() => { if (S === state) { S.online = false; renderBanner(); } });
}
async function loadMessages(cid, older) {
  const state = S;
  const box = S.msgs.get(cid) || { list: [], end: false, loaded: false };
  let q = db.from('messages').select('id, author_id, body, created_at, deleted_at').eq('conversation_id', cid).order('id', { ascending: false }).limit(PAGE);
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
  if (S.view === 'chat' && S.current === cid && (!wasLoaded || before !== JSON.stringify(box.list) || older)) {
    renderThread(older);
    if (box.list.at(-1)?.id !== newest) markRead(cid);
  }
}
function renderHead() {
  const c = S.convs.find((x) => x.id === S.current);
  const head = document.getElementById('head');
  if (!c || !head) return;
  const other = c.kind === 'direct' && person(c.member_ids.find((id) => id !== S.me));
  const sub = c.kind === 'general' ? 'Toute la famille lit ce salon' : c.kind === 'group' ? c.member_ids.map(nameOf).sort((a, b) => a.localeCompare(b, 'fr')).join(', ') : 'Vous seuls voyez ces messages dans le logiciel';
  head.replaceChildren(h('div', { class: 'qui' }, h('h2', {}, convName(c)), h('p', { class: 'doux petit' }, other ? status(other.id) : sub)),
    ...(c.kind === 'group' ? [h('button', { class: 'bouton second', onclick: () => manageGroup(c) }, 'Gérer le groupe')] : []),
    ...(other ? [h('button', { class: 'bouton second', onclick: () => showPerson(other.id) }, 'Voir la fiche')] : []));
}
function renderChat(page) {
  const cid = S.current;
  const input = h('textarea', { rows: 1, maxLength: 4000, placeholder: 'Écrire un message', 'aria-label': 'Écrire un message', value: S.drafts.get(cid) || '' });
  const grow = () => { input.style.height = 'auto'; input.style.height = `${input.scrollHeight + 2}px`; };
  const send = h('button', { class: 'bouton', type: 'submit' }, 'Envoyer');
  const submit = () => {
    const body = input.value.trim();
    if (!body || send.disabled) return;
    run(send, async () => {
      await ask(db.from('messages').insert({ conversation_id: cid, body }));
      if (!S) return;
      if (input.value.trim() === body) { input.value = ''; S.drafts.delete(cid); grow(); }
      await sync();
    });
  };
  input.addEventListener('input', () => { S.drafts.set(cid, input.value); grow(); });
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); submit(); } });
  page.replaceChildren(h('header', { class: 'tete', id: 'head' }), h('div', { id: 'banner' }),
    h('section', { class: 'fil', id: 'thread', 'aria-label': 'Messages', onscroll: (e) => { const el = e.target; stuck = el.scrollHeight - el.scrollTop - el.clientHeight < 80; } }),
    h('form', { class: 'ecrire', onsubmit: (e) => { e.preventDefault(); submit(); } }, input, send));
  grow(); renderHead(); renderBanner(); renderThread(); stuck = true; input.focus();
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
  if (!box.end) out.push(h('button', { class: 'lien plus', onclick: (e) => run(e.target, () => loadMessages(S.current, true)) }, 'Voir les messages plus anciens'));
  let last = null;
  for (const m of box.list) {
    const newDay = !last || new Date(last.created_at).toDateString() !== new Date(m.created_at).toDateString();
    if (newDay) out.push(h('p', { class: 'jour' }, dayLabel(m.created_at)));
    const start = newDay || last.author_id !== m.author_id || new Date(m.created_at) - new Date(last.created_at) > 5 * 60000;
    out.push(h('article', { class: `msg ${start ? 'debut' : ''}` },
      start ? avatar(person(m.author_id)) : h('span'),
      h('div', {},
        start && h('div', { class: 'entete' }, h('button', { disabled: !person(m.author_id), onclick: () => showPerson(m.author_id) }, nameOf(m.author_id)), h('time', { class: 'doux petit' }, hour(m.created_at))),
        h('div', { class: `corps ${m.deleted_at ? 'efface' : ''}`, title: hour(m.created_at) }, m.deleted_at ? 'Message supprimé' : linkify(m.body))),
      m.author_id === S.me && !m.deleted_at ? h('button', {
        class: 'lien suppr', onclick: () => confirmDialog('Supprimer ce message ?', 'Il disparaîtra pour tout le monde.', 'Supprimer', async () => { await rpc('delete_message', { mid: m.id }); closeDialog(); await sync(); }),
      }, 'Supprimer') : h('span')));
    last = m;
  }
  el.replaceChildren(...out);
  el.scrollTop = older ? el.scrollHeight - fromBottom : atEnd ? el.scrollHeight : el.scrollHeight - fromBottom;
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
    h('div', { class: 'fin' }, h('button', { class: 'bouton second', onclick: closeDialog }, 'Fermer')));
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
function homePage() {
  return h('div', { class: 'famille' }, [...S.people.values()].sort(byName).map((p) =>
    h('button', { class: 'membre', onclick: () => showPerson(p.id) }, avatar(p, 'portrait'),
      h('strong', {}, fullName(p)), status(p.id))));
}
function showPerson(id) {
  const p = person(id);
  if (!p) return;
  const out = (href, label) => h('a', { href, target: '_blank', rel: 'noreferrer' }, label);
  const rows = [
    ['Pseudo', p.full_name && p.pseudo],
    ['Téléphone', p.phone && out(`tel:${p.phone.replace(/[^\d+]/g, '')}`, p.phone)],
    ['E-mail', p.contact_email && out(`mailto:${encodeURIComponent(p.contact_email).replace('%40', '@')}`, p.contact_email)],
    ['Adresse', p.address],
    ['Anniversaire', p.birthday && new Date(`${p.birthday}T12:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })],
    ...RESEAUX.map(([k, label]) => { const v = typeof p.socials[k] === 'string' ? p.socials[k] : ''; return [label, /^https?:\/\//i.test(v) ? out(v, v) : v]; }),
  ].filter(([, v]) => v);
  openDialog(fullName(p), h('div', { class: 'rang' }, avatar(p, 'grand'), status(p.id)),
    rows.length ? h('dl', {}, rows.map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, v)))) : h('p', { class: 'doux' }, id === S.me ? "Vous n'avez pas encore rempli vos coordonnées." : `${p.pseudo} n'a pas encore rempli ses coordonnées.`),
    h('div', { class: 'fin' }, h('button', { class: 'bouton second', onclick: closeDialog }, 'Fermer'),
      id === S.me ? h('button', { class: 'bouton', onclick: () => { closeDialog(); go('profile'); } }, 'Modifier')
        : h('button', { class: 'bouton', onclick: (e) => run(e.target, () => startDirect(id)) }, 'Écrire un message')));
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
  const save = h('button', { class: 'bouton', type: 'submit' }, 'Enregistrer mon profil');
  const form = h('form', { class: 'bloc', onsubmit: (e) => { e.preventDefault(); run(save, async () => {
    const f = Object.fromEntries(new FormData(form));
    const pseudo = f.pseudo.trim();
    if ([...pseudo].length < 2) throw problem('Le pseudo doit faire au moins 2 caractères.');
    const socials = Object.fromEntries(RESEAUX.map(([k]) => [k, f[`s_${k}`].trim()]).filter(([, v]) => v));
    await ask(db.from('profiles').update({
      pseudo, avatar: picture, full_name: f.full_name.trim(), phone: f.phone.trim(), contact_email: f.contact_email.trim(),
      address: f.address.trim(), birthday: f.birthday || null, socials,
    }).eq('id', S.me));
    await syncPeople(); renderSide(); toast('Profil enregistré');
  }, err); } },
  h('div', { class: 'rang' }, preview, h('button', { type: 'button', class: 'bouton second', onclick: () => file.click() }, 'Choisir une image'), file,
    h('button', { type: 'button', class: 'lien', onclick: () => { picture = null; show(); } }, "Retirer l'image")),
  h('div', { class: 'deux' }, field('Pseudo', { name: 'pseudo', value: p.pseudo, required: true, maxLength: 24 }), field('Prénom et nom', { name: 'full_name', value: p.full_name, maxLength: 80 })),
  h('div', {}, h('h3', {}, 'Mes coordonnées'), h('p', { class: 'doux petit' }, 'Toute la famille peut les voir. Laissez vide ce que vous ne voulez pas partager.')),
  h('div', { class: 'deux' },
    field('Téléphone', { name: 'phone', value: p.phone, maxLength: 40, type: 'tel' }), field('E-mail', { name: 'contact_email', value: p.contact_email, type: 'email', maxLength: 120 }),
    field('Adresse', { name: 'address', value: p.address, rows: 2, maxLength: 300 }), field('Date de naissance', { name: 'birthday', type: 'date', value: p.birthday || '' })),
  h('div', {}, h('h3', {}, 'Mes réseaux sociaux'), h('p', { class: 'doux petit' }, "Facultatif. Mettez un nom d'utilisateur ou un lien.")),
  h('div', { class: 'deux' }, RESEAUX.map(([k, label]) => field(label, { name: `s_${k}`, value: p.socials[k] || '', maxLength: 200 }))),
  err, h('div', {}, save));

  const err2 = h('p', { class: 'erreur', role: 'alert' });
  const change = h('button', { class: 'bouton second', type: 'submit' }, 'Changer le mot de passe');
  const pass = h('form', { class: 'bloc', onsubmit: (e) => { e.preventDefault(); run(change, async () => {
    const { password, again } = Object.fromEntries(new FormData(pass));
    if (password !== again) throw problem('Les deux mots de passe ne sont pas identiques.');
    await ask(db.auth.updateUser({ password })); pass.reset(); toast('Mot de passe changé');
  }, err2); } },
  h('h3', {}, 'Mot de passe'),
  h('div', { class: 'deux' }, field('Nouveau mot de passe', { name: 'password', type: 'password', required: true, minLength: 8, maxLength: 72 }), field('Une deuxième fois', { name: 'again', type: 'password', required: true })),
  err2, h('div', {}, change));
  return h('div', { class: 'contenu' }, form, pass,
    h('div', { class: 'bloc' }, h('div', {}, h('button', { class: 'bouton second', onclick: () => db.auth.signOut({ scope: 'local' }) }, 'Me déconnecter')),
      !S.admin && h('div', {}, h('button', { class: 'lien danger', onclick: () => confirmDialog('Supprimer votre compte ?', 'Votre compte et votre fiche seront effacés définitivement. Vos messages resteront, sous le nom «\u00a0Ancien membre\u00a0».', 'Supprimer mon compte', async () => { await server({ action: 'delete_me' }); await db.auth.signOut({ scope: 'local' }); }) }, 'Supprimer mon compte'))));
}

/* ---------- Aide ---------- */
function helpPage() {
  const part = (title, ...items) => h('section', { class: 'bloc' }, h('h3', {}, title), h('ul', {}, items.map((t) => h('li', {}, t))));
  return h('div', { class: 'contenu aide' },
    part('Parler avec la famille',
      'Sur l’accueil, cliquez sur une personne pour voir sa fiche et lui écrire.',
      'Le bouton «\u00a0Messages\u00a0», en haut, ouvre le salon général et vos conversations.',
      'Pour parler à plusieurs, cliquez sur «\u00a0Créer\u00a0» à côté de «\u00a0Groupes\u00a0». Seuls les participants voient le groupe.',
      "La touche Entrée envoie le message. Maj + Entrée passe à la ligne.",
      "Pour retirer un de vos messages, passez la souris dessus puis cliquez sur «\u00a0Supprimer\u00a0»."),
    part('Les statuts',
      'Vert, «\u00a0En ligne\u00a0» : la personne a le logiciel ouvert.',
      'Rouge, «\u00a0Ne pas déranger\u00a0» : elle est occupée et ne reçoit pas de notifications.',
      'Gris, «\u00a0Hors ligne\u00a0» : son logiciel est fermé, ou elle est en mode «\u00a0Invisible\u00a0».',
      'Pour changer le vôtre, cliquez dessus en haut à droite.'),
    part('Ma fiche',
      "Cliquez sur «\u00a0Mon profil\u00a0», en haut à droite, pour changer votre photo, votre nom et vos coordonnées. Personne d'autre ne peut les modifier.",
      'Les réseaux sociaux sont facultatifs. Un champ vide ne s’affiche pas.'),
    part('Qui peut voir quoi',
      'Toute la famille voit les fiches et le salon général.',
      "Dans le logiciel, seuls les participants voient une conversation privée ou un groupe.",
      "Les messages sont gardés sur un serveur en ligne et ne sont pas chiffrés de bout en bout. La personne qui gère ce serveur pourrait techniquement y accéder : n'envoyez pas de mots de passe ni de codes bancaires.",
      "La personne qui vous a envoyé le logiciel peut retirer un compte ou lui donner un mot de passe provisoire."),
    part('En cas de souci',
      'Mot de passe oublié : demandez un mot de passe provisoire à la personne qui vous a envoyé le logiciel, puis changez-le dans «\u00a0Mon profil\u00a0».',
      "«\u00a0Connexion perdue\u00a0» : vérifiez votre connexion Internet. Le logiciel se reconnecte tout seul.",
      'Les notifications arrivent tant que le logiciel est ouvert, même réduit.'),
    h('p', { class: 'doux petit' }, `Version ${config.version}`));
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
  const reset = (p) => confirmDialog(`Donner un mot de passe provisoire à ${p.pseudo} ?`, 'Son mot de passe actuel ne marchera plus.', 'Créer le mot de passe', async () => {
    const { password } = await server({ action: 'reset_password', member: p.id });
    openDialog('Mot de passe provisoire', h('p', {}, `Transmettez-le à ${p.pseudo} par téléphone ou SMS. Il ne sera plus affiché ensuite.`), h('div', { class: 'code' }, password),
      h('p', { class: 'doux petit' }, 'À changer après la connexion, dans «\u00a0Mon profil\u00a0».'), h('div', { class: 'fin' }, h('button', { class: 'bouton', onclick: closeDialog }, "C'est noté")));
  });
  const remove = (p) => confirmDialog(`Retirer ${p.pseudo} ?`, "Son compte et sa fiche seront effacés définitivement. Ses messages resteront, sous le nom «\u00a0Ancien membre\u00a0». Pensez à changer le code familial si cette personne le connaît.", 'Retirer du logiciel', async () => {
    await server({ action: 'remove_member', member: p.id }); closeDialog(); await sync();
  });
  return h('div', { class: 'contenu' },
    h('section', { class: 'bloc' }, h('p', { class: 'doux' }, 'Les autres membres ne voient pas cette page et ne savent pas qui la gère.'), h('h3', {}, 'Code familial'),
      h('p', {}, 'Il faut ce code pour créer un compte. Donnez-le seulement aux membres de la famille.'), code, err,
      h('div', { class: 'rang' }, h('button', { class: 'bouton', onclick: () => navigator.clipboard.writeText(code.textContent).then(() => toast('Code copié'), () => toast('Sélectionnez le code pour le copier')) }, 'Copier le code'), h('button', { class: 'bouton second', onclick: newCode }, 'Changer le code'))),
    h('section', { class: 'bloc' }, h('h3', {}, `Membres inscrits (${S.people.size})`),
      h('div', {}, [...S.people.values()].sort(byName).map((p) => h('div', { class: 'gestion' }, avatar(p, 'mini'), h('span', { class: 'nom' }, p.pseudo + (p.id === S.me ? ' (vous)' : '')),
        ...(p.id === S.me ? [] : [h('button', { class: 'lien', onclick: () => reset(p) }, 'Mot de passe provisoire'), h('button', { class: 'lien danger', onclick: () => remove(p) }, 'Retirer')]))))),
    h('section', { class: 'bloc aide' }, h('h3', {}, 'Mode d’emploi'), h('ol', {},
      ["Inviter quelqu'un : envoyez-lui le lien de téléchargement et le code familial. La personne choisit elle-même son pseudo et son mot de passe.",
        "Mot de passe oublié : cliquez sur «\u00a0Mot de passe provisoire\u00a0» à côté de son pseudo et transmettez-lui le résultat.",
        "Retirer quelqu'un : cliquez sur «\u00a0Retirer\u00a0», puis changez le code familial.",
        "Si le code circule en dehors de la famille : cliquez sur «\u00a0Changer le code\u00a0».",
        "Vous ne pouvez pas modifier la fiche des autres. Vous ne lisez pas non plus leurs conversations privées ici."].map((t) => h('li', {}, t)))));
}

/* ---------- Démarrage ---------- */
db.auth.onAuthStateChange((event) => { if (event === 'SIGNED_OUT' && S) setTimeout(leave, 0); });
async function start() {
  const { data } = await db.auth.getSession();
  if (!data.session) return showWelcome();
  try { await enter(data.session, false); } catch (e) {
    if (e.ready) { showWelcome(); return toast(e.message); }
    $app.replaceChildren(h('div', { class: 'vide' }, h('h2', {}, 'Le serveur ne répond pas'), h('p', {}, 'Vérifiez votre connexion Internet.'), h('div', {}, h('button', { class: 'bouton', onclick: start }, 'Réessayer'))));
  }
}
start();
