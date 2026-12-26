'use strict';
// Fabrique un élément. Les textes sont toujours posés comme du texte, jamais comme du HTML.
function h(balise, attributs = {}, ...enfants) {
  const el = document.createElement(balise);
  for (const [k, v] of Object.entries(attributs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'value') el.value = v;
    else if (k in el && typeof v === 'boolean') el[k] = v;
    else el.setAttribute(k, v);
  }
  el.append(...enfants.flat(Infinity).filter((x) => x !== null && x !== undefined && x !== false));
  return el;
}
