/* L'intérieur du cockpit, en vrai relief. Il est construit en pixels d'écran :
   à la profondeur zéro, une unité vaut un pixel, ce qui permet de poser les
   zones tactiles exactement sur les commandes. Ce qui dépasse a un z positif. */
import * as THREE from '../lib/three.module.min.js';
import * as E from './ecrans.js';

const borne = (v, a, b) => Math.max(a, Math.min(b, v));

/* où va chaque élément, selon la taille de l'écran */
export function disposer(W, H) {
  const large = W / H > 1.15, s = borne(Math.min(W / 1200, H / 800), .62, 1.9), m = Math.max(7, 10 * s), z = {};
  const touches = ['manoeuvre', 'moteur', 'train', 'volets', 'auto', 'arme', 'son', 'reglages'];
  const r = (x, y, w, h) => ({ x, y, w, h });
  let haut, gauche, droite;
  if (large) {
    haut = Math.round(H - borne(H * .43, 262, 560)); const y0 = haut + 26 * s, y1 = H - m;
    gauche = Math.max(96, 124 * s); droite = Math.max(158, 214 * s);
    const x0 = gauche + m * 2, l = W - gauche - droite - m * 4, hb = Math.max(76, 88 * s), he = y1 - hb - m - y0;
    z.gaz = r(m, y0, gauche, y1 - y0);
    ['systemes', 'radar', 'camera'].forEach((n, i) => { const w = (l - m * 2) / 3; z[n] = r(x0 + i * (w + m), y0, w, he); });
    const u = (l - m * 7) / 8.5; let x = x0;
    touches.forEach((n, i) => { const w = i ? u : u * 1.5; z[n] = r(x, y1 - hb, w, hb); x += w + m; });
    const hf = Math.max(78, (y1 - y0) * .32); z.feu = r(W - droite - m, y0, droite, hf); z.manche = r(W - droite - m, y0 + hf + m, droite, y1 - y0 - hf - m);
  } else {
    haut = Math.round(H * .44); const y0 = haut + 30 * s, y1 = H - m, he = Math.min((W - m * 4) / 3 * .95, (y1 - y0) * .4), yb = y0 + he + m;
    ['systemes', 'radar', 'camera'].forEach((n, i) => { const w = (W - m * 4) / 3; z[n] = r(m + i * (w + m), y0, w, he); });
    gauche = Math.max(68, W * .155); droite = Math.max(118, W * .29);
    z.gaz = r(m, yb, gauche, y1 - yb);
    const hf = (y1 - yb) * .36; z.feu = r(W - droite - m, yb, droite, hf); z.manche = r(W - droite - m, yb + hf + m, droite, y1 - yb - hf - m);
    const x0 = gauche + m * 2, l = W - gauche - droite - m * 4, col = l / 4 >= 78 ? 4 : 2, li = 8 / col, bw = (l - m * (col - 1)) / col, bh = (y1 - yb - m * (li - 1)) / li;
    touches.forEach((n, i) => { z[n] = r(x0 + i % col * (bw + m), yb + (i / col | 0) * (bh + m), bw, bh); });
  }
  const lb = Math.min(W * (large ? .46 : .74), 620 * s), hb = Math.max(64, 66 * s);
  z.bandeau = r((W - lb) / 2, haut - hb + 8 * s, lb, hb);
  return { W, H, s, m, haut, vue: haut - hb + 8 * s, large, zones: z, touches };
}

function rrect(w, h, r, C = THREE.Shape) {
  const s = new C(), x = -w / 2, y = -h / 2; r = Math.min(r, w / 2, h / 2);
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0); s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2);
  s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI); s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5); return s;
}
function plaque(w, h, r, ep, bis, trou) {
  const s = rrect(w - bis * 2, h - bis * 2, r);
  if (trou) s.holes.push(rrect(w - trou * 2, h - trou * 2, Math.max(2, r - trou * .5), THREE.Path));
  return new THREE.ExtrudeGeometry(s, { depth: ep, bevelEnabled: true, bevelSize: bis, bevelThickness: bis, bevelSegments: 3, curveSegments: 6 });
}

export class Cockpit {
  constructor(renderer) {
    this.renderer = renderer; this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(17, 1, 100, 16000);
    this.soleil = new THREE.DirectionalLight(0xffffff, 2); this.ciel = new THREE.HemisphereLight(0xffffff, 0x1c242e, 1);
    this.lueur = new THREE.PointLight(0x5fd0ff, 0, 0, 0); this.alarme = new THREE.PointLight(0xff3a20, 0, 0, 0);
    this.scene.add(this.soleil, this.soleil.target, this.ciel, this.lueur, this.alarme);
    this.film = new THREE.WebGLRenderTarget(400, 300, { type: THREE.HalfFloatType, samples: 2 });
    this.pmrem = new THREE.PMREMGenerator(renderer); this.enfonce = {}; this.cles = {}; this.groupe = null; this.temps = 0;
    /* grain des surfaces peintes */
    const cv = document.createElement('canvas'); cv.width = cv.height = 256; const c = cv.getContext('2d'), im = c.createImageData(256, 256);
    for (let i = 0; i < im.data.length; i += 4) { const v = 118 + Math.random() * 45; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; } c.putImageData(im, 0, 0);
    this.grain = new THREE.CanvasTexture(cv); this.grain.wrapS = this.grain.wrapT = THREE.RepeatWrapping; this.grain.repeat.set(1 / 180, 1 / 180);
  }

  ambiancer(a) {
    /* petite scène lumineuse dont le reflet donne vie au métal */
    const s = new THREE.Scene(), boite = (x, y, z, w, h, d, col, k) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); s.add(m); };
    s.background = new THREE.Color(0x07090c); boite(0, 9, 0, 14, .5, 12, a.milieu, 1.6); boite(-9, 3, 2, .5, 5, 9, a.horizon, 2); boite(9, 4, 2, .5, 3, 9, a.astre, 2.4); boite(0, 1, 9, 9, .6, .3, '#8fdcff', 1.4);
    this.scene.environment?.dispose(); this.scene.environment = this.pmrem.fromScene(s, .03).texture; this.scene.environmentIntensity = .7 + a.lumiere * .55;
    this.soleil.color.set(a.astre); this.force = a.force; this.ciel.color.set(a.ambiant); this.ciel.intensity = .6 + a.lumiere * 2; this.sombre = a.lumiere < .7;
  }

  /* ---------- construction ---------- */
  toile(w, h, k = 2) {
    const cv = document.createElement('canvas'); cv.width = Math.max(8, Math.round(w * k)); cv.height = Math.max(8, Math.round(h * k));
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter;
    return { c: cv.getContext('2d'), w: cv.width, h: cv.height, tex };
  }
  pose(geo, mat, x, y, z = 0, parent = this.groupe) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; }
  construire(d) {
    if (this.groupe) { this.scene.remove(this.groupe); this.groupe.traverse(o => { o.geometry?.dispose(); if (o.material) { if (o.material.map?.isCanvasTexture) o.material.map.dispose(); o.material.dispose(); } }); }
    this.d = d; this.cles = {}; this.boutons = {}; const { W, H, s, haut, zones: z } = d, g = this.groupe = new THREE.Group(); this.scene.add(g);
    const tan = Math.tan(this.cam.fov * Math.PI / 360); this.recul = H / 2 / tan; this.cam.aspect = W / H; this.cam.updateProjectionMatrix();
    const X = x => x - W / 2, Y = y => H / 2 - y; this.X = X; this.Y = Y; const mi = r => [X(r.x + r.w / 2), Y(r.y + r.h / 2)];
    const std = (color, roughness, metalness, plus) => new THREE.MeshStandardMaterial({ color, roughness, metalness, bumpMap: this.grain, bumpScale: 1.1, ...plus });
    const mats = this.mats = {
      cadre: std(0x5b6672, .48, .4), sombre: std(0x2c343d, .55, .3), gomme: std(0x14171b, .9, 0), metal: std(0x8b96a3, .3, .9, { bumpMap: null }), poignee: std(0x39424d, .5, .2), rouge: std(0xb3180f, .38, .1),
    };
    const neon = (col, k = 2.2) => new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(k), toneMapped: false });
    this.neon = neon('#4fd2ff', .95);

    /* tableau de bord : peinture, joints, vis et ombres portées sous chaque élément */
    const bord = 10 * s, ph = H - haut + 120, tp = this.toile(W + 80, ph, 1.4), c = tp.c, k = 1.4;
    c.scale(k, k); c.translate(40, -haut - bord);
    c.fillStyle = '#58636f'; c.fillRect(-40, haut, W + 80, ph + bord);
    for (let i = 0; i < 1500; i++) { c.fillStyle = `rgba(${Math.random() < .5 ? '0,0,0' : '160,180,200'},.045)`; c.fillRect(Math.random() * W, haut + Math.random() * ph, 2 + Math.random() * 16, 1); }
    const od = c.createLinearGradient(0, haut, 0, haut + 90 * s); od.addColorStop(0, 'rgba(0,0,0,.9)'); od.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = od; c.fillRect(-40, haut - 40, W + 80, 130 * s + 40);
    c.shadowColor = 'rgba(0,0,0,.95)'; c.fillStyle = '#080a0d'; for (const n in z) if (n !== 'bandeau') { const r = z[n]; c.shadowBlur = 22 * s * k; c.beginPath(); c.roundRect(r.x - 1, r.y + 1, r.w + 2, r.h + 3, 12 * s); c.fill(); } c.shadowBlur = 0;
    const joint = (x0, y0, x1, y1) => { c.lineWidth = 2; c.strokeStyle = 'rgba(0,0,0,.75)'; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); c.lineWidth = 1; c.strokeStyle = 'rgba(190,210,230,.13)'; c.beginPath(); c.moveTo(x0 + 1.5, y0 + 1.5); c.lineTo(x1 + 1.5, y1 + 1.5); c.stroke(); };
    const xg = z.gaz.x + z.gaz.w + d.m / 2, xd = z.manche.x - d.m / 2, yh = d.large ? haut : z.gaz.y - d.m / 2; joint(xg, yh, xg, H); joint(xd, yh, xd, H); if (!d.large) joint(0, yh, W, yh);
    this.pose(new THREE.PlaneGeometry(W + 80, ph), std(0xffffff, .55, .2, { map: tp.tex }), 0, Y(haut + bord + ph / 2), 0);

    /* casquette du tableau de bord, avec la bosse qui porte le bandeau */
    const b = z.bandeau, f = new THREE.Shape(), bx = b.w / 2 + 34 * s, yb = Y(b.y) + 13 * s, yp = Y(haut) + 2 * s;
    f.moveTo(-W, yp - 70 * s); f.bezierCurveTo(-W * .7, yp - 10 * s, -W * .48, yp - 6 * s, -bx - 70 * s, yp); f.bezierCurveTo(-bx - 20 * s, yp + 4 * s, -bx - 14 * s, yb, -bx + 26 * s, yb);
    f.lineTo(bx - 26 * s, yb); f.bezierCurveTo(bx + 14 * s, yb, bx + 20 * s, yp + 4 * s, bx + 70 * s, yp); f.bezierCurveTo(W * .48, yp - 6 * s, W * .7, yp - 10 * s, W, yp - 70 * s);
    const yl = Y(haut + 14 * s); f.lineTo(W, yl - 60 * s); f.bezierCurveTo(W * .6, yl, W * .4, yl, 0, yl); f.bezierCurveTo(-W * .4, yl, -W * .6, yl, -W, yl - 60 * s); f.closePath();
    this.pose(new THREE.ExtrudeGeometry(f, { depth: 34 * s, bevelEnabled: true, bevelSize: 7 * s, bevelThickness: 9 * s, bevelSegments: 4, curveSegments: 24 }), std(0x30373f, .8, .05, { bumpScale: 1.6 }), 0, 0, 6 * s);
    const ligne = new THREE.CatmullRomCurve3([-.62, -.4, -.2, 0, .2, .4, .62].map(q => new THREE.Vector3(q * W, yl - 9 * s - Math.max(0, Math.abs(q) - .4) * 46 * s, 40 * s)));
    this.pose(new THREE.TubeGeometry(ligne, 60, 1.5 * s, 6), this.neon, 0, 0);
    this.pose(plaque(b.w + 14 * s, b.h + 10 * s, 14 * s, 12 * s, 3 * s, 9 * s), mats.metal, ...mi(b), 44 * s); this.tb = this.ecran(b.w - 4 * s, b.h - 6 * s, ...mi(b), 56 * s);

    this.verriere(d, std);

    /* écrans */
    this.te = {};
    for (const n of ['systemes', 'radar', 'camera']) {
      const r = z[n], [x, y] = mi(r), bd = 11 * s;
      this.pose(plaque(r.w, r.h, 16 * s, 15 * s, 4 * s, bd), mats.cadre, x, y, 2);
      this.pose(plaque(r.w - bd * 1.4, r.h - bd * 1.4, 11 * s, 3 * s, 1, 3 * s), mats.gomme, x, y, 12 * s);
      const w = r.w - bd * 2 + 2, h = r.h - bd * 2 + 2;
      if (n === 'camera') { this.pose(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: this.film.texture }), x, y, 5); this.filmRatio = w / h; }
      this.te[n] = this.ecran(w, h, x, y, 6, n === 'camera');
      for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const v = this.pose(new THREE.CylinderGeometry(3 * s, 3 * s, 3, 10).rotateX(Math.PI / 2), mats.metal, x + i * (r.w / 2 - 7 * s), y + j * (r.h / 2 - 7 * s), 21 * s); v.rotation.z = i + j; }
    }
    /* touches rétroéclairées */
    for (const n of d.touches) {
      const r = z[n], [x, y] = mi(r), q = new THREE.Group(); q.position.set(x, y, 0); g.add(q);
      this.pose(plaque(r.w, r.h, 10 * s, 7 * s, 2.5 * s, 5 * s), mats.sombre, x, y, 1);
      this.pose(plaque(r.w - 12 * s, r.h - 12 * s, 8 * s, 13 * s, 3.5 * s), std(0x2b343e, .42, .25), 0, 0, 1, q);
      const w = r.w - 18 * s, h = r.h - 18 * s; this.boutons[n] = { q, t: this.ecran(w, h, 0, 0, 18.5 * s, true, q) };
    }
    this.manette(z.gaz, mi(z.gaz), std, neon); this.minimanche(z.manche, mi(z.manche), neon); this.detente(z.feu, mi(z.feu), std, neon);
    this.lueur.position.set(0, Y(haut + (H - haut) * .3), 190 * s); this.alarme.position.set(0, Y(haut - 20), 220 * s);
  }
  ecran(w, h, x, y, z, transparent = false, parent) {
    const t = this.toile(w, h, borne(window.devicePixelRatio || 1, 1.5, 2)); this.pose(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t.tex, transparent, toneMapped: false, depthWrite: !transparent }), x, y, z, parent); return t;
  }

  verriere({ W, H, s, haut, large }, std) {
    const { X, Y, mats } = this, e = (large ? 30 : 21) * s;
    const tube = (pts, r, mat, plat = 1) => { const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(X(p[0]), Y(p[1]), p[2]))); const m = this.pose(new THREE.TubeGeometry(c, 70, r, 12), mat, 0, 0); m.scale.z = plat; return c; };
    for (const k of [0, 1]) {
      const x = v => k ? W - v : v;
      const arc = [[x(-W * .03), haut + 60 * s, 30], [x(W * .015), haut - 60 * s, 10], [x(W * .055), haut * .55, -20], [x(W * .13), haut * .2, -60], [x(W * .25), -haut * .03, -110], [x(W * .42), -haut * .17, -140]];
      const c = tube(arc, e, mats.cadre); tube(arc.map(p => [p[0] + (k ? -1 : 1) * e * .82, p[1] + e * .5, p[2] - 8]), e * .32, mats.gomme);
      tube(arc.map(p => [p[0] + (k ? -1 : 1) * e * .2, p[1] + e * .15, p[2] + e * .98]), 1.3 * s, this.neon);
      for (let i = 1; i < 15; i++) { const p = c.getPoint(i / 16 * .8 + .08); this.pose(new THREE.CylinderGeometry(3.6 * s, 3.6 * s, 4, 6).rotateX(Math.PI / 2), mats.metal, p.x - (k ? -1 : 1) * e * .36, p.y - e * .1, p.z + e * .93); }
      tube([[x(-W * .12), haut * .36, 60], [x(-W * .02), haut * .43, 20], [x(W * .062), haut * .47, -18]], e * .55, mats.sombre);
    }
    /* reflets de la bulle */
    const t = this.toile(W / 4, haut / 4, 1), c = t.c; const d = c.createLinearGradient(0, 0, t.w, t.h);
    [[0, 0], [.2, 0], [.27, .1], [.31, .02], [.36, .07], [.4, 0], [.66, 0], [.7, .06], [.8, 0]].forEach(([p, a]) => d.addColorStop(p, `rgba(190,225,255,${a})`)); c.fillStyle = d; c.fillRect(0, 0, t.w, t.h);
    this.reflet = this.pose(new THREE.PlaneGeometry(W * 1.3, haut * 1.2), new THREE.MeshBasicMaterial({ map: t.tex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), 0, Y(haut * .5), -160);
  }

  manette(r, [x, y], std, neon) {
    const { s } = this.d, { mats } = this, h = r.h, w = r.w;
    this.pose(plaque(w, h, 14 * s, 9 * s, 4 * s), mats.sombre, x, y, 0); this.pose(plaque(w * .2, h * .84, w * .1, 3, 2 * s), mats.gomme, x - w * .08, y, 12 * s);
    this.crans = Array.from({ length: 14 }, (_, i) => this.pose(new THREE.BoxGeometry(w * .14, h * .028, 3), neon(i > 11 ? E.ROUGE : i > 9 ? E.AMBRE : E.CYAN, 1), x + w * .34, y - h * .4 + i * h * .0615, 15 * s));
    const l = this.levier = new THREE.Group(); l.position.set(x - w * .08, y, 0); this.groupe.add(l);
    this.pose(new THREE.BoxGeometry(w * .13, h * .06, 44 * s), mats.metal, 0, 0, 30 * s, l);
    this.pose(plaque(w * .64, h * .21, 15 * s, 30 * s, 9 * s), mats.poignee, 0, 0, 44 * s, l);
    for (let i = -2; i <= 2; i++) this.pose(plaque(w * .46, h * .015, 2 * s, 4 * s, 1 * s), mats.gomme, 0, i * h * .034, 82 * s, l);
    this.pose(new THREE.BoxGeometry(w * .5, 2.5 * s, 3), this.neon, 0, -h * .088, 84 * s, l); this.course = [y - h * .32, h * .64];
  }
  minimanche(r, [x, y], neon) {
    const { s } = this.d, { mats } = this, R = Math.min(r.w, r.h) * .47; this.pose(plaque(r.w, r.h, 16 * s, 8 * s, 4 * s), mats.sombre, x, y, 0);
    this.pose(new THREE.TorusGeometry(R, 6 * s, 12, 56), mats.cadre, x, y, 14 * s); this.anneau = this.pose(new THREE.TorusGeometry(R * .9, 1.7 * s, 8, 56), neon(E.CYAN, 1), x, y, 15 * s);
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2, t = this.pose(new THREE.CircleGeometry(R * .085, 3), neon(E.CYAN, .8), x + Math.cos(a) * R * .74, y + Math.sin(a) * R * .74, 14 * s); t.rotation.z = a; }
    const m = this.stick = new THREE.Group(); m.position.set(x, y, 8 * s); this.groupe.add(m);
    for (let i = 0; i < 5; i++) this.pose(new THREE.TorusGeometry(R * (.56 - i * .065), 5 * s, 10, 36), mats.gomme, 0, 0, i * 7 * s, m);
    const L = (pts, seg) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0] * R, p[1] * R)), seg).rotateX(Math.PI / 2);
    this.pose(L([[.13, 0], [.13, .55], [.21, .62], [.25, .85], [.225, 1.05], [.27, 1.25], [.3, 1.42], [.27, 1.52], [.17, 1.58], [0, 1.6]], 28), mats.poignee, 0, 0, 0, m);
    this.pose(new THREE.SphereGeometry(R * .085, 16, 10), mats.rouge, -R * .1, R * .1, R * 1.56, m); this.pose(new THREE.CylinderGeometry(R * .06, R * .06, R * .1, 12).rotateX(Math.PI / 2), mats.metal, R * .12, R * .02, R * 1.57, m);
    this.pose(new THREE.TorusGeometry(R * .27, 1.6 * s, 6, 36), this.neon, 0, 0, R * 1.47, m);
  }
  detente(r, [x, y], std) {
    const { s } = this.d, { mats } = this, t = this.toile(128, 128, 1), c = t.c; c.fillStyle = '#e0a20f'; c.fillRect(0, 0, 128, 128); c.fillStyle = '#14120d'; for (let i = -1; i < 5; i++) { c.beginPath(); c.moveTo(i * 64, 128); c.lineTo(i * 64 + 32, 128); c.lineTo(i * 64 + 160, 0); c.lineTo(i * 64 + 128, 0); c.fill(); }
    t.tex.wrapS = t.tex.wrapT = THREE.RepeatWrapping; t.tex.repeat.set(1 / (46 * s), 1 / (46 * s));
    this.pose(plaque(r.w, r.h, 14 * s, 11 * s, 3 * s, 12 * s), new THREE.MeshStandardMaterial({ map: t.tex, roughness: .6, metalness: .1 }), x, y, 2);
    const q = new THREE.Group(); q.position.set(x, y, 0); this.groupe.add(q); this.capFeu = new THREE.MeshStandardMaterial({ color: 0x7a1009, roughness: .3, metalness: .1, emissive: 0xff2408, emissiveIntensity: 0 });
    this.pose(plaque(r.w - 27 * s, r.h - 27 * s, 11 * s, 20 * s, 7 * s), this.capFeu, 0, 0, 2, q); this.boutons.feu = { q, t: this.ecran(r.w - 44 * s, r.h - 44 * s, 0, 0, 30.5 * s, true, q) };
  }

  /* ---------- une image ---------- */
  redessiner(nom, t, cle, f) { if (this.cles[nom] === cle) return; this.cles[nom] = cle; t.c.setTransform(1, 0, 0, 1, 0, 0); f(t.c, t.w, t.h); t.tex.needsUpdate = true; }
  animer({ vol, dt, touches, feu, infos, mode, portee, soleil, secousse }) {
    const T = this.temps += dt, { s } = this.d, n10 = Math.floor(T * 15), g = [];
    for (const n of this.d.touches) { const e = touches[n], b = this.boutons[n]; this.redessiner(n, b.t, JSON.stringify(e), (c, w, h) => E.legende(c, w, h, e)); }
    this.redessiner('feu', this.boutons.feu.t, feu.mot + feu.actif + Math.round(feu.jauge * 20), (c, w, h) => {
      c.clearRect(0, 0, w, h); if (feu.jauge && !feu.actif) { c.fillStyle = 'rgba(255,170,60,.75)'; c.fillRect(0, h * .9, w * feu.jauge, h * .1); }
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = feu.actif ? '#fff' : 'rgba(255,215,205,.62)'; let px = h * (feu.actif ? .8 : .5); c.font = E.police(px, 700); const l = c.measureText(feu.mot).width; if (l > w * .94) c.font = E.police(px * w * .94 / l, 700); c.fillText(feu.mot, w / 2, h * .5);
    });
    this.capFeu.emissiveIntensity = feu.actif ? .75 + .35 * Math.sin(T * 9) : 0; this.capFeu.color.setHex(feu.actif ? 0xd01c0c : 0x5a120c);
    for (const n in this.boutons) { const q = this.boutons[n].q; q.position.z += ((this.enfonce[n] ? -9 * s : 0) - q.position.z) * Math.min(1, dt * 24); }
    /* les écrans se redessinent quinze fois par seconde, à tour de rôle */
    if (n10 !== this.dernier) {
      this.dernier = n10; const tour = [['systemes', E.systemes, [vol, T]], ['radar', E.radar, [vol, T, portee]], ['camera', E.camera, [vol, mode, T]]];
      for (const [n, f, a] of tour) { const t = this.te[n]; f(t.c, t.w, t.h, ...a); t.tex.needsUpdate = true; }
      E.bandeau(this.tb.c, this.tb.w, this.tb.h, { ...infos, t: T }); this.tb.tex.needsUpdate = true;
    }
    this.levier.position.y += (this.course[0] + this.course[1] * vol.gaz - this.levier.position.y) * Math.min(1, dt * 16);
    this.crans.forEach((c, i) => { const on = vol.regime * 14 > i + .3; if (c.visible !== on) c.visible = on; });
    const mx = vol.manche.tenu ? vol.manche.x : borne(vol.roulis / 72, -1, 1) * .7, my = vol.manche.tenu ? vol.manche.y : borne((vol.assiette - vol.pente) / 14, -1, 1) * .7, k = Math.min(1, dt * 12);
    /* manche tiré vers soi = on monte */
    this.stick.rotation.y += (mx * .5 - this.stick.rotation.y) * k; this.stick.rotation.x += (my * .5 - this.stick.rotation.x) * k;
    this.anneau.material.color.set(vol.manche.tenu ? E.VERT : E.CYAN);

    /* la lumière du soleil tourne dans le cockpit quand l'avion vire */
    this.soleil.position.copy(soleil).multiplyScalar(1000); this.soleil.position.z = Math.abs(this.soleil.position.z) * .55 + 260; this.soleil.intensity = this.force * .68 * borne(.35 + soleil.y * .8 + Math.abs(soleil.x) * .4, .2, 1.1);
    this.lueur.intensity = this.sombre ? 1.1 : .7; this.alarme.intensity = infos.alerte?.grave ? 1.3 * Math.max(0, Math.sin(T * 8)) : 0;
    /* léger mouvement de tête : c'est lui qui fait sentir le relief */
    const vib = vol.regime > .93 ? 1.2 : vol.auSol ? Math.min(1, vol.v / 60) * 1.6 : .25;
    const tx = borne(-vol.roulis * .42, -26, 26) * s + secousse.x * 9 + Math.sin(T * 41) * vib, ty = borne((vol.assiette - vol.pente) * 2.2 - (vol.charge - 1) * 5, -16, 16) * s + secousse.y * 9 + Math.sin(T * 53) * vib;
    this.cam.position.x += (tx - this.cam.position.x) * Math.min(1, dt * 5); this.cam.position.y += (ty - this.cam.position.y) * Math.min(1, dt * 5); this.cam.position.z = this.recul; this.cam.lookAt(this.cam.position.x * .55, this.cam.position.y * .55, 0);
    this.reflet.position.x = vol.roulis * 3 * s;
  }
}
