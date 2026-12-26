'use strict';
/* L'île à l'écran : le décor, les personnages qui marchent dessus, leurs noms et leurs bulles.
   Le décor (ile/ile.png) garde la profondeur de chaque pixel (ile-plans.png) : un personnage est caché par ce qui passe devant lui. */
const VITESSE = 165;            // unités de l'île par seconde
const DUREE_BULLE = 9000, DUREE_GESTE = 3000;
const ZOOM_MIN = 0.8;           // en dessous, on suit son personnage au lieu de rapetisser

async function creerScene(racine, { surSol, surJoueur }) {
  const L = ILE.largeur, H = ILE.hauteur;
  const image = (src) => new Promise((ok, non) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => non(new Error(src)); i.src = src; });
  const toile = (l, ht) => { const c = document.createElement('canvas'); c.width = l; c.height = ht; return c; };
  const [decor, plans] = await Promise.all([image('ile/ile.png'), image('ile/ile-plans.png')]);
  const tampon = toile(L, H).getContext('2d', { willReadFrequently: true });
  tampon.drawImage(plans, 0, 0);
  const niveaux = tampon.getImageData(0, 0, L, H).data, profondeur = new Uint16Array(L * H);
  for (let i = 0; i < L * H; i++) profondeur[i] = niveaux[i * 4] * 256 + niveaux[i * 4 + 1];

  const sol = creerSol(ILE.sol);
  const joueurs = new Map();
  const scene = racine.querySelector('.scene'), ecran = racine.querySelector('.image'), calque = racine.querySelector('.calque');
  const petite = toile(L, H).getContext('2d'), sprite = toile(Avatar.LW, Avatar.LH).getContext('2d'), tache = toile(64, 40).getContext('2d');
  let moi = null, zoom = 1, net = 1, sale = true, repere = null;
  const camera = { x: L / 2, y: H / 2 };

  const projeter = (u, v, z) => [ILE.ox + u - v, ILE.oy + (u + v) / 2 - z];
  // Le point du sol sous un point de l'image.
  function viser(x, y) {
    const p = profondeur[Math.min(H - 1, Math.max(0, Math.floor(y))) * L + Math.min(L - 1, Math.max(0, Math.floor(x)))];
    // Sur le ciel : au niveau du sol.
    const t = p === 65535 ? ILE.zh : p, s = y - ILE.oy + ILE.zh, d = (x - ILE.ox) / 2;
    return [s + d - t, s - d - t];
  }

  /* ---------- Les joueurs ---------- */
  function ajouter(id, { pseudo, look, pos, siege = null }) {
    const [u, v] = pos;
    const j = { id, pseudo, look: Avatar.propre(look), u, v, z: sol.hauteur(u, v) ?? 0, route: null, but: null, siege: null, vue: 'face', miroir: false, pas: 0, geste: null, bulle: null };
    j.nom = h('button', { type: 'button', class: `nom${id === moi ? ' moi' : ''}`, onclick: () => surJoueur(id) }, h('i', { 'aria-hidden': 'true' }), pseudo);
    calque.append(j.nom);
    joueurs.set(id, j);
    if (siege !== null) asseoir(j, siege);
    sale = true;
    return j;
  }
  function retirer(id) {
    const j = joueurs.get(id);
    if (!j) return;
    j.nom.remove(); j.bulle?.el.remove();
    joueurs.delete(id); sale = true;
  }
  const occupant = (siege) => [...joueurs.values()].find((j) => j.siege === siege);
  function asseoir(j, siege) {
    if (occupant(siege) && occupant(siege) !== j) return false;
    const s = ILE.sieges[siege];
    Object.assign(j, { siege, u: s.u, v: s.v, z: s.z, vue: 'face', miroir: s.axe === 'u', pas: 0 });
    return true;
  }
  // Suivre des points ; « siege » : s'asseoir en arrivant.
  function marcher(id, points, siege = null) {
    const j = joueurs.get(id);
    if (!j) return;
    if (j.siege !== null) { [j.u, j.v] = points[0]; j.siege = null; } // on se lève du banc
    j.route = points.map((p) => [...p]); j.but = siege; j.geste = null;
    sale = true;
  }
  function avancer(j, dt) {
    if (!j.route) return;
    let reste = VITESSE * dt;
    const loin = j.route.reduce((s, p, i) => s + Math.hypot(p[0] - (i ? j.route[i - 1][0] : j.u), p[1] - (i ? j.route[i - 1][1] : j.v)), 0);
    if (loin > 900) reste *= loin / 900; // en retard (fenêtre en veille) : on rattrape
    while (reste > 0 && j.route.length) {
      const [a, b] = j.route[0], du = a - j.u, dv = b - j.v, d = Math.hypot(du, dv);
      if (d > 0.5) {
        const dx = du - dv, dy = du + dv;
        // Un petit écart évite de se retourner sans cesse quand on marche tout droit vers le bas ou le côté.
        if (Math.abs(dy) > d * 0.05) j.vue = dy > 0 ? 'face' : 'dos';
        if (Math.abs(dx) > d * 0.05) j.miroir = j.vue === 'face' ? dx < 0 : dx > 0;
      }
      if (d <= reste) { j.u = a; j.v = b; j.route.shift(); reste -= d; } else { j.u += du / d * reste; j.v += dv / d * reste; reste = 0; }
    }
    const z = sol.hauteur(j.u, j.v);
    if (z !== null) j.z += (z - j.z) * Math.min(1, dt * 14);
    j.trajet = (j.trajet || 0) + dt;
    j.pas = Math.floor(j.trajet * 8) % 4;
    if (!j.route.length) {
      j.route = null; j.pas = 0; j.trajet = 0;
      if (z !== null) j.z = z;
      if (j.vue === 'dos') { j.vue = 'face'; j.miroir = !j.miroir; }
      if (j.but !== null) asseoir(j, j.but);
      j.but = null;
      if (j.id === moi) { repere = null; j.arrivee?.(); }
    }
    sale = true;
  }
  function dire(id, texte) {
    const j = joueurs.get(id);
    if (!j) return;
    j.bulle?.el.remove();
    const el = h('p', { class: 'bulle' }, texte);
    calque.append(el);
    j.bulle = { el, fin: performance.now() + DUREE_BULLE };
    if (/👋|(^|[^\p{L}])(coucou|salut|bonjour|bonsoir|hello)([^\p{L}]|$)/iu.test(texte)) faire(id, 'coucou');
    sale = true;
  }
  function faire(id, nom) {
    const j = joueurs.get(id);
    if (!j || j.route) return;
    j.geste = { nom, fin: performance.now() + DUREE_GESTE };
    sale = true;
  }

  /* ---------- Le dessin ---------- */
  function ombre(j) {
    const [cx, cy] = projeter(j.u + 2, j.v + 2, j.z), x0 = Math.round(cx) - 32, y0 = Math.round(cy) - 20, px = tache.createImageData(64, 40);
    for (let y = 0; y < 40; y++) for (let x = 0; x < 64; x++) {
      const X = x0 + x, Y = y0 + y;
      if (X < 0 || X >= L || Y < 0 || Y >= H || Math.hypot((X - cx) / 25, (Y - cy) / 12) >= 1) continue;
      // Seulement sur ce qui est à plat, à la hauteur des pieds.
      if (Math.abs(profondeur[Y * L + X] - (ILE.zh - j.z)) > 7) continue;
      px.data.set([60, 30, 96, 74], (y * 64 + x) * 4);
    }
    tache.putImageData(px, 0, 0);
    petite.drawImage(tache.canvas, x0, y0);
  }
  function personnage(j) {
    const assis = j.siege !== null, g = j.geste?.nom;
    const vue = g ? (g === 'hourra' ? 'hourra' : 'face') : j.vue;
    const d = dessin(j.look, assis ? 'assis' : 'debout', j.miroir, g === 'coucou', vue, j.pas);
    const [sx, sy] = projeter(j.u, j.v, j.z + (assis ? 3 : 0));
    const x0 = Math.round(sx - d.ax), y0 = Math.round(sy - d.ay) - (j.pas % 2), px = sprite.createImageData(d.w, d.h);
    const avant = assis ? 22 : 10;
    for (let y = 0; y < d.h; y++) {
      const Y = y0 + y;
      if (Y < 0 || Y >= H) continue;
      const devant = Y + 0.5 - ILE.oy + ILE.zh - (j.u + j.v) / 2 - avant;
      for (let x = 0; x < d.w; x++) {
        const k = (y * d.w + x) * 4, X = x0 + x;
        if (d.data[k + 3] < 116 || X < 0 || X >= L || devant >= profondeur[Y * L + X]) continue;
        px.data[k] = d.data[k]; px.data[k + 1] = d.data[k + 1]; px.data[k + 2] = d.data[k + 2]; px.data[k + 3] = 255;
      }
    }
    sprite.putImageData(px, 0, 0);
    petite.drawImage(sprite.canvas, x0, y0);
    j.boite = { x: sx, haut: y0 + (assis ? 14 : 8), x0: sx - 24, x1: sx + 24, y1: sy + (assis ? 34 : 4) };
  }
  function peindre() {
    petite.drawImage(decor, 0, 0);
    if (repere) {
      const [x, y] = projeter(...repere);
      petite.strokeStyle = '#ffffff'; petite.lineWidth = 3;
      petite.beginPath(); petite.ellipse(x, y, 18, 9, 0, 0, 2 * Math.PI); petite.stroke();
    }
    const ordre = [...joueurs.values()].sort((a, b) => a.u + a.v - b.u - b.v);
    for (const j of ordre) if (j.siege === null) ombre(j);
    for (const j of ordre) personnage(j);
    const grand = ecran.getContext('2d');
    grand.imageSmoothingEnabled = false;
    grand.drawImage(petite.canvas, 0, 0, L * net, H * net);
    // Les étiquettes, à taille d'écran : le calque n'est pas agrandi avec la scène. Celles de devant par-dessus.
    const poses = [];
    ordre.reverse().forEach((j, i) => {
      const x = j.boite.x * zoom, y = j.boite.haut * zoom;
      j.nom.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
      j.nom.style.zIndex = 100 - i;
      if (!j.bulle) return;
      const l = j.bulle.el.offsetWidth, ht = j.bulle.el.offsetHeight + 8;
      let bas = y - 30;
      for (let essai = 0; essai < 8; essai++) {
        const gene = poses.find((p) => Math.abs(p.x - x) < (p.l + l) / 2 + 4 && bas > p.haut && bas - ht < p.bas);
        if (!gene) break;
        bas = gene.haut - 2;
      }
      poses.push({ x, l, bas, haut: bas - ht });
      j.bulle.el.style.transform = `translate(${x}px, ${bas}px) translate(-50%, -100%)`;
      j.bulle.el.style.zIndex = 300 - i;
    });
  }
  function cadrer_(doux) {
    const l = racine.clientWidth, ht = racine.clientHeight, j = moi && joueurs.get(moi);
    const vise = j ? [j.boite?.x ?? L / 2, (j.boite?.haut ?? H / 2) + 40] : [L / 2, H / 2];
    camera.x += (vise[0] - camera.x) * doux; camera.y += (vise[1] - camera.y) * doux;
    const borne = (c, taille, vue) => Math.min(taille - vue / 2, Math.max(vue / 2, c));
    const x = borne(camera.x, L, l / zoom), y = borne(camera.y, H, ht / zoom);
    scene.style.transform = `translate(${Math.round(l / 2 - x * zoom)}px, ${Math.round(ht / 2 - y * zoom)}px)`;
  }
  function tailler() {
    zoom = Math.max(racine.clientWidth / L, racine.clientHeight / H, ZOOM_MIN);
    // Agrandi à l'écran, le dessin est doublé d'abord : ses pixels restent nets.
    net = zoom * devicePixelRatio > 1.05 ? 2 : 1;
    if (ecran.width !== L * net) { ecran.width = L * net; ecran.height = H * net; }
    Object.assign(scene.style, { width: `${L * zoom}px`, height: `${H * zoom}px` });
    sale = true;
    cadrer_(1);
  }
  new ResizeObserver(tailler).observe(racine);
  tailler();

  let avantT = performance.now(), dessineT = 0;
  function tour(t) {
    requestAnimationFrame(tour);
    if (t - dessineT < 30) return; // une trentaine d'images par seconde suffit
    const dt = Math.min(5, (t - avantT) / 1000);
    avantT = dessineT = t;
    for (const j of joueurs.values()) {
      avancer(j, dt);
      if (j.geste && t > j.geste.fin) { j.geste = null; sale = true; }
      if (j.bulle && t > j.bulle.fin) { j.bulle.el.remove(); j.bulle = null; sale = true; }
    }
    if (sale) { sale = false; peindre(); }
    cadrer_(Math.min(1, dt * 5));
  }
  requestAnimationFrame(tour);

  /* ---------- La souris ---------- */
  racine.addEventListener('click', (e) => {
    if (!moi || e.target.closest('button')) return;
    const r = scene.getBoundingClientRect(), x = (e.clientX - r.left) / zoom, y = (e.clientY - r.top) / zoom;
    const siege = ILE.sieges.findIndex((s) => { const [a, b] = projeter(s.u, s.v, s.z); return Math.hypot(a - x, (b - 8 - y) * 1.1) < 22; });
    surSol(viser(x, y), siege < 0 ? null : siege);
  });

  return {
    joueurs, sol, ajouter, retirer, marcher, dire, faire, occupant,
    suivre: (id) => { moi = id; },
    viser: (point) => { repere = [...point, sol.hauteur(...point) ?? 0]; sale = true; },
    changer(id, { pseudo, look }) {
      const j = joueurs.get(id), neuf = Avatar.propre(look);
      if (JSON.stringify(neuf) !== JSON.stringify(j.look)) { j.look = neuf; sale = true; }
      if (pseudo !== j.pseudo) { j.pseudo = pseudo; j.nom.lastChild.textContent = pseudo; }
    },
    // Remet à sa place quelqu'un dont on a manqué un déplacement.
    placer(id, pos, siege) {
      const j = joueurs.get(id);
      if (j.route || (j.siege === siege && Math.hypot(j.u - pos[0], j.v - pos[1]) < 2)) return;
      j.siege = null; [j.u, j.v] = pos; j.z = sol.hauteur(...pos) ?? 0;
      if (siege !== null) asseoir(j, siege);
      sale = true;
    },
  };
}
