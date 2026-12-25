'use strict';
/* Le grand salon à étage : la pièce, chacun à sa place, les bulles et le menu « Place ». Personne ne se
   déplace à la souris : on choisit sa place dans le menu. Chargé avant app.js : ici, seulement des déclarations.
   La pièce et les places sont fabriquées par build/salon/genere.py. */

const FOND_PIECE = [22, 24, 34];
// Ordre dans lequel on installe ceux qui n'ont pas choisi : d'abord le rez-de-chaussée, les meilleures places.
const ORDRE_PLACES = [0, 3, 6, 4, 2, 7, 1, 5, 10, 8, 11, 9, 13, 12, 16, 15, 14, 17, 18, 19, 20, 21, 22];
const DUREE_BULLE = 9000;

let decor = null; // { pixels, plans } une fois les images chargées
let decorPromis = null;
const image = (src) => new Promise((done, fail) => { const i = new Image(); i.onload = () => done(i); i.onerror = () => fail(new Error(src)); i.src = src; });
function lire(img) {
  const c = document.createElement('canvas');
  c.width = img.naturalWidth; c.height = img.naturalHeight;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0);
  return ctx.getImageData(0, 0, c.width, c.height).data;
}
function chargerDecor() {
  decorPromis ||= Promise.all([image('salon/salon.png'), image('salon/plans.png')]).then(([piece, plans]) => {
    const pixels = lire(piece), W = piece.naturalWidth, H = piece.naturalHeight;
    // Le vide autour de la pièce devient transparent : il prend la couleur de fond choisie par la famille.
    const pareil = (i) => pixels[i * 4] === FOND_PIECE[0] && pixels[i * 4 + 1] === FOND_PIECE[1] && pixels[i * 4 + 2] === FOND_PIECE[2] && pixels[i * 4 + 3] === 255;
    const pile = [];
    for (let x = 0; x < W; x++) pile.push(x, (H - 1) * W + x);
    for (let y = 0; y < H; y++) pile.push(y * W, y * W + W - 1);
    while (pile.length) {
      const i = pile.pop();
      if (i < 0 || i >= W * H || !pareil(i)) continue;
      pixels[i * 4 + 3] = 0;
      if (i % W) pile.push(i - 1);
      if (i % W < W - 1) pile.push(i + 1);
      pile.push(i - W, i + W);
    }
    const niveaux = lire(plans), profondeur = new Uint8Array(W * H);
    for (let i = 0; i < W * H; i++) profondeur[i] = niveaux[i * 4];
    decor = { pixels, profondeur, W, H };
    return decor;
  }).catch((e) => { decorPromis = null; throw e; });
  return decorPromis;
}

// Un point de la pièce (u, v sur le sol, z en hauteur) sur l'image.
const projeter = (u, v, z) => [SALON.ox + u - v, SALON.oy + (u + v) / 2 - z];
// La lueur du feu, la même que dans le dessin de la pièce (grand.py).
function lueur(x, y) {
  const dx = x + 0.5 - SALON.ox, s = 2 * (y + 0.5 - SALON.oy), u = (s + dx) / 2, v = (s - dx) / 2;
  if (!(v >= 33 && v < 440 && u >= 0 && u < 480)) return 0;
  const d = Math.hypot((u - 376) * 0.85, v - 40);
  return d < 46 ? 0.2 : d < 80 || (d < 94 && (x + y) % 2) ? 0.11 : 0;
}
// Ajoute les personnages à la pièce. occupants : [{ id, place, look, salut }]. Rend l'image et les rectangles.
function composer(occupants) {
  const { pixels, profondeur, W, H } = decor;
  const out = new Uint8ClampedArray(pixels);
  const boites = [];
  for (const o of [...occupants].sort((a, b) => SALON.places[a.place].ordre - SALON.places[b.place].ordre)) {
    const p = SALON.places[o.place];
    if (p.ombre) {
      const z = p.z + 1.6, [cx, cy] = projeter(p.u + 2, p.v + 2, z);
      for (let y = Math.max(0, Math.floor(cy) - 14); y < Math.min(H, cy + 14); y++) {
        for (let x = Math.max(0, Math.floor(cx) - 24); x < Math.min(W, cx + 24); x++) {
          const i = y * W + x;
          if (profondeur[i] > p.ordre) continue;
          const dx = x + 0.5 - SALON.ox, s = 2 * (y + 0.5 - SALON.oy + z), u = (s + dx) / 2, v = (s - dx) / 2;
          if (Math.hypot(u - p.u - 2, v - p.v - 2) >= 12) continue;
          out[i * 4] *= 0.76; out[i * 4 + 1] *= 0.72; out[i * 4 + 2] *= 0.82;
        }
      }
    }
    const d = dessin(o.look, p.pose, p.miroir, o.salut);
    const [sx, sy] = projeter(p.u, p.v, p.z + (p.pose === 'assis' ? 3 : 0));
    const x0 = Math.trunc(sx - d.ax), y0 = Math.trunc(sy - d.ay);
    let gauche = d.w, droite = 0, haut = d.h, bas = 0;
    for (let y = 0; y < d.h; y++) {
      for (let x = 0; x < d.w; x++) {
        const k = (y * d.w + x) * 4;
        if (!d.data[k + 3]) continue;
        if (x < gauche) gauche = x; if (x > droite) droite = x; if (y < haut) haut = y; if (y > bas) bas = y;
        const X = x0 + x, Y = y0 + y;
        if (X < 0 || X >= W || Y < 0 || Y >= H || profondeur[Y * W + X] > p.ordre) continue;
        const i = (Y * W + X) * 4, f = lueur(X, Y);
        out[i] = d.data[k] + 255 * f * 0.75;
        out[i + 1] = d.data[k + 1] + 130 * f * 0.75;
        out[i + 2] = d.data[k + 2] * (1 - f * 0.2);
        out[i + 3] = 255;
      }
    }
    boites.push({ id: o.id, place: o.place, x0: x0 + gauche, y0: y0 + haut, x1: x0 + droite + 1, y1: y0 + bas + 1 });
  }
  return { data: out, boites, W, H };
}
// Le point à montrer pour une place (menu « Place ») : au milieu du personnage qui y serait.
function repere(i) {
  const p = SALON.places[i], [x, y] = projeter(p.u, p.v, p.z);
  return [x, y - (p.pose === 'assis' ? 26 : 34)];
}

/* ---------- Qui est où ---------- */
const clePlace = () => `place:${S.me}`;
// Ma place gardée sur cet ordinateur. « depuis » : depuis quand je la demande (les premiers arrivés la gardent).
function lirePlace() {
  const n = Number(localStorage.getItem(clePlace()));
  return localStorage.getItem(clePlace()) !== null && Number.isInteger(n) && n >= 0 && n < SALON.places.length ? { place: n, since: Date.now() } : null;
}
const empreinte = (id) => [...id].reduce((h_, c) => (Math.imul(h_, 31) + c.charCodeAt(0)) >>> 0, 7);
// Les personnes connectées (moi compris).
function presents() {
  return [...S.people.keys()].filter((id) => id === S.me || (S.presenceReady && statusOf(id) !== 'offline'));
}
// place → personne. Deux demandes pour la même place : la plus ancienne gagne, l'autre est installé ailleurs.
function repartition(ids) {
  const demandes = ids.map((id) => ({ id, ...(id === S.me ? S.maPlace : S.places.get(id)) }))
    .sort((a, b) => (a.since ?? Infinity) - (b.since ?? Infinity) || a.id.localeCompare(b.id));
  const prises = new Map(), sans = [];
  for (const d of demandes) {
    if (Number.isInteger(d.place) && d.place >= 0 && d.place < SALON.places.length && !prises.has(d.place)) prises.set(d.place, d.id);
    else sans.push(d.id);
  }
  for (const id of sans) {
    const depart = empreinte(id) % 11;
    const libre = [...ORDRE_PLACES.slice(depart, 11), ...ORDRE_PLACES.slice(0, depart), ...ORDRE_PLACES.slice(11)].find((i) => !prises.has(i));
    if (libre === undefined) break;
    prises.set(libre, id);
  }
  return prises;
}
// L'avatar d'un membre ; sans avatar (ancienne version), un personnage tiré de son compte, toujours le même.
const lookDe = (p) => p.look || Avatar.hasard(empreinte(p.id));

/* ---------- L'écran ---------- */
// La pièce : une toile, et par-dessus les bulles, les noms et les zones à cliquer.
function pieceSalon() {
  return h('div', { class: 'salon-piece', id: 'piece' },
    h('div', { class: 'piece' }, h('canvas', { class: 'piece-image', 'aria-hidden': 'true' }), h('div', { class: 'piece-calque' })));
}
// Le menu « Place » s'ouvre à la place des messages : la pièce et ses numéros restent entiers.
const menuPlaces = () => h('div', { class: 'places-menu', hidden: true });
const placesMenu = () => document.querySelector('.places-menu');
const pourcent = (x, y) => ({ left: `${(100 * x) / decor.W}%`, top: `${(100 * y) / decor.H}%` });
function poser(el, styles) { Object.assign(el.style, styles); return el; }
function peindrePiece() {
  const racine = S && document.getElementById('piece');
  if (!racine) return;
  if (!decor) { chargerDecor().then(peindrePiece).catch(() => {}); return; }
  const prises = repartition(presents());
  const maintenant = Date.now();
  for (const [id, b] of S.bulles) if (b.fin <= maintenant) S.bulles.delete(id);
  const occupants = [...prises].map(([place, id]) => ({ id, place, look: lookDe(person(id)), salut: Boolean(S.bulles.get(id)?.salut) }));
  const { data, boites, W, H } = composer(occupants);
  const source = document.createElement('canvas');
  source.width = W; source.height = H;
  source.getContext('2d').putImageData(new ImageData(data, W, H), 0, 0);
  const toile = racine.querySelector('.piece-image');
  toile.width = W * 2; toile.height = H * 2;
  const ctx = toile.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(source, 0, 0, W * 2, H * 2);
  const calque = racine.querySelector('.piece-calque');
  const marques = [];
  // Les plus bas d'abord : les bulles des personnes devant passent au-dessus.
  for (const b of boites.sort((a, c) => a.y1 - c.y1)) {
    const p = person(b.id), moi = b.id === S.me, x = (b.x0 + b.x1) / 2;
    const zone = h('button', { type: 'button', class: 'piece-zone', 'data-zone': b.id, title: moi ? 'Vous (changer de place)' : fullName(p), 'aria-label': moi ? 'Vous : changer de place' : fullName(p),
      onclick: () => (moi ? basculerPlaces(true) : showPerson(b.id)) });
    marques.push(poser(zone, { ...pourcent(b.x0, b.y0), width: `${(100 * (b.x1 - b.x0)) / W}%`, height: `${(100 * (b.y1 - b.y0)) / H}%` }));
    const bulle = S.bulles.get(b.id);
    const texte = bulle
      ? h('p', { class: 'piece-bulle' }, h('strong', {}, `${moi ? 'Vous' : p.pseudo} : `), bulle.texte)
      : h('p', { class: `piece-nom ${statusOf(b.id)}` }, h('i', { 'aria-hidden': 'true' }), moi ? 'Vous' : p.pseudo);
    marques.push(poser(texte, pourcent(x, b.y0 - 2)));
  }
  calque.replaceChildren(...marques);
  // Une bulle près d'un bord ne doit pas sortir de la pièce.
  const cadre = calque.getBoundingClientRect();
  for (const el of calque.querySelectorAll('p')) {
    const r = el.getBoundingClientRect();
    const depasse = r.left < cadre.left ? cadre.left - r.left : r.right > cadre.right ? cadre.right - r.right : 0;
    if (depasse) el.style.marginLeft = `${depasse}px`;
  }
  if (placesMenu() && !placesMenu().hidden) peindrePlaces(prises);
}
/* Les bulles : ce que chacun vient d'écrire, quelques secondes au-dessus de sa tête. */
function direDansLaPiece(messages) {
  if (!S) return;
  let nouveau = false;
  for (const m of messages) {
    if (m.robot || m.deleted_at || !m.author_id) continue;
    const brut = m.poll_id ? '📊 Nouveau sondage' : m.image_w ? '📷 Une photo' : m.audio_ms ? '🎤 Un message vocal' : sansMention(m.body);
    const texte = [...brut].length > 70 ? `${[...brut].slice(0, 68).join('')}…` : brut;
    S.bulles.set(m.author_id, { texte, fin: Date.now() + DUREE_BULLE, salut: /👋|\b(coucou|salut|bonjour|bonsoir)\b/i.test(brut) });
    nouveau = true;
  }
  if (!nouveau) return;
  peindrePiece();
  setTimeout(peindrePiece, DUREE_BULLE + 50);
}

/* ---------- Le menu « Place » ---------- */
function choisirPlace(i) {
  S.maPlace = { place: i, since: Date.now() };
  localStorage.setItem(clePlace(), String(i));
  basculerPlaces(false);
  peindrePiece();
  announce();
}
function basculerPlaces(ouvert) {
  const racine = document.getElementById('piece');
  const menu = placesMenu();
  if (!menu || !decor) return;
  const voulu = ouvert ?? menu.hidden;
  menu.hidden = !voulu;
  racine.classList.toggle('choisit', voulu);
  document.querySelector('.bouton-place')?.setAttribute('aria-expanded', String(voulu));
  if (voulu) peindrePlaces(repartition(presents()));
  else racine.querySelectorAll('.piece-repere').forEach((el) => el.remove());
}
function peindrePlaces(prises) {
  const racine = document.getElementById('piece');
  const menu = placesMenu(), calque = racine.querySelector('.piece-calque');
  const defile = menu.querySelector('ol')?.scrollTop || 0;
  calque.querySelectorAll('.piece-repere').forEach((el) => el.remove());
  const montrer = (i, oui) => calque.querySelector(`.piece-repere[data-repere="${i}"]`)?.classList.toggle('vise', oui);
  const lignes = SALON.places.map((p, i) => {
    const qui = prises.get(i), moi = qui === S.me, occupee = qui && !moi;
    const [x, y] = repere(i);
    calque.append(poser(h('button', { type: 'button', class: `piece-repere ${moi ? 'mienne' : ''} ${occupee ? 'prise' : ''}`, 'data-repere': i, disabled: occupee, title: occupee ? `${p.nom} : ${nameOf(qui)}` : p.nom, 'aria-hidden': 'true', tabIndex: -1, onclick: () => choisirPlace(i) }, String(i + 1)), pourcent(x, y)));
    return h('li', {}, h('button', { type: 'button', class: `place-choix ${moi ? 'mienne' : ''}`, 'data-place': i, disabled: occupee, onclick: () => choisirPlace(i),
      onmouseenter: () => montrer(i, true), onmouseleave: () => montrer(i, false), onfocus: () => montrer(i, true), onblur: () => montrer(i, false) },
      h('span', { class: 'numero' }, String(i + 1)), h('span', { class: 'ou' }, p.nom), qui && h('span', { class: 'qui' }, moi ? 'Vous' : nameOf(qui))));
  });
  const liste = h('ol', {}, lignes);
  menu.replaceChildren(h('div', { class: 'places-tete' }, h('h3', {}, 'Choisir ma place'), h('button', { type: 'button', class: 'lien', onclick: () => basculerPlaces(false) }, 'Fermer')), liste);
  liste.scrollTop = defile;
}
