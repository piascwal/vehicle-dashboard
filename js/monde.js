/* Le monde vu du cockpit : relief, mer, ciel, nuages, base, appareils, effets.
   L'avion reste à l'origine et le monde se déplace autour de lui, ce qui garde
   la précision des calculs et permet à la carte de boucler. */
import * as THREE from '../lib/three.module.min.js';
import { TAILLE, ecart } from './relief.js';
import { direction, PISTE } from './vol.js';

const RAD = Math.PI / 180;
export const AMBIANCES = {
  crepuscule: { soleil: [78, 5], zenith: '#0b1c3f', milieu: '#3f5f93', horizon: '#f0955c', astre: '#ffc07a', force: 3.1, ambiant: '#6f86b8', lumiere: .85, etoiles: .12, nuage: '#f3b79a', expo: 1.05 },
  jour: { soleil: [60, 38], zenith: '#1b5fae', milieu: '#5b9fd8', horizon: '#c7dfec', astre: '#fff3dc', force: 4.2, ambiant: '#a9c9ea', lumiere: 1.25, etoiles: 0, nuage: '#ffffff', expo: .92 },
  nuit: { soleil: [105, 24], zenith: '#01040c', milieu: '#071330', horizon: '#1a3558', astre: '#a9c6ff', force: .75, ambiant: '#3a558a', lumiere: .55, etoiles: 1, nuage: '#24395c', expo: 1.25 },
};

const CIEL = /* glsl */`
uniform vec3 uSoleil, uZenith, uMilieu, uHorizon, uAstre;
vec3 fondCiel(vec3 d){
  float h = max(d.y, 0.0), s = max(dot(d, uSoleil), 0.0);
  vec3 c = mix(uHorizon, uMilieu, smoothstep(0.0, 0.22, h));
  c = mix(c, uZenith, smoothstep(0.12, 0.75, h));
  float pres = pow(1.0 - h, 6.0);
  c = mix(c, uMilieu * 0.75, pres * 0.55 * (1.0 - smoothstep(-0.4, 0.9, dot(normalize(d.xz + 1e-5), normalize(uSoleil.xz)))));
  return c + uAstre * (pow(s, 7.0) * 0.16 + pow(s, 60.0) * 0.28);
}`;
const BRUIT = /* glsl */`
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float bruit(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }`;
const SORTIE = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';

/* fuselage à facettes : une suite de coupes à huit pans */
function coque(coupes) {
  const pts = [], ind = [];
  for (const [z, l, h, b, y = 0] of coupes)
    pts.push(0, y + h, z, l * .45, y + h * .8, z, l, y, z, l * .6, y - b * .8, z, 0, y - b, z, -l * .6, y - b * .8, z, -l, y, z, -l * .45, y + h * .8, z);
  for (let s = 0; s < coupes.length - 1; s++) for (let i = 0; i < 8; i++) {
    const a = s * 8 + i, b = s * 8 + (i + 1) % 8;
    ind.push(a, b, a + 8, b, b + 8, a + 8);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); g.setIndex(ind);
  const p = g.toNonIndexed(); p.computeVertexNormals(); return p;
}
/* aile mince définie par son contour (x, z) */
function voilure(contour, ep = .16) {
  const s = new THREE.Shape(contour.map(([x, z]) => new THREE.Vector2(x, z)));
  const g = new THREE.ExtrudeGeometry(s, { depth: ep, bevelEnabled: true, bevelSize: .08, bevelThickness: .06, bevelSegments: 1 });
  g.rotateX(Math.PI / 2); return g;
}
export function chasseur(couleur, lueur) {
  const g = new THREE.Group();
  const peau = new THREE.MeshStandardMaterial({ color: couleur, roughness: .5, metalness: .2, flatShading: true, side: THREE.DoubleSide, emissive: couleur, emissiveIntensity: .1 });
  const noir = new THREE.MeshStandardMaterial({ color: 0x15181d, roughness: .3, metalness: .7, flatShading: true, side: THREE.DoubleSide });
  const feu = new THREE.MeshBasicMaterial({ color: new THREE.Color(lueur).multiplyScalar(4) });
  const aj = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
  aj(coque([[-9.5, .05, .04, .04], [-7, .75, .5, .4], [-4.2, 1.25, .8, .7], [-1, 2.1, .95, .85], [3, 2.35, .9, .8], [6.6, 1.9, .7, .6], [7.4, 1.6, .5, .5]]), peau);
  aj(coque([[-5.4, .1, .1, .1, .6], [-4.4, .55, .62, .2, .6], [-3, .62, .75, .2, .7], [-1.2, .4, .45, .2, .75], [.4, .1, .1, .1, .8]]), noir);
  for (const s of [-1, 1]) {
    aj(voilure([[s * 1.3, -2.6], [s * 6.6, 3.6], [s * 6.4, 4.9], [s * 1.8, 5.4]]), peau, 0, .05);
    aj(voilure([[s * 1.4, 5.2], [s * 4.2, 7.4], [s * 4, 8.5], [s * 1.4, 7.6]]), peau, 0, .05);
    const d = aj(voilure([[0, 2.6], [2.7, 5.2], [2.7, 6.5], [0, 6.2]]), peau, s * 1.4, .5);
    d.rotation.z = Math.PI / 2 - s * .42;
    aj(new THREE.CylinderGeometry(.62, .72, .9, 10, 1, true).rotateX(Math.PI / 2), noir, s * .82, 0, 7.6);
    aj(new THREE.CircleGeometry(.56, 12), feu, s * .82, 0, 7.75);
  }
  return g;
}
function drone() {
  const g = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: 0xd8dee6, roughness: .4, metalness: .5, flatShading: true, side: THREE.DoubleSide });
  g.add(new THREE.Mesh(coque([[-3, .1, .1, .1], [-1.8, .8, .45, .4], [1.5, .8, .4, .4], [2.8, .3, .2, .2]]), m));
  for (const s of [-1, 1]) {
    g.add(new THREE.Mesh(voilure([[s * .5, -.6], [s * 4.4, .9], [s * 4.4, 1.5], [s * .5, 1.2]]), m));
    const f = new THREE.Mesh(new THREE.SphereGeometry(.22, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(s > 0 ? 0x30ffb0 : 0xff5040).multiplyScalar(3) }));
    f.position.set(s * 4.4, .1, 1.2); g.add(f);
  }
  return g;
}

function texture(taille, peindre) {
  const cv = document.createElement('canvas'); cv.width = taille[0]; cv.height = taille[1];
  peindre(cv.getContext('2d'), taille[0], taille[1]);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

export class Monde {
  constructor(relief) {
    const u = this.u = {
      uSoleil: { value: new THREE.Vector3(0, 1, 0) }, uZenith: { value: new THREE.Color() }, uMilieu: { value: new THREE.Color() },
      uHorizon: { value: new THREE.Color() }, uAstre: { value: new THREE.Color() }, uAmbiant: { value: new THREE.Color() },
      uEtoiles: { value: 0 }, uTemps: { value: 0 }, uAvion: { value: new THREE.Vector3() }, uCale: { value: new THREE.Vector2() }, uCarte: { value: null },
    };
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(62, 1, 1, 30000); this.camera.rotation.order = 'YXZ';
    this.camExt = new THREE.PerspectiveCamera(38, 1.3, 1, 30000);
    this.soleil = new THREE.DirectionalLight(0xffffff, 1);
    this.ambiance = new THREE.HemisphereLight(0xffffff, 0x6a7078, 1);
    this.scene.add(this.soleil, this.soleil.target, this.ambiance);

    /* ciel */
    const ciel = new THREE.Mesh(new THREE.SphereGeometry(20000, 48, 24), new THREE.ShaderMaterial({
      uniforms: u, side: THREE.BackSide, depthWrite: false, depthTest: false,
      vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec3 vD; uniform float uEtoiles, uTemps; ${CIEL} ${BRUIT}
      void main(){
        vec3 d = normalize(vD); vec3 c = fondCiel(d);
        float s = dot(d, uSoleil);
        c += uAstre * (smoothstep(0.99955, 0.99975, s) * 7.0 + pow(max(s, 0.0), 900.0) * 1.2);
        if (d.y > 0.02) {
          vec2 p = d.xz / (d.y + 0.18) * 2.2 + uTemps * 0.0015;
          float n = bruit(p * vec2(1.0, 3.2)) * 0.55 + bruit(p * vec2(2.7, 7.0) + 4.0) * 0.3 + bruit(p * vec2(6.0, 15.0)) * 0.15;
          float voile = smoothstep(0.5, 0.86, n) * smoothstep(0.02, 0.2, d.y);
          c = mix(c, uHorizon * 1.05 + uAstre * 0.22 * pow(max(s, 0.0), 3.0), voile * 0.5);
          if (uEtoiles > 0.0) {
            vec2 q = vec2(atan(d.z, d.x) * 90.0, asin(d.y) * 110.0), i = floor(q); float r = hash(i);
            c += vec3(0.8, 0.9, 1.0) * uEtoiles * step(0.975, r) * smoothstep(0.32, 0.0, length(fract(q) - 0.5)) * (0.5 + r) * smoothstep(0.05, 0.4, d.y);
          }
        }
        gl_FragColor = vec4(c, 1.0); ${SORTIE}
      }`,
    }));
    ciel.renderOrder = -10; ciel.frustumCulled = false; this.scene.add(ciel);

    /* relief : une grille fixe calée sur la carte, dont les hauteurs sont lues dans une texture */
    const demi = new Uint16Array(relief.donnees.length);
    for (let i = 0; i < demi.length; i++) demi[i] = THREE.DataUtils.toHalfFloat(relief.donnees[i]);
    const carte = new THREE.DataTexture(demi, relief.N, relief.N, THREE.RGBAFormat, THREE.HalfFloatType);
    carte.wrapS = carte.wrapT = THREE.RepeatWrapping; carte.magFilter = THREE.LinearFilter; carte.minFilter = THREE.LinearMipmapLinearFilter;
    carte.generateMipmaps = true; carte.anisotropy = 4; carte.needsUpdate = true; u.uCarte.value = carte;
    const n = 288; this.maille = TAILLE / 320;
    const geo = new THREE.PlaneGeometry(n * this.maille, n * this.maille, n, n).rotateX(-Math.PI / 2);
    const sol = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      uniforms: u,
      vertexShader: `uniform sampler2D uCarte; uniform vec3 uAvion; uniform vec2 uCale; varying vec3 vP; varying vec2 vUv2;
      void main(){ vec2 m = position.xz + uCale; vUv2 = (m + ${(TAILLE / relief.N / 2).toFixed(1)}) / ${TAILLE.toFixed(1)};
        float h = max(textureLod(uCarte, vUv2, 0.0).x, 0.0);
        vP = vec3(m.x - uAvion.x, h - uAvion.y, m.y - uAvion.z);
        gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }`,
      fragmentShader: `uniform sampler2D uCarte; uniform vec3 uAvion, uAmbiant; uniform float uTemps, uEtoiles; varying vec3 vP; varying vec2 vUv2; ${CIEL} ${BRUIT}
      void main(){
        vec4 t = texture2D(uCarte, vUv2); float dist = length(vP); vec3 v = vP / dist;
        vec2 m = vP.xz + uAvion.xz; vec3 c; float h = t.x;
        float pres = 1.0 - smoothstep(1500.0, 7000.0, dist);
        if (h > 0.5) {
          float g = bruit(m * 0.021) * 0.6 + bruit(m * 0.085) * 0.4 * pres + 0.2 * (1.0 - pres);
          vec3 n = normalize(vec3(t.y + (bruit(m * 0.03) - 0.5) * 0.35 * pres, sqrt(max(0.05, 1.0 - t.y * t.y - t.z * t.z)), t.z + (bruit(m * 0.03 + 9.0) - 0.5) * 0.35 * pres));
          float raide = 1.0 - n.y;
          vec3 bas = mix(vec3(0.075, 0.12, 0.055), vec3(0.19, 0.18, 0.09), g);
          bas = mix(vec3(0.42, 0.36, 0.25), bas, smoothstep(2.0, 22.0, h));
          vec3 roche = mix(vec3(0.17, 0.155, 0.15), vec3(0.32, 0.29, 0.27), g);
          c = mix(bas, roche, smoothstep(0.1, 0.32, raide + h * 0.00011));
          c = mix(c, vec3(0.86, 0.9, 0.96), smoothstep(1250.0, 1750.0, h + g * 380.0) * (1.0 - smoothstep(0.28, 0.5, raide)));
          c *= uAstre * max(dot(n, uSoleil), 0.0) * UFORCE + uAmbiant * (0.45 + 0.55 * n.y);
        } else {
          float o = pres * 0.09 + 0.02;
          vec2 q = m * 0.012; float a = bruit(q + uTemps * 0.35) + bruit(q * 2.3 - uTemps * 0.5) * 0.5, b = bruit(q + 31.0 - uTemps * 0.3) + bruit(q * 2.3 + 17.0 + uTemps * 0.45) * 0.5;
          vec3 n = normalize(vec3((a - 0.75) * o, 1.0, (b - 0.75) * o)), r = reflect(v, n); r.y = abs(r.y);
          float f = 0.03 + 0.97 * pow(1.0 - max(dot(-v, n), 0.0), 5.0);
          vec3 fond = vec3(0.006, 0.035, 0.055) * (uAmbiant + uAstre * 0.6);
          fond = mix(fond, vec3(0.03, 0.14, 0.15) * (uAmbiant + uAstre * 0.4), smoothstep(-22.0, 0.0, h));
          c = mix(fond, fondCiel(r), f) + uAstre * pow(max(dot(r, uSoleil), 0.0), 240.0) * 3.0;
        }
        float brume = 1.0 - exp(-pow(dist / 9500.0, 1.7));
        c = mix(c, fondCiel(normalize(vec3(v.x, max(v.y, 0.0) * 0.6, v.z))), brume);
        gl_FragColor = vec4(c, 1.0); ${SORTIE}
      }`.replace('UFORCE', 'uForce').replace('uniform float uTemps', 'uniform float uForce, uTemps'),
    }));
    u.uForce = { value: 1 };
    sol.frustumCulled = false; this.scene.add(sol);

    this.base = this.creerBase(relief); this.scene.add(this.base);
    this.creerNuages();

    this.ennemis = [0, 1, 2].map(() => { const m = chasseur(0x59616b, 0xff7a30); m.visible = false; this.scene.add(m); return m; });
    this.moi = chasseur(0x8b98a6, 0x5cc8ff); this.moi.visible = false; this.scene.add(this.moi);
    this.drone = drone(); this.drone.visible = false; this.scene.add(this.drone);
    this.missiles = Array.from({ length: 4 }, () => {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(new THREE.CylinderGeometry(.35, .35, 6, 8).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xe8edf2 })));
      const f = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.halo, color: 0xffc890, blending: THREE.AdditiveBlending, depthWrite: false })); f.scale.setScalar(22); f.position.z = 4; g.add(f);
      g.visible = false; this.scene.add(g); return g;
    });
    this.creerEffets();
    this.ambiancer('crepuscule');
  }

  creerBase(relief) {
    const g = new THREE.Group(); this.niveauBase = relief.hauteur(0, 0);
    const piste = texture([2048, 128], (c, w, h) => {
      c.fillStyle = '#23262a'; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 2600; i++) { c.fillStyle = `rgba(${Math.random() < .5 ? '0,0,0' : '120,125,130'},.10)`; c.fillRect(Math.random() * w, Math.random() * h, 14 * Math.random(), 2); }
      c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(150, 38, 420, 52);
      c.fillStyle = '#e6e8ea'; c.fillRect(0, 5, w, 2); c.fillRect(0, h - 7, w, 2);
      for (let x = 210; x < w - 200; x += 44) c.fillRect(x, h / 2 - 1.5, 24, 3);
      for (const x of [16, w - 76]) for (let y = 14; y < h - 12; y += 13) if (Math.abs(y + 3 - h / 2) > 8) c.fillRect(x, y, 60, 7);
      for (const x of [330, w - 360]) for (const y of [34, h - 44]) c.fillRect(x, y, 40, 10);
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(PISTE.longueur, PISTE.largeur).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: piste, roughness: .8, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -40 }));
    m.position.y = 1; g.add(m);
    /* feux de piste et de rampe */
    const pos = [], col = [], aj = (x, y, z, r, v, b) => { pos.push(x, y, z); col.push(r, v, b); };
    for (let x = -1500; x <= 1500; x += 60) for (const s of [-1, 1]) aj(x, 2, s * 33, 1, .85, .55);
    for (let z = -30; z <= 30; z += 6) { aj(-1510, 2, z, .1, 1, .45); aj(1510, 2, z, 1, .12, .08); }
    for (let i = 1; i < 16; i++) for (let z = -8; z <= 8; z += 4) aj(-1510 - i * 60, 2.5, z, .75, .9, 1);
    for (let x = -900; x < 900; x += 45) aj(x, 1.5, 150, .15, .4, 1);
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); lg.setAttribute('color', new THREE.Float32BufferAttribute(col.map(v => v * 2.4), 3));
    this.halo = texture([64, 64], c => { const d = c.createRadialGradient(32, 32, 0, 32, 32, 32); d.addColorStop(0, '#fff'); d.addColorStop(.2, 'rgba(255,255,255,.75)'); d.addColorStop(.5, 'rgba(255,255,255,.15)'); d.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = d; c.fillRect(0, 0, 64, 64); });
    g.add(new THREE.Points(lg, new THREE.PointsMaterial({ size: 9, map: this.halo, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })));
    /* hangars et tours, fenêtres allumées */
    const fen = texture([128, 128], (c, w, h) => { c.fillStyle = '#000'; c.fillRect(0, 0, w, h); for (let y = 6; y < h; y += 14) for (let x = 5; x < w; x += 12) if (Math.random() < .55) { c.fillStyle = Math.random() < .7 ? '#ffd9a0' : '#9fdcff'; c.fillRect(x, y, 6, 6); } });
    this.murs = new THREE.MeshStandardMaterial({ color: 0x59626c, roughness: .7, metalness: .2, emissive: 0xffffff, emissiveMap: fen, emissiveIntensity: .7 });
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0), this.murs, 64), mt = new THREE.Matrix4();
    let r = 7; const alea = () => (r = r * 16807 % 2147483647) / 2147483647;
    for (let i = 0; i < 64; i++) {
      const tour = i % 9 === 0, s = i % 3 ? 1 : -1;
      im.setMatrixAt(i, mt.makeScale(tour ? 26 : 40 + alea() * 70, tour ? 70 + alea() * 60 : 12 + alea() * 24, tour ? 26 : 35 + alea() * 50).setPosition(-1300 + i * 41, 0, s * (230 + alea() * 420)));
    }
    im.frustumCulled = false; g.add(im);
    return g;
  }

  creerNuages() {
    const formes = [1, 2, 3].map(k => texture([256, 256], (c, w, h) => {
      let r = k * 977; const a = () => (r = r * 16807 % 2147483647) / 2147483647;
      for (let i = 0; i < 70; i++) {
        const t = a() * 6.28, d = Math.sqrt(a()) * 78, x = w / 2 + Math.cos(t) * d * 1.05, y = h * .56 + Math.sin(t) * d * .42, q = 16 + a() * 32;
        const cl = Math.round(205 + 50 * Math.max(0, Math.min(1, (h * .66 - y) / 70)));
        const deg = c.createRadialGradient(x, y - q * .2, 0, x, y, q); deg.addColorStop(0, `rgba(${cl},${cl},${cl},.30)`); deg.addColorStop(1, `rgba(${cl},${cl},${cl},0)`);
        c.fillStyle = deg; c.fillRect(0, 0, w, h);
      }
    }));
    this.nuages = Array.from({ length: 54 }, (_, i) => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: formes[i % 3], transparent: true, depthWrite: false, opacity: 0 }));
      const t = 900 + Math.random() * 1500; s.scale.set(t * 1.7, t, 1); s.material.rotation = (Math.random() - .5) * .25;
      s.lieu = { x: Math.random() * TAILLE, y: 1900 + Math.random() * 1100, z: Math.random() * TAILLE };
      this.scene.add(s); return s;
    });
  }

  creerEffets() {
    const n = this.nbGrains = 420;
    this.grains = Array.from({ length: n }, () => ({ vie: 0, duree: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t0: 1, t1: 1, c: [1, 1, 1], a: 1 })); this.iGrain = 0;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('teinte', new THREE.BufferAttribute(new Float32Array(n * 4), 4));
    g.setAttribute('taille', new THREE.BufferAttribute(new Float32Array(n), 1));
    this.pts = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: { uMap: { value: this.halo }, uH: { value: 800 } }, transparent: true, depthWrite: false,
      vertexShader: 'attribute vec4 teinte; attribute float taille; uniform float uH; varying vec4 vC; void main(){ vC = teinte; vec4 p = viewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_PointSize = min(taille * uH / max(-p.z, 1.0), 512.0); }',
      fragmentShader: `uniform sampler2D uMap; varying vec4 vC; void main(){ float a = texture2D(uMap, gl_PointCoord).a * vC.a; if (a < 0.004) discard; gl_FragColor = vec4(vC.rgb, a); ${SORTIE} }`,
    }));
    this.pts.frustumCulled = false; this.scene.add(this.pts);
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(48 * 3), 3));
    this.traces = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: new THREE.Color(5, 3.4, 1.4), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.traces.frustumCulled = false; this.scene.add(this.traces);
  }
  grain(o) { Object.assign(this.grains[this.iGrain], { vx: 0, vy: 0, vz: 0, a: 1 }, o, { vie: o.duree }); this.iGrain = (this.iGrain + 1) % this.nbGrains; }
  explosion({ x, y, z }) {
    const h = () => (Math.random() - .5) * 2;
    this.grain({ x, y, z, t0: 60, t1: 420, duree: .35, c: [9, 8, 6] });
    for (let i = 0; i < 26; i++) this.grain({ x: x + h() * 8, y: y + h() * 8, z: z + h() * 8, vx: h() * 60, vy: h() * 50 + 8, vz: h() * 60, t0: 16, t1: 80 + Math.random() * 50, duree: .7 + Math.random() * .8, c: [6, 2.2 + Math.random(), .5] });
    for (let i = 0; i < 26; i++) this.grain({ x: x + h() * 20, y: y + h() * 20, z: z + h() * 20, vx: h() * 28, vy: h() * 20 + 6, vz: h() * 28, t0: 40, t1: 170, duree: 3 + Math.random() * 2, c: [.05, .05, .055], a: .75 });
  }

  ambiancer(nom) {
    const a = AMBIANCES[nom], u = this.u, d = direction(...a.soleil); this.reglage = a;
    u.uSoleil.value.set(d.x, d.y, d.z);
    u.uZenith.value.set(a.zenith); u.uMilieu.value.set(a.milieu); u.uHorizon.value.set(a.horizon); u.uAstre.value.set(a.astre);
    u.uAmbiant.value.set(a.ambiant).multiplyScalar(a.lumiere); u.uEtoiles.value = a.etoiles; u.uForce.value = a.force * .85;
    this.soleil.color.set(a.astre); this.soleil.intensity = a.force; this.soleil.position.set(d.x, d.y, d.z).multiplyScalar(100);
    this.ambiance.color.set(a.ambiant); this.ambiance.intensity = a.lumiere * 3.4;
    this.murs.emissiveIntensity = nom === 'jour' ? .15 : 1.4;
    for (const n of this.nuages) n.material.color.set(a.nuage).multiplyScalar(nom === 'jour' ? 1.1 : .9);
  }

  /* oriente un objet comme un avion */
  poser(o, x, y, z, capD, tangage, roulis) {
    o.position.set(x, y, z); o.rotation.order = 'YXZ'; o.rotation.set(tangage * RAD, -capD * RAD, -roulis * RAD);
  }

  suivre(vol, dt, secousse) {
    const u = this.u; u.uTemps.value += dt; this.vol = vol;
    u.uAvion.value.set(vol.x, vol.y, vol.z);
    u.uCale.value.set(Math.round(vol.x / this.maille) * this.maille, Math.round(vol.z / this.maille) * this.maille);
    this.camera.position.set(0, 0, 0);
    this.camera.rotation.set((vol.assiette + secousse.y) * RAD, (-vol.cap + secousse.x) * RAD, -vol.roulis * RAD);

    this.base.position.set(ecart(-vol.x), this.niveauBase - vol.y, ecart(-vol.z));
    for (const n of this.nuages) {
      const x = ecart(n.lieu.x - vol.x), y = n.lieu.y - vol.y, z = ecart(n.lieu.z - vol.z), d = Math.hypot(x, y, z);
      n.position.set(x, y, z); n.visible = d < 15500;
      n.material.opacity = Math.min(1, Math.max(0, (d - 250) / 1500)) * Math.min(1, Math.max(0, (15500 - d) / 6000)) * .92;
    }
    this.ennemis.forEach((m, i) => {
      const c = vol.contacts[i]; m.visible = !!c; if (!c) return;
      this.poser(m, ecart(c.x - vol.x), c.y - vol.y, ecart(c.z - vol.z), Math.atan2(c.d.x, -c.d.z) / RAD, Math.asin(c.d.y) / RAD, c.roulis);
      /* grossi au loin pour rester visible sur un écran de voiture */
      m.scale.setScalar(1.6 + Math.min(3.4, c.dist / 1500));
      if (c.touche > .1 && Math.random() < .5) this.grain({ x: c.x, y: c.y, z: c.z, t0: 8, t1: 30, duree: .25, c: [8, 5, 2] });
    });
    this.missiles.forEach((g, i) => {
      const m = vol.tirs[i]; g.visible = !!m; if (!m) return;
      this.poser(g, ecart(m.x - vol.x), m.y - vol.y, ecart(m.z - vol.z), Math.atan2(m.d.x, -m.d.z) / RAD, Math.asin(m.d.y) / RAD, 0);
      for (let k = 0; k < 2 && dt; k++) { const r = m.v * dt * (k / 2); this.grain({ x: m.x - m.d.x * (r + 5), y: m.y - m.d.y * (r + 5), z: m.z - m.d.z * (r + 5), vy: 1, t0: 5, t1: 26, duree: 2.2, c: [.75, .75, .78], a: .5 }); }
    });

    /* fumées et éclats */
    const p = this.pts.geometry.attributes.position.array, t = this.pts.geometry.attributes.teinte.array, s = this.pts.geometry.attributes.taille.array;
    this.grains.forEach((g, i) => {
      g.vie = Math.max(0, g.vie - dt); const k = 1 - g.vie / g.duree;
      g.x += g.vx * dt; g.y += g.vy * dt; g.z += g.vz * dt;
      p[i * 3] = ecart(g.x - vol.x); p[i * 3 + 1] = g.y - vol.y; p[i * 3 + 2] = ecart(g.z - vol.z);
      t[i * 4] = g.c[0]; t[i * 4 + 1] = g.c[1]; t[i * 4 + 2] = g.c[2]; t[i * 4 + 3] = g.vie ? g.a * (1 - k) : 0;
      s[i] = g.vie ? g.t0 + (g.t1 - g.t0) * Math.sqrt(k) : 0;
    });
    for (const a of ['position', 'teinte', 'taille']) this.pts.geometry.attributes[a].needsUpdate = true;

    /* balles traçantes : les nôtres partent sous le nez, les leurs viennent vers nous */
    const l = this.traces.geometry.attributes.position.array; l.fill(0); let k = 0;
    const trait = (a, b) => { if (k < 48) { l.set([a.x, a.y, a.z, b.x, b.y, b.z], k * 3); k += 2; } };
    if (vol.trace) {
      const but = new THREE.Vector3(0, 0, -2000);
      if (vol.cible) but.set(ecart(vol.cible.x - vol.x), vol.cible.y - vol.y, ecart(vol.cible.z - vol.z)); else but.applyEuler(this.camera.rotation);
      for (let i = 0; i < 6; i++) {
        const o = new THREE.Vector3(i % 2 ? 3 : -3, -4, -6).applyEuler(this.camera.rotation), q = Math.random();
        trait(o.clone().lerp(but, q * .8), o.clone().lerp(but, q * .8 + .05));
      }
    }
    for (const c of vol.contacts) if (c.tir) {
      const o = new THREE.Vector3(ecart(c.x - vol.x), c.y - vol.y, ecart(c.z - vol.z)), b = new THREE.Vector3((Math.random() - .5) * 60, -10 + Math.random() * 40, 0);
      for (let i = 0; i < 3; i++) { const q = Math.random() * .9; trait(o.clone().lerp(b, q), o.clone().lerp(b, q + .06)); }
    }
    this.traces.geometry.attributes.position.needsUpdate = true;
  }

  /* petite caméra : la cible en gros plan, ou notre avion vu de l'extérieur */
  filmer(renderer, cible, mode) {
    const v = this.vol, c = this.camExt;
    c.up.set(0, 1, 0);
    if (mode === 'cible' && v.cible) {
      const p = new THREE.Vector3(ecart(v.cible.x - v.x), v.cible.y - v.y, ecart(v.cible.z - v.z)), d = p.length();
      c.position.copy(p).multiplyScalar(Math.max(0, 1 - 95 / d)); c.position.y += 14; c.lookAt(p); c.fov = 26;
    } else {
      this.moi.visible = true; this.poser(this.moi, 0, 0, 0, v.cap, v.assiette, v.roulis);
      const t = this.u.uTemps.value * .12;
      c.position.set(Math.sin(t) * 26, 7 + Math.sin(t * .7) * 3, Math.cos(t) * 26); c.lookAt(0, 0, 0); c.fov = 40;
      if (v.robot) {
        this.drone.visible = true; const a = Math.min(1, v.robot.t / 2), fin = Math.max(0, v.robot.t - v.robot.duree + 1), e = 1 - a + fin;
        const o = new THREE.Vector3(3 + e * 40, 4.2 + e * 16 + Math.sin(t * 20) * .2, 2 + e * 20).applyEuler(this.moi.rotation);
        this.poser(this.drone, o.x, o.y, o.z, v.cap, v.assiette, v.roulis);
      }
    }
    c.updateProjectionMatrix();
    const h = this.pts.material.uniforms.uH, avant = h.value; h.value = 300;
    renderer.setRenderTarget(cible); renderer.clear(); renderer.render(this.scene, c); renderer.setRenderTarget(null);
    h.value = avant; this.moi.visible = this.drone.visible = false;
  }
}
