'use strict';
/* Le grand salon, une maison de plage à demi-niveaux : la pièce, chacun à sa place, les bulles et le menu « Place ». On choisit sa
   place dans le menu, ou en faisant glisser son personnage à la souris. Chargé avant app.js : ici, seulement des déclarations.
   La pièce et les places sont fabriquées par build/salon/genere.py. */

// Ordre dans lequel on installe ceux qui n'ont pas choisi : les onze premières se partagent les arrivants.
const ORDRE_PLACES = [0, 1, 7, 8, 10, 11, 18, 2, 12, 20, 15, 3, 14, 13, 21, 22, 23, 19, 6, 5, 4, 9, 16, 17];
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
    const niveaux = lire(plans), profondeur = new Uint8Array(W * H);
    for (let i = 0; i < W * H; i++) profondeur[i] = niveaux[i * 4];
    decor = { pixels, profondeur, W, H };
    return decor;
  }).catch((e) => { decorPromis = null; throw e; });
  return decorPromis;
}

// Un point de la pièce (u, v sur le sol, z en hauteur) sur l'image.
const projeter = (u, v, z) => [SALON.ox + u - v, SALON.oy + (u + v) / 2 - z];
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
        const i = (Y * W + X) * 4;
        out[i] = d.data[k];
        out[i + 1] = d.data[k + 1];
        out[i + 2] = d.data[k + 2];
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
  // Le robot tient sa place : qui la voulait est installé ailleurs.
  const prises = new Map([[robot().place, ROBOT]]), sans = [];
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
  // Un clic à côté des personnages referme l'historique.
  return h('div', { class: 'salon-piece', id: 'piece', onclick: (e) => { if (S.tiroir && !e.target.closest('button, p')) basculerHistorique(false); } },
    h('div', { class: 'piece' }, h('canvas', { class: 'piece-image', 'aria-hidden': 'true' }), h('div', { class: 'piece-calque' })));
}
// Le menu « Place » s'ouvre à la place des messages : la pièce et ses numéros restent entiers.
const menuPlaces = () => h('div', { class: 'places-menu', hidden: true });
const placesMenu = () => document.querySelector('.places-menu');
const pourcent = (x, y) => ({ left: `${(100 * x) / decor.W}%`, top: `${(100 * y) / decor.H}%` });
function poser(el, styles) { Object.assign(el.style, styles); return el; }
// Pendant qu'on tient son personnage, rien n'est repeint sous la souris (sauf au moment de le prendre : « forcer »).
function peindrePiece(forcer) {
  const racine = S && document.getElementById('piece');
  if (!racine || (S.glisse && forcer !== true)) return;
  if (!decor) { chargerDecor().then(() => peindrePiece()).catch(() => {}); return; }
  const prises = repartition(presents());
  const maintenant = Date.now();
  for (const [id, b] of S.bulles) if (b.fin <= maintenant) S.bulles.delete(id);
  const r = robot();
  const occupants = [...prises].filter(([, id]) => !(S.glisse && id === S.me))
    .map(([place, id]) => ({ id, place, look: id === ROBOT ? r.look : lookDe(person(id)), salut: Boolean(S.bulles.get(id)?.salut) }));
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
    const estRobot = b.id === ROBOT, p = estRobot ? null : person(b.id), moi = b.id === S.me, x = (b.x0 + b.x1) / 2;
    const titre = estRobot ? (S.admin ? `${r.nom} (régler le robot)` : r.nom) : moi ? 'Vous (cliquez pour changer de place, ou faites glisser)' : fullName(p);
    const zone = h('button', { type: 'button', class: `piece-zone ${moi ? 'moi' : ''}`, 'data-zone': b.id, title: titre, 'aria-label': titre,
      onclick: () => (estRobot ? (S.admin ? robotDialog() : basculerHistorique(true)) : moi ? basculerPlaces(true) : showPerson(b.id)),
      onpointerdown: moi ? commencerGlisser : null });
    marques.push(poser(zone, { ...pourcent(b.x0, b.y0), width: `${(100 * (b.x1 - b.x0)) / W}%`, height: `${(100 * (b.y1 - b.y0)) / H}%` }));
    const bulle = S.bulles.get(b.id);
    const qui = estRobot ? r.nom : moi ? 'Vous' : p.pseudo;
    const texte = bulle
      ? h('p', { class: `piece-bulle ${estRobot ? 'robot' : ''}`, title: 'Voir l’historique', onclick: () => basculerHistorique(true) }, h('strong', {}, `${qui} : `), bulle.texte)
      : estRobot ? h('p', { class: 'piece-nom robot' }, h('span', { class: 'logo', 'aria-hidden': 'true' }), qui)
        : h('p', { class: `piece-nom ${statusOf(b.id)}` }, h('i', { 'aria-hidden': 'true' }), qui);
    marques.push(poser(texte, pourcent(x, b.y0 - 2)));
  }
  calque.replaceChildren(...marques);
  // Une bulle près d'un bord ne doit pas sortir de l'écran (l'image déborde sur les côtés).
  const cadre = racine.getBoundingClientRect();
  for (const el of calque.querySelectorAll('p')) {
    const r = el.getBoundingClientRect();
    const depasse = r.left < cadre.left ? cadre.left - r.left : r.right > cadre.right ? cadre.right - r.right : 0;
    if (depasse) el.style.marginLeft = `${depasse}px`;
  }
  // Les bulles ne se recouvrent pas entre elles, les prénoms non plus : celui qui en gênerait un autre passe au-dessus.
  // Les bulles restent sous les boutons du haut ; les plus basses gardent leur place.
  ecarter([...calque.querySelectorAll('.piece-bulle')].reverse(), cadre.top + 66, 8, 7);
  ecarter(calque.querySelectorAll('.piece-nom'), cadre.top, 0, 1);
  if (S.glisse) peindreDepose(prises);
  else if (placesMenu() && !placesMenu().hidden) peindrePlaces(prises);
}
// marge : le décalage vers le haut déjà prévu par le style ; ecart : l'espace à laisser entre deux étiquettes.
function ecarter(etiquettes, haut, marge, ecart) {
  const poses = [];
  for (const el of etiquettes) {
    const r = el.getBoundingClientRect();
    let monte = 0;
    for (let essai = 0; essai < 6; essai++) {
      const gene = poses.find((o) => r.left < o.right && r.right > o.left && r.top - monte < o.bottom && r.bottom - monte > o.top);
      if (!gene || r.top - (r.bottom - gene.top + ecart) < haut) break;
      monte = r.bottom - gene.top + ecart;
    }
    if (monte) el.style.marginTop = `${-marge - monte}px`;
    poses.push({ left: r.left, right: r.right, top: r.top - monte, bottom: r.bottom - monte });
  }
}
/* Les bulles : ce que chacun vient d'écrire, quelques secondes au-dessus de sa tête. */
function direDansLaPiece(messages) {
  if (!S) return;
  let nouveau = false;
  for (const m of messages) {
    if (m.deleted_at || (!m.robot && !m.author_id)) continue;
    const brut = m.poll_id && !m.robot ? '📊 Nouveau sondage' : m.image_w ? '📷 Une photo' : m.audio_ms ? '🎤 Un message vocal' : sansMention(m.body);
    // Le robot a le droit d'en dire plus long, et plus longtemps.
    const max = m.robot ? 140 : 70, duree = m.robot ? DUREE_ROBOT : DUREE_BULLE;
    const texte = [...brut].length > max ? `${[...brut].slice(0, max - 2).join('')}…` : brut;
    S.bulles.set(m.robot ? ROBOT : m.author_id, { texte, fin: Date.now() + duree, salut: /👋|\b(coucou|salut|bonjour|bonsoir)\b/i.test(brut) });
    setTimeout(() => peindrePiece(), duree + 50);
    nouveau = true;
  }
  if (nouveau) peindrePiece();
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
  if (voulu && S.tiroir) basculerHistorique(false);
  menu.hidden = !voulu;
  racine.classList.toggle('choisit', voulu);
  // La pièce se resserre pour que le menu ne la cache pas.
  racine.parentElement.classList.toggle('avec-places', voulu);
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
    const nom = qui === ROBOT ? robot().nom : qui && nameOf(qui);
    const [x, y] = repere(i);
    calque.append(poser(h('button', { type: 'button', class: `piece-repere ${moi ? 'mienne' : ''} ${occupee ? 'prise' : ''}`, 'data-repere': i, disabled: occupee, title: occupee ? `${p.nom} : ${nom}` : p.nom, 'aria-hidden': 'true', tabIndex: -1, onclick: () => choisirPlace(i) }, String(i + 1)), pourcent(x, y)));
    return h('li', {}, h('button', { type: 'button', class: `place-choix ${moi ? 'mienne' : ''}`, 'data-place': i, disabled: occupee, onclick: () => choisirPlace(i),
      onmouseenter: () => montrer(i, true), onmouseleave: () => montrer(i, false), onfocus: () => montrer(i, true), onblur: () => montrer(i, false) },
      h('span', { class: 'numero' }, String(i + 1)), h('span', { class: 'ou' }, p.nom), qui && h('span', { class: 'qui' }, moi ? 'Vous' : nom)));
  });
  const liste = h('ol', {}, lignes);
  menu.replaceChildren(h('div', { class: 'places-tete' }, h('h3', {}, 'Choisir ma place'), h('button', { type: 'button', class: 'lien', onclick: () => basculerPlaces(false) }, 'Fermer')), liste);
  liste.scrollTop = defile;
}

/* ---------- Faire glisser son personnage ---------- */
// On garde le bouton enfoncé sur son personnage, on l'amène sur une place libre, on lâche.
function commencerGlisser(depart) {
  if (depart.button !== 0 || !decor) return;
  depart.preventDefault();
  const suivre = (e) => {
    if (!S?.glisse) {
      if (Math.hypot(e.clientX - depart.clientX, e.clientY - depart.clientY) < 8) return; // un simple clic
      prendrePersonnage();
    }
    deplacerPersonnage(e);
  };
  const finir = (e) => {
    window.removeEventListener('pointermove', suivre);
    for (const type of ['pointerup', 'pointercancel', 'blur']) window.removeEventListener(type, finir);
    window.removeEventListener('keydown', echap, true);
    if (S?.glisse) lacherPersonnage(e.type === 'pointerup');
  };
  const echap = (e) => { if (e.key === 'Escape') { e.preventDefault(); finir(e); } };
  window.addEventListener('pointermove', suivre);
  for (const type of ['pointerup', 'pointercancel', 'blur']) window.addEventListener(type, finir);
  window.addEventListener('keydown', echap, true);
}
function prendrePersonnage() {
  const racine = document.getElementById('piece');
  basculerPlaces(false);
  const d = dessin(lookDe(person(S.me)), 'debout', false, true);
  const fantome = h('canvas', { class: 'piece-fantome', width: d.w, height: d.h, 'aria-hidden': 'true' });
  fantome.getContext('2d').drawImage(toileDe(d), 0, 0);
  const consigne = h('p', { class: 'piece-consigne', role: 'status' }, 'Gardez le bouton enfoncé, puis lâchez sur une place libre');
  S.glisse = { d, fantome, consigne, cible: null };
  racine.classList.add('glisse');
  racine.append(fantome, consigne);
  peindrePiece(true);
}
// Les places libres, en vert, et la marque de celle que je quitte.
function peindreDepose(prises) {
  const calque = document.querySelector('.piece-calque');
  const mienne = [...prises].find(([, id]) => id === S.me)?.[0];
  SALON.places.forEach((p, i) => {
    if (prises.has(i)) return;
    calque.append(poser(h('span', { class: 'piece-repere depose', 'data-depose': i, title: p.nom }, String(i + 1)), pourcent(...repere(i))));
  });
  if (mienne !== undefined) {
    const p = SALON.places[mienne];
    calque.append(poser(h('span', { class: 'piece-depart', 'aria-hidden': 'true' }), pourcent(...projeter(p.u, p.v, p.z))));
  }
}
function deplacerPersonnage(e) {
  const racine = document.getElementById('piece');
  if (!racine) return;
  const { d, fantome } = S.glisse;
  const k = racine.querySelector('.piece').getBoundingClientRect().width / decor.W;
  const cadre = racine.getBoundingClientRect();
  Object.assign(fantome.style, { width: `${d.w * k}px`, height: `${d.h * k}px`, left: `${e.clientX - cadre.left - d.ax * k}px`, top: `${e.clientY - cadre.top - (d.ay + 10) * k}px` });
  // La place libre la plus proche de la souris, si elle est assez près.
  let cible = null, mieux = Math.max(44, 45 * k);
  for (const el of racine.querySelectorAll('.piece-repere.depose')) {
    const r = el.getBoundingClientRect();
    const loin = Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2));
    if (loin < mieux) { mieux = loin; cible = el; }
  }
  for (const el of racine.querySelectorAll('.piece-repere.depose')) el.classList.toggle('vise', el === cible);
  S.glisse.cible = cible ? Number(cible.dataset.depose) : null;
}
function lacherPersonnage(valide) {
  const { fantome, consigne, cible } = S.glisse;
  S.glisse = null;
  fantome.remove(); consigne.remove();
  document.getElementById('piece')?.classList.remove('glisse');
  if (valide && cible !== null) choisirPlace(cible);
  else peindrePiece();
}
