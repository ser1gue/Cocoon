// Fabrique src/smileys-data.js à partir de la liste officielle des émojis (paquet unicode-emoji-json).
// Seuls ceux que Windows 10 sait dessiner sont gardés (Emoji 12.1 et avant).
const fs = require('fs'), path = require('path');
const groups = require('unicode-emoji-json/data-by-group.json');
const all = new Map(groups.map((g) => [g.name, g.emojis.filter((e) => Number(e.emoji_version) <= 12.1)]));
const of = (name) => all.get(name).map((e) => e.emoji);
const words = (s) => s.trim().split(/\s+/);
const isHeart = (e) => /heart/.test(e.slug) && !/face|cat|eyes|suit/.test(e.slug);
const faces = all.get('Smileys & Emotion').filter((e) => !isHeart(e)).map((e) => e.emoji);
const hearts = [...all.get('Smileys & Emotion').filter(isHeart).map((e) => e.emoji), '💑', '💏', '🥰', '😍', '😘'];
const party = words('🎉 🎊 🥳 🎂 🍰 🧁 🎈 🎁 🎀 🎄 🎅 🤶 🦌 ⛄ 🎆 🎇 ✨ 🕯️ 🍾 🥂 🍻 🎃 👻 🐰 🥚 🐣 💐 🌹 💍 💒 👰 🤵 👶 🍼 🏆 🥇 🎵 🎶 💃 🕺');
const sky = words('☀️ 🌤️ ⛅ 🌥️ ☁️ 🌦️ 🌧️ ⛈️ 🌩️ 🌨️ ❄️ ☃️ ⛄ 🌬️ 💨 🌪️ 🌫️ ☔ ☂️ 💧 💦 🌊 🌈 🌂 ⚡ 🔥 🌡️ 🌙 🌛 🌜 🌚 🌝 🌞 ⭐ 🌟 🌠 ☄️ 🌌 🌅 🌄');
// Le cadenas et les signes utiles d'abord : c'est ce qu'on cherche pour habiller un texte.
const signs = words('🔒 🔓 🔐 🔑 🗝️ 📌 📍 📣 📢 🔔 🔕 ✅ ☑️ ✔️ ❌ ⚠️ ❓ ❗ ‼️ 💬 🗨️ 💭 🏠 🏡 📅 📆 ⏰ ⌛ 📞 ☎️ 📱 ✉️ 📧 📷 📸 🎤 🎧 🎮 💡 🔍 🛒 💶 💳 🚗');
const objects = [...new Set([...signs, ...of('Objects'), ...of('Symbols')])];
const tabs = [
  ['😀', 'Visages', faces],
  ['❤️', 'Cœurs', [...new Set(hearts)]],
  ['👍', 'Gestes et personnes', of('People & Body')],
  ['🎉', 'Fêtes', party],
  ['🍎', 'À table', of('Food & Drink')],
  ['🐶', 'Animaux et nature', of('Animals & Nature')],
  ['☀️', 'Météo et ciel', sky],
  ['⚽', 'Loisirs', of('Activities')],
  ['✈️', 'Voyages et lieux', of('Travel & Places')],
  ['🔒', 'Objets et signes', objects],
  ['🏁', 'Drapeaux', of('Flags')],
];
const out = `'use strict';\n// Fichier fabriqué par build/smileys.js : ne pas le modifier à la main.\nconst SMILEYS = [\n${tabs.map(([icon, title, list]) => `  [${JSON.stringify(icon)}, ${JSON.stringify(title)}, ${JSON.stringify(list.join(' '))}],`).join('\n')}\n];\n`;
fs.writeFileSync(path.join(__dirname, '../src/smileys-data.js'), out);
console.log(tabs.map(([, t, l]) => `${t} ${l.length}`).join(', '), `${Math.round(out.length / 1024)} ko`);
