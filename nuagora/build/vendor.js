// Copie dans src/vendor/ ce que la page charge : la connexion et les polices.
const fs = require('fs'), path = require('path');
const out = path.join(__dirname, '../src/vendor');
fs.mkdirSync(out, { recursive: true });
for (const [de, vers] of [
  ['@supabase/supabase-js/dist/umd/supabase.js', 'supabase.js'],
  ['@fontsource-variable/fredoka/files/fredoka-latin-wght-normal.woff2', 'fredoka.woff2'],
  ['@fontsource/titan-one/files/titan-one-latin-400-normal.woff2', 'titan-one.woff2'],
]) fs.copyFileSync(path.join(__dirname, '../node_modules', de), path.join(out, vers));
