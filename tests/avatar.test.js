// Les personnages du logiciel doivent être, au pixel près, ceux des maquettes validées (build/salon/avatar.py).
// Demande python3 avec numpy et Pillow.
const { test } = require('node:test'); const assert = require('assert');
const { spawnSync } = require('child_process'); const path = require('path');
const A = require('../src/avatar.js');

function cas() {
  const out = [];
  const ajoute = (spec, pose = 'debout', miroir = false, salut = false) => out.push({ spec: A.propre(spec), pose, miroir, salut });
  // Chaque choix de chaque rubrique, au moins une fois.
  const couleur = (i) => A.TISSUS[i % A.TISSUS.length];
  for (const [cle, table] of [['cheveux', A.CHEVEUX], ['regard', A.REGARDS], ['bouche', A.BOUCHES], ['barbe', A.BARBES], ['lunettes', A.LUNETTES], ['chapeau', A.CHAPEAUX], ['haut', A.HAUTS], ['bas', A.BAS], ['chauss', A.CHAUSSURES], ['main', A.OBJETS]]) {
    Object.keys(table).forEach((k, i) => {
      for (const pose of ['debout', 'assis']) ajoute({ [cle]: k, col: couleur(i), bcol: couleur(i + 5), scol: couleur(i + 9), ccol: A.CCOLS[i % 16][1] }, pose, i % 2 === 1);
    });
  }
  Object.keys(A.ACCESSOIRES).forEach((k) => { ajoute({ acc: [k] }); ajoute({ acc: [k] }, 'assis', true); });
  A.PEAUX.forEach((peau, i) => ajoute({ peau, yeux: A.YCOLS[i % 7], ccol: A.CCOLS[i][1], cheveux: 'chauve' }));
  ajoute({ haut: 'salopette', col: '#f2bd47' }); ajoute({ haut: 'tshirt', col: '#f2bd47' }, 'debout', false, true);
  for (const bas of Object.keys(A.CHAUSSURES)) ajoute({ bas: 'short', chauss: bas, scol: '#2e2c38' });
  for (let i = 0; i < 200; i++) ajoute(A.hasard(i), i % 3 ? 'debout' : 'assis', i % 2 === 0, i % 11 === 0);
  return out;
}

test('les personnages sont identiques aux maquettes', () => {
  const liste = cas();
  const r = spawnSync('python3', [path.join(__dirname, 'avatar_reference.py')], { input: liste.map((c) => JSON.stringify(c)).join('\n') + '\n', maxBuffer: 1 << 30, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const attendus = r.stdout.trim().split('\n').map((l) => JSON.parse(l));
  const faux = [];
  liste.forEach((c, i) => {
    const got = A.dessiner(c.spec, c.pose, c.miroir, c.salut), ref = Buffer.from(attendus[i].px, 'hex');
    let diff = 0;
    for (let k = 0; k < ref.length; k += 4) if (ref[k] !== got.data[k] || ref[k + 1] !== got.data[k + 1] || ref[k + 2] !== got.data[k + 2] || ref[k + 3] !== got.data[k + 3]) diff++;
    if (diff || got.ax !== attendus[i].ax || got.ay !== attendus[i].ay) faux.push({ i, diff, ...c });
  });
  assert.equal(faux.length, 0, `${faux.length} personnages différents sur ${liste.length} : ${JSON.stringify(faux.slice(0, 3))}`);
});
