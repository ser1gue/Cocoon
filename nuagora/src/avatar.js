'use strict';
/* Les personnages en pixels, dessinés un point après l'autre. Repris de Cocoon (src/avatar.js), avec la marche en plus.
   Les choix ajoutés sont dans avatar-ajouts.js. */
(() => {
  const DX = 14, DY = 18, LW = 84, LH = 128;
  const OUT = [34, 22, 30];
  const PIEDS = [28 + DX, 96 + DY], HANCHE = [28 + DX, 66 + DY];
  // Les choix ajoutés (build/salon/ajouts.py).
  const AJ = typeof module !== 'undefined' ? require('./avatar-ajouts.js') : window.AVATAR_AJOUTS;
  const noms = (table) => Object.fromEntries(Object.entries(table).map(([k, v]) => [k, v.n]));

  /* ---------- Couleurs et formes ---------- */
  const rgb = (c) => (typeof c === 'string' ? [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)] : c);
  const int = Math.trunc;
  const mod = (a, b) => ((a % b) + b) % b;
  function sh(c, f) {
    const [r, g, b] = rgb(c);
    if (f < 1) return [int(r * f), int(g * f * 0.97), int(Math.min(255, b * f * 1.06))]; // ombres un peu violettes
    const k = f - 1;
    return [int(r + (255 - r) * k), int(g + (255 - g) * k), int(b + (255 - b) * k * 0.8)];
  }
  function mix(a, b, t) {
    const x = rgb(a), y = rgb(b);
    return x.map((v, i) => int(v + (y[i] - v) * t));
  }
  const somme = (c) => rgb(c).reduce((a, b) => a + b, 0);
  const E = (cx, cy, a, b, n = 2) => ['e', cx, cy, a, b, n];

  function dansPoly(pts, x, y) {
    let ok = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i], [xj, yj] = pts[j];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) ok = !ok;
    }
    return ok;
  }
  // Un masque garde le rectangle où il peut y avoir des points : on ne parcourt que celui-là.
  function vierge(x0, y0, x1, y1) {
    const m = new Uint8Array(LW * LH);
    m.x0 = Math.max(0, Math.floor(x0) - 1); m.y0 = Math.max(0, Math.floor(y0) - 1);
    m.x1 = Math.min(LW, Math.ceil(x1) + 2); m.y1 = Math.min(LH, Math.ceil(y1) + 2);
    return m;
  }
  function masque(forme) {
    if (forme[0] === 'e') {
      const [, cx, cy, a, b, n] = forme, m = vierge(cx - a, cy - b, cx + a, cy + b);
      for (let y = m.y0; y < m.y1; y++) {
        for (let x = m.x0; x < m.x1; x++) {
          if (Math.abs((x + 0.5 - cx) / a) ** n + Math.abs((y + 0.5 - cy) / b) ** n <= 1) m[y * LW + x] = 1;
        }
      }
      return m;
    }
    const xs = forme.map((p) => p[0]), ys = forme.map((p) => p[1]);
    const m = vierge(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys));
    for (let y = m.y0; y < m.y1; y++) for (let x = m.x0; x < m.x1; x++) if (dansPoly(forme, x + 0.5, y + 0.5)) m[y * LW + x] = 1;
    return m;
  }

  /* ---------- Le calque d'un personnage, en coordonnées « corps » ---------- */
  class C {
    constructor() { this.data = new Uint8ClampedArray(LW * LH * 4); this.pas = null; }
    // Pendant la marche, une jambe se décale d'autant plus qu'on est près du pied.
    dec([x, y]) {
      if (!this.pas) return [x, y];
      const k = Math.min(1, Math.max(0, (y - 62) / 28));
      return [x + this.pas[0] * k, y + this.pas[1] * k];
    }
    // Coordonnées du calque.
    brut(x, y, c) {
      x = int(x); y = int(y);
      if (x < 0 || x >= LW || y < 0 || y >= LH || !c) return;
      const i = (y * LW + x) * 4, [r, g, b] = rgb(c);
      this.data[i] = r; this.data[i + 1] = g; this.data[i + 2] = b; this.data[i + 3] = 255;
    }
    p(x, y, c) { if (this.pas) [x, y] = this.dec([x, y]).map(Math.round); this.brut(x + DX, y + DY, c); }
    get(x, y) { const i = ((y + DY) * LW + (x + DX)) * 4; return [this.data[i], this.data[i + 1], this.data[i + 2]]; }
    // Une partie du personnage : aplat, ombre à droite, reflet en haut à gauche, contour.
    piece(forme, col, ombre = 3, clair = 2, trait = null, bord = true, motif = null) {
      let m;
      if (forme instanceof Uint8Array) m = forme;
      else if (forme[0] === 'e') { const [ex, ey] = this.dec([forme[1], forme[2]]); m = masque(['e', ex + DX, ey + DY, forme[3], forme[4], forme[5]]); }
      else m = masque(forme.map((q) => { const [x, y] = this.dec(q); return [x + DX, y + DY]; }));
      const base = rgb(col), om = sh(col, 0.72), lu = sh(col, 1.2), ring = trait || mix(col, OUT, 0.72);
      const d = (x, y) => x >= 0 && x < LW && y >= 0 && y < LH && m[y * LW + x] === 1;
      if (bord) {
        for (let y = m.y0; y < m.y1; y++) {
          for (let x = m.x0; x < m.x1; x++) {
            if (!m[y * LW + x]) continue;
            if (!d(x + 1, y)) this.brut(x + 1, y, ring);
            if (!d(x - 1, y)) this.brut(x - 1, y, ring);
            if (!d(x, y + 1)) this.brut(x, y + 1, ring);
            if (!d(x, y - 1)) this.brut(x, y - 1, ring);
          }
        }
      }
      const demi = Math.floor(ombre / 2) + 1;
      for (let y = m.y0; y < m.y1; y++) {
        for (let x = m.x0; x < m.x1; x++) {
          if (!m[y * LW + x]) continue;
          let k = motif ? rgb(motif(x - DX, y - DY) || col) : base;
          if (ombre && (!d(x + ombre, y) || !d(x + demi, y + demi))) k = motif ? sh(k, 0.72) : om;
          else if (clair && (!d(x - clair, y - 1) || !d(x, y - clair))) k = motif ? sh(k, 1.2) : lu;
          this.brut(x, y, k);
        }
      }
    }
    ligne(a, b, col) {
      a = this.dec(a); b = this.dec(b);
      const x0 = a[0] + DX, y0 = a[1] + DY, x1 = b[0] + DX, y1 = b[1] + DY;
      const n = int(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))) || 1;
      for (let i = 0; i <= n; i++) this.brut(Math.floor(x0 + (x1 - x0) * i / n + 0.5), Math.floor(y0 + (y1 - y0) * i / n + 0.5), col);
    }
    // Un trait épais à bouts ronds (bras, jambes, mèches) : un masque, à passer à piece().
    bande(a, b, r1, r2 = r1) {
      a = this.dec(a); b = this.dec(b);
      const ax = a[0] + DX, ay = a[1] + DY, bx = b[0] + DX, by = b[1] + DY, ux = bx - ax, uy = by - ay;
      const r = Math.max(r1, r2), m = vierge(Math.min(ax, bx) - r, Math.min(ay, by) - r, Math.max(ax, bx) + r, Math.max(ay, by) + r);
      const long = Math.max(1e-6, ux * ux + uy * uy);
      for (let y = m.y0; y < m.y1; y++) {
        for (let x = m.x0; x < m.x1; x++) {
          const xx = x + 0.5, yy = y + 0.5;
          const t = Math.min(1, Math.max(0, ((xx - ax) * ux + (yy - ay) * uy) / long));
          const ex = xx - (ax + ux * t), ey = yy - (ay + uy * t);
          if (Math.sqrt(ex * ex + ey * ey) <= r1 + (r2 - r1) * t) m[y * LW + x] = 1;
        }
      }
      return m;
    }
  }

  /* ---------- Cheveux ---------- */
  function lum(c, H, meches) {
    for (const [a, b] of meches) {
      c.ligne(a, b, sh(H, 1.36));
      c.ligne([a[0] + 1, a[1]], [b[0] + 1, b[1]], sh(H, 1.16));
    }
  }
  const boucles = (c, H, pts, r = 4.4) => pts.forEach(([x, y], i) => c.piece(E(x, y, r, r, 2), i % 3 === 1 ? sh(H, 1.08) : H, 2, 1));
  const COURT = [[11, 27], [9, 19], [11, 12], [16, 6], [24, 3], [33, 4], [40, 8], [43, 14], [44, 20], [41, 19], [40, 15], [37, 17], [35, 12], [31, 16], [29, 12], [24, 17], [23, 13], [19, 18], [18, 16], [17, 23], [16, 20], [14, 30]];
  const NET = [[11, 27], [10, 16], [15, 8], [24, 4], [34, 5], [41, 10], [43, 18], [41, 19], [38, 13], [30, 11], [26, 14], [20, 15], [17, 17], [16, 24], [14, 29]];
  const CAP = [[11, 27], [10, 15], [16, 7], [27, 4], [37, 6], [43, 13], [43, 21], [40, 18], [36, 12], [28, 11], [20, 13], [17, 18], [15, 29]];
  const FRANGE = [[11, 29], [10, 14], [17, 6], [27, 4], [37, 6], [43, 14], [43, 20], [38, 18], [31, 19], [24, 18], [17, 19], [16, 33], [11, 35]];
  const DOS_LONG = [[12, 20], [42, 20], [44, 44], [46, 52], [40, 55], [33, 47], [22, 49], [15, 57], [8, 52], [11, 40]];
  const DOS_CARRE = [[10, 16], [44, 16], [46, 36], [41, 41], [33, 36], [20, 38], [11, 43], [8, 34]];

  function front(c, H, forme, meches = []) { c.piece(forme, H, 3, 2); lum(c, H, meches); }
  const elast = (c, x, y, col = '#e0475a') => c.piece(E(x, y, 2.6, 2.6, 2), col, 1, 1);
  const court = (c, H) => front(c, H, COURT, [[[16, 10], [22, 6]], [[25, 7], [33, 7]], [[13, 16], [16, 13]], [[35, 9], [39, 13]]]);
  function raie(c, H) { front(c, H, NET, [[[16, 11], [20, 7]], [[29, 7], [38, 10]]]); c.ligne([25, 5], [23, 13], sh(H, 0.55)); }
  function brosse(c, H) {
    front(c, H, [[12, 24], [11, 16], [15, 10], [22, 6], [31, 6], [38, 8], [42, 13], [42, 18], [39, 14], [31, 11], [22, 11], [17, 15], [15, 20], [14, 26]]);
    const teinte = rgb(H);
    for (let y = 7; y < 16; y += 2) {
      for (let x = 14; x < 41; x += 3) {
        if (c.get(x, y).every((v, i) => v === teinte[i])) c.p(x, y, sh(H, 1.3));
      }
    }
  }
  function chauve(c) {
    for (const [x, y] of [[21, 10], [22, 10], [23, 10], [22, 9], [23, 9], [24, 9], [25, 9]]) c.p(x, y, sh(c.get(27, 16), 1.4));
  }
  function couronne(c, H) {
    for (const pts of [[[11, 18], [16, 15], [17, 20], [14, 22], [15, 30], [11, 31], [10, 24]], [[40, 16], [43, 18], [44, 27], [41, 27], [39, 20]]]) {
      c.piece(pts, H, 2, 1, mix(H, OUT, 0.5));
    }
    chauve(c);
  }
  const cote = (c, H) => front(c, H, [[11, 28], [9, 18], [12, 10], [19, 4], [29, 2], [38, 5], [43, 11], [45, 20], [42, 23], [40, 16], [30, 12], [20, 17], [17, 20], [15, 30]], [[[15, 12], [24, 5]], [[28, 5], [39, 10]], [[22, 11], [31, 8]]]);
  const banane = (c, H) => front(c, H, [[11, 27], [10, 16], [15, 9], [22, 6], [25, 0], [33, -2], [42, 1], [46, 8], [43, 11], [44, 20], [41, 18], [38, 11], [28, 11], [20, 13], [17, 17], [16, 24], [14, 30]], [[[27, 3], [37, 1]], [[29, 7], [40, 6]], [[15, 12], [20, 9]]]);
  function crete(c, H) {
    c.piece([[13, 24], [13, 15], [18, 9], [22, 8], [20, 13], [17, 17], [16, 23]], mix(c.get(27, 30), H, 0.4), 0, 0, null, false);
    front(c, H, [[20, 12], [18, 4], [23, 6], [25, -4], [29, 1], [34, -5], [35, 2], [42, 0], [40, 7], [44, 10], [36, 12], [28, 11]], [[[25, 0], [27, 8]], [[34, -1], [33, 8]]]);
  }
  const boucle = (c, H) => boucles(c, H, [[14, 26], [12, 19], [14, 12], [19, 7], [26, 5], [33, 6], [39, 10], [42, 16], [19, 13], [26, 11], [33, 11], [38, 15]]);
  const afroDos = (c, H) => boucles(c, H, [[10, 30], [7, 22], [8, 13], [13, 6], [20, 1], [28, -1], [36, 1], [43, 6], [47, 13], [48, 22], [45, 30], [14, 12], [22, 8], [32, 8], [40, 12]], 6.8);
  const afro = (c, H) => boucles(c, H, [[15, 22], [16, 15], [21, 11], [28, 9], [35, 11], [40, 15]], 4.6);
  function milong(c, H) {
    front(c, H, CAP, [[[16, 11], [24, 6]], [[31, 7], [39, 11]]]);
    c.piece([[11, 24], [16, 22], [17, 38], [13, 43], [10, 36]], H, 2, 1);
  }
  const milongDos = (c, H) => c.piece([[11, 18], [43, 18], [46, 41], [42, 45], [33, 39], [20, 41], [10, 48], [8, 34]], sh(H, 0.84), 4, 1);
  const long = (c, H) => front(c, H, [[11, 26], [11, 15], [17, 7], [27, 4], [37, 6], [42, 12], [44, 22], [41, 22], [39, 16], [33, 13], [31, 9], [28, 15], [22, 18], [17, 19], [16, 28], [15, 36], [12, 40]], [[[17, 10], [25, 6]], [[31, 7], [39, 12]], [[13, 20], [13, 34]]]);
  const longDos = (c, H) => c.piece(DOS_LONG, sh(H, 0.84), 4, 1);
  function ondule(c, H) { long(c, H); for (const y of [22, 28, 34]) c.ligne([12, y], [15, y + 3], sh(H, 0.7)); }
  const onduleDos = (c, H) => c.piece([[12, 18], [42, 18], [46, 28], [43, 34], [47, 42], [44, 48], [47, 55], [40, 57], [33, 49], [22, 51], [16, 59], [8, 54], [12, 47], [7, 40], [11, 33], [8, 26]], sh(H, 0.86), 4, 1);
  const longboucle = (c, H) => boucles(c, H, [[13, 18], [17, 10], [24, 6], [32, 6], [39, 10], [42, 17], [11, 26], [12, 34], [19, 13], [28, 11], [36, 13]]);
  const longboucleDos = (c, H) => boucles(c, sh(H, 0.84), [[10, 38], [14, 46], [9, 50], [43, 30], [45, 39], [42, 47], [38, 52], [18, 52], [24, 46], [33, 46], [44, 22]], 5.6);
  const carre = (c, H) => front(c, H, [[11, 34], [9, 20], [13, 10], [22, 4], [32, 4], [41, 9], [44, 18], [45, 30], [41, 33], [40, 17], [31, 11], [24, 15], [17, 18], [16, 32]], [[[15, 12], [22, 7]], [[30, 7], [39, 12]]]);
  const carreDos = (c, H) => c.piece(DOS_CARRE, sh(H, 0.84), 4, 1);
  function carrefrange(c, H) {
    front(c, H, FRANGE, [[[17, 10], [27, 7]], [[31, 8], [39, 12]]]);
    c.piece([[40, 17], [45, 19], [45, 34], [41, 35]], H, 2, 1);
    for (const x of [22, 29, 36]) c.ligne([x, 13], [x - 1, 18], sh(H, 0.72));
  }
  function frangelong(c, H) {
    front(c, H, FRANGE, [[[17, 10], [27, 7]], [[31, 8], [39, 12]]]);
    c.piece([[11, 24], [16, 24], [16, 40], [12, 43]], H, 2, 1);
  }
  function queue(c, H) { front(c, H, CAP, [[[17, 11], [26, 7]], [[31, 7], [39, 11]]]); elast(c, 12, 15); }
  const queueDos = (c, H) => c.piece([[14, 12], [5, 15], [1, 28], [3, 42], [9, 50], [12, 40], [10, 29], [16, 20]], H, 3, 2);
  function haute(c, H) { front(c, H, CAP, [[[17, 11], [26, 7]], [[31, 7], [39, 11]]]); elast(c, 17, 6, '#4f9df0'); }
  const hauteDos = (c, H) => c.piece([[19, 8], [14, -4], [6, -6], [0, 4], [-2, 18], [2, 32], [6, 36], [6, 22], [9, 12], [15, 9]], H, 3, 2);
  const FRANGE_COURTE = [...FRANGE.slice(0, -2), [16, 27], [11, 30]];
  function couettes(c, H) { front(c, H, FRANGE_COURTE, [[[17, 10], [27, 7]]]); elast(c, 11, 24); elast(c, 43, 23); }
  function couettesDos(c, H) {
    c.piece([[12, 22], [3, 27], [0, 40], [4, 49], [8, 41], [7, 46], [13, 32]], H, 2, 2);
    c.piece([[42, 21], [50, 27], [53, 40], [49, 49], [46, 40], [46, 45], [41, 30]], sh(H, 0.9), 2, 2);
  }
  function tresse(c, H, x, y, dx, dy, n, noeud = '#e0475a') {
    for (let i = 0; i < n; i++) c.piece(E(x + dx * i + (i % 2 ? 1 : -1) * 0.8, y + dy * i, 3.6, 3.3, 2), i % 2 ? H : sh(H, 1.1), 2, 1);
    elast(c, x + dx * n, y + dy * n, noeud);
    c.piece(E(x + dx * n + dx, y + dy * n + 4, 2.4, 3, 2), H, 1, 1);
  }
  function tresses(c, H) { front(c, H, CAP, [[[17, 11], [26, 7]], [[31, 7], [39, 11]]]); c.ligne([27, 5], [27, 11], sh(H, 0.55)); }
  function tressesDevant(c, H) { tresse(c, H, 12, 30, 0.4, 4.6, 5); tresse(c, H, 41, 29, 0.3, 4.6, 5); }
  const natte = (c, H) => front(c, H, NET, [[[16, 11], [20, 7]], [[29, 7], [38, 10]]]);
  const natteDevant = (c, H) => tresse(c, H, 13, 29, 1.2, 4.6, 6, '#4f9df0');
  const chignon = (c, H) => front(c, H, CAP, [[[16, 13], [25, 8]], [[33, 9], [40, 15]]]);
  function chignonDos(c, H) { c.piece(E(16, 7, 9, 8, 2), H, 3, 2); lum(c, H, [[[10, 5], [16, 2]]]); }
  function chignonhaut(c, H) {
    c.piece(E(26, -1, 9, 7.5, 2), H, 3, 2);
    lum(c, H, [[[20, -3], [26, -6]]]);
    front(c, H, CAP, [[[17, 11], [26, 7]]]);
    c.ligne([21, 4], [32, 4], '#c9497a');
  }
  function macarons(c, H) {
    for (const [x, y] of [[14, 6], [39, 5]]) c.piece(E(x, y, 7, 7, 2), H, 3, 2);
    front(c, H, FRANGE_COURTE, [[[17, 10], [27, 7]]]);
  }
  const emo = (c, H) => front(c, H, [[11, 30], [9, 16], [15, 7], [26, 3], [37, 5], [43, 12], [44, 26], [42, 31], [38, 26], [38, 20], [33, 23], [34, 18], [27, 24], [28, 19], [21, 23], [17, 19], [16, 32], [12, 37]], [[[15, 11], [24, 6]], [[31, 7], [40, 13]], [[26, 12], [31, 16]]]);
  function dreads(c, H) {
    for (const [x0, y0, x1, y1] of [[14, 14, 10, 42], [17, 9, 13, 30], [22, 6, 19, 14], [27, 4, 26, 13], [33, 5, 34, 13], [38, 8, 42, 18], [41, 13, 45, 36], [12, 20, 14, 38]]) {
      c.piece(c.bande([x0, y0], [x1, y1], 2.8, 2.3), H, 2, 1);
    }
  }
  function dreadsDos(c, H) {
    for (const [x0, x1, y1] of [[14, 6, 46], [18, 13, 52], [38, 44, 50], [42, 49, 42], [30, 36, 48]]) c.piece(c.bande([x0, 14], [x1, y1], 3, 2.4), sh(H, 0.82), 2, 1);
  }
  // nom, devant, derrière le corps, par-dessus les habits
  const CHEVEUX = {
    court: ['Court', court], raie: ['Avec raie', raie], brosse: ['En brosse', brosse],
    cote: ['Mèche sur le côté', cote], banane: ['Banane', banane], crete: ['Crête', crete],
    boucle: ['Bouclé', boucle], afro: ['Afro', afro, afroDos], emo: ['Grande mèche', emo],
    chauve: ['Chauve', chauve], couronne: ['Dégarni', couronne], dreads: ['Locks', dreads, dreadsDos],
    carre: ['Carré', carre, carreDos], carrefrange: ['Carré à frange', carrefrange, carreDos], milong: ['Mi-long', milong, milongDos],
    long: ['Long lisse', long, longDos], frangelong: ['Long à frange', frangelong, longDos], ondule: ['Long ondulé', ondule, onduleDos],
    longboucle: ['Long bouclé', longboucle, longboucleDos], queue: ['Queue de cheval', queue, queueDos], haute: ['Queue haute', haute, hauteDos],
    couettes: ['Couettes', couettes, couettesDos], tresses: ['Deux tresses', tresses, null, tressesDevant], natte: ['Tresse de côté', natte, null, natteDevant],
    chignon: ['Chignon', chignon, chignonDos], chignonhaut: ['Chignon haut', chignonhaut], macarons: ['Macarons', macarons],
  };

  /* ---------- Les dessins écrits dans ajouts.py ---------- */
  function teinte(v, C_, P) {
    if (typeof v === 'string') return v === 'C' ? C_ : v === 'P' ? P : v;
    const [k, f] = v;
    if (k === 'C') return sh(C_, f);
    if (k === 'P') return sh(P, f);
    if (k === 'CP') return mix(P, C_, f);
    return mix(C_, OUT, f);
  }
  function motifNomme(nom, col) {
    const blanc = somme(col) < 600 ? '#f4f1f8' : sh(col, 0.62); // sur un tissu clair, motif foncé
    if (nom === 'rayuresv') return (x) => (mod(x, 5) < 2 ? blanc : null);
    if (nom === 'larges') return (x, y) => (mod(y, 8) < 4 ? blanc : null);
    if (nom === 'matelas') return (x, y) => (mod(y, 6) === 0 ? sh(col, 0.72) : mod(y, 6) === 1 ? sh(col, 1.2) : null);
    if (nom === 'pois') return (x, y) => (mod(x + Math.floor(y / 6) * 3, 6) < 2 && mod(y, 6) < 2 ? blanc : null);
    if (nom === 'galon') return (x, y) => (y === 55 || y === 56 ? (mod(x, 4) < 2 ? blanc : '#f8c83a') : null);
    if (nom === 'hawai') {
      return (x, y) => {
        const gx = mod(x + Math.floor(y / 6) * 4, 8), gy = mod(y, 6);
        if ((gx === 2 && gy === 1) || (gx === 1 && gy === 2) || (gx === 3 && gy === 2) || (gx === 2 && gy === 3)) return '#ffe27a';
        if (gx === 2 && gy === 2) return '#e0475a';
        if ((gx === 6 && gy === 4) || (gx === 7 && gy === 5)) return '#3f9a4c';
        return null;
      };
    }
    if (nom === 'plaid') {
      return (x, y) => {
        const a = mod(x, 7), b = mod(y, 7);
        if (a < 2 && b < 2) return sh(col, 0.6);
        if (a < 2 || b < 2) return sh(col, 0.8);
        return a === 4 || b === 4 ? '#f8e0a0' : null;
      };
    }
    return null;
  }
  function jouer(c, ops, C_) {
    for (const op of ops) {
      if (op[0] === 'P') {
        const [, forme, col, ombre, clair, opts = {}] = op;
        const f = Array.isArray(forme) ? forme : forme.e ? E(...forme.e) : c.bande(...forme.s);
        c.piece(f, teinte(col, C_, c.peau), ombre, clair, 't' in opts ? teinte(opts.t, C_, c.peau) : null, opts.b !== false);
      } else if (op[0] === 'L') c.ligne(op[1], op[2], teinte(op[3], C_, c.peau));
      else for (const [x, y] of op[1]) c.p(x, y, teinte(op[2], C_, c.peau));
    }
  }
  const ajout = (ops) => (ops ? (c, col) => jouer(c, ops, col) : null);
  for (const [k, v] of Object.entries(AJ.CHEVEUX)) CHEVEUX[k] = [v.n, ajout(v.devant), ajout(v.dos), ajout(v.dessus)];

  /* ---------- Visage ---------- */
  function visage(c, o) {
    const P = o.peau, iris = o.yeux, pupille = '#1c1420', cil = '#2a1a1e', H = o.ccol;
    const sourcil = somme(H) > 600 ? '#9a94a8' : sh(H, 0.55);
    c.piece(E(14.5, 25.5, 3, 4.2), P, 1, 1, mix(P, OUT, 0.42));
    for (const [x, y] of [[14, 24], [13, 25], [13, 26], [14, 27]]) c.p(x, y, sh(P, 0.72));
    const r = o.regard, femme = o.genre === 'f';
    const ouvert = (x, lg, grand) => {
      const y0 = grand ? 20 : 21;
      if (femme) { c.p(x - 2, y0 - 1, cil); c.p(x + lg, y0 - 1, cil); } // cils : au coin extérieur
      for (let i = 0; i <= lg; i++) c.p(x - 1 + i, y0, cil);
      for (let y = y0 + 1; y < 26 + (grand ? 1 : 0); y++) {
        c.p(x, y, '#ffffff');
        c.p(x + 1, y, y > y0 + 1 ? iris : pupille);
        c.p(x + 2, y, pupille);
      }
      c.p(x + 1, y0 + 2, '#ffffff');
      c.p(x + 1, 25 + (grand ? 1 : 0), sh(iris, 1.35));
    };
    const rieur = (x, lg) => {
      (lg === 4 ? [1, 0, 0, 0, 1] : [1, 0, 0, 1]).forEach((dy, n) => {
        const i = n - 1;
        c.p(x + i, 23 + dy, cil);
        if (i >= 0 && i < lg - 1) c.p(x + i, 22 + dy, cil);
      });
    };
    for (const [x, lg] of [[24, 4], [34, 3]]) {
      if (r === 'normal') ouvert(x, lg);
      else if (r === 'grand') ouvert(x, lg, true);
      else if (r === 'rieur' || (r === 'clin' && x === 34)) rieur(x, lg);
      else if (r === 'clin') ouvert(x, lg);
      else if (r === 'calme') {
        for (let i = -1; i < lg; i++) { c.p(x + i, 22, cil); c.p(x + i, 23, cil); }
        c.p(x + 1, 24, iris);
        c.p(x + 2, 24, pupille);
      } else if (r === 'coeur') {
        for (const [dx, dy] of [[0, 0], [2, 0], [-1, 1], [0, 1], [1, 1], [2, 1], [3, 1], [0, 2], [1, 2], [2, 2], [1, 3]]) c.p(x + dx - (lg === 4 ? 0 : 1), 22 + dy, '#e0304e');
        c.p(x, 23, '#ff9db0');
      }
      if (femme && (r === 'rieur' || r === 'calme' || r === 'clin')) c.p(x - 2, 21, cil);
      if (!femme) for (let i = 1; i < lg; i++) c.p(x + i, r === 'grand' ? 16 : 17, sourcil);
      for (let i = 0; i < lg; i++) c.p(x + i, r === 'grand' ? 17 : 18, sourcil);
      c.p(x + lg, r === 'grand' ? 18 : 19, sourcil);
    }
    for (const [x, y, col] of [[32, 26, sh(P, 0.8)], [33, 27, sh(P, 0.8)], [32, 28, sh(P, 0.72)], [31, 28, sh(P, 0.8)]]) c.p(x, y, col);
    if (femme) {
      for (const x of [20, 21, 22, 36, 37]) {
        c.p(x, 28, mix(P, '#ef6a6a', 0.42));
        c.p(x, 29, mix(P, '#ef6a6a', 0.28));
      }
    }
    const bouche = o.bouche, rouge = femme ? '#b0305a' : '#7a2430';
    const lignes = (rows, x0, y0) => rows.forEach((row, j) => [...row].forEach((ch, i) => {
      const col = ch === 'r' ? rouge : ch === 'w' ? '#ffffff' : ch === 'l' ? '#e0606a' : ch === 's' ? mix(P, '#d8606a', 0.55) : ch === 'd' ? '#4a1018' : null;
      if (col) c.p(x0 + i, y0 + j, col);
    }));
    if (bouche === 'sourire') lignes(['r.......r', '.rrrrrrr.', '..sssss..'], 26, 31);
    else if (bouche === 'grand') lignes(['rrrrrrrrr', '.rwwwwwr.', '..rllr...', '...rr....'], 26, 30);
    else if (bouche === 'surpris') lignes(['.rr.', 'rddr', 'rddr', '.rr.'], 29, 30);
    else if (bouche === 'neutre') lignes(['rrrrrr', '.ssss.'], 27, 32);
    else if (bouche === 'langue') lignes(['rrrrrrrrr', '.r.lll.r.', '...lll...', '....l....'], 26, 31);
    else if (bouche === 'moue') lignes(['..rrrrr..', '.r.....r.'], 26, 31);
    else if (bouche === 'crie') lignes(['.rrrrrr.', 'rwwwwwwr', 'rddddddr', '.rllllr.', '..rrrr..'], 27, 30);
    if (femme && ['sourire', 'neutre', 'moue'].includes(bouche)) for (let x = 28; x < 33; x++) c.p(x, 33, '#e0607a');
  }

  function barbe(c, o) {
    const b = o.barbe, H = o.ccol;
    if (!b) return;
    const t = mix(H, OUT, 0.45);
    if (b === 'courte') {
      c.piece([[16, 29], [21, 31], [26, 30], [31, 31], [36, 30], [41, 27], [40, 35], [34, 40], [25, 40], [19, 36]], H, 2, 1, t);
      for (let x = 27; x < 35; x++) c.p(x, 33, '#7a2430');
    }
    if (b === 'longue') {
      c.piece([[15, 28], [21, 31], [26, 30], [31, 31], [36, 30], [42, 27], [40, 38], [36, 46], [31, 53], [27, 49], [21, 43], [17, 36]], H, 3, 2, t);
      for (let x = 27; x < 35; x++) c.p(x, 33, '#7a2430');
      lum(c, H, [[[22, 37], [27, 45]], [[34, 37], [32, 46]]]);
    }
    if (b === 'bouc') c.piece([[26, 35], [30, 34], [35, 35], [33, 41], [30, 43], [27, 40]], H, 1, 1, t);
    c.piece(b !== 'bouc' ? [[24, 30], [29, 29], [31, 30], [34, 29], [39, 30], [37, 33], [32, 32], [27, 33]] : [[26, 29], [31, 30], [35, 29], [36, 31], [31, 32], [26, 31]], H, 2, 1, t);
  }

  function lunettes(c, o) {
    const l = o.lunettes;
    if (!l) return;
    const col = o.lcol;
    const cadre = (x0, x1, y0, y1, rond, plein) => {
      for (let x = x0; x <= x1; x++) {
        for (let y = y0; y <= y1; y++) {
          const bx = x === x0 || x === x1, by = y === y0 || y === y1;
          if (rond && bx && by) continue;
          if ((bx || by) || (rond && (x === x0 + 1 || x === x1 - 1) && (y === y0 + 1 || y === y1 - 1))) c.p(x, y, col);
          else if (plein) c.p(x, y, plein);
        }
      }
    };
    if (l === 'rondes') { cadre(22, 29, 20, 27, true); cadre(32, 38, 20, 27, true); }
    else if (l === 'carrees') { cadre(21, 29, 20, 27); cadre(32, 39, 20, 27); }
    else if (l === 'soleil') {
      cadre(21, 29, 21, 27, true, '#1d2233');
      cadre(32, 39, 21, 27, true, '#1d2233');
      for (const [x, y] of [[23, 23], [24, 22], [34, 23], [35, 22]]) c.p(x, y, '#8fb0d8');
    } else if (l === 'coeur') {
      for (const x0 of [22, 32]) {
        ['.##.##.', '#--#--#', '#-----#', '.#---#.', '..#-#..', '...#...'].forEach((row, j) => [...row].forEach((ch, i) => {
          if (ch === '#') c.p(x0 + i, 20 + j, '#e0304e');
          else if (ch === '-' && (j === 1 || j === 2) && (i === 1 || i === 2)) c.p(x0 + i, 20 + j, '#ff9db0');
        }));
      }
    }
    for (let x = l !== 'rondes' ? 29 : 30; x < 32; x++) c.p(x, 22, l !== 'coeur' ? col : '#e0304e');
    for (let x = 16; x < 21; x++) c.p(x, 22, l !== 'coeur' ? col : '#e0304e');
  }

  /* ---------- Chapeaux ---------- */
  const DOME = [[11, 17], [12, 11], [17, 6], [25, 3], [33, 4], [40, 7], [43, 12], [43, 17], [28, 15]];
  function casquette(c, K) {
    c.piece(DOME, K, 4, 2);
    for (const [a, b] of [[[27, 4], [22, 10]], [[22, 10], [21, 15]], [[28, 4], [35, 10]], [[35, 10], [36, 15]]]) c.ligne(a, b, sh(K, 0.66));
    c.piece(E(27, 3.5, 3, 1.8), sh(K, 0.8), 0, 0);
    c.piece([[11, 15], [30, 13], [43, 16], [43, 18], [28, 17], [12, 19]], sh(K, 0.78), 0, 0);
    c.piece([[29, 15], [42, 15], [52, 18], [53, 20], [49, 21], [38, 19], [29, 17]], sh(K, 1.08), 3, 1);
  }
  function envers(c, K) {
    c.piece([[12, 17], [2, 19], [1, 22], [8, 23], [16, 20]], sh(K, 0.9), 2, 1);
    c.piece(DOME, K, 4, 2);
    c.piece([[11, 15], [28, 13], [43, 15], [43, 18], [28, 16], [12, 19]], sh(K, 0.78), 0, 0);
    c.piece(E(31, 12, 5, 3), '#f4f1f8', 1, 0);
    c.ligne([28, 12], [34, 12], sh(K, 0.6));
  }
  function bonnet(c, K, pompon) {
    c.piece([[10, 19], [11, 9], [18, 2], [27, 0], [36, 2], [43, 9], [44, 19]], K, 4, 2);
    for (let x = 15; x < 42; x += 4) c.ligne([x, 6], [x, 13], sh(K, 0.8));
    c.piece([[9, 14], [28, 12], [45, 14], [45, 21], [28, 19], [9, 21]], sh(K, 1.18), 3, 1);
    if (pompon) c.piece(E(26, -2, 5.5, 5.5), '#f4f1f8', 2, 1);
  }
  function noel(c) {
    c.piece([[11, 16], [14, 6], [24, 0], [35, 1], [43, 9], [44, 16]], '#d4343e', 4, 2);
    c.piece([[20, 2], [10, 0], [2, 8], [0, 20], [6, 18], [9, 10], [15, 8]], '#d4343e', 3, 2);
    c.piece(E(3, 21, 4.5, 4.5), '#f8f6fc', 2, 1);
    c.piece([[9, 13], [28, 11], [46, 14], [46, 20], [28, 18], [9, 20]], '#f8f6fc', 3, 1);
  }
  function paille(c, K) {
    c.piece(E(27, 15, 26, 6.5), '#e8c06a', 4, 2, null, true, (x, y) => (mod(x + y * 2, 5) === 0 ? '#d4a850' : null));
    c.piece([[15, 14], [16, 5], [22, 1], [34, 1], [39, 5], [40, 14], [28, 17]], '#efcc7a', 4, 2);
    c.piece([[15, 10], [28, 12], [40, 10], [40, 14], [28, 17], [15, 14]], K, 2, 1);
  }
  function hautforme(c, K) {
    c.piece(E(27, 13, 21, 5), '#2c2a38', 3, 2);
    c.piece([[16, 13], [15, -9], [20, -11], [34, -11], [40, -9], [39, 13], [27, 15]], '#2c2a38', 5, 2);
    c.piece([[16, 6], [27, 8], [39, 6], [39, 11], [27, 14], [16, 11]], K, 2, 1);
  }
  function couronneOr(c) {
    c.piece([[14, 13], [13, -1], [19, 5], [22, -3], [27, 4], [32, -4], [35, 5], [42, -1], [41, 13], [28, 11]], '#f8c83a', 4, 2, [130, 80, 20]);
    for (const [x, col] of [[19, '#e0475a'], [27, '#4f9df0'], [35, '#4fbf6a']]) c.piece(E(x, 9, 2, 2), col, 0, 1);
  }
  const bandeau = (c, K) => c.piece([[11, 17], [20, 12], [32, 10], [43, 15], [43, 19], [32, 14], [20, 16], [12, 21]], K, 3, 1);
  function noeud(c, K) {
    for (const pts of [[[20, 6], [10, -1], [8, 10], [18, 9]], [[22, 6], [32, -1], [34, 10], [24, 9]]]) c.piece(pts, K, 3, 2);
    c.piece(E(21, 7, 3, 3), sh(K, 1.2), 1, 1);
  }
  function beret(c, K) {
    c.piece(E(24, 8, 19, 8, 2.2), K, 5, 2);
    c.piece([[23, 1], [22, -4], [25, -4], [26, 1]], K, 1, 1);
  }
  function chatOreilles(c, K) {
    for (const [pts, inner] of [[[[13, 13], [11, -2], [24, 6]], [[15, 10], [14, 2], [20, 6]]], [[[31, 6], [43, -3], [42, 13]], [[34, 7], [40, 2], [40, 10]]]]) {
      c.piece(pts, K, 2, 1);
      c.piece(inner, '#f2a0b0', 0, 0, null, false);
    }
    c.ligne([14, 12], [41, 11], sh(K, 0.7));
  }
  const CHAPEAUX = {
    casquette: ['Casquette', casquette, '#b9a066'], envers: ['À l’envers', envers, '#4f79c4'], bonnet: ['Bonnet', (c, K) => bonnet(c, K), '#3f8f7a'],
    pompon: ['Bonnet à pompon', (c, K) => bonnet(c, K, true), '#c4453f'], noel: ['Père Noël', noel, '#d4343e'], paille: ['Chapeau de paille', paille, '#c4453f'],
    hautforme: ['Haut-de-forme', hautforme, '#8c2f4f'], couronne: ['Couronne', couronneOr, '#f8c83a'], bandeau: ['Bandeau', bandeau, '#e0475a'],
    noeud: ['Nœud', noeud, '#e8547a'], beret: ['Béret', beret, '#a8323e'], chat: ['Oreilles de chat', chatOreilles, '#3a3444'],
  };

  for (const [k, v] of Object.entries(AJ.CHAPEAUX)) CHAPEAUX[k] = [v.n, ajout(v.ops), v.col];

  /* ---------- Habits ---------- */
  const TORSE = [[22, 38], [34, 38], [40, 42], [38, 52], [37, 60], [19, 60], [18, 52], [16, 42]];
  // nom, manches
  const HAUTS = {
    tshirt: ['T-shirt', 'courtes'], mariniere: ['Marinière', 'longues'], pull: ['Pull', 'longues'], roule: ['Col roulé', 'longues'],
    noel: ['Pull de Noël', 'longues'], chemise: ['Chemise', 'longues'], carreaux: ['À carreaux', 'longues'], polo: ['Polo', 'courtes'],
    capuche: ['Sweat à capuche', 'longues'], costume: ['Veste de costume', 'longues'], cuir: ['Blouson en cuir', 'longues'], gilet: ['Gilet', 'longues'],
    maillot: ['Maillot de sport', 'courtes'], debardeur: ['Débardeur', 'sans'], salopette: ['Salopette', 'courtes'], jean: ['Veste en jean', 'longues'],
    robe: ['Robe', 'courtes'], fleurs: ['Robe à fleurs', 'sans'], soiree: ['Robe de soirée', 'sans'], kimono: ['Kimono', 'longues'],
  };
  // épaules plus larges pour l'homme, taille marquée et hanches pour la femme
  const TORSES = {
    h: [[21, 38], [35, 38], [41, 42], [38, 52], [37, 60], [19, 60], [18, 52], [15, 42]],
    f: [[23, 38], [33, 38], [39, 42], [35, 51], [38, 60], [18, 60], [21, 51], [17, 42]],
  };
  for (const [k, v] of Object.entries(AJ.HAUTS)) HAUTS[k] = [v.n, v.manches];
  function motifHaut(k, col) {
    const blanc = '#f4f1f8';
    if (AJ.HAUTS[k]) return motifNomme(AJ.HAUTS[k].motif, col);
    if (k === 'mariniere') return (x, y) => (mod(y, 5) < 2 ? blanc : null);
    if (k === 'carreaux') {
      return (x, y) => (mod(x, 7) < 2 && mod(y, 7) < 2 ? sh(col, 0.66) : mod(x, 7) < 2 || mod(y, 7) < 2 ? sh(col, 0.82) : mod(x, 7) === 4 || mod(y, 7) === 4 ? sh(col, 1.3) : null);
    }
    if (k === 'noel') {
      return (x, y) => {
        if (y >= 45 && y <= 54) {
          if (y === 45 || y === 54) return '#2f8a4c';
          if (y === 46 || y === 53) return mod(x, 2) ? blanc : null;
          return Math.abs(mod(x, 8) - 4) + Math.abs(y - 50) < 3 ? blanc : null;
        }
        return y > 56 && mod(x, 3) === 0 ? blanc : null;
      };
    }
    if (k === 'fleurs') {
      return (x, y) => {
        const gx = mod(x + Math.floor(y / 7) * 3, 7), gy = mod(y, 7);
        if ((gx === 2 && gy === 1) || (gx === 1 && gy === 2) || (gx === 3 && gy === 2) || (gx === 2 && gy === 3)) return blanc;
        if (gx === 2 && gy === 2) return '#f8c83a';
        return null;
      };
    }
    if (k === 'kimono') return (x, y) => (mod(Math.floor(x / 4) + Math.floor(y / 4), 3) === 0 && (mod(x, 4) === 1 || mod(x, 4) === 2) && (mod(y, 4) === 1 || mod(y, 4) === 2) ? '#f4d6de' : null);
    if (k === 'soiree') return (x, y) => (mod(x * 7 + y * 13, 23) === 0 ? sh(col, 1.55) : null);
    return null;
  }

  function buste(c, o) {
    const k = o.haut, col = o.col, P = o.peau;
    const m = motifHaut(k, col), torse = TORSES[o.genre];
    const a = AJ.HAUTS[k];
    if (a) {
      c.piece(torse, teinte(a.base, col, P), 4, 2, null, true, a.base === 'C' ? m : null);
      jouer(c, a.ops, col);
      return;
    }
    let base = col;
    if (k === 'costume' || k === 'gilet') base = '#f4f1f8';
    if (k === 'salopette') base = col !== '#f2bd47' ? '#f2bd47' : '#e0475a';
    if (k === 'debardeur') {
      c.piece(torse, P, 4, 2);
      c.piece([[23, 38], [25, 38], [28, 45], [31, 45], [34, 39], [36, 40], [37, 60], [19, 60], [19, 40]], col, 4, 2);
      return;
    }
    if (k === 'fleurs' || k === 'soiree') {
      c.piece(torse, P, 4, 2);
      c.piece([[22, 39], [25, 39], [28, 43], [31, 43], [34, 39], [36, 40], [38, 52], [37, 60], [19, 60], [18, 50], [20, 41]], col, 4, 2, null, true, m);
      c.piece([[19, 57], [37, 57], [37, 60], [19, 60]], sh(col, 0.7), 0, 0, null, false);
      return;
    }
    c.piece(torse, base, 4, 2, null, true, base === col ? m : null);
    const colRond = (t) => {
      c.piece([[23, 37], [34, 37], [32, 40], [28, 41], [25, 40]], t || sh(col, 0.72), 0, 0);
      c.piece([[25, 37], [32, 37], [31, 39], [28, 40], [26, 39]], sh(P, 0.86), 0, 0, null, false);
    };
    const colChemise = (t) => {
      c.piece([[24, 36], [33, 36], [32, 40], [29, 43], [25, 40]], sh(P, 0.86), 0, 0, null, false);
      c.piece([[22, 38], [25, 37], [29, 43], [24, 44]], t, 0, 0);
      c.piece([[33, 37], [36, 39], [33, 44], [29, 43]], t, 0, 0);
    };
    const boutons = (colB, x, y0) => { for (let y = y0; y < 58; y += 4) { c.p(x, y, colB); c.p(x + 1, y, colB); } };
    const basCote = (t) => { for (let x = 19; x < 38; x++) { c.p(x, 58, t); c.p(x, 59, t); } };
    if (k === 'tshirt') {
      colRond();
      c.piece([[29, 44], [31, 48], [35, 48], [32, 51], [33, 55], [29, 53], [25, 55], [26, 51], [23, 48], [27, 48]], col !== '#f2bd47' ? '#ffe27a' : '#f4f1f8', 0, 0, null, false);
    } else if (k === 'pull' || k === 'mariniere' || k === 'noel') {
      colRond();
      basCote(sh(col, 0.7));
    } else if (k === 'roule') {
      c.piece([[23, 34], [34, 34], [35, 41], [28, 43], [22, 40]], sh(col, 1.14), 2, 1);
      c.ligne([23, 37], [34, 37], sh(col, 0.7));
      basCote(sh(col, 0.7));
    } else if (k === 'chemise' || k === 'carreaux') {
      colChemise(sh(col, 1.3));
      for (let y = 43; y < 58; y++) c.p(30, y, sh(col, 0.66));
      boutons('#f4f1f8', 29, 46);
      for (let x = 21; x < 27; x++) c.p(x, 47, sh(col, 0.62));
    } else if (k === 'polo') {
      colChemise(sh(col, 1.35));
      for (const y of [45, 48]) c.p(29, y, '#f4f1f8');
      c.piece(E(22.5, 48, 2, 2), '#f4f1f8', 0, 0, null, false);
    } else if (k === 'capuche') {
      c.piece([[18, 37], [25, 34], [29, 43], [21, 44]], sh(col, 0.88), 1, 1);
      c.piece([[33, 34], [39, 39], [36, 44], [29, 43]], sh(col, 0.88), 1, 1);
      for (const [x, y1] of [[26, 51], [32, 50]]) c.ligne([x, 43], [x, y1], '#f4f1f8');
      c.piece([[22, 53], [35, 53], [37, 59], [20, 59]], sh(col, 0.9), 0, 1);
      basCote(sh(col, 0.7));
    } else if (k === 'costume') {
      colChemise('#ffffff');
      c.piece([[22, 38], [24, 38], [28, 52], [28, 60], [19, 60], [18, 52], [16, 42]], col, 2, 2);
      c.piece([[34, 38], [40, 42], [38, 52], [37, 60], [31, 60], [31, 52]], col, 3, 0);
      c.ligne([23, 39], [27, 50], sh(col, 1.45));
      c.ligne([35, 39], [31, 50], sh(col, 1.45));
      for (const y of [53, 57]) c.p(29, y, '#f8c83a');
      c.p(21, 47, '#e0475a');
      c.p(22, 47, '#e0475a');
    } else if (k === 'gilet') {
      colChemise('#ffffff');
      c.piece([[21, 39], [24, 39], [29, 50], [34, 40], [37, 40], [37, 59], [29, 61], [19, 59], [18, 48]], col, 3, 2);
      boutons(sh(col, 1.6), 28, 51);
    } else if (k === 'cuir') {
      colRond('#f4f1f8');
      c.piece([[22, 37], [26, 40], [28, 47], [22, 44]], sh(col, 1.3), 0, 0);
      c.piece([[34, 37], [31, 40], [30, 47], [36, 43]], sh(col, 1.3), 0, 0);
      for (let y = 46; y < 59; y++) c.p(29, y, '#c8ccda');
      c.ligne([20, 51], [25, 54], '#c8ccda');
      for (const [x, y] of [[22, 43], [23, 43], [33, 52], [33, 53]]) c.p(x, y, sh(col, 1.9));
      basCote(sh(col, 0.7));
    } else if (k === 'jean') {
      colChemise(sh(col, 1.3));
      for (let y = 43; y < 59; y++) c.p(29, y, sh(col, 0.62));
      boutons('#e8a040', 30, 45);
      for (const x0 of [20, 32]) {
        c.ligne([x0, 47], [x0 + 6, 47], '#e8a040');
        c.ligne([x0, 52], [x0 + 6, 52], sh(col, 0.62));
      }
    } else if (k === 'maillot') {
      colRond('#f4f1f8');
      ['wwwww', '....w', '....w', '...w.', '...w.', '..w..', '..w..', '..w..', '..w..'].forEach((row, j) => [...row].forEach((ch, i) => {
        if (ch === 'w') { c.p(26 + i, 45 + j, '#ffffff'); c.p(27 + i, 45 + j, '#ffffff'); }
      }));
    } else if (k === 'salopette') {
      colRond(sh(base, 0.72));
      for (const x of [21, 34]) c.piece([[x, 38], [x + 2, 38], [x + 3, 48], [x + 1, 48]], col, 0, 0);
      c.piece([[21, 47], [36, 47], [37, 60], [19, 60]], col, 3, 2);
      c.piece([[25, 50], [32, 50], [32, 55], [25, 55]], sh(col, 0.9), 0, 1);
      for (const x of [22, 34]) { c.p(x, 48, '#f8c83a'); c.p(x + 1, 48, '#f8c83a'); }
    } else if (k === 'robe') {
      colRond(sh(col, 1.35));
      c.piece([[19, 55], [37, 55], [37, 58], [19, 58]], sh(col, 1.4), 0, 0);
    } else if (k === 'kimono') {
      c.piece([[24, 36], [33, 36], [32, 40], [29, 45], [25, 40]], sh(P, 0.86), 0, 0, null, false);
      c.ligne([23, 38], [32, 52], '#f4f1f8');
      c.ligne([24, 38], [33, 52], '#f4f1f8');
      c.ligne([35, 38], [29, 46], '#f4f1f8');
      c.piece([[18, 51], [38, 51], [37, 58], [19, 58]], '#f8c83a', 3, 1);
    }
  }

  const BAS = {
    jean: 'Jean', pantalon: 'Pantalon', jogging: 'Jogging', large: 'Pantalon large', short: 'Short', cargo: 'Bermuda à poches',
    jupe: 'Jupe', plissee: 'Jupe plissée', longue: 'Jupe longue', tutu: 'Tutu',
  };
  const CHAUSSURES = {
    baskets: 'Baskets', montantes: 'Baskets montantes', ville: 'Chaussures de ville', bottes: 'Bottes', pluie: 'Bottes de pluie',
    sandales: 'Sandales', ballerines: 'Ballerines', pantoufles: 'Pantoufles lapin',
  };
  Object.assign(BAS, noms(AJ.BAS));
  Object.assign(CHAUSSURES, noms(AJ.CHAUSSURES));
  const ROBES = { robe: 'jupe', fleurs: 'jupe', soiree: 'longue', kimono: 'longue' };
  for (const [k, v] of Object.entries(AJ.HAUTS)) if (v.robe) ROBES[k] = v.robe;
  const JUPES = ['jupe', 'plissee', 'longue', 'tutu', 'mini', 'droite', 'ecossaise'];
  const COURTES = ['short', 'cargo', 'jupe', 'plissee', 'tutu', 'corsaire', 'bain', 'mini', 'droite', 'ecossaise'];
  const PIEDS_NUS = ['sandales', 'ballerines', 'tongs', 'talons']; // sans chaussettes

  function soulier(c, x, y, k, S, P) {
    const bord = somme(S) < 560 ? sh(S, 1.5) : '#b9b6c2';
    const forme = [[x - 5, y - 5], [x + 3, y - 5], [x + 8, y - 2], [x + 9, y + 1], [x + 8, y + 2], [x - 5, y + 2]];
    if (k === 'talons') {
      c.piece([[x - 3, y - 6], [x + 2, y - 6], [x + 4, y - 2], [x - 3, y - 2]], P, 1, 0);
      c.piece([[x - 5, y - 4], [x - 1, y - 4], [x + 3, y - 2], [x + 9, y + 1], [x + 8, y + 2], [x + 2, y + 1], [x - 2, y - 1], [x - 5, y - 1]], S, 1, 1);
      c.piece([[x - 5, y - 1], [x - 2, y - 1], [x - 3, y + 3], [x - 5, y + 3]], sh(S, 0.8), 0, 0);
    } else if (k === 'mocassins') {
      c.piece(forme, S, 2, 1);
      for (let i = -5; i < 9; i++) c.p(x + i, y + 1, sh(S, 0.5));
      c.ligne([x + 1, y - 4], [x + 4, y - 1], sh(S, 1.6));
      c.p(x + 3, y - 2, '#f8c83a');
    } else if (k === 'tongs') {
      c.piece(forme, P, 2, 1);
      for (let i = -5; i < 9; i++) { c.p(x + i, y + 1, sh(S, 0.8)); c.p(x + i, y + 2, sh(S, 0.6)); }
      c.ligne([x + 4, y - 3], [x, y], S);
      c.ligne([x + 4, y - 3], [x + 7, y], S);
    } else if (k === 'sabots') {
      c.piece(E(x + 2, y - 1, 8, 4.6, 2.6), S, 3, 2);
      for (const [a, b] of [[1, -4], [4, -3], [6, -2], [3, -1]]) c.p(x + a, y + b, sh(S, 0.55));
      c.ligne([x - 4, y - 3], [x - 1, y], sh(S, 1.4));
    } else if (k === 'santiags') {
      c.piece([[x - 5, y - 13], [x + 4, y - 11], [x + 4, y - 5], [x + 7, y - 3], [x + 11, y - 1], [x + 9, y + 2], [x - 5, y + 2]], S, 3, 1);
      c.ligne([x - 4, y - 12], [x + 3, y - 10], sh(S, 1.5));
      c.ligne([x - 4, y - 8], [x + 1, y - 6], '#e8bd6c');
      c.ligne([x + 1, y - 6], [x - 3, y - 4], '#e8bd6c');
      for (let i = -5; i < 10; i++) c.p(x + i, y + 1, sh(S, 0.5));
    } else if (k === 'rollers') {
      c.piece([[x - 5, y - 13], [x + 4, y - 13], [x + 4, y - 7], [x + 8, y - 5], [x + 9, y - 2], [x - 5, y - 2]], S, 3, 1);
      c.piece([[x - 5, y - 2], [x + 9, y - 2], [x + 9, y], [x - 5, y]], '#c8ccda', 0, 0);
      for (const dx of [-3, 2, 7]) c.piece(E(x + dx, y + 2.2, 2.4, 2.4), '#2c2a38', 1, 1);
      for (const [a, b] of [[0, -11], [2, -10], [0, -8], [2, -7]]) c.p(x + a, y + b, '#f6f4ee');
    } else if (k === 'baskets' || k === 'montantes') {
      if (k === 'montantes') c.piece([[x - 5, y - 10], [x + 4, y - 10], [x + 4, y - 4], [x - 5, y - 4]], S, 2, 1);
      c.piece(forme, S, 2, 1);
      for (let i = -5; i < 9; i++) c.p(x + i, y + 1, bord);
      const lac = somme(S) < 560 ? '#f6f4ee' : '#9a97a6';
      for (const [a, b] of [[x, y - 4], [x + 2, y - 3], [x + 1, y - 4], [x + 3, y - 3], ...(k === 'montantes' ? [[x, y - 8], [x + 2, y - 7]] : [])]) c.p(a, b, lac);
    } else if (k === 'ville') {
      c.piece(forme, S, 2, 1);
      for (let i = -5; i < 9; i++) c.p(x + i, y + 1, sh(S, 0.55));
      for (const [a, b] of [[x + 3, y - 3], [x + 4, y - 3], [x + 5, y - 2]]) c.p(a, b, sh(S, 1.9));
    } else if (k === 'bottes' || k === 'pluie') {
      c.piece([[x - 5, y - 16], [x + 4, y - 16], [x + 4, y - 5], [x + 8, y - 3], [x + 9, y + 1], [x + 8, y + 2], [x - 5, y + 2]], S, 3, 1);
      c.piece([[x - 5, y - 16], [x + 4, y - 16], [x + 4, y - 13], [x - 5, y - 13]], sh(S, 1.3), 2, 0);
      for (let i = -5; i < 9; i++) c.p(x + i, y + 1, sh(S, 0.5));
      if (k === 'pluie') c.ligne([x - 2, y - 11], [x - 2, y - 4], sh(S, 1.6));
    } else if (k === 'sandales') {
      c.piece(forme, P, 2, 1);
      for (let i = -5; i < 9; i++) { c.p(x + i, y + 1, sh(S, 0.6)); c.p(x + i, y + 2, sh(S, 0.6)); }
      for (let q = -4; q < 2; q++) c.p(x + q, y - 3, S);
      for (let q = 3; q < 7; q++) { c.p(x + q, y - 1, S); c.p(x + q, y, S); }
    } else if (k === 'ballerines') {
      c.piece([[x - 5, y - 2], [x + 3, y - 2], [x + 8, y - 1], [x + 8, y + 2], [x - 5, y + 2]], S, 2, 1);
      c.p(x + 4, y - 1, '#ffffff');
      c.p(x + 5, y - 1, '#ffffff');
    } else if (k === 'pantoufles') {
      c.piece(E(x + 2, y - 1, 8, 4.5, 2.3), S, 3, 2);
      for (const ex of [x + 2, x + 6]) c.piece(E(ex, y - 7, 1.6, 3.6), S, 0, 1);
      c.p(x + 4, y - 2, '#3a2a30');
      c.p(x + 7, y - 2, '#3a2a30');
      c.p(x + 8, y, '#e86a7a');
    }
  }

  function jambes(c, o, assis) {
    let k = o.bas, B = o.bcol;
    const P = o.peau, S = o.scol, sk = o.chauss, robe = Object.hasOwn(ROBES, o.haut);
    if (robe) [k, B] = [ROBES[o.haut], o.col];
    const courte = COURTES.includes(k);
    let mv = ['fleurs', 'kimono', 'soiree', 'pois'].includes(o.haut) ? motifHaut(o.haut, o.col) : null;
    if (k === 'ecossaise') mv = motifNomme('plaid', B);
    const chaussette = '#eeecf4';
    const cuisseMotif = (x0) => (k === 'jean' || k === 'troue' ? (x) => (x === x0 ? sh(B, 1.1) : null) : null);
    if (assis) {
      [[32, 45], [23, 36]].forEach(([hx, kx], i) => {
        const hy = 63 + (i === 0 ? -2 : 0), ky = 71 + (i === 0 ? -3 : 0);
        const larg = k === 'large' ? 1.6 : k === 'slim' || k === 'legging' ? -1.0 : 0;
        c.piece(c.bande([hx, hy], [kx, ky], 5 + larg * 0.5), courte ? P : B, 2, 1);
        if (['short', 'cargo', 'corsaire', 'bain'].includes(k)) c.piece(c.bande([hx, hy], [kx - (k === 'short' ? 3 : 0), ky - (k === 'short' ? 1.5 : 0)], 5.4), B, 2, 1);
        const basLarge = k === 'pattes' ? 6.6 : 4.6 + larg;
        c.piece(c.bande([kx, ky + 1], [kx, ky + 21], courte ? 4.4 : 4.8 + larg * 0.5, courte ? 3.6 : basLarge), courte ? P : B, 2, 1);
        if (k === 'corsaire') c.piece(c.bande([kx, ky + 1], [kx, ky + 11], 4.9, 4.4), B, 2, 1);
        if (k === 'troue') for (const [a, b] of [[-2, 0], [-1, 0], [0, 0], [-1, 1], [0, 9], [1, 9]]) c.p(kx + a, ky + b, P);
        if (k === 'pli') {
          c.ligne([hx, hy - 2], [kx, ky - 2], sh(B, 1.35));
          c.ligne([kx + 1, ky], [kx + 1, ky + 20], sh(B, 1.35));
        }
        if (courte && !PIEDS_NUS.includes(sk)) c.piece(c.bande([kx, ky + 17], [kx, ky + 22], 3.8), chaussette, 2, 0);
        if (k === 'jogging') {
          c.ligne([hx - 1, hy - 1], [kx - 2, ky - 1], '#f4f1f8');
          c.ligne([kx - 2, ky], [kx - 2, ky + 20], '#f4f1f8');
        }
        soulier(c, kx, ky + 26, sk, S, P);
      });
    } else {
      for (const x of [33, 22]) {
        c.pas = o.pas && o.pas[x === 33 ? 0 : 1];
        if (courte) {
          c.piece(c.bande([x, 70], [x, 89], 4.6, 3.6), P, 2, 1);
          if (!PIEDS_NUS.includes(sk)) c.piece(c.bande([x, 83], [x, 89], 3.9), chaussette, 2, 0);
        }
        if (['short', 'cargo', 'corsaire', 'bain'].includes(k)) {
          const basY = { short: 76, cargo: 82, corsaire: 85, bain: 79 }[k];
          c.piece([[x - 6, 62], [x + 6, 62], [x + 5.5, basY], [x - 5.5, basY]], B, 3, 1, null, true, k === 'bain' ? motifNomme('hawai', B) : null);
          if (k === 'cargo') {
            c.piece([[x - 6, 68], [x + 1, 68], [x + 1, 76], [x - 6, 76]], sh(B, 1.1), 1, 1);
            c.ligne([x - 5, 70], [x, 70], sh(B, 0.6));
          } else if (k === 'corsaire') {
            c.ligne([x - 5, 82], [x + 4, 82], sh(B, 0.62));
          } else if (k === 'short') {
            for (let q = -4; q < 3; q++) c.p(x + q, 70, sh(B, 0.62));
          }
        } else if (!courte) {
          if (k === 'large') c.piece([[x - 5.5, 62], [x + 5.5, 62], [x + 8, 92], [x - 8, 92]], B, 4, 1);
          else if (k === 'slim' || k === 'legging') {
            c.piece([[x - 5, 62], [x + 5, 62], [x + 3.4, 91], [x - 3.4, 91]], B, 3, 1);
            if (k === 'legging') c.ligne([x - 2, 65], [x - 1, 88], sh(B, 1.3));
          } else if (k === 'pattes') {
            c.piece([[x - 5, 62], [x + 5, 62], [x + 4, 76], [x + 7.5, 92], [x - 7.5, 92], [x - 4, 76]], B, 4, 1);
          } else if (k !== 'longue') {
            const g = o.genre === 'f' ? 0.7 : 0;
            c.piece([[x - 5.5 + g, 62], [x + 5.5 - g, 62], [x + 4.5 - g, 91], [x - 4.5 + g, 91]], B, 3, 1, null, true, cuisseMotif(x - 2));
          }
          if (k === 'jogging') {
            c.ligne([x - 3, 63], [x - 2, 88], '#f4f1f8');
            c.piece([[x - 5, 86], [x + 5, 86], [x + 4.5, 91], [x - 4.5, 91]], sh(B, 0.75), 1, 0);
          }
          if (k === 'jean' || k === 'troue') {
            c.ligne([x - 4, 89], [x + 4, 89], sh(B, 1.4));
            c.ligne([x - 4, 64], [x, 67], sh(B, 1.4));
          }
          if (k === 'troue') for (const [a, b] of [[-3, 76], [-2, 76], [-1, 76], [0, 76], [-2, 77], [-1, 77], [1, 70], [2, 70], [0, 83], [1, 83]]) c.p(x + a, b, P);
          if (k === 'pli') c.ligne([x, 64], [x, 89], sh(B, 1.35));
        }
        soulier(c, x, 94, sk, S, P);
      }
      c.pas = null;
    }
    // Jupes et taille.
    if (JUPES.includes(k)) {
      if (assis && k === 'mini') {
        c.piece([[17, 56], [37, 56], [42, 63], [41, 68], [35, 69], [29, 67], [17, 64]], B, 3, 2);
      } else if (assis) {
        c.piece([[17, 56], [37, 56], [43, 65], [44, k !== 'longue' ? 72 : 78], [37, k !== 'longue' ? 74 : 82], [30, 70], [17, 66]], B, 3, 2, null, true, mv);
        if (k === 'longue') c.piece([[31, 70], [45, 68], [50, 90], [33, 93], [19, 88], [20, 66]], B, 4, 2, null, true, mv);
      } else if (k === 'jupe') {
        c.piece([[19, 58], [37, 58], [42, 77], [36, 79], [27, 80], [14, 77]], B, 4, 2, null, true, mv);
      } else if (k === 'mini') {
        c.piece([[19, 58], [37, 58], [40, 69], [33, 71], [24, 71], [16, 69]], B, 4, 2);
      } else if (k === 'droite') {
        c.piece([[19, 58], [37, 58], [36, 81], [28, 82], [20, 81]], B, 4, 2);
        c.ligne([30, 72], [30, 81], sh(B, 0.6));
      } else if (k === 'ecossaise') {
        c.piece([[19, 58], [37, 58], [43, 76], [38, 79], [34, 76], [30, 80], [26, 77], [22, 80], [18, 76], [13, 77]], B, 4, 2, null, true, mv);
      } else if (k === 'plissee') {
        c.piece([[19, 58], [37, 58], [43, 76], [38, 79], [34, 76], [30, 80], [26, 77], [22, 80], [18, 76], [13, 77]], B, 4, 2);
        for (const [x, x2] of [[22, 18], [26, 24], [30, 30], [34, 37]]) {
          c.ligne([x, 61], [x2, 76], sh(B, 0.68));
          c.ligne([x + 1, 61], [x2 + 1, 75], sh(B, 1.2));
        }
      } else if (k === 'longue') {
        c.piece([[19, 58], [37, 58], [44, 89], [36, 92], [27, 93], [12, 89]], B, 5, 2, null, true, mv);
        for (const [x, x2] of [[24, 20], [32, 35]]) c.ligne([x, 66], [x2, 89], sh(B, 0.72));
      } else {
        for (const [y0, a, teinte] of [[66, 14, sh(B, 0.85)], [63, 15, B], [60, 13, sh(B, 1.2)]]) {
          c.piece([[28 - 9, 58], [28 + 9, 58], [28 + a, y0 + 4], [28 + a - 4, y0 + 8], [28 + 4, y0 + 4], [28, y0 + 9], [28 - 5, y0 + 4], [28 - a + 3, y0 + 8], [28 - a, y0 + 4]], teinte, 2, 1);
        }
      }
      if (!robe) c.piece([[19, 57], [37, 57], [37, 61], [19, 61]], sh(B, 0.8), 2, 0);
    } else if (!robe) {
      c.piece(k !== 'large' ? [[18, 57], [38, 57], [39, 66], [30, 68], [27, 65], [24, 68], [17, 66]] : [[18, 57], [38, 57], [40, 68], [30, 70], [27, 66], [24, 70], [16, 68]], B, 3, 1);
      if (['jean', 'pantalon', 'cargo', 'short', 'slim', 'pattes', 'troue', 'pli'].includes(k)) {
        c.piece([[19, 57], [37, 57], [37, 60], [19, 60]], ['jean', 'slim', 'troue'].includes(k) ? sh(B, 0.72) : '#4a3424', 1, 0);
        for (const x of [28, 29, 30]) { c.p(x, 58, '#d8dbe6'); c.p(x, 59, '#9aa0b4'); }
      }
      if (k === 'jogging') {
        c.ligne([27, 59], [26, 64], '#f4f1f8');
        c.ligne([31, 59], [32, 63], '#f4f1f8');
      }
    }
  }

  /* ---------- Accessoires et objets ---------- */
  const ACCESSOIRES = { echarpe: 'Écharpe', cravate: 'Cravate', papillon: 'Nœud papillon', collier: 'Collier', casque: 'Casque audio', sac: 'Sac à dos', cape: 'Cape', ailes: 'Ailes' };
  const OBJETS = { tasse: 'Tasse de chocolat', verre: 'Verre d’eau', livre: 'Livre', telephone: 'Téléphone', ballon: 'Ballon', bouquet: 'Bouquet', cadeau: 'Cadeau', sucette: 'Sucette', guitare: 'Guitare', portevoix: 'Porte-voix' };

  Object.assign(ACCESSOIRES, noms(AJ.ACCESSOIRES));
  Object.assign(OBJETS, noms(AJ.OBJETS));
  function parures(c, o) {
    for (const a of o.acc) if (AJ.ACCESSOIRES[a]) jouer(c, AJ.ACCESSOIRES[a].ops, '#f8c83a');
  }

  function accDos(c, o) {
    const a = o.acc;
    if (a.includes('cape')) c.piece([[17, 40], [39, 40], [49, 84], [40, 82], [34, 88], [25, 83], [15, 89], [6, 84]], '#b8323e', 5, 2);
    if (a.includes('ailes')) {
      for (const [s, x] of [[-1, 16], [1, 40]]) {
        c.piece([[x, 44], [x + s * 14, 30], [x + s * 20, 34], [x + s * 18, 44], [x + s * 20, 48], [x + s * 15, 52], [x + s * 16, 57], [x + s * 9, 58], [x + s * 2, 53]], '#e8f4ff', 3, 2, [96, 130, 180]);
        c.ligne([x + s * 3, 46], [x + s * 14, 40], '#a9c8ec');
        c.ligne([x + s * 3, 50], [x + s * 13, 49], '#a9c8ec');
      }
    }
    if (a.includes('sac')) {
      c.piece([[10, 42], [20, 40], [20, 64], [10, 62], [7, 54]], '#3f8f6a', 3, 2);
      c.piece([[8, 52], [14, 52], [14, 60], [9, 59]], sh('#3f8f6a', 0.8), 1, 1);
    }
  }
  function accDevant(c, o) {
    const a = o.acc;
    if (a.includes('sac')) for (const x of [19, 34]) c.piece([[x, 39], [x + 3, 39], [x + 4, 53], [x + 1, 53]], sh('#3f8f6a', 0.9), 0, 1);
    if (a.includes('cape')) {
      c.piece([[20, 37], [36, 37], [35, 40], [28, 42], [21, 40]], '#b8323e', 1, 1);
      c.piece(E(28, 41, 2.6, 2.6), '#f8c83a', 1, 1);
    }
    if (a.includes('cravate')) {
      c.piece([[28, 40], [31, 40], [31, 43], [28, 43]], '#c4344a', 0, 0);
      c.piece([[28, 43], [31, 43], [33, 54], [29, 58], [27, 54]], '#c4344a', 2, 1);
      for (const y of [46, 50]) c.ligne([28, y + 2], [31, y], '#f4f1f8');
    }
    if (a.includes('papillon')) {
      for (const pts of [[[23, 38], [28, 41], [23, 45]], [[35, 38], [30, 41], [35, 45]]]) c.piece(pts, '#c4344a', 1, 1);
      c.piece(E(29, 41.5, 2.2, 2.2), '#e0475a', 0, 0);
    }
    if (a.includes('collier')) {
      for (const [x, y] of [[23, 39], [24, 41], [25, 43], [27, 44], [29, 45], [31, 44], [33, 42], [34, 40]]) { c.p(x, y, '#f8c83a'); c.p(x + 1, y, '#c8902a'); }
      c.piece(E(29.5, 47, 2.4, 2.4), '#4fd0e0', 0, 1);
    }
  }
  function echarpe(c, o) {
    if (!o.acc.includes('echarpe')) return;
    const col = '#c4453f';
    const ray = (x, y) => (mod(x + y, 6) < 2 ? sh(col, 1.55) : null);
    c.piece([[18, 37], [29, 40], [39, 36], [41, 42], [30, 46], [17, 43]], col, 3, 2, null, true, ray);
    c.piece([[21, 44], [28, 45], [27, 60], [21, 59]], col, 3, 1, null, true, ray);
    for (const x of [21, 23, 25, 27]) { c.p(x, 60, col); c.p(x, 61, col); }
  }
  function casque(c, o) {
    if (!o.acc.includes('casque')) return;
    for (const [a, b] of [[[14, 18], [19, 6]], [[15, 18], [20, 6]], [[19, 6], [30, 2]], [[19, 5], [30, 1]], [[30, 2], [40, 8]], [[30, 1], [40, 7]]]) c.ligne(a, b, '#3a3f52');
    c.piece(E(14, 25, 4.6, 7, 2.4), '#e0475a', 2, 1);
    c.piece(E(13.5, 25, 2, 3.6), '#3a3f52', 0, 0, null, false);
    c.piece(E(41.5, 22, 2.2, 6, 2.4), '#e0475a', 1, 1);
  }
  const gant = (c, x, y, P) => c.piece(E(x + 0.5, y + 2.5, 3.4, 3.6, 2.2), P, 2, 1);
  // cote -1 : bras de gauche à l'écran (devant) ; 1 : bras de droite.
  function bras(c, o, cote, assis) {
    const P = o.peau, col = o.col, k = o.haut, manches = HAUTS[k][1];
    // la femme a les épaules plus étroites, l'homme plus larges
    const serre = (o.genre === 'f' ? 1.3 : -0.7) * (cote < 0 ? 1 : -1);
    const ep = cote < 0 ? [18 + serre, 43] : [38 + serre, 43];
    let [coude, main] = assis ? (cote < 0 ? [[14, 55], [27, 61]] : [[41, 53], [40, 61]]) : (cote < 0 ? [[14 + serre, 55], [14 + serre, 66]] : [[42 + serre, 55], [43 + serre, 66]]);
    const obj = o.main, prise = AJ.OBJETS[obj] && AJ.OBJETS[obj].prise;
    if (cote < 0 && (['tasse', 'verre', 'livre', 'telephone', 'cadeau'].includes(obj) || prise === 'poitrine')) [coude, main] = [[12, 56], [21, 58]];
    if (cote < 0 && (['ballon', 'sucette', 'bouquet'].includes(obj) || prise === 'haut')) [coude, main] = [[9, 53], [9, 46]];
    if (obj === 'guitare') [coude, main] = cote < 0 ? [[13, 56], [22, 60]] : [[45, 53], [38, 52]];
    if (cote > 0 && obj === 'portevoix') [coude, main] = [[43, 53], [44, 40]];
    if (cote < 0 && (o.salut || o.hourra)) [coude, main] = [[8, 49], [6, 36]]; // il fait coucou
    if (cote > 0 && o.hourra) [coude, main] = [[48, 49], [50, 36]];
    // les bras se balancent à l'inverse des jambes
    if (o.pas && !(cote < 0 && obj) && obj !== 'guitare' && obj !== 'portevoix') { const b = o.pas[cote < 0 ? 0 : 1][0]; main = [main[0] + b * 0.7, main[1] - Math.abs(b) * 0.4]; coude = [coude[0] + b * 0.3, coude[1]]; }
    let tissu = col;
    if (k === 'gilet') tissu = '#f4f1f8';
    if (k === 'salopette') tissu = col !== '#f2bd47' ? '#f2bd47' : '#e0475a';
    if (AJ.HAUTS[k] && AJ.HAUTS[k].manche) tissu = AJ.HAUTS[k].manche;
    const m = ['mariniere', 'carreaux', 'kimono', 'rayuresv', 'raye', 'rugby', 'doudoune', 'pyjama', 'pois', 'hawai'].includes(k) ? motifHaut(k, col) : null;
    const fin = o.genre === 'f' ? 0.4 : 0; // bras un peu plus fins
    if (manches === 'longues') {
      c.piece(c.bande(coude, main, 3.6 - fin, (k !== 'kimono' ? 3.0 : 5.4) - fin), tissu, 2, 1, null, true, m);
      c.piece(c.bande(ep, coude, 4.6 - fin, 4.0 - fin), tissu, 2, 1, null, true, m);
      const vers = (t) => [main[0] + (coude[0] - main[0]) * t, main[1] + (coude[1] - main[1]) * t];
      c.piece(c.bande(vers(0.18), vers(0.28), 3.6), k === 'costume' || k === 'noel' ? '#f4f1f8' : sh(tissu, 0.7), 0, 0, null, false);
    } else {
      c.piece(c.bande(coude, main, 3.6 - fin, 3.0 - fin), P, 2, 1);
      c.piece(c.bande(ep, coude, 4.4 - fin, 3.8 - fin), manches === 'sans' ? P : tissu, 2, 1, null, true, manches !== 'sans' ? m : null);
      if (manches === 'courtes') c.piece(c.bande([coude[0], coude[1] - 2], coude, 4.1 - fin), sh(tissu, 1.22), 2, 0);
    }
    gant(c, main[0], main[1], P);
  }

  function objet(c, o) {
    const k = o.main, P = o.peau;
    if (!k) return;
    if (AJ.OBJETS[k]) {
      jouer(c, AJ.OBJETS[k].ops, o.col);
    } else if (k === 'tasse') {
      c.piece([[20, 54], [30, 54], [29, 65], [21, 65]], '#e0475a', 3, 1);
      c.piece(E(25, 54, 5, 2), '#6b3f22', 0, 0);
      c.ligne([30, 56], [33, 58], '#e0475a');
      c.ligne([33, 59], [30, 63], '#e0475a');
      for (const [x, y] of [[23, 50], [24, 48], [23, 46], [27, 49], [28, 47]]) c.p(x, y, '#ffffff');
      gant(c, 21, 59, P);
    } else if (k === 'verre') {
      c.piece([[21, 53], [29, 53], [28, 65], [22, 65]], '#bfe8fb', 2, 1, [50, 84, 120]);
      c.piece([[22, 57], [28, 57], [27, 64], [23, 64]], '#5ab4ea', 0, 0, null, false);
      c.p(23, 55, '#ffffff');
      c.p(23, 56, '#ffffff');
      gant(c, 21, 60, P);
    } else if (k === 'livre') {
      c.piece([[18, 50], [33, 52], [33, 66], [18, 64]], '#3f66a8', 3, 2);
      c.piece([[31, 52], [33, 52], [33, 66], [31, 66]], '#f6ecd6', 0, 0);
      c.ligne([21, 55], [28, 56], '#f8c83a');
      c.ligne([21, 58], [26, 59], '#f8c83a');
      gant(c, 19, 60, P);
    } else if (k === 'telephone') {
      c.piece([[20, 49], [28, 49], [28, 64], [20, 64]], '#2c2e3c', 2, 1);
      c.piece([[21, 51], [27, 51], [27, 61], [21, 61]], '#7fd0f0', 0, 1, null, false);
      c.ligne([22, 54], [25, 54], '#ffffff');
      c.ligne([22, 57], [26, 57], '#ffffff');
      gant(c, 19, 59, P);
    } else if (k === 'cadeau') {
      c.piece([[17, 52], [33, 52], [33, 67], [17, 67]], '#3f8f5c', 3, 1);
      c.piece([[23, 52], [27, 52], [27, 67], [23, 67]], '#f8c83a', 0, 0, null, false);
      c.piece([[17, 57], [33, 57], [33, 60], [17, 60]], '#f8c83a', 0, 0, null, false);
      for (const pts of [[[25, 52], [19, 46], [19, 52]], [[25, 52], [31, 46], [31, 52]]]) c.piece(pts, '#f8c83a', 1, 1);
      gant(c, 19, 62, P);
    } else if (k === 'ballon') {
      for (const [a, b] of [[[9, 46], [4, 34]], [[4, 34], [6, 24]], [[6, 24], [1, 16]]]) c.ligne(a, b, '#d8d4e4');
      c.piece(E(1, 3, 11, 13.5), '#e8445a', 4, 3);
      c.piece([[-1, 16], [3, 16], [1, 19]], '#e8445a', 0, 0);
      c.piece(E(-3, -3, 2.4, 3.6), '#ffc0c8', 0, 0, null, false);
    } else if (k === 'sucette') {
      c.ligne([9, 46], [7, 30], '#f4f1f8');
      c.ligne([10, 46], [8, 30], '#f4f1f8');
      c.piece(E(6.5, 24, 8, 8), '#ff7ab0', 3, 2, null, true, (x, y) => (int(Math.hypot(x - 6, y - 24) * 0.9 + Math.atan2(y - 24, x - 6) * 1.6) % 3 === 0 ? '#ffffff' : null));
    } else if (k === 'bouquet') {
      c.piece([[3, 36], [16, 36], [10, 52], [8, 52]], '#e8c99a', 3, 1);
      for (const [x, y, col] of [[4, 32, '#e0475a'], [10, 27, '#f8c83a'], [16, 32, '#ff9ac0'], [9, 35, '#9b7fe0'], [3, 26, '#ff9ac0'], [15, 25, '#e0475a']]) {
        c.piece(E(x, y, 3.8, 3.8), col, 1, 1);
        c.p(int(x), int(y), '#fff2a8');
      }
      for (const [x, y] of [[7, 39], [13, 39], [10, 38]]) c.piece(E(x, y, 2.4, 2), '#3f9a4c', 0, 1);
      gant(c, 8, 45, P);
    } else if (k === 'guitare') {
      c.piece(c.bande([30, 57], [50, 44], 2.2), '#7a4a28', 1, 1);
      c.piece([[47, 41], [54, 39], [55, 45], [50, 48]], '#7a4a28', 1, 1);
      c.piece(E(24, 61, 10, 10), '#e0983c', 3, 2);
      c.piece(E(32, 55.5, 7.5, 7.5), '#e0983c', 2, 2);
      c.piece(E(27, 59, 3.4, 3.4), '#5a3018', 0, 0);
      c.ligne([20, 64], [50, 44], '#f4f1f8');
      gant(c, 21, 58, P);
      gant(c, 39, 49, P);
    } else if (k === 'portevoix') {
      c.piece([[35, 29], [40, 28], [42, 36], [36, 35]], '#5c7ab6', 2, 1);
      c.piece([[39, 28], [53, 20], [55, 24], [56, 42], [54, 45], [41, 36]], '#e4ebf7', 3, 2);
      c.piece(E(54.5, 32.5, 4.6, 13, 2.2), '#6f8fca', 3, 2);
      c.piece(E(55, 33, 2.4, 9, 2.2), '#33487c', 0, 0, null, false);
      c.piece(E(54.5, 33, 1.6, 2.6), '#e4ebf7', 0, 0, null, false);
      gant(c, 44, 37, P);
    }
  }

  /* ---------- Les choix proposés ---------- */
  const { PEAUX, CCOLS, YCOLS, TISSUS } = AJ;
  const REGARDS = { normal: 'Normal', grand: 'Grands yeux', rieur: 'Rieur', clin: 'Clin d’œil', calme: 'Calme', coeur: 'Amoureux' };
  const BOUCHES = { sourire: 'Sourire', grand: 'Grand sourire', crie: 'Qui chante', surpris: 'Surpris', langue: 'Langue tirée', neutre: 'Sérieux', moue: 'Boudeur' };
  const BARBES = { moustache: 'Moustache', bouc: 'Bouc', courte: 'Barbe courte', longue: 'Grande barbe' };
  const LUNETTES = { rondes: 'Rondes', carrees: 'Carrées', soleil: 'De soleil', coeur: 'En cœur' };
  // Qui voit quel choix : 'f', 'h', ou 'u' (les deux).
  function genreDe(cle, v) {
    const table = { cheveux: 'CHEVEUX', haut: 'HAUTS', bas: 'BAS', chauss: 'CHAUSSURES', chapeau: 'CHAPEAUX', acc: 'ACCESSOIRES', main: 'OBJETS' }[cle];
    if (cle === 'barbe') return 'h';
    if (table && AJ[table][v]) return AJ[table][v].g;
    return ['f', 'h'].find((g) => (AJ.GENRES[g][cle] || []).includes(v)) || 'u';
  }
  const femmeParDefaut = (o) => ['haut', 'bas', 'cheveux'].some((cle) => genreDe(cle, o[cle]) === 'f');
  const DEFAUT = {
    genre: null, peau: '#f7c8a2', cheveux: 'court', ccol: '#6b4226', yeux: '#3f6fb4', regard: 'normal', bouche: 'sourire', barbe: null, lunettes: null, lcol: '#3a3f52',
    chapeau: null, hcol: null, haut: 'tshirt', col: '#4a96d8', bas: 'jean', bcol: '#3a5590', chauss: 'baskets', scol: '#e8e6e0', acc: [], main: null,
  };

  // Ce qui vient du serveur est vérifié : seules les valeurs connues sont gardées.
  function propre(spec) {
    const o = { ...DEFAUT, acc: [] };
    if (!spec || typeof spec !== 'object') return { ...o, genre: 'h' };
    const couleur = (v) => typeof v === 'string' && /^#[0-9a-f]{6}$/.test(v);
    for (const k of ['peau', 'ccol', 'yeux', 'lcol', 'col', 'bcol', 'scol']) if (couleur(spec[k])) o[k] = spec[k];
    if (couleur(spec.hcol)) o.hcol = spec.hcol;
    for (const [k, table] of [['cheveux', CHEVEUX], ['regard', REGARDS], ['bouche', BOUCHES], ['barbe', BARBES], ['lunettes', LUNETTES], ['chapeau', CHAPEAUX], ['haut', HAUTS], ['bas', BAS], ['chauss', CHAUSSURES], ['main', OBJETS]]) {
      if (typeof spec[k] === 'string' && Object.hasOwn(table, spec[k])) o[k] = spec[k];
    }
    if (Array.isArray(spec.acc)) o.acc = [...new Set(spec.acc.filter((a) => typeof a === 'string' && Object.hasOwn(ACCESSOIRES, a)))].slice(0, 3);
    o.genre = spec.genre === 'h' || spec.genre === 'f' ? spec.genre : femmeParDefaut(o) ? 'f' : 'h';
    return o;
  }

  // La silhouette femme : le buste (la taille vient de la forme du torse).
  function taille(c) {
    for (const [a, b] of [[[23, 47], [26, 49]], [[30, 49], [33, 47]]]) {
      const n = int(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]))) || 1;
      for (let i = 0; i <= n; i++) {
        const x = int(a[0] + (b[0] - a[0]) * i / n + 0.5), y = int(a[1] + (b[1] - a[1]) * i / n + 0.5);
        if (c.data[((y + DY) * LW + (x + DX)) * 4 + 3]) c.p(x, y, sh(c.get(x, y), 0.74));
      }
    }
  }


  /* ---------- Vu de dos, vu de profil ---------- */
  const teinteTorse = (o) => {
    const a = AJ.HAUTS[o.haut];
    if (a) return [teinte(a.base, o.col, o.peau), a.base === 'C' ? motifHaut(o.haut, o.col) : null];
    return [o.col, motifHaut(o.haut, o.col)];
  };
  const calque = (peau, dessin) => { const c = new C(); c.peau = peau; dessin(c); return c; };
  const coller = (c, k, garder = () => true, dx = 0) => {
    for (let y = 0; y < LH; y++) for (let x = 0; x < LW; x++) {
      const i = (y * LW + x) * 4;
      if (k.data[i + 3] && garder(x - DX, y - DY)) c.brut(x + dx, y, [k.data[i], k.data[i + 1], k.data[i + 2]]);
    }
  };
  function dessinerDos(c, o, assis) {
    const [, devant, dos] = CHEVEUX[o.cheveux], H = o.ccol, P = o.peau;
    bras(c, o, 1, assis);
    bras(c, o, -1, assis);
    jambes(c, o, assis);
    const [col, m] = teinteTorse(o);
    c.piece(TORSES[o.genre], col, 4, 2, null, true, m);
    if (o.genre === 'f') taille(c);
    if (o.haut === 'capuche') c.piece([[19, 38], [37, 38], [34, 48], [28, 51], [22, 48]], sh(col, 0.86), 3, 2);
    c.ligne([28, 41], [28, 57], sh(col, 0.82));
    const a = o.acc;
    if (a.includes('cape')) { c.piece([[18, 39], [38, 39], [47, 82], [39, 80], [33, 86], [24, 81], [16, 87], [9, 82]], '#b8323e', 5, 2); }
    if (a.includes('ailes')) for (const [s_, x] of [[-1, 24], [1, 32]]) {
      c.piece([[x, 44], [x + s_ * 18, 28], [x + s_ * 25, 33], [x + s_ * 22, 44], [x + s_ * 24, 49], [x + s_ * 18, 53], [x + s_ * 19, 59], [x + s_ * 11, 60], [x + s_ * 1, 54]], '#e8f4ff', 3, 2, [96, 130, 180]);
      c.ligne([x + s_ * 3, 46], [x + s_ * 17, 39], '#a9c8ec'); c.ligne([x + s_ * 3, 50], [x + s_ * 16, 49], '#a9c8ec');
    }
    if (a.includes('sac')) {
      c.piece([[19, 40], [37, 40], [39, 46], [38, 61], [18, 61], [17, 46]], '#3f8f6a', 4, 2);
      c.piece([[21, 49], [35, 49], [34, 58], [22, 58]], sh('#3f8f6a', 0.82), 2, 1);
    }
    // La tête vue de derrière : deux oreilles, la nuque, puis les cheveux.
    c.piece(E(13, 26, 3, 4.2), P, 1, 1, mix(P, OUT, 0.42));
    c.piece(E(42, 26, 3, 4.2), P, 1, 1, mix(P, OUT, 0.42));
    c.piece(E(27.5, 23, 15, 17, 2.7), P, 3, 1, mix(P, OUT, 0.78));
    if (dos) dos(c, H);
    const coiffe = [[13, 14], [17, 9], [22, 6], [28, 5], [34, 6], [39, 9], [42, 14], [43, 24], [41, 32], [36, 34], [31, 33], [27, 35], [22, 33], [15, 32], [13, 24]];
    if (o.cheveux === 'couronne') { c.piece([[13, 17], [19, 20], [28, 16], [37, 20], [43, 17], [42, 32], [36, 36], [28, 35], [20, 36], [14, 32]], H, 3, 1); for (const [a_, b_] of [[[21, 22], [19, 33]], [[28, 20], [27, 33]], [[35, 22], [36, 33]]]) c.ligne(a_, b_, sh(H, 0.74)); }
    else if (o.cheveux !== 'chauve') {
      const ton = o.cheveux === 'rase' ? mix(H, P, 0.4) : H;
      c.piece(coiffe, ton, 4, 2);
      if (o.cheveux !== 'rase') for (const [a_, b_] of [[[27, 9], [24, 19]], [[27, 9], [33, 20]], [[18, 14], [16, 24]], [[37, 14], [39, 24]]]) c.ligne(a_, b_, sh(H, 0.78));
      coller(c, calque(P, (k) => devant(k, H)), (x, y) => y < 16 || x < 17 || x > 39);
    }
    if (o.chapeau) { const [, f, defaut] = CHAPEAUX[o.chapeau]; f(c, o.hcol || defaut); }
    casque(c, o);
    const parDessus = CHEVEUX[o.cheveux][3];
    if (parDessus) coller(c, calque(P, (k) => parDessus(k, H)));
    if (o.acc.includes('echarpe')) c.piece([[18, 37], [38, 37], [40, 42], [28, 44], [17, 42]], '#c4453f', 3, 2);
  }
  function dessinerProfil(c, o, assis) {
    const [, devant, dos] = CHEVEUX[o.cheveux], H = o.ccol, P = o.peau, B = o.bcol, S = o.scol;
    const robe = Object.hasOwn(ROBES, o.haut);
    let bas = o.bas, tb = B;
    if (robe) [bas, tb] = [ROBES[o.haut], o.col];
    const [col, m] = teinteTorse(o), a = o.acc;
    if (a.includes('cape')) c.piece([[24, 39], [28, 40], [22, 84], [16, 80], [9, 84], [14, 62]], '#b8323e', 4, 2);
    if (a.includes('ailes')) {
      c.piece([[24, 44], [8, 28], [1, 34], [5, 44], [2, 49], [9, 53], [8, 59], [16, 60], [25, 54]], '#e8f4ff', 3, 2, [96, 130, 180]);
      c.ligne([21, 47], [6, 38], '#a9c8ec'); c.ligne([21, 51], [7, 49], '#a9c8ec');
    }
    if (a.includes('sac')) c.piece([[13, 42], [24, 40], [24, 62], [14, 61], [11, 53]], '#3f8f6a', 3, 2);
    // Jambes : celle de derrière un peu plus sombre.
    const courte = COURTES.includes(bas), jupe = JUPES.includes(bas);
    for (const [dx, ombre] of [[5, 0.78], [0, 1]]) {
      const x = 25 + dx, peau = sh(P, ombre === 1 ? 1 : 0.86), tissu = ombre === 1 ? tb : sh(tb, ombre), soul = ombre === 1 ? S : sh(S, ombre);
      if (assis) {
        // Assis : la cuisse vers l'avant, le mollet qui tombe.
        const hy = 63 - (dx ? 1 : 0), kx = 39 + dx, ky = 67 - (dx ? 1 : 0);
        c.piece(c.bande([26, hy], [kx, ky], 5), courte || jupe ? peau : tissu, 2, 1);
        if (courte) c.piece(c.bande([26, hy], [kx - 3, ky - 1], 5.3), tissu, 2, 1);
        c.piece(c.bande([kx, ky + 1], [kx, ky + 20], courte || jupe ? 4.2 : 4.6, courte || jupe ? 3.6 : 4.4), courte || jupe ? peau : tissu, 2, 1);
        soulier(c, kx, ky + 25, o.chauss, soul, P);
      } else {
        if (courte || jupe) c.piece([[x - 3.5, 62], [x + 3.5, 62], [x + 3, 92], [x - 3, 92]], peau, 2, 1);
        if (!jupe) c.piece([[x - 4.5, 60], [x + 4.5, 60], [x + 4, courte ? 75 : 91], [x - 4, courte ? 75 : 91]], tissu, 3, 1);
        soulier(c, x, 94, o.chauss, soul, P);
      }
    }
    if (jupe && assis) c.piece([[21, 57], [34, 57], [44, 62], [44, bas === 'longue' ? 84 : 70], [37, bas === 'longue' ? 84 : 72], [33, 69], [21, 67]], tb, 3, 2);
    else if (jupe) c.piece([[22, 58], [34, 58], [39, bas === 'longue' ? 88 : 76], [17, bas === 'longue' ? 88 : 77]], tb, 4, 2);
    else c.piece([[21.5, 57], [34.5, 57], [34, 66], [22, 66]], tb, 3, 1);
    // Torse, plus étroit que de face.
    const torse = o.genre === 'f' ? [[23, 38], [32, 38], [34, 42], [37, 48], [33, 53], [34, 60], [22, 60], [24, 50], [21, 42]] : [[22, 38], [33, 38], [36, 44], [35, 60], [21, 60], [20, 44]];
    c.piece(torse, col, 4, 2, null, true, m);
    if (o.haut === 'capuche') c.piece([[18, 37], [26, 37], [25, 47], [20, 45]], sh(col, 0.86), 2, 1);
    // La tête : un peu moins large, avec le nez qui dépasse.
    c.piece([[38, 23], [42, 27], [44, 29], [39, 31]], P, 1, 1, mix(P, OUT, 0.6));
    c.piece(E(28, 23, 13.5, 17, 2.6), P, 3, 1, mix(P, OUT, 0.78));
    c.piece([[39, 24], [42, 27.5], [43, 29], [39, 29.5]], P, 0, 0, mix(P, P, 0.5), false);
    c.piece(E(24, 26, 3, 4.4), P, 1, 1, mix(P, OUT, 0.42));
    for (const [x, y] of [[23, 25], [23, 26], [24, 27]]) c.p(x, y, sh(P, 0.72));
    // Un seul œil visible.
    const cil = '#2a1a1e', sourcil = somme(H) > 600 ? '#9a94a8' : sh(H, 0.55);
    for (let x = 33; x < 38; x++) c.p(x, 21, cil);
    for (let y = 22; y < 26; y++) { c.p(34, y, '#ffffff'); c.p(35, y, y > 22 ? o.yeux : '#1c1420'); c.p(36, y, '#1c1420'); }
    for (let x = 33; x < 38; x++) c.p(x, 18, sourcil);
    const rouge = o.genre === 'f' ? '#b0305a' : '#7a2430';
    for (const [x, y] of [[35, 32], [36, 33], [37, 33], [38, 33], [39, 32]]) c.p(x, y, rouge);
    if (o.genre === 'f') { c.p(31, 28, mix(P, '#ef6a6a', 0.42)); c.p(32, 28, mix(P, '#ef6a6a', 0.42)); c.p(33, 21, cil); }
    if (o.barbe) {
      const courteB = !['longue'].includes(o.barbe);
      c.piece([[29, 33], [34, 30], [41, 31], [41, courteB ? 38 : 46], [35, courteB ? 41 : 52], [28, courteB ? 37 : 40]], H, 3, 1);
      for (const [x, y] of [[36, 33], [37, 33], [38, 33]]) c.p(x, y, rouge);
    }
    if (o.lunettes) {
      const K = o.lcol, plein = o.lunettes === 'soleil';
      if (plein) c.piece([[32, 20], [40, 20], [39, 27], [33, 27]], '#2c2e3c', 1, 1);
      else for (const [a_, b_] of [[[32, 20], [39, 20]], [[39, 20], [39, 27]], [[39, 27], [32, 27]], [[32, 27], [32, 20]]]) c.ligne(a_, b_, K);
      c.ligne([32, 22], [26, 24], K);
    }
    // Les cheveux : l'arrière de la tête couvert, le front dégagé.
    if (dos) coller(c, calque(P, (k) => dos(k, H)), (x) => x < 28);
    if (o.cheveux === 'couronne') c.piece([[15, 22], [22, 24], [24, 34], [18, 36], [15, 30]], H, 3, 1);
    else if (o.cheveux !== 'chauve') {
      const ton = o.cheveux === 'rase' ? mix(H, P, 0.4) : H;
      c.piece([[14, 14], [19, 8], [26, 6], [33, 7], [39, 11], [40, 16], [32, 15], [28, 18], [27, 23], [22, 22], [21, 28], [24, 34], [18, 34], [15, 28]], ton, 3, 2);
      coller(c, calque(P, (k) => devant(k, H)), (x, y) => y < 13 || (x < 22 && y < 64));
    }
    if (o.chapeau) { const [, f, defaut] = CHAPEAUX[o.chapeau]; f(c, o.hcol || defaut); }
    if (o.acc.includes('casque')) { c.piece(E(24, 25, 5, 7, 2.4), '#e0475a', 2, 1); c.ligne([24, 18], [27, 4], '#3a3f52'); }
    if (o.acc.includes('echarpe')) { c.piece([[20, 37], [36, 37], [37, 42], [27, 44], [19, 42]], '#c4453f', 3, 2); c.piece([[31, 42], [36, 42], [35, 55], [30, 54]], '#c4453f', 2, 1); }
    const parDessus = CHEVEUX[o.cheveux][3];
    if (parDessus) coller(c, calque(P, (k) => parDessus(k, H)), (x) => x < 24, 6);
    // Le bras de devant.
    const manches = HAUTS[o.haut][1];
    let tissu = o.col;
    if (o.haut === 'gilet') tissu = '#f4f1f8';
    if (AJ.HAUTS[o.haut] && AJ.HAUTS[o.haut].manche) tissu = AJ.HAUTS[o.haut].manche;
    const ep = [27, 43], coude = assis ? [27, 55] : [26, 55], main = assis ? [38, 60] : [29, 66];
    if (manches === 'longues') {
      c.piece(c.bande(coude, main, 3.6, 3.0), tissu, 2, 1);
      c.piece(c.bande(ep, coude, 4.6, 4.0), tissu, 2, 1);
    } else {
      c.piece(c.bande(coude, main, 3.6, 3.0), P, 2, 1);
      c.piece(c.bande(ep, coude, 4.4, 3.8), manches === 'sans' ? P : tissu, 2, 1);
    }
    gant(c, main[0], main[1], P);
  }

  // Un personnage : ses points (84 x 128) et le point qui se pose sur le sol (ou sur l'assise).
  // vue : 'face', 'profil', 'dos', 'coucou' ou 'hourra' (bras en l'air).
  function dessiner(spec, pose = 'debout', miroir = false, salut = false, vue = 'face', pas = 0) {
    const o = propre(spec), c = new C(), assis = pose === 'assis';
    o.salut = salut;
    // pas : 1 et 3, une jambe devant puis l'autre ; 0 et 2, les pieds joints. En diagonale, comme le sol.
    if (pas % 2) {
      const pente = vue === 'dos' ? -0.4 : 0.4, a = [4, 4 * pente], b = [-4, -4 * pente - 1];
      o.pas = pas === 1 ? [a, b] : [b, a];
    }
    c.peau = o.peau;
    o.hourra = vue === 'hourra';
    if (vue === 'coucou') o.salut = true;
    if (vue === 'hourra') o.main = null;
    if (vue === 'dos' || vue === 'profil') {
      (vue === 'dos' ? dessinerDos : dessinerProfil)(c, o, assis);
      return rendre(c, vue === 'dos' ? !miroir : miroir, assis);
    }
    const [, devant, dos, parDessus] = CHEVEUX[o.cheveux];
    const H = o.ccol;
    accDos(c, o);
    if (dos) dos(c, H);
    const porte = o.main === 'portevoix';
    if (!porte) bras(c, o, 1, assis);
    jambes(c, o, assis);
    buste(c, o);
    if (o.genre === 'f') taille(c);
    accDevant(c, o);
    c.piece(E(27, 23, 15, 17, 2.7), o.peau, 3, 1, mix(o.peau, OUT, 0.78));
    visage(c, o);
    barbe(c, o);
    lunettes(c, o);
    devant(c, H);
    if (o.chapeau) {
      const [, f, defaut] = CHAPEAUX[o.chapeau];
      f(c, o.hcol || defaut);
    }
    casque(c, o);
    echarpe(c, o);
    parures(c, o);
    if (parDessus) parDessus(c, H);
    bras(c, o, -1, assis);
    if (porte) bras(c, o, 1, assis);
    objet(c, o);
    return rendre(c, miroir, assis);
  }
  function rendre(c, miroir, assis) {
    let data = c.data;
    if (miroir) {
      data = new Uint8ClampedArray(c.data.length);
      for (let y = 0; y < LH; y++) for (let x = 0; x < LW; x++) data.set(c.data.subarray((y * LW + x) * 4, (y * LW + x) * 4 + 4), (y * LW + LW - 1 - x) * 4);
    }
    const base = assis ? HANCHE : PIEDS;
    return { data, w: LW, h: LH, ax: miroir ? LW - base[0] : base[0], ay: base[1] };
  }

  // Un personnage tiré au sort. La même graine donne toujours le même.
  function hasard(graine) {
    let t = graine >>> 0;
    const r = () => {
      t = (t + 0x6d2b79f5) >>> 0;
      let x = Math.imul(t ^ (t >>> 15), 1 | t);
      x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
    const un = (list) => list[Math.floor(r() * list.length)];
    const fille = r() < 0.5, genre = fille ? 'f' : 'h';
    // seulement les choix de ce genre (et ceux des deux)
    const pour = (cle, table) => Object.keys(table).filter((v) => ['u', genre].includes(genreDe(cle, v)));
    const o = {
      genre,
      peau: un(PEAUX.slice(1, 11)),
      cheveux: un(pour('cheveux', CHEVEUX)),
      ccol: un(CCOLS.slice(0, 11).concat(CCOLS.slice(0, 11), CCOLS.slice(0, 11), CCOLS.slice(11)))[1],
      yeux: un(YCOLS.slice(0, 7)),
      haut: un(pour('haut', HAUTS)),
      col: un(TISSUS.slice(0, 17)),
      bas: un(pour('bas', BAS)),
      bcol: un(TISSUS.slice(0, 17)), chauss: un(pour('chauss', CHAUSSURES)), scol: un(TISSUS.slice(0, 17)),
      regard: un(['normal', 'normal', 'normal', 'normal', 'normal', ...Object.keys(REGARDS)]),
      bouche: un(['sourire', 'sourire', 'sourire', 'sourire', 'sourire', ...Object.keys(BOUCHES)]),
    };
    if (r() < 0.25) o.lunettes = un(['rondes', 'carrees', 'soleil']);
    if (!fille && r() < 0.28) o.barbe = un(Object.keys(BARBES));
    if (r() < 0.28) o.chapeau = un(pour('chapeau', CHAPEAUX));
    if (r() < 0.3) o.acc = [un(pour('acc', ACCESSOIRES))];
    if (r() < 0.22) o.main = un(pour('main', OBJETS));
    return propre(o);
  }

  const Avatar = {
    LW, LH, DX, DY, dessiner, propre, hasard, genreDe,
    ROBES: ['robe', 'fleurs', 'soiree', 'kimono', ...Object.keys(AJ.HAUTS).filter((k) => AJ.HAUTS[k].robe)],
    PEAUX, CCOLS, YCOLS, TISSUS, REGARDS, BOUCHES, BARBES, LUNETTES, BAS, CHAUSSURES, ACCESSOIRES, OBJETS,
    CHEVEUX: Object.fromEntries(Object.entries(CHEVEUX).map(([k, v]) => [k, v[0]])),
    CHAPEAUX: Object.fromEntries(Object.entries(CHAPEAUX).map(([k, v]) => [k, v[0]])),
    COULEUR_CHAPEAU: Object.fromEntries(Object.entries(CHAPEAUX).map(([k, v]) => [k, v[2]])),
    HAUTS: Object.fromEntries(Object.entries(HAUTS).map(([k, v]) => [k, v[0]])),
  };
  if (typeof module !== 'undefined') module.exports = Avatar;
  else window.Avatar = Avatar;
})();
