const fs = require('fs'), path = require('path');
const out = path.join(__dirname, '../src/vendor');
fs.mkdirSync(out, { recursive: true });
fs.copyFileSync(require.resolve('@supabase/supabase-js/dist/umd/supabase.js'), path.join(out, 'supabase.js'));
fs.copyFileSync(require.resolve('@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2'), path.join(out, 'manrope.woff2'));
// Windows n'a pas de drapeaux dans ses smileys : cette petite police (Twemoji, CC-BY 4.0) les dessine.
const flags = path.join(path.dirname(require.resolve('country-flag-emoji-polyfill')), 'TwemojiCountryFlags.woff2');
fs.copyFileSync(flags, path.join(out, 'drapeaux.woff2'));
