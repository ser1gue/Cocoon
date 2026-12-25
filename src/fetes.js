'use strict';
/* Les grands jours et les alertes : anniversaires, fêtes du prénom, la fenêtre qui s'ouvre en grand puis se
   range toute seule, et la page « Urgence ». Chargé avant app.js : ici, seulement des déclarations. */

// L'âge fêté aujourd'hui, sinon null. Né un 29 février : fêté le 28 les autres années.
function anniversaire(p, jour = new Date()) {
  if (!p?.birthday) return null;
  const [a, m, j] = p.birthday.split('-').map(Number);
  const bissextile = new Date(jour.getFullYear(), 1, 29).getDate() === 29;
  const jj = m === 2 && j === 29 && !bissextile ? 28 : j;
  if (jour.getMonth() + 1 !== m || jour.getDate() !== jj || jour.getFullYear() <= a) return null;
  return jour.getFullYear() - a;
}
function estSaFete(p, jour = new Date()) {
  const f = Fetes.jourDeFete(p.full_name, p.pseudo);
  return Boolean(f) && f[0] === jour.getMonth() + 1 && f[1] === jour.getDate();
}
function celebrations() {
  const famille = [...S.people.values()].sort(byName);
  return {
    anniversaires: famille.map((p) => ({ p, age: anniversaire(p) })).filter((x) => x.age !== null),
    fetes: famille.filter((p) => estSaFete(p)),
  };
}
const liste = (noms) => (noms.length > 1 ? `${noms.slice(0, -1).join(', ')} et ${noms.at(-1)}` : noms[0]);
const prenomDe = (p) => p.pseudo;
function phraseAnniversaire({ p, age }) {
  return p.id === S.me ? `Joyeux anniversaire ${prenomDe(p)} !` : `${prenomDe(p)} fête ses ${age} ans !`;
}
const phraseFetes = (fetes, aussi) => (fetes.length === 1 && fetes[0].id === S.me ? `Bonne fête ${prenomDe(fetes[0])} !`
  : `C’est ${aussi ? 'aussi ' : ''}la fête de ${liste(fetes.map(prenomDe))}`).replace(/fête de (?=[AEIOUYÉÈ])/, 'fête d’');
// Une tête ronde : la photo, sinon l'avatar, sinon l'initiale.
function rondDe(p, classe = '') {
  const el = avatar(p, 'mini');
  el.classList.add('rond-tete', ...(classe ? [classe] : []));
  return el;
}

/* ---------- Sur l'accueil ---------- */
function carteAnniversaire() {
  const { anniversaires } = celebrations();
  if (!anniversaires.length) return null;
  const autres = anniversaires.filter((x) => x.p.id !== S.me);
  const texte = anniversaires.length === 1 ? phraseAnniversaire(anniversaires[0])
    : `${liste(anniversaires.map((x) => prenomDe(x.p)))} fêtent leur anniversaire !`;
  const souhaiter = () => {
    const cid = generalId();
    S.drafts.set(cid, `Joyeux anniversaire ${liste(autres.map((x) => prenomDe(x.p)))} ! 🎉`);
    openConversation(cid);
  };
  return h('div', { class: 'carte-anniv' },
    h('span', { class: 'portrait-fete' }, rondDe(anniversaires[0].p), h('span', { class: 'gateau', 'aria-hidden': 'true' }, '🎂')),
    h('div', { class: 'dire' }, h('p', { class: 'etq' }, 'Anniversaire aujourd’hui'), h('p', { class: 'gros', title: texte }, texte)),
    autres.length > 0 && h('button', { type: 'button', class: 'souhaiter', onclick: souhaiter }, '🎉 Souhaiter'));
}

/* ---------- La grande fenêtre : les alertes réunies, qui se rangent toutes seules ---------- */
// L'annonce à montrer : récente (deux jours), ou pas encore vue sur cet ordinateur.
function annonceAMontrer() {
  const texte = setting('annonce');
  if (!texte || texte.toLocaleLowerCase('fr') === setting('soustitre').toLocaleLowerCase('fr')) return null;
  const date = S.settings.annonce_date || texte;
  const recente = Date.now() - Date.parse(date) < DEUX_JOURS;
  return recente || localStorage.getItem(`annonce-montree:${S.me}`) !== date ? texte : null;
}
function signatureAnnonce() {
  const qui = person(S.settings.annonce_par), quand = Date.parse(S.settings.annonce_date);
  if (!qui && !quand) return null;
  const jours = quand ? daysAgo(new Date(quand)) : null;
  const date = jours === null ? '' : jours <= 0 ? 'aujourd’hui' : jours === 1 ? 'hier' : `le ${new Date(quand).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}`;
  return { qui, date };
}
let fenetreOuverte = null;
// contenu : { annonce, anniversaires, fetes }. Rien à dire : pas de fenêtre.
function fenetreAlertes({ annonce, anniversaires = [], fetes = [] }) {
  if (!annonce && !anniversaires.length && !fetes.length) return Promise.resolve();
  fenetreOuverte?.fermer();
  const signe = annonce && signatureAnnonce();
  if (annonce) localStorage.setItem(`annonce-montree:${S.me}`, S.settings.annonce_date || annonce);
  const duree = Math.min(9000, 4000 + Math.max(0, (annonce?.length || 0) - 80) * 40);
  const temps = h('i');
  const boite = h('div', { class: 'grande-fenetre', role: 'alertdialog', 'aria-label': 'Alertes de la famille' },
    annonce && h('div', { class: 'ga-annonce' }, h('span', { class: 'rond' }, ico('annonce')), h('p', { class: 'etq' }, 'Annonce de la famille'),
      h('p', { class: `ga-texte ${annonce.length > 90 ? 'long' : ''}` }, annonce), signe && h('p', { class: 'ga-qui' }, [signe.qui ? `Envoyée par ${prenomDe(signe.qui)}` : 'Envoyée', signe.date].filter(Boolean).join(' · '))),
    anniversaires.map((x) => h('div', { class: 'ga-anniv' }, rondDe(x.p), h('div', {}, h('p', { class: 'etq' }, 'Anniversaire aujourd’hui'), h('p', { class: 'gros' }, `${phraseAnniversaire(x)} 🎂`)))),
    fetes.length > 0 && h('div', { class: 'ga-fete' }, h('span', { class: 'rond', 'aria-hidden': 'true' }, '🌟'), h('p', {}, phraseFetes(fetes, annonce || anniversaires.length))),
    h('div', { class: 'ga-temps' }, temps));
  // Un « popover » passe au-dessus de tout, même d'une fenêtre ouverte.
  const voile = h('div', { class: 'voile-alertes', popover: 'manual' }, boite);
  document.body.append(voile);
  voile.showPopover();
  return new Promise((fini) => {
    let range = false, minuterie = null;
    const fermer = () => { if (!range) { range = true; clearTimeout(minuterie); voile.remove(); fenetreOuverte = null; fini(); } };
    // Elle remonte en rapetissant jusqu'à la bannière de l'accueil.
    const ranger = () => {
      clearTimeout(minuterie);
      if (range) return;
      const cible = document.querySelector(annonce ? '.carte-annonce' : anniversaires.length ? '.carte-anniv' : '.zone');
      const de = boite.getBoundingClientRect(), a = cible?.getBoundingClientRect();
      voile.animate([{ backgroundColor: 'rgba(8, 11, 18, .84)' }, { backgroundColor: 'rgba(8, 11, 18, 0)' }], { duration: 500, fill: 'forwards' });
      const geste = boite.animate(a?.width ? [{ transform: 'none', opacity: 1 }, { opacity: 0.9, offset: 0.55 },
        { transform: `translate(${a.left + a.width / 2 - de.left - de.width / 2}px, ${a.top + a.height / 2 - de.top - de.height / 2}px) scale(${a.width / de.width}, ${a.height / de.height})`, opacity: 0 }]
        : [{ opacity: 1 }, { opacity: 0 }], { duration: 700, easing: 'cubic-bezier(.5, 0, .3, 1)', fill: 'forwards' });
      geste.onfinish = () => { fermer(); if (cible) cible.animate([{ boxShadow: '0 0 0 3px var(--accent)' }, { boxShadow: '0 0 0 0 transparent' }], { duration: 900 }); };
    };
    fenetreOuverte = { fermer };
    boite.animate([{ transform: 'scale(.92)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 300, easing: 'ease-out' });
    temps.animate([{ width: '100%' }, { width: '0%' }], { duration: duree, fill: 'forwards' });
    minuterie = setTimeout(ranger, duree);
    voile.addEventListener('click', ranger);
  });
}
// Au démarrage : tout ce qu'il y a à dire aujourd'hui, réuni.
function alertesDuDemarrage() {
  if (!S || S.mood === 'dnd') return Promise.resolve();
  const { anniversaires, fetes } = celebrations();
  return fenetreAlertes({ annonce: annonceAMontrer(), anniversaires, fetes });
}
// Une annonce qui arrive pendant que le logiciel est ouvert. Fenêtre réduite : on la montre au retour.
let annonceEnAttente = false;
function grandeAnnonce() {
  if (document.visibilityState !== 'visible') { annonceEnAttente = true; return; }
  annonceEnAttente = false;
  if (S && S.mood !== 'dnd' && setting('annonce')) fenetreAlertes({ annonce: setting('annonce') });
}
document.addEventListener('visibilitychange', () => { if (annonceEnAttente && S) grandeAnnonce(); });

/* ---------- Urgence ---------- */
const SECOURS = [['15', 'SAMU'], ['17', 'Police'], ['18', 'Pompiers'], ['112', 'Urgence en Europe']];
function urgencePage() {
  const copier = (texte, quoi) => h('button', { type: 'button', class: 'copier', 'aria-label': `Copier ${quoi}`,
    onclick: () => navigator.clipboard.writeText(texte).then(() => toast('Copié'), () => toast('Sélectionnez le texte pour le copier')) }, 'Copier');
  const ligne = (valeur, classe, vide, quoi) => (valeur ? h('p', {}, h('span', { class: classe }, valeur), copier(valeur, quoi)) : h('p', { class: 'vide-contact' }, vide));
  return h('div', { class: 'contenu urg' },
    ecrit('p', 'urgence.intro', 'Tous les contacts de la famille, à portée de main en cas d’urgence.', { class: 'urg-intro' }),
    h('div', { class: 'urg-secours' }, SECOURS.map(([n, nom]) => h('div', { class: 'secours' }, h('strong', {}, n), h('span', {}, nom)))),
    h('div', { class: 'urg-liste' }, [...S.people.values()].sort(byName).map((p) => h('div', { class: 'urg-fiche' }, rondDe(p, 'grande'),
      h('div', { class: 'infos' }, h('h3', {}, fullName(p), h('small', {}, `${p.city || ''} ${p.postcode || ''}`.trim())),
        ligne(p.phone, 'tel', 'Téléphone non renseigné', `le numéro de ${fullName(p)}`),
        ligne(p.contact_email, 'mail', 'E-mail non renseigné', `l’e-mail de ${fullName(p)}`))))));
}
