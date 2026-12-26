const { test } = require('node:test');
const assert = require('node:assert');
const { creerSol } = require('../src/chemin.js');
const Reseau = require('../src/reseau.js');
require('../src/ile/ile.js');
const sol = creerSol(ILE.sol);
const versSol = (x, y) => [y - ILE.oy + (x - ILE.ox) / 2, y - ILE.oy - (x - ILE.ox) / 2];
const libre = (pts) => pts.slice(1).every((p, i) => sol.droit(pts[i], p));

test('on arrive au point de départ', () => assert.notStrictEqual(sol.hauteur(...ILE.depart), null));
test('les ponts mènent aux deux petites îles', () => {
  for (const [x, y] of [[200, 640], [1700, 620]]) {
    const c = sol.chemin(ILE.depart, versSol(x, y)), fin = c.at(-1);
    assert.ok(Math.hypot(fin[0] - versSol(x, y)[0], fin[1] - versSol(x, y)[1]) < 12);
    assert.ok(libre(c)); assert.ok(c.length <= Reseau.POINTS);
  }
});
test('on contourne la fontaine et les maisons', () => {
  for (const [a, b] of [[[960, 640], [960, 790]], [[660, 700], [640, 470]], [[850, 780], [1300, 450]]]) {
    const c = sol.chemin(versSol(...a), versSol(...b));
    assert.ok(c.length > 2 && libre(c));
  }
  assert.strictEqual(sol.hauteur(...versSol(960, 700)), null, 'on ne marche pas dans la fontaine');
});
test('les chemins au hasard ne traversent rien et restent courts à envoyer', () => {
  for (let i = 0; i < 150; i++) {
    const c = sol.chemin(sol.auHasard(0, 0, 3000), sol.auHasard(0, 0, 3000));
    assert.ok(libre(c)); assert.ok(c.length <= Reseau.POINTS);
  }
});
test('chaque place de banc est près du sol', () => {
  for (const s of ILE.sieges) { const f = sol.chemin(ILE.depart, [s.u, s.v]).at(-1); assert.ok(Math.hypot(f[0] - s.u, f[1] - s.v) < 45); }
});
test('ce que les autres envoient est vérifié', () => {
  assert.strictEqual(Reseau.lireMarche({ points: [[1, NaN]] }, 4), null);
  assert.strictEqual(Reseau.lireMarche({ points: Array(500).fill([1, 1]) }, 4), null);
  assert.strictEqual(Reseau.lireMarche({ points: [[1, 2]], siege: 99 }, 4).siege, null);
  assert.strictEqual(Reseau.lirePresence({ pseudo: '  ', pos: [0, 0] }, 4), null);
  assert.strictEqual(Reseau.lirePresence(null, 4), null);
  assert.strictEqual(Reseau.propreTexte(`a\u202e\n  b${'c'.repeat(300)}`, 5), 'a bcc');
  const A = require('../src/avatar.js');
  for (const l of [{ cheveux: 'constructor', haut: '__proto__' }, { acc: 'x', col: 'url(x)' }, { peau: 5, main: {} }]) A.dessiner(A.propre(l));
});
