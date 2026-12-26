'use strict';
/* Les autres joueurs. Tous ceux qui tapent le même mot de passe partagent un canal en direct :
   la présence dit qui est là (pseudo, personnage, position au repos), les messages disent qui marche et qui parle.
   Rien n'est gardé sur le serveur. Ce qui arrive des autres est toujours vérifié avant d'être utilisé. */
(() => {
  const PSEUDO = 16, TEXTE = 140, POINTS = 60;
  const nombre = (n) => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) < 5000;
  const point = (p) => Array.isArray(p) && p.length === 2 && p.every(nombre);
  // eslint-disable-next-line no-control-regex
  const propreTexte = (t, max) => (typeof t === 'string' ? [...t.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim()].slice(0, max).join('') : '');
  const siege = (i, n) => (Number.isInteger(i) && i >= 0 && i < n ? i : null);

  function lirePresence(m, sieges) {
    const pseudo = propreTexte(m?.pseudo, PSEUDO);
    if (!pseudo || !point(m.pos)) return null;
    return { pseudo, look: m.look && typeof m.look === 'object' ? m.look : {}, pos: m.pos, siege: siege(m.siege, sieges) };
  }
  function lireMarche(m, sieges) {
    if (!Array.isArray(m?.points) || !m.points.length || m.points.length > POINTS || !m.points.every(point)) return null;
    return { points: m.points, siege: siege(m.siege, sieges) };
  }

  async function salon(code) {
    const mot = code.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();
    const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`nuagora:${mot}`)));
    return `nuagora-essai:${[...h].map((b) => b.toString(16).padStart(2, '0')).join('')}`;
  }

  // evenements : { etat(connecte), presents(Map id → joueur), marche(id, m), dit(id, texte), geste(id, nom) }
  async function rejoindre({ code, moi, sieges, evenements }) {
    const db = window.supabase.createClient(CONFIG.url, CONFIG.key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
    const canal = db.channel(await salon(code), { config: { broadcast: { self: false }, presence: { key: moi.id } } });
    let connecte = false, ferme = false, minuteur = null, dernier = 0;
    const etat = (oui) => { if (connecte !== oui) { connecte = oui; evenements.etat(oui); } };
    // La position au repos, pour ceux qui arriveront plus tard. Trois secondes au moins entre deux envois.
    function annoncer() {
      clearTimeout(minuteur);
      minuteur = setTimeout(() => {
        if (!connecte || ferme) return;
        dernier = Date.now();
        const { pseudo, look, pos, siege: s } = moi.etat();
        canal.track({ pseudo, look, pos, siege: s }).catch(() => {});
      }, Math.max(0, dernier + 3000 - Date.now()));
    }
    const envoyer = (event, payload) => {
      if (!connecte) return false;
      canal.send({ type: 'broadcast', event, payload: { ...payload, id: moi.id } }).catch(() => {});
      return true;
    };
    const recevoir = (event, lire) => canal.on('broadcast', { event }, ({ payload }) => { if (typeof payload?.id === 'string' && payload.id !== moi.id) lire(payload.id, payload); });
    recevoir('marche', (id, p) => { const m = lireMarche(p, sieges); if (m) evenements.marche(id, m); });
    recevoir('dit', (id, p) => { const t = propreTexte(p.texte, TEXTE); if (t) evenements.dit(id, t); });
    recevoir('geste', (id, p) => { if (['coucou', 'hourra'].includes(p.nom)) evenements.geste(id, p.nom); });
    canal.on('presence', { event: 'sync' }, () => {
      const la = new Map();
      for (const [id, liste] of Object.entries(canal.presenceState())) {
        const j = id !== moi.id && lirePresence(liste.at(-1), sieges);
        if (j) la.set(id, j);
      }
      evenements.presents(la);
    });
    canal.subscribe((statut) => {
      if (ferme) return;
      etat(statut === 'SUBSCRIBED');
      if (statut === 'SUBSCRIBED') { dernier = 0; annoncer(); }
    });
    return {
      annoncer,
      marche: (points, s) => envoyer('marche', { points: points.map((p) => p.map((n) => Math.round(n * 10) / 10)), siege: s }),
      dit: (texte) => envoyer('dit', { texte }),
      geste: (nom) => envoyer('geste', { nom }),
      quitter: () => { ferme = true; clearTimeout(minuteur); return db.removeChannel(canal); },
    };
  }
  const Reseau = { rejoindre, propreTexte, lirePresence, lireMarche, PSEUDO, TEXTE, POINTS };
  if (typeof module !== 'undefined') module.exports = Reseau;
  else window.Reseau = Reseau;
})();
