// Recopie le calendrier des fêtes (src/fetes-data.js) dans la migration du serveur.
const fs = require('fs');
const path = require('path');
const { JOURS } = require('../src/fetes-data.js');

const fichier = path.join(__dirname, '..', 'serveur', '009-version-a0.sql');
const lignes = [...JOURS].map(([nom, [mois, jour]]) => `(${mois},${jour},'${nom.replace(/'/g, "''").replace(/’/g, "''")}')`);
const paquets = [];
for (let i = 0; i < lignes.length; i += 8) paquets.push(`  ${lignes.slice(i, i + 8).join(',')}`);
const sql = `-- début du calendrier\ninsert into private.fetes (mois, jour, prenom) values\n${paquets.join(',\n')};\n-- fin du calendrier`;
const avant = fs.readFileSync(fichier, 'utf8');
fs.writeFileSync(fichier, avant.replace(/-- début du calendrier[\s\S]*-- fin du calendrier/, () => sql));
console.log(`${lignes.length} prénoms`);
