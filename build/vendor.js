const fs = require('fs'), path = require('path');
const out = path.join(__dirname, '../src/vendor');
fs.mkdirSync(out, { recursive: true });
fs.copyFileSync(require.resolve('@supabase/supabase-js/dist/umd/supabase.js'), path.join(out, 'supabase.js'));
fs.copyFileSync(require.resolve('@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2'), path.join(out, 'manrope.woff2'));
