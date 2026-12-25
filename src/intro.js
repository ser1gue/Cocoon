'use strict';
/* L'animation de démarrage « fil de soie » et son son : un fil d'or dessine le cocon, puis le nom s'écrit.
   Jouée une fois à l'ouverture du logiciel ; un clic la passe. Chargé avant app.js. */
const introFinie = (() => {
  const W = 960, H = 540, FIN = 2.85, DUREE = 3.25;
  const clamp = (v) => Math.max(0, Math.min(1, v));
  const part = (t, a, b) => clamp((t - a) / (b - a));
  const sortie = (p) => 1 - (1 - p) ** 3;
  const douce = (p) => (p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2);
  const rebond = (p) => 1 + 2.4 * (p - 1) ** 3 + 1.4 * (p - 1) ** 2;
  const lerp = (a, b, p) => a + (b - a) * p;

  // Le cocon du logo, dessiné une fois en grand sur un calque à part.
  function dessinerCocon() {
    const calque = document.createElement('canvas');
    calque.width = calque.height = 1024;
    const g = calque.getContext('2d');
    const or = () => { const d = g.createLinearGradient(380, 200, 640, 830); d.addColorStop(0, '#ffdd8a'); d.addColorStop(1, '#f3a51f'); return d; };
    g.translate(512, 512); g.scale(1.24, 1.24); g.translate(-508, -566);
    g.save(); g.translate(512, 512); g.rotate(36 * Math.PI / 180); g.translate(-512, -512);
    g.fillStyle = or(); g.beginPath(); g.ellipse(512, 512, 196, 318, 0, 0, 7); g.fill();
    g.globalCompositeOperation = 'destination-out'; g.lineWidth = 36; g.lineCap = 'round';
    for (const d of ['M290 372 Q512 500 734 372', 'M290 498 Q512 626 734 498', 'M290 624 Q512 752 734 624']) g.stroke(new Path2D(d));
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = '#ffffff59'; g.beginPath(); g.ellipse(438, 330, 34, 76, Math.PI / 6, 0, 7); g.fill();
    g.restore();
    g.strokeStyle = or(); g.lineWidth = 42; g.lineCap = 'round';
    g.stroke(new Path2D('M340 764 C268 840 322 892 410 866 C500 838 540 838 628 884'));
    return calque;
  }

  function scene(x, COCON, t) {
    const cocon = (cx, cy, taille, alpha, halo) => {
      if (alpha <= 0 || taille <= 0) return;
      x.save(); x.globalAlpha = alpha;
      x.shadowColor = `rgba(255,190,60,${halo})`; x.shadowBlur = taille * 0.22;
      x.drawImage(COCON, cx - taille / 2, cy - taille / 2, taille, taille); x.restore();
    };
    const lueur = (cx, cy, r, a) => {
      if (a <= 0 || r <= 0) return;
      const d = x.createRadialGradient(cx, cy, 0, cx, cy, r);
      d.addColorStop(0, `rgba(255,188,60,${a})`); d.addColorStop(1, 'rgba(255,188,60,0)');
      x.fillStyle = d; x.fillRect(cx - r, cy - r, 2 * r, 2 * r);
    };
    const glisse = douce(part(t, 1.35, 1.9));
    const cx = lerp(480, 260, glisse), cy = 270, T = lerp(330, 230, glisse);
    const trace = douce(part(t, 0.05, 1.15)), reste = 1 - part(t, 1.05, 1.45);
    if (reste > 0) {
      const cos = Math.cos(36 * Math.PI / 180), sin = Math.sin(36 * Math.PI / 180), k = T / 1024 * 1.24;
      const point = (u) => {
        const v = lerp(-1, 1, u), large = Math.sqrt(Math.max(0, 1 - v * v)) * 196;
        const px = Math.sin(u * Math.PI * 2 * 9) * large, py = v * 318 + Math.cos(u * Math.PI * 2 * 9) * 34;
        return [cx + (px * cos - py * sin) * k, cy + (px * sin + py * cos) * k - 30 * k];
      };
      x.save(); x.globalAlpha = reste; x.lineCap = x.lineJoin = 'round'; x.strokeStyle = '#ffd375'; x.lineWidth = 2.6; x.shadowColor = '#ffb52e'; x.shadowBlur = 14;
      x.beginPath(); x.moveTo(-20, 470);
      const debut = point(0), entree = part(trace, 0, 0.12);
      x.quadraticCurveTo(lerp(-20, 180, entree), lerp(470, 90, entree), lerp(-20, debut[0], entree), lerp(470, debut[1], entree));
      const fin = part(trace, 0.12, 1);
      for (let i = 0; i <= 700 * fin; i++) x.lineTo(...point(i / 700));
      x.stroke(); x.restore();
      if (trace < 1) { const tete = fin > 0 ? point(fin) : [lerp(-20, debut[0], entree), lerp(470, debut[1], entree)]; lueur(tete[0], tete[1], 34, 0.9); }
    }
    const plein = part(t, 0.95, 1.4);
    lueur(cx, cy, T * 0.85, 0.26 * plein);
    cocon(cx, cy, T * lerp(0.9, 1, rebond(plein || 0.001)), sortie(plein), 0.55);
    x.save(); x.font = '800 118px Manrope'; x.textBaseline = 'alphabetic';
    let px = 385;
    [...'Cocoon'].forEach((lettre, i) => {
      const p = sortie(part(t, 1.55 + i * 0.07, 1.9 + i * 0.07));
      x.globalAlpha = p; x.fillStyle = '#f7f8fc'; x.fillText(lettre, px, 296 + (1 - p) * 34); px += x.measureText(lettre).width;
    });
    x.restore();
    const s = sortie(part(t, 2.05, 2.5));
    x.save(); x.globalAlpha = s; x.fillStyle = '#ffc24b'; x.font = '800 24px Manrope'; x.letterSpacing = `${lerp(18, 9, s)}px`; x.fillText('TCHAT FAMILIAL', 392, 346); x.restore();
  }

  return new Promise((fini) => {
    // « Ne pas déranger » : pas de son.
    const silence = Object.keys(localStorage).some((k) => k.startsWith('statut:') && localStorage.getItem(k) === 'dnd');
    const son = new Audio('son-demarrage.mp3');
    const jouer = () => { if (!silence) son.play().catch(() => {}); };
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { jouer(); fini(); return; }
    // app.js n'est pas encore chargé : on fabrique les éléments ici.
    const toile = document.createElement('canvas');
    toile.setAttribute('aria-hidden', 'true');
    const voile = document.createElement('div');
    voile.className = 'anim-demarrage';
    voile.popover = 'manual';
    voile.append(toile);
    document.body.append(voile);
    voile.showPopover();
    let terminee = false;
    const terminer = () => {
      if (terminee) return;
      terminee = true;
      voile.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 250, fill: 'forwards' }).onfinish = () => { voile.remove(); fini(); };
    };
    voile.addEventListener('click', terminer);
    const demarrer = async () => {
      await Promise.race([Promise.all([document.fonts.load('800 118px Manrope'), document.fonts.load('800 24px Manrope')]), new Promise((r) => setTimeout(r, 600))]).catch(() => {});
      const COCON = dessinerCocon(), x = toile.getContext('2d');
      jouer();
      const t0 = performance.now();
      const image_ = () => {
        if (terminee) return;
        const t = (performance.now() - t0) / 1000;
        const ratio = window.devicePixelRatio || 1, l = Math.round(innerWidth * ratio), ht = Math.round(innerHeight * ratio);
        if (toile.width !== l || toile.height !== ht) { toile.width = l; toile.height = ht; }
        const fondu = x.createRadialGradient(l / 2, ht / 2, 0, l / 2, ht / 2, Math.max(l, ht) * 0.62);
        fondu.addColorStop(0, '#222c42'); fondu.addColorStop(1, '#121826');
        x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = fondu; x.fillRect(0, 0, l, ht);
        const k = Math.min(l / W, ht / H);
        x.setTransform(k, 0, 0, k, (l - W * k) / 2, (ht - H * k) / 2);
        scene(x, COCON, Math.min(t, FIN));
        if (t < DUREE) requestAnimationFrame(image_); else terminer();
      };
      requestAnimationFrame(image_);
    };
    if (document.visibilityState === 'visible') demarrer();
    else {
      const attente = setTimeout(terminer, 8000);
      document.addEventListener('visibilitychange', function voir() {
        if (document.visibilityState !== 'visible') return;
        document.removeEventListener('visibilitychange', voir); clearTimeout(attente); if (!terminee) demarrer();
      });
    }
  });
})();
