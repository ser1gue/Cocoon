'use strict';
/* Le grand salon : un chalet en deux salles, l'accueil et la plage, avec une seule discussion pour les deux. Chacun est dans une salle,
   à une place : on la choisit dans le menu « Place » ou en faisant glisser son personnage, et on change de salle par la flèche.
   Chargé avant app.js : ici, seulement des déclarations. Les salles (window.SALLES) sont fabriquées par build/salon/chalet/genere.py. */

const DUREE_BULLE = 9000;
const ARRIVEE = 'accueil';           // la salle où l'on entre, et celle du robot
const AGRANDI = 2;                   // la toile est plus grande que l'image, pour que ses pixels restent nets
const salleValide = (s) => Object.hasOwn(SALLES, s);

const decorsPromis = new Map(), decors = new Map(); // salle → { piece, profondeur, W, H } une fois les images chargées (W, H : en pixels de l'image)
const image = (src) => new Promise((done, fail) => { const i = new Image(); i.onload = () => done(i); i.onerror = () => fail(new Error(src)); i.src = src; });
function lire(img) {
  const c = document.createElement('canvas');
  c.width = img.naturalWidth; c.height = img.naturalHeight;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0);
  return ctx.getImageData(0, 0, c.width, c.height).data;
}
function chargerDecor(salle) {
  if (!decorsPromis.has(salle)) {
    decorsPromis.set(salle, Promise.all([image(`salon/${salle}.png`), image(`salon/${salle}-plans.png`)]).then(([piece, plans]) => {
      const W = piece.naturalWidth, H = piece.naturalHeight;
      // La profondeur de chaque pixel du décor : rouge = poids fort, vert = poids faible. Plus elle est petite, plus c'est devant.
      const niveaux = lire(plans), profondeur = new Uint16Array(W * H);
      for (let i = 0; i < W * H; i++) profondeur[i] = niveaux[i * 4] * 256 + niveaux[i * 4 + 1];
      decors.set(salle, { piece, profondeur, W, H });
    }).catch((e) => { decorsPromis.delete(salle); throw e; }));
  }
  return decorsPromis.get(salle);
}

// Un point d'une salle (u, v sur le sol, z en hauteur), en unités de la salle. Un pixel de l'image couvre « pas » unités.
const projeter = (s, u, v, z) => [s.ox + u - v, s.oy + (u + v) / 2 - z];

// L'ombre ronde sous les pieds de ceux qui sont debout, seulement sur le sol à leur hauteur.
function ombrer(ctx, decor, s, p) {
  const [cx, cy] = projeter(s, p.u + 2, p.v + 2, p.z), R = 14;
  for (let y = Math.max(0, Math.floor((cy - R) / s.pas)); y < Math.min(decor.H, (cy + R) / s.pas); y++) {
    for (let x = Math.max(0, Math.floor((cx - 2 * R) / s.pas)); x < Math.min(decor.W, (cx + 2 * R) / s.pas); x++) {
      const dx = (x + 0.5) * s.pas - s.ox, somme = 2 * ((y + 0.5) * s.pas - s.oy + p.z);
      if (Math.hypot((somme + dx) / 2 - p.u - 2, (somme - dx) / 2 - p.v - 2) >= R) continue;
      if (Math.abs(decor.profondeur[y * decor.W + x] - (s.zh - p.z)) <= 3) ctx.fillRect(x, y, 1, 1);
    }
  }
}
// Pose un personnage sur le décor (un point de son dessin = un pixel de l'image), caché là où le décor passe devant lui. Rend son rectangle, en unités de la salle.
function poserPersonnage(ctx, decor, s, p, d) {
  const [sx, sy] = projeter(s, p.u, p.v, p.z + (p.pose === 'assis' ? 3 : 0));
  const x0 = Math.round(sx / s.pas - d.ax), y0 = Math.round(sy / s.pas - d.ay);
  const calque = new ImageData(d.w, d.h);
  let gauche = d.w, droite = 0, haut = d.h, bas = 0;
  for (let y = 0; y < d.h; y++) {
    const Y = y0 + y;
    // La profondeur du personnage sur cette ligne ; « avant » le fait passer devant ce qu'il touche (son siège).
    const devant = (Y + 0.5) * s.pas - s.oy + s.zh - (p.u + p.v) / 2 - p.avant;
    for (let x = 0; x < d.w; x++) {
      const k = (y * d.w + x) * 4;
      if (d.data[k + 3] <= 115) continue;
      if (x < gauche) gauche = x; if (x > droite) droite = x; if (y < haut) haut = y; if (y > bas) bas = y;
      const X = x0 + x;
      if (X < 0 || X >= decor.W || Y < 0 || Y >= decor.H || devant >= decor.profondeur[Y * decor.W + X]) continue;
      calque.data.set(d.data.subarray(k, k + 4), k);
    }
  }
  ctx.drawImage(toileDe({ data: calque.data, w: d.w, h: d.h }), x0, y0);
  return { x0: (x0 + gauche) * s.pas, y0: (y0 + haut) * s.pas, x1: (x0 + droite + 1) * s.pas, y1: (y0 + bas + 1) * s.pas };
}
// Peint une salle et ses occupants ([{ id, place, look, salut, vue, tourne }]) sur la toile. Rend leurs rectangles.
function composer(toile, salle, occupants) {
  const decor = decors.get(salle), s = SALLES[salle];
  const petite = document.createElement('canvas'); // un point = un pixel de l'image
  petite.width = decor.W; petite.height = decor.H;
  const ctx = petite.getContext('2d');
  ctx.drawImage(decor.piece, 0, 0);
  // Les figurants (le barman) font partie de la salle ; puis tout le monde, du fond vers l'avant.
  const tous = [...s.figurants.map((f) => ({ lieu: f, look: Avatar.propre(f.look) })), ...occupants.map((o) => ({ ...o, lieu: s.places[o.place] }))]
    .sort((a, b) => (a.lieu.u + a.lieu.v + a.lieu.z) - (b.lieu.u + b.lieu.v + b.lieu.z));
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = 'rgb(194, 184, 209)';
  for (const o of tous) if (o.lieu.ombre) ombrer(ctx, decor, s, o.lieu);
  ctx.globalCompositeOperation = 'source-over';
  const boites = [];
  for (const o of tous) {
    // « tourne » : la personne regarde de l'autre côté que celui prévu par la place.
    const d = dessin(o.look, o.lieu.pose, Boolean(o.lieu.miroir) !== Boolean(o.tourne), o.salut, o.vue);
    const boite = poserPersonnage(ctx, decor, s, o.lieu, d);
    if (o.id) boites.push({ id: o.id, place: o.place, ...boite });
  }
  toile.width = decor.W * AGRANDI; toile.height = decor.H * AGRANDI;
  const grand = toile.getContext('2d');
  grand.imageSmoothingEnabled = false;
  grand.drawImage(petite, 0, 0, toile.width, toile.height);
  return boites;
}
// Le point à montrer pour une place (menu « Place ») : au milieu du personnage qui y serait.
function repere(salle, i) {
  const s = SALLES[salle], p = s.places[i], [x, y] = projeter(s, p.u, p.v, p.z);
  return [x, y - (p.pose === 'assis' ? 27 : 36)];
}

/* ---------- Qui est où ---------- */
const clePlace = (salle) => `place:${S.me}:${salle}`;
// Ma place dans cette salle, gardée sur cet ordinateur. « since » : depuis quand je la demande (les premiers arrivés la gardent).
function lirePlace(salle) {
  const texte = localStorage.getItem(clePlace(salle)), n = Number(texte);
  return texte !== null && Number.isInteger(n) && n >= 0 && n < SALLES[salle].places.length ? { place: n, since: Date.now() } : null;
}
const empreinte = (id) => [...id].reduce((h_, c) => (Math.imul(h_, 31) + c.charCodeAt(0)) >>> 0, 7);
// Les personnes connectées (moi compris).
function presents() {
  return [...S.people.keys()].filter((id) => id === S.me || (S.presenceReady && statusOf(id) !== 'offline'));
}
// La salle de quelqu'un. Un logiciel qui ne le dit pas (ancienne version) : à l'accueil.
function salleDe(id) {
  const salle = id === S.me ? S.salle : id === ROBOT ? ARRIVEE : S.places.get(id)?.salle;
  return salleValide(salle) ? salle : ARRIVEE;
}
// place → personne, dans une salle. Deux demandes pour la même place : la plus ancienne gagne, l'autre est installé ailleurs.
function repartition(ids, salle = S.salle) {
  const { places, arrivee } = SALLES[salle];
  const demandes = ids.filter((id) => salleDe(id) === salle).map((id) => ({ id, ...(id === S.me ? S.maPlace : S.places.get(id)) }))
    .sort((a, b) => (a.since ?? Infinity) - (b.since ?? Infinity) || a.id.localeCompare(b.id));
  // Le robot tient sa place : qui la voulait est installé ailleurs.
  const prises = new Map(salle === ARRIVEE ? [[robot().place, ROBOT]] : []), sans = [];
  for (const d of demandes) {
    if (Number.isInteger(d.place) && d.place >= 0 && d.place < places.length && !prises.has(d.place)) prises.set(d.place, d.id);
    else sans.push(d.id);
  }
  // Ceux qui n'ont pas choisi se répartissent d'abord sur les neuf premières places d'arrivée.
  for (const id of sans) {
    const depart = empreinte(id) % 9;
    const libre = [...arrivee.slice(depart, 9), ...arrivee.slice(0, depart), ...arrivee.slice(9)].find((i) => !prises.has(i));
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
// Des unités de la salle en position sur la pièce (les deux salles ont la même taille).
const pourcent = (x, y) => ({ left: `${(100 * x) / SALLES[S.salle].largeur}%`, top: `${(100 * y) / SALLES[S.salle].hauteur}%` });
const rectangle = (x0, y0, x1, y1) => ({ ...pourcent(x0, y0), width: `${(100 * (x1 - x0)) / SALLES[S.salle].largeur}%`, height: `${(100 * (y1 - y0)) / SALLES[S.salle].hauteur}%` });
function poser(el, styles) { Object.assign(el.style, styles); return el; }
// Pendant qu'on tient son personnage, rien n'est repeint sous la souris (sauf au moment de le prendre : « forcer »).
function peindrePiece(forcer) {
  const racine = S && document.getElementById('piece');
  if (!racine || (S.glisse && forcer !== true)) return;
  const salle = S.salle, s = SALLES[salle];
  if (!decors.has(salle)) { chargerDecor(salle).then(() => peindrePiece()).catch(() => {}); return; }
  const ids = presents(), prises = repartition(ids, salle);
  const maintenant = Date.now();
  for (const [id, b] of S.bulles) if (b.fin <= maintenant) S.bulles.delete(id);
  const r = robot();
  const occupants = [...prises].filter(([, id]) => !(S.glisse && id === S.me))
    .map(([place, id]) => ({ id, place, look: id === ROBOT ? r.look : lookDe(person(id)), salut: Boolean(S.bulles.get(id)?.salut), ...(id === ROBOT ? {} : vueDe(id)) }));
  const boites = composer(racine.querySelector('.piece-image'), salle, occupants);
  const calque = racine.querySelector('.piece-calque');
  const nomDe = (id) => (id === ROBOT ? r.nom : id === S.me ? 'Vous' : person(id).pseudo);
  const bulleDe = (id, qui) => h('p', { class: `piece-bulle ${id === ROBOT ? 'robot' : ''}`, 'data-bulle': id, title: 'Voir l’historique', onclick: () => basculerHistorique(true) },
    h('strong', {}, `${qui} : `), S.bulles.get(id).texte);
  // Les activités annoncées pour plus tard.
  const marques = s.bientot.map((b) => poser(h('span', { class: 'piece-bientot' }, b.nom, h('em', {}, ' · bientôt')), pourcent(...b.xy)));
  // La porte vers l'autre salle : la flèche à cliquer, le nom de la salle, et qui s'y trouve.
  const { vers, nom, zone } = s.porte, autre = SALLES[vers];
  const laBas = ids.filter((id) => id !== S.me && salleDe(id) === vers).map(nomDe).sort((a, b) => a.localeCompare(b, 'fr'));
  const liste = laBas.length > 4 ? `${laBas.slice(0, 4).join(', ')} +${laBas.length - 4}` : laBas.join(', ');
  marques.push(poser(h('button', { type: 'button', class: 'piece-porte', title: autre.aller, 'aria-hidden': 'true', tabIndex: -1, onclick: () => changerSalle(vers) }), rectangle(...zone)));
  marques.push(poser(h('button', { type: 'button', class: 'piece-sortie', title: autre.aller, 'aria-label': liste ? `${autre.aller} (${liste})` : autre.aller, onclick: () => changerSalle(vers) },
    h('strong', {}, autre.titre), liste && h('span', {}, liste)), pourcent(...nom)));
  // Ce qui se dit dans l'autre salle arrive au-dessus de la porte.
  for (const id of [...S.bulles.keys()]) {
    if (salleDe(id) === salle || (id !== ROBOT && !ids.includes(id))) continue;
    marques.push(poser(bulleDe(id, `${nomDe(id)} · ${SALLES[salleDe(id)].nom}`), pourcent(nom[0], nom[1] - 18)));
  }
  // Les plus bas d'abord : les bulles des personnes devant passent au-dessus.
  for (const b of boites.sort((a, c) => a.y1 - c.y1)) {
    const estRobot = b.id === ROBOT, p = estRobot ? null : person(b.id), moi = b.id === S.me, x = (b.x0 + b.x1) / 2;
    const titre = estRobot ? (S.admin ? `${r.nom} (régler le robot)` : r.nom) : moi ? 'Vous (cliquez pour choisir comment vous montrer, ou faites glisser)' : fullName(p);
    const zonePerso = h('button', { type: 'button', class: `piece-zone ${moi ? 'moi' : ''}`, 'data-zone': b.id, title: titre, 'aria-label': titre,
      onclick: () => (estRobot ? (S.admin ? robotDialog() : basculerHistorique(true)) : moi ? basculerMenuVue() : showPerson(b.id)),
      onpointerdown: moi ? commencerGlisser : null });
    marques.push(poser(zonePerso, rectangle(b.x0, b.y0, b.x1, b.y1)));
    const texte = S.bulles.has(b.id) ? bulleDe(b.id, nomDe(b.id))
      : estRobot ? h('p', { class: 'piece-nom robot' }, h('span', { class: 'logo', 'aria-hidden': 'true' }), r.nom)
        : h('p', { class: `piece-nom ${statusOf(b.id)}` }, h('i', { 'aria-hidden': 'true' }), nomDe(b.id), h('em', {}, `· ${s.nom}`));
    marques.push(poser(texte, pourcent(x, b.y0 - 2)));
  }
  calque.replaceChildren(...marques);
  // Une étiquette près d'un bord ne doit pas sortir de l'écran (l'image déborde sur les côtés).
  const cadre = racine.getBoundingClientRect();
  for (const el of calque.querySelectorAll('p, .piece-sortie, .piece-bientot')) {
    const boite = el.getBoundingClientRect();
    const depasse = boite.left < cadre.left ? cadre.left - boite.left : boite.right > cadre.right ? cadre.right - boite.right : 0;
    if (depasse) el.style.marginLeft = `${depasse}px`;
  }
  // Les bulles ne se recouvrent pas entre elles, les prénoms non plus : celui qui en gênerait un autre passe au-dessus.
  // Les bulles restent sous les boutons du haut ; les plus basses gardent leur place.
  ecarter([...calque.querySelectorAll('.piece-bulle')].reverse(), cadre.top + 66, 8, 7);
  // La porte reste en place, puis les prénoms ; les activités annoncées leur laissent la place.
  ecarter(['.piece-sortie', '.piece-nom', '.piece-bientot'].flatMap((q) => [...calque.querySelectorAll(q)]), cadre.top, 0, 1);
  if (S.glisse) peindreDepose(prises);
  else if (placesMenu() && !placesMenu().hidden) peindrePlaces(prises);
  // L'autre salle est prête avant qu'on y aille.
  chargerDecor(vers).catch(() => {});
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

/* ---------- Changer de salle ---------- */
function changerSalle(salle) {
  if (!salleValide(salle) || salle === S.salle) return;
  basculerPlaces(false);
  basculerMenuVue(false);
  S.salle = salle;
  S.salleLe = Date.now();
  S.maPlace = lirePlace(salle);
  chargerDecor(salle).then(() => {
    peindrePiece();
    // Un fondu pour entrer.
    const piece = document.querySelector('#piece .piece');
    if (!piece) return;
    piece.classList.remove('entre');
    void piece.offsetWidth;
    piece.classList.add('entre');
  }).catch(() => {});
  renderHead();
  announce();
}

/* ---------- Le menu « Place » ---------- */
function choisirPlace(i) {
  S.maPlace = { place: i, since: Date.now() };
  localStorage.setItem(clePlace(S.salle), String(i));
  basculerPlaces(false);
  peindrePiece();
  announce();
}
function basculerPlaces(ouvert) {
  const racine = document.getElementById('piece');
  const menu = placesMenu();
  if (!menu || !decors.has(S.salle)) return;
  const voulu = ouvert ?? menu.hidden;
  if (voulu && S.tiroir) basculerHistorique(false);
  if (voulu) basculerMenuVue(false);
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
  const salle = S.salle, { places, porte } = SALLES[salle];
  calque.querySelectorAll('.piece-repere').forEach((el) => el.remove());
  const montrer = (i, oui) => calque.querySelector(`.piece-repere[data-repere="${i}"]`)?.classList.toggle('vise', oui);
  const lignes = places.map((p, i) => {
    const qui = prises.get(i), moi = qui === S.me, occupee = qui && !moi;
    const nom = qui === ROBOT ? robot().nom : qui && nameOf(qui);
    calque.append(poser(h('button', { type: 'button', class: `piece-repere ${moi ? 'mienne' : ''} ${occupee ? 'prise' : ''}`, 'data-repere': i, disabled: occupee, title: occupee ? `${p.nom} : ${nom}` : p.nom, 'aria-hidden': 'true', tabIndex: -1, onclick: () => choisirPlace(i) }, String(i + 1)), pourcent(...repere(salle, i))));
    return h('li', {}, h('button', { type: 'button', class: `place-choix ${moi ? 'mienne' : ''}`, 'data-place': i, disabled: occupee, onclick: () => choisirPlace(i),
      onmouseenter: () => montrer(i, true), onmouseleave: () => montrer(i, false), onfocus: () => montrer(i, true), onblur: () => montrer(i, false) },
      h('span', { class: 'numero' }, String(i + 1)), h('span', { class: 'ou' }, p.nom), qui && h('span', { class: 'qui' }, moi ? 'Vous' : nom)));
  });
  const liste = h('ol', {}, lignes);
  menu.replaceChildren(h('div', { class: 'places-tete' }, h('h3', {}, 'Choisir ma place'), h('button', { type: 'button', class: 'lien', onclick: () => basculerPlaces(false) }, 'Fermer')),
    h('button', { type: 'button', class: 'bouton second aller', onclick: () => changerSalle(porte.vers) }, SALLES[porte.vers].aller), liste);
  liste.scrollTop = defile;
}

/* ---------- Faire glisser son personnage ---------- */
// On garde le bouton enfoncé sur son personnage, on l'amène sur une place libre ou sur la flèche, on lâche.
function commencerGlisser(depart) {
  if (depart.button !== 0 || !decors.has(S.salle)) return;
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
  basculerMenuVue(false);
  const v = vueDe(S.me);
  const d = dessin(lookDe(person(S.me)), 'debout', v.tourne, true, v.vue);
  const fantome = h('canvas', { class: 'piece-fantome', width: d.w, height: d.h, 'aria-hidden': 'true' });
  fantome.getContext('2d').drawImage(toileDe(d), 0, 0);
  const consigne = h('p', { class: 'piece-consigne', role: 'status' }, 'Gardez le bouton enfoncé, puis lâchez sur une place libre ou sur la flèche');
  S.glisse = { d, fantome, consigne, cible: null };
  racine.classList.add('glisse');
  racine.append(fantome, consigne);
  peindrePiece(true);
}
// Les places libres, en vert, la porte, et la marque de la place que je quitte.
function peindreDepose(prises) {
  const calque = document.querySelector('.piece-calque'), salle = S.salle, s = SALLES[salle];
  const mienne = [...prises].find(([, id]) => id === S.me)?.[0];
  calque.querySelector('.piece-porte')?.classList.add('depose');
  s.places.forEach((p, i) => {
    if (prises.has(i)) return;
    calque.append(poser(h('span', { class: 'piece-repere depose', 'data-depose': i, title: p.nom }, String(i + 1)), pourcent(...repere(salle, i))));
  });
  if (mienne !== undefined) {
    const p = s.places[mienne];
    calque.append(poser(h('span', { class: 'piece-depart', 'aria-hidden': 'true' }), pourcent(...projeter(s, p.u, p.v, p.z))));
  }
}
function deplacerPersonnage(e) {
  const racine = document.getElementById('piece');
  if (!racine) return;
  const { d, fantome } = S.glisse;
  const k = racine.querySelector('.piece').getBoundingClientRect().width / SALLES[S.salle].largeur;
  const grand = k * SALLES[S.salle].pas; // un pixel du personnage, à l'écran
  const cadre = racine.getBoundingClientRect();
  Object.assign(fantome.style, { width: `${d.w * grand}px`, height: `${d.h * grand}px`, left: `${e.clientX - cadre.left - d.ax * grand}px`, top: `${e.clientY - cadre.top - (d.ay + 8) * grand}px` });
  // La porte si la souris est dessus, sinon la place libre la plus proche, si elle est assez près.
  const sur = (el) => { const r = el?.getBoundingClientRect(); return r && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; };
  const porte = racine.querySelector('.piece-porte');
  const versPorte = sur(porte) || sur(racine.querySelector('.piece-sortie'));
  porte?.classList.toggle('vise', versPorte);
  let cible = null, mieux = Math.max(40, 40 * k);
  for (const el of versPorte ? [] : racine.querySelectorAll('.piece-repere.depose')) {
    const r = el.getBoundingClientRect();
    const loin = Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2));
    if (loin < mieux) { mieux = loin; cible = el; }
  }
  for (const el of racine.querySelectorAll('.piece-repere.depose')) el.classList.toggle('vise', el === cible);
  S.glisse.cible = versPorte ? 'porte' : cible ? Number(cible.dataset.depose) : null;
}
function lacherPersonnage(valide) {
  const { fantome, consigne, cible } = S.glisse;
  S.glisse = null;
  fantome.remove(); consigne.remove();
  document.getElementById('piece')?.classList.remove('glisse');
  if (valide && cible === 'porte') { peindrePiece(); changerSalle(SALLES[S.salle].porte.vers); } else if (valide && cible !== null) choisirPlace(cible);
  else peindrePiece();
}

/* ---------- Comment je me montre : de face, de profil, de dos… ---------- */
// Choisi en cliquant sur son personnage ; la famille le voit (annoncé avec ma place).
const VUES = [['face', 'De face'], ['profil', 'De profil'], ['dos', 'De dos'], ['coucou', 'Coucou'], ['hourra', 'Hourra']];
const vueValide = (v) => VUES.some(([k]) => k === v?.vue);
const cleVue = () => `vue:${S.me}`;
function lireVue() {
  try {
    const v = JSON.parse(localStorage.getItem(cleVue()));
    return vueValide(v) ? { vue: v.vue, tourne: v.tourne === true, vueLe: Number(v.vueLe) || Date.now() } : null;
  } catch { return null; }
}
function vueDe(id) {
  const v = id === S.me ? S.maVue : S.vues.get(id);
  return vueValide(v) ? { vue: v.vue, tourne: v.tourne === true } : { vue: 'face', tourne: false };
}
function choisirVue(vue, tourne) {
  S.maVue = { vue, tourne, vueLe: Date.now() };
  localStorage.setItem(cleVue(), JSON.stringify(S.maVue));
  peindrePiece();
  const menu = menuVue();
  if (menu) { remplirMenuVue(menu); menu.querySelector(`[data-vue="${vue}"]`)?.focus(); }
  announce();
}

const menuVue = () => document.querySelector('.menu-vue');
function basculerMenuVue(ouvert) {
  const voulu = ouvert ?? !menuVue();
  menuVue()?.remove();
  const racine = document.getElementById('piece');
  if (!voulu || !racine || !decors.has(S.salle)) return;
  basculerPlaces(false);
  if (S.tiroir) basculerHistorique(false);
  const menu = h('div', { class: 'menu-vue', role: 'group', 'aria-label': 'Comment me montrer' });
  racine.append(menu);
  remplirMenuVue(menu);
  placerMenuVue(menu);
}
function remplirMenuVue(menu) {
  const { vue, tourne } = vueDe(S.me);
  const look = lookDe(person(S.me));
  const place = [...repartition(presents())].find(([, id]) => id === S.me)?.[0];
  const miroir = Boolean(SALLES[S.salle].places[place]?.miroir) !== tourne;
  const vignette = ([cle, nom]) => {
    const d = dessin(look, 'debout', miroir, false, cle);
    const toile = h('canvas', { width: 58, height: 100, 'aria-hidden': 'true' });
    toile.getContext('2d').drawImage(toileDe(d), Math.floor((58 - d.w) / 2), -16);
    return h('button', { type: 'button', class: cle === vue ? 'choisi' : '', 'aria-pressed': String(cle === vue), 'data-vue': cle, onclick: () => choisirVue(cle, tourne) }, toile, nom);
  };
  menu.replaceChildren(
    h('h3', {}, 'Comment me montrer ?'),
    h('div', { class: 'choix' }, VUES.map(vignette)),
    h('button', { type: 'button', class: 'bouton second tourner', 'aria-pressed': String(tourne), onclick: () => choisirVue(vue, !tourne) }, '↔ Me tourner de l’autre côté'),
    h('div', { class: 'rang' },
      h('button', { type: 'button', class: 'bouton second changer-place', onclick: () => basculerPlaces(true) }, ico('pin'), 'Changer de place'),
      h('button', { type: 'button', class: 'bouton second mon-personnage', onclick: () => go('avatar') }, ico('crayon'), 'Mon personnage')));
}
// À côté de mon personnage, sans sortir de l'écran ni couvrir les boutons du haut et la saisie.
function placerMenuVue(menu) {
  const racine = document.getElementById('piece');
  const zone = racine.querySelector('.piece-zone.moi')?.getBoundingClientRect();
  const cadre = racine.getBoundingClientRect();
  const l = menu.offsetWidth, ht = menu.offsetHeight;
  let x = zone ? zone.right - cadre.left + 24 : (cadre.width - l) / 2;
  if (zone && x + l > cadre.width - 10) x = zone.left - cadre.left - l - 24;
  const y = zone ? zone.top - cadre.top - 60 : (cadre.height - ht) / 2;
  Object.assign(menu.style, { left: `${Math.max(10, Math.min(x, cadre.width - l - 10))}px`, top: `${Math.max(66, Math.min(y, cadre.height - ht - 76))}px` });
}
