/* Les deux dessins animés : l'horizon et le radar. */
window.Dessin = (() => {
  'use strict';
  let coul = {};
  /* les couleurs viennent de la feuille de style, relues à chaque changement d'ambiance */
  function couleurs() {
    const s = getComputedStyle(document.documentElement);
    for (const n of ['ciel-haut', 'ciel-bas', 'lueur', 'sol', 'crete', 'grille', 'encre', 'sourdine', 'bon', 'attention', 'danger', 'boite-2'])
      coul[n] = s.getPropertyValue('--' + n).trim();
  }
  /* accorde la résolution du canvas à sa taille affichée ; null s'il est caché */
  function toile(cv) {
    const w = cv.clientWidth, h = cv.clientHeight, d = Math.min(2, window.devicePixelRatio || 1);
    if (!w || !h) return null;
    const pw = Math.round(w * d), ph = Math.round(h * d);
    if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
    const c = cv.getContext('2d');
    c.setTransform(d, 0, 0, d, 0, 0);
    c.clearRect(0, 0, w, h);
    return { c, w, h };
  }
  /* relief périodique sur 360°, pour que les montagnes suivent le cap */
  const relief = (deg, k) => {
    const a = deg * Math.PI / 180;
    return 0.5 + 0.22 * Math.sin(a * 5 + k) + 0.16 * Math.sin(a * 11 + k * 2.3) + 0.09 * Math.sin(a * 23 + k * 4.1) + 0.05 * Math.sin(a * 47 + k);
  };
  let defile = 0;

  /* vol : { cap, assiette, roulis, altitude, vitesse } */
  function horizon(cv, vol, dt) {
    const t = toile(cv);
    if (!t) return;
    const { c, w, h } = t, D = Math.hypot(w, h);
    defile = (defile + vol.vitesse * dt * 0.0016) % 1;
    c.save();
    c.translate(w / 2, h * 0.46);
    /* l'horizon s'incline du côté où l'on tourne : c'est le choix de Mathieu,
       un horizon artificiel réel fait l'inverse */
    c.rotate(vol.roulis * Math.PI / 180);
    const y = vol.assiette * h / 75;

    const ciel = c.createLinearGradient(0, y - h * 0.75, 0, y);
    ciel.addColorStop(0, coul['ciel-haut']); ciel.addColorStop(1, coul['ciel-bas']);
    c.fillStyle = ciel; c.fillRect(-D, y - D * 1.5, D * 2, D * 1.5);

    const haut = h * 0.14 * (1 - Math.min(0.75, vol.altitude / 9000));
    [[0.45, 1, 0.55], [0.8, 4, 1]].forEach(([opacite, k, ech]) => {
      c.globalAlpha = opacite; c.fillStyle = coul.crete;
      c.beginPath(); c.moveTo(-D, y + 1);
      for (let x = -D; x <= D; x += 8) c.lineTo(x, y - relief(vol.cap + x / w * 70 * ech, k) * haut * (1.5 - ech * 0.6));
      c.lineTo(D, y + 1); c.fill();
    });
    c.globalAlpha = 1;

    c.fillStyle = coul.sol; c.fillRect(-D, y, D * 2, D * 1.5);
    const fond = h * 0.9;
    c.strokeStyle = `rgba(${coul.grille},.2)`; c.lineWidth = 1.5;
    c.beginPath();
    for (let i = 0; i < 9; i++) {
      const p = (i + defile) / 9, yy = y + p * p * p * fond;
      c.moveTo(-D, yy); c.lineTo(D, yy);
    }
    const pas = 1 / 3, glisse = (vol.cap / 6) % 1;
    for (let i = -16; i <= 16; i++) {
      const x = (i - glisse) * pas;
      c.moveTo(x * w * 0.25, y); c.lineTo(x * w * 2.6, y + fond);
    }
    c.stroke();
    c.fillStyle = coul.lueur; c.fillRect(-D, y - 1.5, D * 2, 3);
    c.restore();

    /* repère fixe de l'avion */
    const u = Math.min(w, h) * 0.13;
    c.translate(w / 2, h * 0.46);
    c.strokeStyle = coul.encre; c.lineWidth = Math.max(5, u * 0.07); c.lineCap = c.lineJoin = 'round';
    c.beginPath();
    c.moveTo(-u * 1.6, 0); c.lineTo(-u * 0.55, 0);
    c.moveTo(-u * 0.32, u * 0.3); c.lineTo(0, 0); c.lineTo(u * 0.32, u * 0.3);
    c.moveTo(u * 0.55, 0); c.lineTo(u * 1.6, 0);
    c.stroke();
  }

  function radar(cv, sim, temps) {
    const t = toile(cv);
    if (!t) return;
    const { c, w, h } = t, R = Math.min(w, h) / 2 - 22, u = R / 9;
    c.translate(w / 2, h / 2);
    c.lineWidth = 2; c.strokeStyle = coul['boite-2'];
    for (const r of [0.39, 0.7, 1]) { c.beginPath(); c.arc(0, 0, R * r, 0, 7); c.stroke(); }

    if (c.createConicGradient) {
      const a = temps * 1.1 % (Math.PI * 2), g = c.createConicGradient(a, 0, 0);
      g.addColorStop(0, `rgba(${coul.grille},0)`); g.addColorStop(0.75, `rgba(${coul.grille},0)`); g.addColorStop(1, `rgba(${coul.grille},.22)`);
      c.fillStyle = g; c.beginPath(); c.arc(0, 0, R, 0, 7); c.fill();
    }

    for (const m of sim.tirs) {
      const p = m.t / m.duree;
      c.fillStyle = coul.encre;
      c.beginPath(); c.arc(m.cible.x * m.cible.dist * R * p, m.cible.y * m.cible.dist * R * p, u * 0.35, 0, 7); c.fill();
    }
    for (const e of sim.contacts) {
      const x = e.x * e.dist * R, y = e.y * e.dist * R, vise = e === sim.cible, s = u * (0.85 + (1 - e.dist) * 0.5);
      if (vise && sim.trace) {
        c.strokeStyle = coul.encre; c.lineWidth = 4;
        c.beginPath(); c.moveTo(0, 0); c.lineTo(x, y); c.stroke();
      }
      c.save(); c.translate(x, y);
      if (vise) {
        c.strokeStyle = sim.verrou >= 1 ? coul.danger : coul.attention; c.lineWidth = 6;
        c.beginPath(); c.arc(0, 0, s * 1.9, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * sim.verrou); c.stroke();
      }
      c.rotate(Math.atan2(-e.y, -e.x) + Math.PI / 2);
      c.fillStyle = coul.danger;
      c.beginPath(); c.moveTo(0, -s); c.lineTo(s * 0.85, s * 0.8); c.lineTo(0, s * 0.35); c.lineTo(-s * 0.85, s * 0.8); c.fill();
      c.restore();
    }
    c.fillStyle = coul.encre;
    c.beginPath(); c.moveTo(0, -u); c.lineTo(u * 0.85, u * 0.8); c.lineTo(0, u * 0.35); c.lineTo(-u * 0.85, u * 0.8); c.fill();
  }
  return { couleurs, horizon, radar };
})();
