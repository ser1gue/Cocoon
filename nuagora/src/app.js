'use strict';
/* Les écrans : l'entrée (pseudo, mot de passe de l'île, personnage), puis l'île et le tchat. */
(async () => {
  const $ecran = document.getElementById('ecran'), $monde = document.getElementById('monde');
  const garde = {
    lire(cle, sinon) { try { return JSON.parse(localStorage.getItem(`nuagora:${cle}`)) ?? sinon; } catch { return sinon; } },
    ecrire(cle, v) { try { localStorage.setItem(`nuagora:${cle}`, JSON.stringify(v)); } catch { /* tant pis */ } },
  };
  const id = crypto.randomUUID(); // nouveau à chaque ouverture
  const MOTS_MIN = 6;
  let look = Avatar.propre(garde.lire('look', null) || Avatar.hasard(crypto.getRandomValues(new Uint32Array(1))[0]));
  let partie = null;

  const scene = await creerScene($monde, {
    surSol: (point, siege) => partie?.aller(point, siege),
    surJoueur: (qui) => partie?.toucher(qui),
  });

  /* ---------- Mon personnage ---------- */
  function choisirPersonnage(fini) {
    const fermer = () => { boite.close(); boite.remove(); };
    const editeur = editeurAvatar(look, [
      h('button', { type: 'button', class: 'lien', onclick: () => fermer() }, 'Annuler'), h('span', { class: 'espace' }),
      h('button', { type: 'button', class: 'bouton', onclick: () => { look = editeur.look(); garde.ecrire('look', look); fermer(); fini(); } }, 'C’est moi !')]);
    const boite = h('dialog', { class: 'fenetre' }, h('h2', {}, 'Mon personnage'), editeur.element);
    boite.addEventListener('close', () => boite.remove());
    document.body.append(boite);
    boite.showModal();
  }

  /* ---------- L'entrée ---------- */
  function entree() {
    const portrait = h('canvas', { class: 'portrait', 'aria-hidden': 'true' });
    const montrer = () => cadrer(dessin(look, 'debout', false, true), [-10, -16, 62, 101], 2, portrait);
    montrer();
    const pseudo = h('input', { id: 'pseudo', maxlength: Reseau.PSEUDO, autocomplete: 'off', required: true, value: garde.lire('pseudo', ''), placeholder: 'ton prénom ou un surnom' });
    const code = h('input', { id: 'code', maxlength: 40, autocomplete: 'off', required: true, value: garde.lire('code', ''), placeholder: 'le même pour tous' });
    const erreur = h('p', { class: 'erreur', role: 'alert' });
    const bouton = h('button', { type: 'submit', class: 'bouton grand' }, 'Entrer sur l’île');
    const carte = h('form', { class: 'carte', onsubmit: async (e) => {
      e.preventDefault();
      const nom = Reseau.propreTexte(pseudo.value, Reseau.PSEUDO), mot = Reseau.propreTexte(code.value, 40);
      if (!nom) { erreur.textContent = 'Choisis un pseudo.'; pseudo.focus(); return; }
      if (mot.length < MOTS_MIN) { erreur.textContent = `Le mot de passe de l’île doit avoir au moins ${MOTS_MIN} caractères.`; code.focus(); return; }
      garde.ecrire('pseudo', nom); garde.ecrire('code', mot);
      bouton.disabled = true; bouton.textContent = 'On arrive…'; erreur.textContent = '';
      try { await jouer(nom, mot); } catch (err) {
        console.error(err);
        bouton.disabled = false; bouton.textContent = 'Entrer sur l’île'; erreur.textContent = 'Impossible d’entrer. Réessaie.';
      }
    } },
    h('div', { class: 'moi-meme' }, portrait, h('div', {}, h('h1', {}, 'Bienvenue !'),
      h('button', { type: 'button', class: 'bouton second', onclick: () => choisirPersonnage(montrer) }, 'Changer mon personnage'))),
    h('label', { for: 'pseudo' }, 'Pseudo'), pseudo,
    h('label', { for: 'code' }, 'Mot de passe de l’île'), code,
    h('p', { class: 'aide' }, 'Choisissez-le ensemble : ceux qui tapent le même mot arrivent sur la même île.'),
    erreur, bouton);
    $ecran.replaceChildren(h('main', { class: 'entree' },
      h('div', { class: 'gauche' }, h('img', { class: 'logo', src: 'logo-nuagora.png', alt: 'Nuagora' }),
        h('div', { class: 'accroche' }, h('strong', {}, 'La ville au-dessus des nuages'), h('span', {}, 'Premier essai : promène-toi et discute.'))), carte));
    (pseudo.value ? (code.value ? bouton : code) : pseudo).focus();
  }

  /* ---------- Sur l'île ---------- */
  async function jouer(pseudo, code) {
    const pos = scene.sol.auHasard(...ILE.depart, 110);
    const moi = scene.ajouter(id, { pseudo, look, pos });
    scene.suivre(id);
    moi.nom.classList.add('moi');
    let connecte = false;

    const lignes = h('ol', { class: 'lignes' });
    const historique = h('section', { class: 'historique', hidden: true, 'aria-label': 'Historique' }, h('h2', {}, 'Ce qui s’est dit'), lignes);
    const etat = h('p', { class: 'etat', role: 'status' }), combien = h('span', {}, '1');
    const noter = (nom, texte) => {
      const bas = lignes.scrollHeight - lignes.scrollTop - lignes.clientHeight < 30;
      lignes.append(h('li', { class: nom ? '' : 'info' }, nom && h('strong', {}, nom), texte));
      while (lignes.children.length > 200) lignes.firstChild.remove();
      if (bas) lignes.scrollTop = lignes.scrollHeight;
    };
    const compter = () => { combien.textContent = String(scene.joueurs.size); };
    const annoncerEtat = () => { etat.hidden = connecte; etat.textContent = 'Connexion à l’île… Les autres ne te voient pas encore.'; };
    annoncerEtat();

    const reseau = await Reseau.rejoindre({
      code, sieges: ILE.sieges.length,
      moi: { id, etat: () => ({ pseudo: moi.pseudo, look, pos: moi.route ? moi.route.at(-1) : [moi.u, moi.v], siege: moi.route ? moi.but : moi.siege }) },
      evenements: {
        etat: (oui) => { connecte = oui; annoncerEtat(); },
        presents: (la) => {
          for (const [qui, j] of [...scene.joueurs]) if (qui !== id && !la.has(qui)) { scene.retirer(qui); noter(null, `${j.pseudo} est parti(e)`); }
          for (const [qui, j] of la) {
            if (scene.joueurs.has(qui)) { scene.changer(qui, j); scene.placer(qui, j.pos, j.siege); } else { scene.ajouter(qui, j); noter(null, `${j.pseudo} est là`); }
          }
          compter();
        },
        marche: (qui, m) => scene.marcher(qui, m.points, m.siege),
        dit: (qui, texte) => { const j = scene.joueurs.get(qui); if (j) { scene.dire(qui, texte); noter(j.pseudo, texte); } },
        geste: (qui, nom) => scene.faire(qui, nom),
      },
    }).catch((e) => { scene.retirer(id); scene.suivre(null); throw e; });
    // En arrivant : dire où je suis. Le banc a pu être pris entre-temps, l'annonce le corrige.
    moi.arrivee = () => reseau.annoncer();

    partie = {
      aller(point, siege) {
        if (siege !== null && scene.occupant(siege)) siege = null;
        const vers = siege !== null ? [ILE.sieges[siege].u, ILE.sieges[siege].v] : point;
        const points = scene.sol.chemin([moi.u, moi.v], vers);
        // On part d'où l'on est, sauf du banc : là, on se lève d'abord.
        if (moi.siege === null) points[0] = [moi.u, moi.v];
        const envoi = points.slice(0, Reseau.POINTS);
        scene.marcher(id, envoi, siege);
        scene.viser(envoi.at(-1));
        reseau.marche(envoi, siege);
      },
      toucher(qui) { if (qui === id) geste('coucou'); else { champ.value = `${scene.joueurs.get(qui).pseudo}, ${champ.value}`; champ.focus(); } },
    };
    const geste = (nom) => { if (!moi.route) { scene.faire(id, nom); reseau.geste(nom); } };
    const champ = h('input', { class: 'champ', maxlength: Reseau.TEXTE, autocomplete: 'off', placeholder: 'Dis quelque chose…', 'aria-label': 'Message' });
    let dernierMot = 0;
    const parler = (e) => {
      e.preventDefault();
      const texte = Reseau.propreTexte(champ.value, Reseau.TEXTE);
      if (!texte || Date.now() - dernierMot < 500) return;
      if (!reseau.dit(texte)) { etat.hidden = false; etat.textContent = 'Pas encore connecté : ton message n’est pas parti.'; return; }
      dernierMot = Date.now();
      champ.value = '';
      scene.dire(id, texte); noter(moi.pseudo, texte);
    };
    const bHistorique = h('button', { type: 'button', class: 'rond', 'aria-expanded': 'false', onclick: () => { historique.hidden = !historique.hidden; bHistorique.setAttribute('aria-expanded', String(!historique.hidden)); lignes.scrollTop = lignes.scrollHeight; } }, 'Historique');
    $ecran.replaceChildren(
      h('header', { class: 'haut' }, h('img', { class: 'logo', src: 'logo-nuagora.png', alt: 'Nuagora' }), etat,
        h('div', { class: 'droite' }, h('p', { class: 'combien' }, h('i', { 'aria-hidden': 'true' }), combien, ' sur l’île'),
          h('button', { type: 'button', class: 'rond', onclick: async () => {
            partie = null;
            await reseau.quitter();
            scene.suivre(null);
            for (const qui of [...scene.joueurs.keys()]) scene.retirer(qui);
            entree();
          } }, 'Quitter'))),
      historique,
      h('form', { class: 'barre', onsubmit: parler },
        h('button', { type: 'button', class: 'rond', title: 'Faire coucou', onclick: () => geste('coucou') }, '👋 Coucou'),
        h('button', { type: 'button', class: 'rond', title: 'Lever les bras', onclick: () => geste('hourra') }, '🎉 Hourra'),
        champ, h('button', { type: 'submit', class: 'bouton' }, 'Dire'),
        bHistorique,
        h('button', { type: 'button', class: 'rond', onclick: () => choisirPersonnage(() => { scene.changer(id, { pseudo, look }); reseau.annoncer(); }) }, 'Mon personnage')));
    noter(null, 'Clique sur le sol pour marcher, sur un banc pour t’asseoir.');
    champ.focus();
  }

  entree();
})().catch((e) => { console.error(e); document.getElementById('ecran').textContent = 'Nuagora n’a pas pu s’ouvrir. Ferme-le et ouvre-le à nouveau.'; });
