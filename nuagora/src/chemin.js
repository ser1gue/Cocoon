'use strict';
/* Le sol de l'île (window.ILE.sol, une grille de hauteurs) et le chemin le plus court pour y marcher. */
(() => {
  const BOUCHE = 255;
  function creerSol({ u0, v0, nu, nv, case: cote, marche, h }) {
    const brut = atob(h), haut = Uint8Array.from(brut, (c) => c.charCodeAt(0));
    const colonne = (u) => Math.floor((u - u0) / cote), rangee = (v) => Math.floor((v - v0) / cote);
    const lire = (i, j) => (i < 0 || j < 0 || i >= nu || j >= nv ? BOUCHE : haut[j * nu + i]);
    const centre = (k) => [u0 + (k % nu + 0.5) * cote, v0 + (Math.floor(k / nu) + 0.5) * cote];
    const hauteur = (u, v) => { const z = lire(colonne(u), rangee(v)); return z === BOUCHE ? null : z; };
    const passe = (i, j, a, b) => { const x = lire(i, j), y = lire(a, b); return x !== BOUCHE && y !== BOUCHE && Math.abs(x - y) <= marche; };

    // La case libre la plus proche d'un point.
    function proche(u, v) {
      let mieux = -1, d = Infinity;
      for (let k = 0; k < haut.length; k++) {
        if (haut[k] === BOUCHE) continue;
        const [a, b] = centre(k), e = (a - u) ** 2 + (b - v) ** 2;
        if (e < d) { d = e; mieux = k; }
      }
      return mieux;
    }
    // Peut-on aller tout droit de a à b ?
    function droit(a, b) {
      const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (cote / 3)) || 1;
      let i = colonne(a[0]), j = rangee(a[1]);
      for (let t = 1; t <= n; t++) {
        const x = colonne(a[0] + (b[0] - a[0]) * t / n), y = rangee(a[1] + (b[1] - a[1]) * t / n);
        if ((x !== i || y !== j) && !passe(i, j, x, y)) return false;
        i = x; j = y;
      }
      return true;
    }
    // Les points à suivre, de « de » à « vers » (ou à la case libre la plus proche). Toujours au moins un point.
    function chemin(de, vers) {
      const depart = proche(...de), but = proche(...vers);
      const cout = new Float32Array(haut.length).fill(Infinity), avant = new Int32Array(haut.length).fill(-1);
      const [bu, bv] = [but % nu, Math.floor(but / nu)];
      const reste = (k) => { const x = Math.abs(k % nu - bu), y = Math.abs(Math.floor(k / nu) - bv); return Math.max(x, y) + 0.414 * Math.min(x, y); };
      // Un tas binaire : la case la plus prometteuse d'abord.
      const tas = [];
      const poser = (f, k) => {
        let i = tas.push([f, k]) - 1;
        while (i && tas[(i - 1) >> 1][0] > tas[i][0]) { const p = (i - 1) >> 1; [tas[p], tas[i]] = [tas[i], tas[p]]; i = p; }
      };
      const prendre = () => {
        const tete = tas[0], fin = tas.pop();
        if (tas.length) {
          tas[0] = fin;
          for (let i = 0; ;) {
            let m = i;
            for (const f of [2 * i + 1, 2 * i + 2]) if (f < tas.length && tas[f][0] < tas[m][0]) m = f;
            if (m === i) break;
            [tas[m], tas[i]] = [tas[i], tas[m]]; i = m;
          }
        }
        return tete;
      };
      cout[depart] = 0; poser(reste(depart), depart);
      while (tas.length) {
        const [f, k] = prendre();
        if (k === but) break;
        if (f > cout[k] + reste(k) + 1e-3) continue;
        const i = k % nu, j = Math.floor(k / nu);
        for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
          const a = i + di, b = j + dj;
          if (!passe(i, j, a, b)) continue;
          if (di && dj && !(passe(i, j, a, j) && passe(i, j, i, b))) continue; // pas de coin coupé
          const n = b * nu + a, c = cout[k] + (di && dj ? 1.414 : 1);
          if (c < cout[n]) { cout[n] = c; avant[n] = k; poser(c + reste(n), n); }
        }
      }
      if (!Number.isFinite(cout[but])) return [centre(depart)];
      const cases = [];
      for (let k = but; k !== -1; k = avant[k]) cases.unshift(centre(k));
      // On garde seulement les virages.
      const points = [cases[0]];
      for (let i = 0; i < cases.length - 1;) {
        let j = cases.length - 1;
        while (j > i + 1 && !droit(cases[i], cases[j])) j--;
        points.push(cases[j]); i = j;
      }
      return points;
    }
    const auHasard = (u, v, rayon) => {
      const libres = [];
      for (let k = 0; k < haut.length; k++) { const [a, b] = centre(k); if (haut[k] !== BOUCHE && Math.hypot(a - u, b - v) < rayon) libres.push(k); }
      return centre(libres[Math.floor(Math.random() * libres.length)]);
    };
    return { hauteur, chemin, droit, auHasard };
  }
  if (typeof module !== 'undefined') module.exports = { creerSol };
  else window.creerSol = creerSol;
})();
