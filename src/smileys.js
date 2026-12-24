'use strict';
/* Le choix des smileys : dans les discussions, et dans les textes que l'administrateur écrit.
   La liste vient de smileys-data.js. Chargé avant app.js : ici, seulement des déclarations. */

// Insère à l'endroit du curseur, et prévient la zone qu'elle a changé.
function insererSmiley(input, smiley) {
  const start = input.selectionStart ?? input.value.length, end = input.selectionEnd ?? start;
  const next = input.value.slice(0, start) + smiley + input.value.slice(end);
  if (input.maxLength > 0 && next.length > input.maxLength) return;
  input.value = next;
  input.setSelectionRange(start + smiley.length, start + smiley.length);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

function choixSmileys(choisir, extra = '') {
  const title = h('p', { class: 'categorie' });
  const grid = h('div', { class: 'grille-smileys' });
  const tabs = h('div', { class: 'onglets', role: 'tablist' }, SMILEYS.map(([icon, name], i) =>
    h('button', { type: 'button', role: 'tab', title: name, 'aria-label': name, onclick: () => show(i) }, icon)));
  function show(i) {
    const [, name, list] = SMILEYS[i];
    localStorage.setItem('smileys:onglet', String(i));
    title.textContent = name;
    [...tabs.children].forEach((t, j) => t.setAttribute('aria-selected', String(i === j)));
    grid.replaceChildren(...list.split(' ').map((s) => h('button', { type: 'button', onclick: () => choisir(s) }, s)));
    grid.scrollTop = 0;
  }
  const last = Number(localStorage.getItem('smileys:onglet'));
  show(SMILEYS[last] ? last : 0);
  const box = h('div', { class: `smileys ${extra}` }, tabs, title, grid);
  // Le texte garde son curseur pendant qu'on choisit (la barre de défilement reste utilisable).
  box.addEventListener('mousedown', (e) => { if (e.target.closest('button')) e.preventDefault(); });
  return box;
}

// Sous un champ de texte : « Ajouter un smiley ».
function champSmileys(label) {
  const input = label.querySelector('input, textarea');
  const holder = h('div', { class: 'smiley-champ' });
  const toggle = h('button', { type: 'button', class: 'lien', 'aria-expanded': 'false', onclick: () => {
    const open = holder.querySelector('.smileys');
    if (open) open.remove(); else holder.append(choixSmileys((s) => insererSmiley(input, s)));
    toggle.setAttribute('aria-expanded', String(!open));
  } }, ico('smiley'), 'Ajouter un smiley');
  holder.append(toggle);
  return [label, holder];
}

// Le panneau de la discussion, au-dessus de la zone d'écriture.
function fermerSmileys() {
  const open = document.querySelector('.smileys.flottant');
  if (!open) return false;
  open.remove();
  const button = document.querySelector('.smiley-bouton');
  button?.classList.remove('ouvert');
  button?.setAttribute('aria-expanded', 'false');
  return true;
}
function basculerSmileys(form, input) {
  if (fermerSmileys()) return;
  form.append(choixSmileys((s) => { insererSmiley(input, s); input.focus(); }, 'flottant'));
  const button = form.querySelector('.smiley-bouton');
  button.classList.add('ouvert');
  button.setAttribute('aria-expanded', 'true');
}
document.addEventListener('mousedown', (e) => { if (!e.target.closest?.('.smileys, .smiley-bouton')) fermerSmileys(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && fermerSmileys()) e.preventDefault(); }, true);
