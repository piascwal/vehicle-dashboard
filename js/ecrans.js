/* Tout ce qui s'affiche dans le cockpit : la visée tête haute, les trois écrans,
   le bandeau d'alerte et les légendes des touches. Dessin 2D, sans état. */
import { ecart } from './relief.js';

export const HUD = '#8dffd6', CYAN = '#6fd8ff', AMBRE = '#ffb43a', ROUGE = '#ff5a48', VERT = '#54f0b0', ENCRE = '#eaf6ff';
const RAD = Math.PI / 180;
export const police = (px, g = 600) => `${g} ${Math.round(px)}px Barlow, "Arial Narrow", sans-serif`;
export const cardinal = c => ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'][Math.round(c / 45) % 8];
export const milliers = n => String(n).replace(/\B(?=(\d{3})+$)/g, '\u202f');
export const teinte = (v, bas = 25, critique = 10) => v <= critique ? ROUGE : v <= bas ? AMBRE : VERT;

const P = d => new Path2D(d);
const ICONES = {
  decoller: { p: [P('M3 19.5h18')], f: P('M2.5 11.5l2.2-.6 2.6 1.8 4.2-1.2L7 4.8l2.4-.7 7 5.9 3.6-1c1.6-.4 2.6 1.9 1 2.5L6.8 15.7z') },
  retour: { p: [P('M3 11.5L12 4l9 7.5M6 10v9.5h12V10')], f: P('M10 13.5h4v6h-4z') },
  moteur: { p: [P('M12 2.5a9.5 9.5 0 100 19 9.5 9.5 0 100-19zM12 9.5V4.5M12 14.5v5M9.8 10.8L5.5 8.3M14.2 13.2l4.3 2.5M9.8 13.2l-4.3 2.5M14.2 10.8l4.3-2.5')] },
  train: { p: [P('M12 2.5v9M7 5l5 5 5-5')], f: P('M12 11.5a5 5 0 100 10 5 5 0 100-10zm0 3.3a1.7 1.7 0 110 3.4 1.7 1.7 0 010-3.4z') },
  volets: { p: [P('M2.5 9.5c4-4 9-4 12-.5l-1 3.5H5zM15.5 12.5l5.5 6')] },
  auto: { p: [P('M12 3.5a8.5 8.5 0 100 17 8.5 8.5 0 100-17zM8.5 16l3.5-9 3.5 9M9.8 13h4.4')] },
  missile: { f: P('M12 1.5c1.8 1.8 2.5 4 2.5 6.5v7l3 3v3h-3.5l-2-1.5-2 1.5H6.5v-3l3-3V8c0-2.5.7-4.7 2.5-6.5z') },
  canon: { p: [P('M12 3a9 9 0 100 18 9 9 0 100-18zM12 1v6M12 17v6M1 12h6M17 12h6')] },
  son: { p: [P('M16 8.5a5 5 0 010 7M18.8 5.5a9.2 9.2 0 010 13')], f: P('M2.5 8.5h4.3L12.5 3.5v17l-5.7-5H2.5z') },
  muet: { p: [P('M16 9l5.5 6M21.5 9L16 15')], f: P('M2.5 8.5h4.3L12.5 3.5v17l-5.7-5H2.5z') },
  reglages: { p: [P('M5 3v6M5 15v6M12 3v2.5M12 11.5V21M19 3v9M19 18v3M2.5 12h5M9.5 8.5h5M16.5 15h5')] },
  carburant: { f: P('M12 1.8S4.8 10.5 4.8 15.4a7.2 7.2 0 0014.4 0C19.2 10.5 12 1.8 12 1.8z') },
  munitions: { f: P('M4.5 8.5C4.5 5 6 2.5 7 2s2.5 3 2.5 6.5V17h-5zM14.5 8.5C14.5 5 16 2.5 17 2s2.5 3 2.5 6.5V17h-5zM4.5 18.8h5V22h-5zM14.5 18.8h5V22h-5z') },
  etat: { f: P('M12 1.2c.9 0 1.5 1.6 1.6 3.6l.2 4.4 8 5.6v2.4l-8.2-2.6-.4 4.4 2.7 1.9v1.7L12 21.7l-3.9.9v-1.7l2.7-1.9-.4-4.4-8.2 2.6v-2.4l8-5.6.2-4.4c.1-2 .7-3.6 1.6-3.6z') },
};
const ZONES = {
  gauche: P('M10 9.8L2.2 15v2.3L10 14.8z'), droite: P('M14 9.8l7.8 5.2v2.3L14 14.8z'), nez: P('M12 1.2c-1 0-1.7 1.8-1.8 4L10 9.3h4l-.2-4.1c-.1-2.2-.8-4-1.8-4z'),
  moteur: P('M10 9.8h4l-.3 6.9h-3.4z'), queue: P('M10.3 17.2h3.4l.2 1.8 2.5 1.8v1.7l-4.4-1-4.4 1v-1.7l2.5-1.8z'),
};
export function icone(c, nom, x, y, t, couleur) {
  const i = ICONES[nom]; c.save(); c.translate(x - t / 2, y - t / 2); c.scale(t / 24, t / 24);
  c.fillStyle = c.strokeStyle = couleur; c.lineWidth = 2.1; c.lineCap = c.lineJoin = 'round';
  if (i.f) c.fill(i.f, 'evenodd'); if (i.p) i.p.forEach(p => c.stroke(p)); c.restore();
}

/* ---------- visée tête haute ---------- */
export function visee(c, { W, haut, cy, f, s, vol, projeter, message }) {
  c.clearRect(0, 0, W, haut + 40); c.save();
  c.beginPath(); c.rect(0, 0, W, haut - 22 * s); c.clip();
  c.lineCap = 'round'; c.lineJoin = 'round'; c.textBaseline = 'middle';
  /* chaque trait est doublé d'un liseré sombre : lisible sur la neige comme sur le ciel */
  const trait = (chemin, col = HUD, l = 2.2) => { c.strokeStyle = 'rgba(0,18,22,.5)'; c.lineWidth = (l + 3) * s; c.stroke(chemin); c.strokeStyle = col; c.lineWidth = l * s; c.stroke(chemin); };
  const mot = (t, x, y, px, col = HUD, al = 'center', g = 600) => { c.font = police(px * s, g); c.textAlign = al; c.strokeStyle = 'rgba(0,18,22,.55)'; c.lineWidth = 4 * s; c.strokeText(t, x, y); c.fillStyle = col; c.fillText(t, x, y); };
  const cx = W / 2, large = Math.min(W * .36, 400 * s);

  /* échelle de tangage, collée à l'horizon réel */
  c.save(); c.beginPath(); c.rect(cx - large + 95 * s, 70 * s, 2 * large - 190 * s, haut - 70 * s); c.clip();
  c.translate(cx, cy); c.rotate(-vol.roulis * RAD);
  for (let a = -30; a <= 30; a += 10) {
    const y = f * Math.tan((vol.assiette - a) * RAD), p = new Path2D(), l = (a ? 92 : 190) * s, t = (a ? 48 : 60) * s;
    if (Math.abs(y) > haut) continue;
    for (const k of [-1, 1]) { p.moveTo(k * t, y); p.lineTo(k * l, y); if (a) p.lineTo(k * l, y + Math.sign(a) * 9 * s); }
    c.setLineDash(a < 0 ? [12 * s, 8 * s] : []); trait(p, HUD, a ? 1.8 : 2.4); c.setLineDash([]);
    if (a) mot(Math.abs(a), l + 18 * s, y, 17);
  }
  c.restore();

  /* vecteur vitesse : là où va vraiment l'avion */
  if (!vol.auSol) {
    const y = cy + f * Math.tan((vol.assiette - vol.pente) * RAD), p = new Path2D(), r = 10 * s;
    p.arc(cx, y, r, 0, 7); p.moveTo(cx - r, y); p.lineTo(cx - 3 * r, y); p.moveTo(cx + r, y); p.lineTo(cx + 3 * r, y); p.moveTo(cx, y - r); p.lineTo(cx, y - 2 * r);
    trait(p, HUD, 2.6);
  }

  /* vitesse et altitude */
  const cadre = (x, sens, valeur, unite) => {
    const w = 128 * s, h = 58 * s, x0 = sens < 0 ? x : x - w, p = new Path2D();
    p.roundRect(x0, cy - h / 2, w, h, 6 * s); c.fillStyle = 'rgba(0,22,28,.42)'; c.fill(p); trait(p, HUD, 2.4);
    mot(valeur, x0 + w / 2, cy + 2 * s, 46, '#d6fff0', 'center', 700); mot(unite, x0 + w / 2, cy + h / 2 + 18 * s, 18);
  };
  const echelle = (x, sens, v, pas, px) => {
    const p = new Path2D();
    for (let k = Math.floor(v / pas) - 5; k <= v / pas + 5; k++) {
      const y = cy - (k * pas - v) * px / pas; if (k < 0 || Math.abs(y - cy) < 42 * s || Math.abs(y - cy) > 120 * s) continue;
      p.moveTo(x, y); p.lineTo(x - sens * (k % 2 ? 9 : 18) * s, y);
    }
    trait(p, HUD, 2);
  };
  cadre(cx - large, -1, milliers(Math.round(vol.vitesse / 10) * 10), 'km/h'); cadre(cx + large, 1, milliers(Math.round(vol.altitude / 10) * 10), 'm');
  echelle(cx - large + 128 * s, 1, vol.vitesse, 50, 26 * s); echelle(cx + large - 128 * s, -1, vol.altitude, 100, 26 * s);

  /* cap */
  const p = new Path2D(), y0 = 40 * s, pd = 4.6 * s, portee = Math.min(48, (W * .3) / pd);
  for (let a = Math.ceil((vol.cap - portee) / 15) * 15; a <= vol.cap + portee; a += 15) {
    const x = cx + (a - vol.cap) * pd, card = ((a % 45) + 45) % 45 === 0;
    p.moveTo(x, y0 + 13 * s); p.lineTo(x, y0 + (card ? 23 : 19) * s); if (card) mot(cardinal((a + 360) % 360), x, y0, 27, HUD, 'center', 700);
  }
  p.moveTo(cx, y0 + 28 * s); p.lineTo(cx - 8 * s, y0 + 40 * s); p.lineTo(cx + 8 * s, y0 + 40 * s); p.closePath(); trait(p);

  /* contacts */
  for (const e of vol.contacts) {
    const q = projeter(ecart(e.x - vol.x), e.y - vol.y, ecart(e.z - vol.z)), vise = e === vol.cible, pret = vise && vol.tir === 'feu', col = pret ? ROUGE : vise ? AMBRE : HUD;
    const dedans = q.devant && q.x > 40 * s && q.x < W - 40 * s && q.y > 60 * s && q.y < haut - 60 * s;
    if (dedans) {
      const r = Math.max(24, Math.min(70, 16000 / e.dist)) * s, b = new Path2D();
      for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { b.moveTo(q.x + i * r, q.y + j * r * .45); b.lineTo(q.x + i * r, q.y + j * r); b.lineTo(q.x + i * r * .45, q.y + j * r); }
      trait(b, col, vise ? 3.2 : 2);
      if (vise) {
        const v = new Path2D(); v.arc(q.x, q.y, r * 1.55, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * vol.verrou); trait(v, col, 3.4);
        if (pret) { const d = new Path2D(), k = r * .75; d.moveTo(q.x, q.y - k); d.lineTo(q.x + k, q.y); d.lineTo(q.x, q.y + k); d.lineTo(q.x - k, q.y); d.closePath(); trait(d, col, 3); }
        mot((e.dist / 1000).toFixed(1).replace('.', ',') + ' km', q.x, q.y + r * 1.55 + 20 * s, 23, col, 'center', 700);
      }
    } else {
      /* hors du champ : une flèche au bord montre de quel côté tourner */
      const a = q.devant ? Math.atan2(q.y - cy, q.x - cx) : Math.atan2(-(q.y - cy), -(q.x - cx)), rx = large - 160 * s, ry = Math.min(cy - 90 * s, haut - cy - 40 * s);
      c.save(); c.translate(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry); c.rotate(a);
      const g = new Path2D(); g.moveTo(16 * s, 0); g.lineTo(-10 * s, -13 * s); g.lineTo(-3 * s, 0); g.lineTo(-10 * s, 13 * s); g.closePath(); trait(g, col, 3); c.restore();
    }
  }
  if (vol.arme === 'canon' && !vol.auSol) { const r = new Path2D(); r.arc(cx, cy, 34 * s, 0, 7); r.moveTo(cx, cy); r.arc(cx, cy, 1.5 * s, 0, 7); trait(r, vol.tir === 'feu' ? ROUGE : HUD, 2.6); }
  if (message) mot(message.texte, cx, Math.min(haut - 80 * s, cy + 125 * s), 40, message.rouge ? ROUGE : HUD, 'center', 700);
  c.restore();
}

/* ---------- écrans ---------- */
function fond(c, w, h) {
  const d = c.createLinearGradient(0, 0, 0, h); d.addColorStop(0, '#04141d'); d.addColorStop(1, '#020a10');
  c.fillStyle = d; c.fillRect(0, 0, w, h);
  c.strokeStyle = 'rgba(110,215,255,.055)'; c.lineWidth = 1; c.beginPath();
  for (let x = w / 12; x < w; x += w / 12) { c.moveTo(x, 0); c.lineTo(x, h); } for (let y = w / 12; y < h; y += w / 12) { c.moveTo(0, y); c.lineTo(w, y); } c.stroke();
}
/* trois réservoirs qui se vident ; toucher l'un d'eux envoie un robot */
export function systemes(c, w, h, vol, t) {
  fond(c, w, h); c.textAlign = 'center'; c.textBaseline = 'middle';
  const m = w * .035, l = (w - m * 4) / 3, grand = Math.min(h * .2, l * .5);
  ['carburant', 'etat', 'munitions'].forEach((type, i) => {
    const v = vol[type], col = type === 'etat' ? teinte(v, 75, 40) : teinte(v), x = m + i * (l + m), y = m, H = h - m * 2, actif = vol.robot?.type === type;
    const p = new Path2D(); p.roundRect(x, y, l, H, l * .1);
    c.save(); c.clip(p); c.fillStyle = 'rgba(120,200,240,.05)'; c.fillRect(x, y, l, H);
    const n = y + H * (1 - v / 100), d = c.createLinearGradient(0, n, 0, y + H);
    d.addColorStop(0, col + '8c'); d.addColorStop(1, col + '1f'); c.fillStyle = d;
    c.beginPath(); c.moveTo(x, y + H); for (let k = 0; k <= 12; k++) c.lineTo(x + l * k / 12, n + Math.sin(k * .9 + t * 2.4 + i) * h * .006); c.lineTo(x + l, y + H); c.fill();
    c.fillStyle = col; c.fillRect(x, n - h * .004, l, h * .01);
    if (actif) { c.fillStyle = 'rgba(234,246,255,.75)'; const k = (t * 1.4) % 1; for (let q = -1; q < 3; q++) { const yy = y + H - (q + k) * H * .33; c.beginPath(); c.moveTo(x + l * .3, yy); c.lineTo(x + l * .5, yy - l * .16); c.lineTo(x + l * .7, yy); c.lineTo(x + l * .7, yy + l * .07); c.lineTo(x + l * .5, yy - l * .09); c.lineTo(x + l * .3, yy + l * .07); c.fill(); } }
    c.restore();
    c.strokeStyle = col; c.globalAlpha = v <= 25 && Math.sin(t * 7) < 0 ? .25 : .8; c.lineWidth = w * .006; c.stroke(p); c.globalAlpha = 1;
    const cx = x + l / 2, yi = y + H * .27, ti = Math.min(l * .62, H * .34);
    if (type === 'etat') {
      c.save(); c.translate(cx - ti / 2, yi - ti / 2); c.scale(ti / 24, ti / 24);
      for (const z in ZONES) { const dg = vol.degats[z]; c.fillStyle = dg >= 60 ? ROUGE : dg >= 15 ? AMBRE : ENCRE; c.fill(ZONES[z]); } c.restore();
    } else icone(c, type, cx, yi, ti * .86, ENCRE);
    c.fillStyle = '#fff'; c.font = police(grand, 700); c.fillText(Math.round(v), cx, y + H * .62);
    c.fillStyle = 'rgba(234,246,255,.8)'; c.font = police(l * .2); c.fillText({ carburant: 'Carburant', etat: 'État', munitions: 'Armes' }[type], cx, y + H * .85, l * .88);
  });
}
export function radar(c, w, h, vol, t, portee) {
  fond(c, w, h);
  const R = Math.min(w * .47, h * .47), cx = w / 2, cy = h / 2, u = R * .085; c.save(); c.translate(cx, cy); c.textAlign = 'center'; c.textBaseline = 'middle';
  if (c.createConicGradient) { const g = c.createConicGradient(t * 1.7 % (Math.PI * 2), 0, 0); g.addColorStop(0, 'rgba(84,240,176,0)'); g.addColorStop(.72, 'rgba(84,240,176,0)'); g.addColorStop(1, 'rgba(84,240,176,.33)'); c.fillStyle = g; c.beginPath(); c.arc(0, 0, R, 0, 7); c.fill(); }
  c.fillStyle = 'rgba(110,215,255,.1)'; c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, R, -Math.PI / 2 - 32 * RAD, -Math.PI / 2 + 32 * RAD); c.fill();
  c.strokeStyle = 'rgba(110,215,255,.42)'; c.lineWidth = w * .004;
  for (const k of [1 / 3, 2 / 3, 1]) { c.beginPath(); c.arc(0, 0, R * k, 0, 7); c.stroke(); }
  c.fillStyle = CYAN; c.font = police(R * .16, 700);
  for (const [n, a] of [['N', 0], ['E', 90], ['S', 180], ['O', 270]]) { const q = (a - vol.cap) * RAD; c.fillText(n, Math.sin(q) * R * .87, -Math.cos(q) * R * .87); }
  const place = (x, z) => { const a = Math.atan2(ecart(x - vol.x), -ecart(z - vol.z)) - vol.cap * RAD, d = Math.min(1, Math.hypot(ecart(x - vol.x), ecart(z - vol.z)) / portee) * R * .97; return [Math.sin(a) * d, -Math.cos(a) * d]; };
  if (!vol.auSol) { const [x, y] = place(0, 0); c.strokeStyle = CYAN; c.lineWidth = w * .008; c.strokeRect(x - u * .8, y - u * .8, u * 1.6, u * 1.6); }
  for (const m of vol.tirs) { const [x, y] = place(m.x, m.z); c.fillStyle = '#fff'; c.beginPath(); c.arc(x, y, u * .35, 0, 7); c.fill(); }
  for (const e of vol.contacts) {
    const [x, y] = place(e.x, e.z), vise = e === vol.cible; c.save(); c.translate(x, y);
    if (vise) { c.strokeStyle = vol.tir === 'feu' ? ROUGE : AMBRE; c.lineWidth = w * .012; c.beginPath(); c.arc(0, 0, u * 1.9, -Math.PI / 2, -Math.PI / 2 + 6.283 * vol.verrou); c.stroke(); }
    c.rotate(Math.atan2(e.d.x, -e.d.z) - vol.cap * RAD); c.fillStyle = ROUGE; c.beginPath(); c.moveTo(0, -u * 1.25); c.lineTo(u, u); c.lineTo(0, u * .4); c.lineTo(-u, u); c.fill(); c.restore();
  }
  c.fillStyle = ENCRE; c.beginPath(); c.moveTo(0, -u * 1.1); c.lineTo(u * .9, u * .9); c.lineTo(0, u * .35); c.lineTo(-u * .9, u * .9); c.fill(); c.restore();
  c.fillStyle = CYAN; c.font = police(h * .085); c.textAlign = 'right'; c.textBaseline = 'alphabetic'; c.fillText(portee / 1000 + ' km', w * .97, h * .96);
  c.textAlign = 'left'; c.fillStyle = ENCRE; c.font = police(h * .12, 700); c.fillText(vol.abattus, w * .03, h * .96);
}
/* habillage posé sur l'image de la petite caméra */
export function camera(c, w, h, vol, mode, t) {
  c.clearRect(0, 0, w, h);
  c.fillStyle = 'rgba(0,10,16,.13)'; for (let y = 0; y < h; y += 4) c.fillRect(0, y, w, 1.5);
  const cible = mode === 'cible' && vol.cible, col = cible ? (vol.tir === 'feu' ? ROUGE : AMBRE) : CYAN, m = w * .06, l = w * .1;
  c.strokeStyle = col; c.lineWidth = w * .01; c.beginPath();
  for (const [x, y, i, j] of [[m, m, 1, 1], [w - m, m, -1, 1], [w - m, h - m, -1, -1], [m, h - m, 1, -1]]) { c.moveTo(x + i * l, y); c.lineTo(x, y); c.lineTo(x, y + j * l); } c.stroke();
  const d = c.createLinearGradient(0, h * .68, 0, h); d.addColorStop(0, 'rgba(0,10,16,0)'); d.addColorStop(1, 'rgba(0,10,16,.85)'); c.fillStyle = d; c.fillRect(0, h * .68, w, h * .32);
  c.font = police(h * .115, 700); c.textBaseline = 'alphabetic'; c.fillStyle = col; c.textAlign = 'left';
  c.fillText(cible ? (vol.cible.dist / 1000).toFixed(1).replace('.', ',') + ' km' : vol.robot ? 'Robot' : 'Mon avion', m * 1.5, h - m * 1.6);
  if (vol.robot && !cible) { c.fillStyle = 'rgba(255,255,255,.2)'; c.fillRect(w * .45, h - m * 2.6, w * .45, h * .05); c.fillStyle = VERT; c.fillRect(w * .45, h - m * 2.6, w * .45 * Math.min(1, vol.robot.t / vol.robot.duree), h * .05); }
  else if (cible) { c.textAlign = 'right'; c.fillText(vol.tir === 'feu' ? 'Verrou' : 'Visée', w - m * 1.5, h - m * 1.6); }
  if (Math.sin(t * 5) > 0) { c.fillStyle = ROUGE; c.beginPath(); c.arc(w - m * 1.9, m * 1.9, w * .017, 0, 7); c.fill(); }
}

/* ---------- bandeau central : radio, ou alerte à toucher ---------- */
export function bandeau(c, w, h, { alerte, texte, onde, t }) {
  const col = alerte ? (alerte.grave ? ROUGE : AMBRE) : CYAN, clign = alerte?.grave && Math.sin(t * 8) < -.2;
  c.fillStyle = '#030c12'; c.fillRect(0, 0, w, h);
  if (alerte) { const d = c.createLinearGradient(0, 0, 0, h); d.addColorStop(0, col); d.addColorStop(1, alerte.grave ? '#a51d10' : '#c97a00'); c.globalAlpha = clign ? .45 : 1; c.fillStyle = d; c.fillRect(0, 0, w, h); c.globalAlpha = 1; }
  c.textBaseline = 'middle'; const e = alerte ? (alerte.grave ? '#fff' : '#1a0d00') : ENCRE, m = h * .5;
  if (alerte) {
    icone(c, alerte.icone, m * 1.25, h / 2, h * .62, e); c.fillStyle = e; c.font = police(h * .5, 700); c.textAlign = 'left'; c.fillText(alerte.mot, m * 2.3, h * .53);
    c.textAlign = 'right'; c.font = police(h * .42, 700); c.fillText(alerte.geste, w - m * .7, h * .53);
  } else {
    for (let i = 0; i < 7; i++) { const a = onde ? Math.max(.1, onde[i]) : .1, H = h * .7 * a; c.fillStyle = onde ? VERT : 'rgba(110,215,255,.5)'; c.fillRect(m * .6 + i * h * .13, h / 2 - H / 2, h * .075, H); }
    c.fillStyle = e; c.font = police(h * .46); c.textAlign = 'left'; c.fillText(texte, m * .6 + h * 1.15, h * .53, w - h * 1.7);
  }
}

/* ---------- légende d'une touche ---------- */
export function legende(c, w, h, { icone: ic, mot, couleur, allume, detail }) {
  c.clearRect(0, 0, w, h); c.textAlign = 'center'; c.textBaseline = 'middle';
  const col = allume ? couleur : 'rgba(190,212,226,.72)', t = Math.min(h * .4, w * .42);
  if (allume) { const d = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w * .62); d.addColorStop(0, couleur + '4d'); d.addColorStop(1, couleur + '0a'); c.fillStyle = d; c.fillRect(0, 0, w, h); }
  if (allume) { c.shadowColor = couleur; c.shadowBlur = h * .16; }
  icone(c, ic, w / 2, h * .33, t, col);
  c.fillStyle = col; let px = Math.min(h * .235, 60); c.font = police(px, 700);
  const l = c.measureText(mot).width; if (l > w * .9) c.font = police(px * w * .9 / l, 700);
  c.fillText(mot, w / 2, h * .74); c.shadowBlur = 0;
  if (detail != null) { c.fillStyle = ENCRE; c.font = police(h * .2, 700); c.textAlign = 'right'; c.fillText(detail, w * .94, h * .15); }
  c.fillStyle = allume ? couleur : 'rgba(120,150,170,.25)'; c.fillRect(w * .28, h * .905, w * .44, h * .035);
}
