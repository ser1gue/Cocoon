'use strict';
/* Le menu « Mon personnage », repris de Cocoon (src/perso.js). Le dessin lui-même est dans avatar.js. */

// Cadrages, dans les coordonnées du personnage : gauche, haut, droite, bas.
const CADRE = {
  tete: [-3, -14, 57, 66], carte: [-4, -8, 58, 73],
  visage: [-4, -10, 58, 50], barbe: [-4, -10, 58, 56], corps: [0, -6, 56, 101], bas: [4, 50, 50, 101], pieds: [8, 68, 50, 101], objet: [-14, -14, 60, 101],
};
const dessins = new Map();
function dessin(look, pose = 'debout', miroir = false, salut = false, vue = 'face', pas = 0) {
  const cle = `${pose}|${miroir}|${salut}|${vue}|${pas}|${JSON.stringify(look)}`;
  let d = dessins.get(cle);
  if (!d) {
    if (dessins.size > 600) dessins.clear();
    d = Avatar.dessiner(look, pose, miroir, salut, vue, pas);
    dessins.set(cle, d);
  }
  return d;
}
// Le personnage entier dans une toile à sa taille (un point = un pixel).
function toileDe(d) {
  if (!d.toile) {
    d.toile = document.createElement('canvas');
    d.toile.width = d.w; d.toile.height = d.h;
    d.toile.getContext('2d').putImageData(new ImageData(d.data, d.w, d.h), 0, 0);
  }
  return d.toile;
}
// Un morceau du personnage, agrandi sans flou.
function cadrer(d, [x0, y0, x1, y1], zoom, toile = document.createElement('canvas')) {
  toile.width = (x1 - x0) * zoom; toile.height = (y1 - y0) * zoom;
  const ctx = toile.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(toileDe(d), x0 + Avatar.DX, y0 + Avatar.DY, x1 - x0, y1 - y0, 0, 0, toile.width, toile.height);
  return toile;
}
/* ---------- L'aperçu : le personnage sur son tapis ---------- */
const APERCU = { zoom: 4, w: 96, h: 128 }; // en points du personnage
function peindreApercu(toile, look, { assis = false, miroir = false } = {}) {
  const z = APERCU.zoom, d = dessin(look, assis ? 'assis' : 'debout', miroir, !assis);
  toile.width = APERCU.w * z; toile.height = APERCU.h * z;
  const ctx = toile.getContext('2d');
  const cx = toile.width / 2, sol = 118 * z;
  const ovale = (y, rx, ry, couleur) => { ctx.fillStyle = couleur; ctx.beginPath(); ctx.ellipse(cx, y, rx, ry, 0, 0, 2 * Math.PI); ctx.fill(); };
  ovale(sol + 14, 164, 38, '#64c494'); ovale(sol, 164, 38, '#96e4b0'); ovale(sol, 152, 32, '#7ed6a4');
  // Debout, les pieds sur le tapis ; assis, sur un tabouret.
  const hanche = sol - 30 * z;
  if (assis) {
    ctx.fillStyle = '#5a3820'; ctx.fillRect(cx - 7 * z, hanche + 2 * z, 5 * z, sol - hanche - 2 * z); ctx.fillRect(cx + 4 * z, hanche + 2 * z, 5 * z, sol - hanche - 2 * z);
    ovale(hanche + 4 * z, 16 * z, 5 * z, '#27635a'); ovale(hanche + 2 * z, 16 * z, 5 * z, '#3fa894');
  }
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(toileDe(d), Math.round(cx - d.ax * z), (assis ? hanche : sol) - d.ay * z, d.w * z, d.h * z);
}

/* ---------- L'éditeur ---------- */
const ONGLETS = [['visage', 'Visage'], ['cheveux', 'Cheveux'], ['hauts', 'Hauts'], ['bas', 'Bas'], ['chaussures', 'Chaussures'], ['chapeaux', 'Chapeaux'], ['accessoires', 'Accessoires'], ['objets', 'Objets']];
const noms = (table) => Object.entries(table);
const couleurs = (liste) => liste.map((c) => (Array.isArray(c) ? c : ['Couleur', c]));
const GENRES = [['h', 'Homme'], ['f', 'Femme']];
const pourCeGenre = (genre, cle, v) => ['u', genre].includes(Avatar.genreDe(cle, v));
// Passer d'Homme à Femme (ou l'inverse) : ce qui n'existe pas de l'autre côté revient à un choix simple.
function changerGenre(look, genre) {
  const femme = genre === 'f';
  const garde = (cle, v, sinon) => (pourCeGenre(genre, cle, v) ? v : sinon);
  return {
    ...look,
    genre,
    // la coiffure de départ suit le choix, pour que la différence se voie tout de suite
    cheveux: look.cheveux === (femme ? 'court' : 'long') ? (femme ? 'long' : 'court') : garde('cheveux', look.cheveux, femme ? 'long' : 'court'),
    haut: garde('haut', look.haut, 'tshirt'),
    bas: garde('bas', look.bas, 'jean'),
    chauss: garde('chauss', look.chauss, 'baskets'),
    chapeau: look.chapeau && garde('chapeau', look.chapeau, null),
    barbe: femme ? null : look.barbe,
    acc: look.acc.filter((a) => pourCeGenre(genre, 'acc', a)),
  };
}
// Ce que montre un onglet : des rangées de vignettes et des rangées de couleurs.
function contenuOnglet(onglet, look) {
  const duGenre = (cle, table) => noms(table).filter(([v]) => pourCeGenre(look.genre, cle, v));
  const choix = (titre, cle, table, cadre, aucun, essai = {}) => ({
    titre, cle, cadre,
    liste: [...(aucun ? [[null, aucun]] : []), ...duGenre(cle, table)].map(([v, nom]) => ({ v, nom, spec: { ...look, ...essai, [cle]: v } })),
  });
  // « libre » : en plus des pastilles, on peut choisir n'importe quelle couleur.
  const teinte = (titre, cle, liste, actuel = look[cle], libre = cle !== 'peau') => ({ titre, cle, couleurs: couleurs(liste), actuel, libre });
  switch (onglet) {
    case 'visage': return [teinte('Peau', 'peau', Avatar.PEAUX), choix('Regard', 'regard', Avatar.REGARDS, 'visage'), teinte('Couleur des yeux', 'yeux', Avatar.YCOLS),
      choix('Bouche', 'bouche', Avatar.BOUCHES, 'visage'), ...(look.genre === 'h' ? [choix('Barbe et moustache', 'barbe', Avatar.BARBES, 'barbe', 'Aucune')] : []), choix('Lunettes', 'lunettes', Avatar.LUNETTES, 'barbe', 'Aucunes')];
    case 'cheveux': return [choix('Coiffure', 'cheveux', Avatar.CHEVEUX, 'visage', null, { chapeau: null }), teinte('Couleur', 'ccol', Avatar.CCOLS)];
    case 'hauts': return [choix('Haut ou robe', 'haut', Avatar.HAUTS, 'corps', null, { main: null }), teinte('Couleur', 'col', Avatar.TISSUS)];
    case 'bas': return [choix('Bas', 'bas', Avatar.BAS, 'bas', null, { haut: Avatar.ROBES.includes(look.haut) ? 'tshirt' : look.haut, main: null }), teinte('Couleur', 'bcol', Avatar.TISSUS)];
    case 'chaussures': return [choix('Chaussures', 'chauss', Avatar.CHAUSSURES, 'pieds', null, { bas: 'short', haut: 'tshirt' }), teinte('Couleur', 'scol', Avatar.TISSUS)];
    case 'chapeaux': return [choix('Chapeau', 'chapeau', Avatar.CHAPEAUX, 'visage', 'Aucun'), ...(look.chapeau ? [teinte('Couleur', 'hcol', Avatar.TISSUS, look.hcol || Avatar.COULEUR_CHAPEAU[look.chapeau])] : [])];
    case 'accessoires': return [{ titre: 'Accessoires', cle: 'acc', cadre: 'corps', plusieurs: true, note: 'Trois au plus', liste: duGenre('acc', Avatar.ACCESSOIRES).map(([v, nom]) => ({ v, nom, spec: { ...look, acc: [v], main: null } })) }];
    default: return [choix('Objet à la main', 'main', Avatar.OBJETS, 'objet', 'Rien')];
  }
}

// { element, look() }. « pied » : les boutons du bas (Continuer, Enregistrer…).
function editeurAvatar(depart, pied = []) {
  let look = Avatar.propre(depart), onglet = 'cheveux', miroir = false, assis = false;
  const memoire = {}; // ce qu'on portait avant de changer de genre, pour le retrouver
  const genres = h('div', { class: 'perso-genre', role: 'group', 'aria-label': 'Homme ou femme' });
  const apercu = h('canvas', { class: 'perso-apercu', role: 'img', 'aria-label': 'Aperçu de votre avatar' });
  const corps = h('div', { class: 'perso-choix' });
  const barre = h('div', { class: 'perso-onglets', role: 'tablist' });
  const peindre = () => peindreApercu(apercu, look, { assis, miroir });
  const changer = (cle, v) => {
    if (cle === 'acc') look.acc = look.acc.includes(v) ? look.acc.filter((a) => a !== v) : [...look.acc, v].slice(-3);
    else look = { ...look, [cle]: v, ...(cle === 'chapeau' ? { hcol: null } : {}) };
    peindre(); montrer();
  };
  const basculer = (genre) => {
    if (genre === look.genre) return;
    memoire[look.genre] = look;
    const avant = memoire[genre];
    look = avant ? { ...avant, peau: look.peau, yeux: look.yeux, ccol: look.ccol } : changerGenre(look, genre);
    peindre(); montrer();
  };
  const tirer = () => Avatar.hasard(crypto.getRandomValues(new Uint32Array(1))[0]);
  function montrer() {
    const defile = corps.scrollTop;
    genres.replaceChildren(...GENRES.map(([g, nom]) => h('button', { type: 'button', 'aria-pressed': String(look.genre === g), 'data-genre': g, onclick: () => basculer(g) }, nom)));
    barre.replaceChildren(...ONGLETS.map(([k, nom]) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(k === onglet), 'data-onglet': k, onclick: () => { onglet = k; corps.scrollTop = 0; montrer(); } }, nom)));
    corps.replaceChildren(...contenuOnglet(onglet, look).flatMap((rang) => {
      const titre = h('div', { class: 'perso-titre' }, h('h3', {}, rang.titre), h('span', { class: 'doux petit' }, rang.note || (rang.liste && rang.liste.length > 8 ? `${rang.liste.length} au choix` : '')));
      if (rang.couleurs) {
        const pastilles = rang.couleurs.map(([nom, c], i) => {
          const b = h('button', { type: 'button', class: 'perso-teinte', title: nom === 'Couleur' ? `${rang.titre} ${i + 1}` : nom, 'aria-label': nom === 'Couleur' ? `${rang.titre} ${i + 1}` : nom, 'aria-pressed': String(rang.actuel === c), onclick: () => changer(rang.cle, c) });
          b.style.background = c;
          return b;
        });
        if (rang.libre) {
          const perso = !!rang.actuel && !rang.couleurs.some(([, c]) => c === rang.actuel);
          const champ = h('input', { type: 'color', 'aria-label': `${rang.titre} : autre couleur`, value: rang.actuel || '#808080',
            // pendant le choix, seul le personnage change ; les vignettes suivent à la fin
            oninput: (e) => { look = { ...look, [rang.cle]: e.target.value }; peindre(); }, onchange: (e) => changer(rang.cle, e.target.value) });
          const autre = h('label', { class: `perso-teinte autre${perso ? ' choisie' : ''}`, title: 'Autre couleur' }, champ);
          if (perso) autre.style.background = rang.actuel;
          pastilles.push(autre);
        }
        return [titre, h('div', { class: 'perso-couleurs' }, pastilles)];
      }
      return [titre, h('div', { class: 'perso-vignettes' }, rang.liste.map(({ v, nom, spec }) => {
        const choisi = rang.plusieurs ? look.acc.includes(v) : (look[rang.cle] ?? null) === v;
        return h('button', { type: 'button', class: 'perso-vignette', title: nom, 'aria-label': nom, 'aria-pressed': String(choisi), 'data-choix': `${rang.cle}:${v}`, onclick: () => changer(rang.cle, v) },
          cadrer(dessin(Avatar.propre(spec)), CADRE[rang.cadre], 2));
      }))];
    }));
    corps.scrollTop = defile;
  }
  const bouton = (texte, onclick, classe = '') => h('button', { type: 'button', class: `bouton second ${classe}`, onclick }, texte);
  const asseoir = bouton('S’asseoir', () => { assis = !assis; asseoir.textContent = assis ? 'Se lever' : 'S’asseoir'; peindre(); });
  const element = h('div', { class: 'perso' },
    h('div', { class: 'perso-gauche' }, apercu,
      h('div', { class: 'perso-outils' }, bouton('↻ Tourner', () => { miroir = !miroir; peindre(); }), asseoir,
        bouton('🎲 Au hasard', () => {
          let tire = tirer();
          while (tire.genre !== look.genre) tire = tirer(); // le hasard respecte Homme / Femme
          look = tire; peindre(); montrer();
        }, 'hasard'))),
    h('div', { class: 'perso-droite' }, genres, barre, corps, pied.length ? h('div', { class: 'perso-pied' }, pied) : null));
  peindre(); montrer();
  return { element, look: () => Avatar.propre(look) };
}

