'use strict';
// La météo de chez soi. Le code postal donne la position (service public geo.api.gouv.fr), puis
// Open-Meteo donne le temps qu'il fait. Seuls la ville et le code postal sortent du logiciel : jamais le nom.
const METEOS = { soleil: 'Soleil', nuages: 'Nuages', pluie: 'Pluie', orage: 'Orage', neige: 'Neige', brouillard: 'Brouillard' };

// Codes météo de l'Organisation météorologique mondiale.
function weatherKind(code) {
  if (code <= 1) return 'soleil';
  if (code <= 3) return 'nuages';
  if (code === 45 || code === 48) return 'brouillard';
  if (code >= 95) return 'orage';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'neige';
  return 'pluie';
}

async function readJson(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`météo ${res.status}`);
  return res.json();
}

const simpleName = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').replace(/\bst\b/g, 'saint').trim();

async function findPlace(city, postcode) {
  if (/^\d{5}$/.test(postcode)) {
    try {
      const towns = await readJson(`https://geo.api.gouv.fr/communes?codePostal=${postcode}&fields=nom,centre`);
      const town = towns.find((t) => simpleName(t.nom) === simpleName(city)) || towns[0];
      if (town?.centre) return { lon: town.centre.coordinates[0], lat: town.centre.coordinates[1], name: town.nom };
    } catch { /* service indisponible : on essaie par le nom de la ville */ }
  }
  // Hors de France, ou code postal inconnu : on cherche la ville par son nom.
  if (!city) return null;
  const found = (await readJson(`https://geocoding-api.open-meteo.com/v1/search?count=1&language=fr&name=${encodeURIComponent(city)}`)).results?.[0];
  return found ? { lat: found.latitude, lon: found.longitude, name: found.name } : null;
}

async function readWeather(place) {
  const { current } = await readJson(`https://api.open-meteo.com/v1/forecast?latitude=${place.lat.toFixed(3)}&longitude=${place.lon.toFixed(3)}&current=temperature_2m,weather_code`);
  return { kind: weatherKind(current.weather_code), temp: Math.round(current.temperature_2m) || 0, place: place.name };
}

function weatherIcon(kind) {
  const ns = 'http://www.w3.org/2000/svg';
  const el = (tag, attrs) => {
    const node = document.createElementNS(ns, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    return node;
  };
  const svg = el('svg', { viewBox: '0 0 24 24', class: 'ciel', 'aria-hidden': 'true' });
  const lines = (d, color, cls, width = 2) => el('path', { d, class: cls, stroke: color, 'stroke-width': width, 'stroke-linecap': 'round', fill: 'none' });
  const cloud = (color) => el('path', { d: 'M7 16a4 4 0 0 1 0-8 5.5 5.5 0 0 1 10.600 1.300A3.400 3.400 0 0 1 17 16z', class: 'ic-nuage', fill: color });
  if (kind === 'soleil') svg.append(el('circle', { cx: 12, cy: 12, r: 5, fill: '#ffd257' }), lines('M12 2v2M12 20v2M2 12h2M20 12h2M4.900 4.900l1.400 1.400M17.700 17.700l1.400 1.400M19.100 4.900l-1.400 1.400M6.300 17.700l-1.400 1.400', '#ffd257', 'ic-rayons'));
  if (kind === 'nuages') svg.append(cloud('#c3cbd9'));
  if (kind === 'pluie') svg.append(cloud('#6fb6ff'), ...[8, 12, 16].map((x) => lines(`M${x} 18l-1 3`, '#6fb6ff', 'ic-goutte')));
  if (kind === 'orage') svg.append(cloud('#c3a6ff'), el('path', { d: 'M12 15l-3 5h3l-1 4 5-6h-3l1-3z', class: 'ic-eclair', fill: '#ffc24b' }));
  if (kind === 'neige') svg.append(cloud('#eaf7ff'), ...[[8, 20], [12, 22], [16, 20]].map(([cx, cy]) => el('circle', { cx, cy, r: 1.4, class: 'ic-flocon', fill: '#eaf7ff' })));
  if (kind === 'brouillard') svg.append(...['M3 7h18', 'M5 11h16', 'M3 15h16', 'M6 19h14'].map((d) => lines(d, '#a9b4b0', 'ic-bande', 2.4)));
  return svg;
}

// Le décor animé derrière la météo. Les places sont fixes et les départs calés sur l'horloge, pour que
// le mouvement ne « saute » pas quand l'accueil est redessiné.
function weatherScene(kind) {
  const scene = document.createElement('div');
  scene.className = `scene ${kind}`;
  scene.setAttribute('aria-hidden', 'true');
  const now = Date.now() / 1000;
  const add = (cls, count, make) => {
    for (let i = 0; i < count; i++) {
      const piece = document.createElement('i');
      piece.className = cls;
      const { dur, shift = 0, ...place } = make(i);
      for (const [k, v] of Object.entries(place)) piece.style.setProperty(k, v);
      piece.style.animationDuration = `${dur}s`;
      piece.style.animationDelay = `-${((now + shift) % dur).toFixed(2)}s`;
      scene.append(piece);
    }
  };
  // Répartition régulière mais sans alignement visible.
  const across = (i) => `${((i * 61.8 + 7) % 100).toFixed(1)}%`;
  if (kind === 'pluie' || kind === 'orage') add('goutte', 22, (i) => ({ left: across(i), dur: 0.75 + (i % 4) * 0.13, shift: i * 0.19 }));
  if (kind === 'orage') add('flash', 1, () => ({ dur: 5 }));
  if (kind === 'neige') add('flocon', 20, (i) => ({ left: across(i), width: `${4 + (i % 3) * 2}px`, height: `${4 + (i % 3) * 2}px`, dur: 3.2 + (i % 5) * 0.7, shift: i * 0.61 }));
  if (kind === 'soleil') { add('soleil-halo', 1, () => ({ dur: 5 })); add('soleil-rayons', 1, () => ({ dur: 18 })); }
  if (kind === 'nuages') add('nuee', 3, (i) => ({ top: `${6 + i * 28}%`, opacity: String(0.3 - i * 0.05), dur: 13 + i * 5, shift: i * 6.3 }));
  if (kind === 'brouillard') add('bande', 4, (i) => ({ top: `${10 + i * 23}%`, dur: 7 + i * 2, shift: i * 2.9 }));
  return scene;
}
