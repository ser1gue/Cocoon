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
  const lines = (d, color, width = 2) => el('path', { d, stroke: color, 'stroke-width': width, 'stroke-linecap': 'round', fill: 'none' });
  const cloud = (color) => el('path', { d: 'M7 16a4 4 0 0 1 0-8 5.5 5.5 0 0 1 10.600 1.300A3.400 3.400 0 0 1 17 16z', fill: color });
  if (kind === 'soleil') svg.append(el('circle', { cx: 12, cy: 12, r: 5, fill: '#ffd257' }), lines('M12 2v2M12 20v2M2 12h2M20 12h2M4.900 4.900l1.400 1.400M17.700 17.700l1.400 1.400M19.100 4.900l-1.400 1.400M6.300 17.700l-1.400 1.400', '#ffd257'));
  if (kind === 'nuages') svg.append(cloud('#c3cbd9'));
  if (kind === 'pluie') svg.append(cloud('#6fb6ff'), lines('M8 18l-1 3M12 18l-1 3M16 18l-1 3', '#6fb6ff'));
  if (kind === 'orage') svg.append(cloud('#c3a6ff'), el('path', { d: 'M12 15l-3 5h3l-1 4 5-6h-3l1-3z', fill: '#ffc24b' }));
  if (kind === 'neige') svg.append(cloud('#eaf7ff'), ...[[8, 20], [12, 22], [16, 20]].map(([cx, cy]) => el('circle', { cx, cy, r: 1.4, fill: '#eaf7ff' })));
  if (kind === 'brouillard') svg.append(lines('M3 7h18M5 11h16M3 15h16M6 19h14', '#a9b4b0', 2.4));
  return svg;
}
