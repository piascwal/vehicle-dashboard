import * as THREE from '../lib/three.module.min.js';
import { creerRelief } from './relief.js';
import { Vol } from './vol.js';
import { Monde } from './monde.js';
import { Cockpit, disposer } from './cockpit.js';
import { cardinal, visee, VERT, AMBRE, CYAN, ROUGE } from './ecrans.js';

const { Son } = window;
const $ = id => document.getElementById(id);
const tous = s => [...document.querySelectorAll(s)];
const texte = (el, v) => { v = String(v); if (el.textContent !== v) el.textContent = v; };
const zone = n => document.querySelector(`[data-zone=${n}]`);
const calme = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- annonces ---------- */
const DELAIS = { contact: 16, sol: 8, touche: 5, verrou: 6, decrochage: 8 };
const PRIORITES = { mission: 0, contact: 0, parc: 0, moteur: 0, trainSorti: 0, trainRentre: 0, critique: 3, panne: 3, decrochage: 3, touche: 2, sol: 3 };
const dernieres = {};
let missionTexte = '', repliqueTexte = '', choc = 0;
function annoncer(quoi, detail) {
  if (quoi === 'canon') return Son.canon();
  if (quoi === 'missile') return Son.missile();
  if (quoi === 'explosion') { monde.explosion(detail); return Son.explosion(); }
  if (quoi === 'toucher') { choc = .7; return Son.impact(); }
  if (quoi === 'verrou') Son.verrou();
  if (quoi === 'touche') { choc = 1; Son.impact(); if (vol.etat <= 40) quoi = 'critique'; }
  if (quoi === 'pose') setTimeout(replacer, 2600);
  const t = performance.now() / 1000;
  if (t - (dernieres[quoi] ?? -99) < (DELAIS[quoi] ?? 0)) return;
  if (Son.dire(quoi, PRIORITES[quoi] ?? 1, detail && quoi + '-' + detail)) dernieres[quoi] = t;
}
/* après l'atterrissage : retour en bout de piste derrière un fondu */
function replacer() {
  if (vol.plan !== 'sol' || !vol.auSol) return;
  $('fondu').classList.add('noir');
  setTimeout(() => { if (vol.auSol && vol.v < 5) vol.replacer(); $('fondu').classList.remove('noir'); }, 700);
}

/* ---------- alertes : une seule à la fois, la plus grave, avec son remède ---------- */
const ALERTES = [
  { si: () => vol.carburant <= 8, mot: 'Carburant', geste: 'Ravitailler', icone: 'carburant', type: 'carburant', grave: true, voix: 'panne' },
  { si: () => vol.etat <= 40, mot: 'Appareil', geste: 'Réparer', icone: 'etat', type: 'etat', grave: true, voix: 'critique' },
  { si: () => !vol.obus && !vol.missiles, mot: 'Armes vides', geste: 'Réarmer', icone: 'munitions', type: 'munitions', grave: true, voix: 'vide' },
  { si: () => vol.carburant <= 25, mot: 'Carburant', geste: 'Ravitailler', icone: 'carburant', type: 'carburant', voix: 'carburant' },
  { si: () => vol.munitions <= 25, mot: 'Munitions', geste: 'Réarmer', icone: 'munitions', type: 'munitions', voix: 'munitions' },
];
let alerte = null;
function surveiller() {
  const a = vol.robot ? null : ALERTES.find(x => x.si()) || null;
  if (a === alerte) return;
  alerte = a;
  if (a) { Son.alarme(!!a.grave); Son.dire(a.voix, a.grave ? 3 : 2); }
}

/* ---------- état du poste ---------- */
let ambiance = 'crepuscule', camera = 'cible', portee = 10000, enMarche = false, enRoute = false;
const HEURES = { crepuscule: 'Crépuscule', jour: 'Plein jour', nuit: 'Nuit' };
try { const a = localStorage.getItem('planche-heure'); if (HEURES[a]) ambiance = a; } catch { /* stockage refusé */ }

let vol, monde, cockpit, renderer, dispo, foyer = 700, axe = 200, ratio = 1;
const camInverse = new THREE.Quaternion(), vSoleil = new THREE.Vector3(), vp = new THREE.Vector3();

function mesurer() {
  const W = innerWidth, H = innerHeight; if (!W || !H) return;
  dispo = disposer(W, H); foyer = Math.max(W * .62, H * .5); axe = dispo.vue * .56;
  const c = monde.camera; c.fov = Math.atan(H / 2 / foyer) * 360 / Math.PI; c.aspect = W / H;
  /* l'axe de l'avion est au milieu du pare-brise, pas au milieu de l'écran */
  c.setViewOffset(W, H, 0, H / 2 - axe, W, H);
  renderer.setPixelRatio(ratio); renderer.setSize(W, H, false);
  cockpit.construire(dispo);
  monde.camExt.aspect = cockpit.filmRatio;
  const v = $('visee'), k = Math.min(2, devicePixelRatio || 1); v.width = W * k; v.height = H * k; v.getContext('2d').setTransform(k, 0, 0, k, 0, 0);
  for (const n in dispo.zones) {
    const r = dispo.zones[n], els = tous(`[data-zone=${n}]`);
    els.forEach((e, i) => { const l = r.w / els.length; Object.assign(e.style, { left: r.x + i * l + 'px', top: r.y + 'px', width: l + 'px', height: r.h + 'px' }); });
  }
}
function changerHeure(a) {
  ambiance = a; monde.ambiancer(a); cockpit.ambiancer(monde.reglage); renderer.toneMappingExposure = monde.reglage.expo;
  texte($('heure').querySelector('span'), HEURES[a]);
  try { localStorage.setItem('planche-heure', a); } catch { /* idem */ }
}
const projeter = (x, y, z) => { vp.set(x, y, z).applyQuaternion(camInverse); const d = Math.max(1, Math.abs(vp.z)); return { devant: vp.z < 0, x: dispo.W / 2 + foyer * vp.x / d, y: axe - foyer * vp.y / d }; };

const MANOEUVRE = { sol: ['Décoller', 'decoller'], decollage: ['Décollage', 'decoller'], roulage: ['Roulage', 'retour'], patrouille: ['Rentrer', 'retour'], retour: ['Repartir', 'decoller'], finale: ['Repartir', 'decoller'] };
const TIR = { sol: 'Au sol', vide: 'Vide', libre: 'Libre', visee: 'Visée', feu: 'Feu' };
function touches() {
  const [mot, ic] = MANOEUVRE[vol.plan], son = Son.reglages.actif, m = vol.arme === 'missile';
  return {
    manoeuvre: { mot, icone: ic, couleur: vol.plan === 'sol' ? AMBRE : CYAN, allume: vol.plan !== 'roulage' },
    moteur: { mot: 'Moteur', icone: 'moteur', couleur: VERT, allume: vol.moteur },
    train: { mot: 'Train', icone: 'train', couleur: vol.trainPos > .02 && vol.trainPos < .98 ? AMBRE : VERT, allume: vol.trainPos > .02 },
    volets: { mot: 'Volets', icone: 'volets', couleur: VERT, allume: vol.volets },
    auto: { mot: 'Auto', icone: 'auto', couleur: vol.manche.tenu ? AMBRE : CYAN, allume: vol.auto },
    arme: { mot: m ? 'Missile' : 'Canon', icone: m ? 'missile' : 'canon', couleur: (m ? vol.missiles : vol.obus) ? CYAN : ROUGE, allume: true, detail: m ? vol.missiles : Math.ceil(vol.obus) },
    son: { mot: son ? 'Son' : 'Muet', icone: son ? 'son' : 'muet', couleur: son ? CYAN : ROUGE, allume: true },
    reglages: { mot: 'Réglages', icone: 'reglages', couleur: CYAN, allume: !$('reglages').hidden },
  };
}
function radioTexte() {
  if (Son.parle()) return repliqueTexte;
  return { sol: vol.moteur ? 'Prêt au départ' : 'Au parking', decollage: 'Décollage', roulage: 'Posé', patrouille: missionTexte || 'En vol', retour: 'Retour base', finale: 'Approche' }[vol.plan];
}

/* ---------- boucle ---------- */
let avant = 0, image = 0, lenteur = 0, mesures = 0;
function boucle(t) {
  requestAnimationFrame(boucle);
  const reel = (t - avant) / 1000, dt = Math.min(.05, reel); avant = t;
  if (enRoute) { afficherRoute(); return; }
  const pause = !$('reglages').hidden;
  if (enMarche && !pause) { vol.avancer(dt); surveiller(); }
  Son.moteur(enMarche && !pause ? vol.regime : 0, vol.vitesse);
  rendre(pause ? 0 : dt);
  /* si la machine peine, on baisse la finesse de l'image avant de perdre la fluidité */
  if (reel < .5 && document.visibilityState === 'visible') { lenteur += reel; mesures++; }
  if (mesures >= 45) {
    const m = lenteur / mesures; lenteur = mesures = 0;
    if (m > .026 && ratio > .6) { ratio = Math.max(.6, ratio * .82); renderer.setPixelRatio(ratio); }
  }
}
function rendre(dt) {
  choc = Math.max(0, choc - dt * 1.7); const k = calme ? 0 : choc * choc, sec = { x: (Math.random() - .5) * k * 2.4, y: (Math.random() - .5) * k * 2.4 };
  monde.suivre(vol, dt, sec);
  const c = monde.camera; c.updateMatrixWorld(); camInverse.copy(c.quaternion).invert(); vSoleil.copy(monde.u.uSoleil.value).applyQuaternion(camInverse);
  monde.pts.material.uniforms.uH.value = foyer * ratio;
  cockpit.animer({
    vol, dt, touches: touches(), mode: camera, portee, soleil: vSoleil, secousse: { x: sec.x * 6, y: sec.y * 6 },
    feu: { mot: TIR[vol.tir], actif: vol.tir === 'feu', jauge: vol.tir === 'visee' ? vol.verrou : 0 },
    infos: { alerte, texte: radioTexte(), onde: Son.niveaux(7) },
  });
  if (image++ % 3 === 0) monde.filmer(renderer, cockpit.film, camera);
  renderer.clear(); renderer.render(monde.scene, c); renderer.clearDepth(); renderer.render(cockpit.scene, cockpit.cam);
  const message = vol.sauvetage ? { texte: 'Remontez', rouge: true } : vol.decroche ? { texte: 'Décrochage', rouge: true } : vol.tir === 'feu' ? { texte: 'Feu', rouge: true } : null;
  visee($('visee').getContext('2d'), { W: dispo.W, haut: dispo.vue, cy: axe, f: foyer, s: dispo.s, vol, projeter, message: enMarche ? message : null });
}

/* ---------- route : la position dit si la voiture roule ---------- */
const route = { suivi: null, roule: false, vitesse: null, cap: null, vu: 0, rapides: 0, lentDepuis: 0, avant: null };
function entrerRoute() {
  if (enRoute) return;
  enRoute = true; $('route').hidden = false; $('reglages').hidden = true; lacher(); Son.taire(); Son.moteur(0, 0); demanderPosition(); Son.dire('route', 3);
}
function quitterRoute() { if (route.roule) return; enRoute = false; $('route').hidden = true; }
function demanderPosition() {
  if (route.suivi !== null || !navigator.geolocation) return;
  route.suivi = navigator.geolocation.watchPosition(surPosition, e => {
    if (e.code === 1) { navigator.geolocation.clearWatch(route.suivi); route.suivi = null; }
  }, { enableHighAccuracy: true, maximumAge: 1000 });
}
function surPosition(p) {
  const { latitude: la, longitude: lo, speed, heading, accuracy } = p.coords, t = p.timestamp / 1000, r = Math.PI / 180, av = route.avant;
  let ms = speed, cap = heading;
  if (ms == null || Number.isNaN(ms)) {
    /* certains navigateurs ne donnent pas la vitesse : on la déduit du déplacement */
    if (av && t - av.t < 1) return;
    if (av && t - av.t < 15) {
      const dx = (lo - av.lo) * r * Math.cos(la * r) * 6371000, dy = (la - av.la) * r * 6371000, d = Math.hypot(dx, dy);
      /* un déplacement plus petit que l'imprécision n'est pas un déplacement */
      const vrai = d > Math.min(30, Math.max(accuracy, av.precision) * .5);
      ms = vrai ? d / (t - av.t) : 0; if (vrai) cap = (Math.atan2(dx, dy) / r + 360) % 360;
    }
    route.avant = { la, lo, t, precision: accuracy };
  }
  if (ms == null || Number.isNaN(ms)) return;
  route.vu = performance.now(); route.vitesse = Math.round(ms * 3.6);
  if (cap != null && !Number.isNaN(cap) && route.vitesse > 5) route.cap = cap;
  route.rapides = route.vitesse > 7 ? route.rapides + 1 : 0;
  if (route.vitesse >= 3) route.lentDepuis = 0; else if (!route.lentDepuis) route.lentDepuis = route.vu;
  if (!route.roule && route.rapides >= 2) { route.roule = true; entrerRoute(); }
  else if (route.roule && route.lentDepuis && route.vu - route.lentDepuis > 5000) { route.roule = false; Son.dire('arret', 1); }
}
function afficherRoute() {
  $('route').classList.toggle('roule', route.roule);
  const heure = route.vitesse == null, frais = performance.now() - route.vu < 10000;
  /* sans position, la page reste utile : elle donne l'heure */
  texte($('route-chiffre'), heure ? new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : frais ? route.vitesse : '--');
  texte($('route-unite'), heure ? '' : 'km/h'); texte($('route-cap'), heure || route.cap == null ? '' : cardinal(route.cap));
}

/* ---------- commandes ---------- */
let rafale = null;
function relacherFeu() { clearInterval(rafale); rafale = null; if (cockpit) cockpit.enfonce.feu = false; }
function presserFeu() {
  relacherFeu(); cockpit.enfonce.feu = true; vol.tirer();
  if (vol.arme === 'canon') rafale = setInterval(() => vol.arme === 'canon' ? vol.tirer() : relacherFeu(), 90);
}
function lacher() { relacherFeu(); vol.manche.x = vol.manche.y = 0; vol.manche.tenu = false; for (const n in cockpit.enfonce) cockpit.enfonce[n] = false; }

function brancher() {
  const ACTIONS = {
    bandeau: () => alerte ? vol.envoyerRobot(alerte.type) : Son.repeter(),
    radar: () => { portee = portee === 10000 ? 5000 : 10000; },
    camera: () => { camera = camera === 'cible' ? 'avion' : 'cible'; },
    manoeuvre: () => vol.manoeuvre(), moteur: () => vol.basculerMoteur(), train: () => vol.basculerTrain(),
    volets: () => { vol.volets = !vol.volets; }, auto: () => { vol.auto = !vol.auto; },
    arme: () => { vol.arme = vol.arme === 'missile' ? 'canon' : 'missile'; },
    son: () => Son.basculer('actif'), reglages: () => { lacher(); $('reglages').hidden = false; },
  };
  for (const n in ACTIONS) {
    const e = zone(n);
    e.addEventListener('pointerdown', () => { cockpit.enfonce[n] = true; });
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) e.addEventListener(ev, () => { cockpit.enfonce[n] = false; });
    e.addEventListener('click', () => { ACTIONS[n](); Son.touche(); });
  }
  tous('[data-robot]').forEach(e => e.addEventListener('click', () => { Son.touche(); vol.envoyerRobot(e.dataset.robot); }));

  zone('feu').addEventListener('pointerdown', e => { e.preventDefault(); presserFeu(); });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) zone('feu').addEventListener(ev, relacherFeu);
  addEventListener('blur', lacher);

  const glisser = (el, bouge, fin) => {
    let doigt = null;
    el.addEventListener('pointerdown', e => { e.preventDefault(); doigt = e.pointerId; el.setPointerCapture(doigt); bouge(e, el.getBoundingClientRect()); });
    el.addEventListener('pointermove', e => { if (e.pointerId === doigt) bouge(e, el.getBoundingClientRect()); });
    for (const ev of ['pointerup', 'pointercancel']) el.addEventListener(ev, e => { if (e.pointerId === doigt) { doigt = null; fin?.(); } });
  };
  const gaz = v => { vol.gaz = Math.max(0, Math.min(1, v)); vol.gazMain = 8; };
  glisser(zone('gaz'), (e, r) => gaz(1 - (e.clientY - r.top - r.height * .18) / (r.height * .64)));
  zone('gaz').addEventListener('keydown', e => { const d = { ArrowUp: .1, ArrowDown: -.1 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); gaz(vol.gaz + d); } });
  const courbe = v => Math.sign(v) * Math.max(0, Math.min(1, Math.abs(v)) - .08) / .92;
  glisser(zone('manche'), (e, r) => {
    const R = Math.min(r.width, r.height) * .4;
    vol.manche.x = courbe((e.clientX - r.left - r.width / 2) / R); vol.manche.y = courbe(-(e.clientY - r.top - r.height / 2) / R); vol.manche.tenu = true;
  }, () => { vol.manche.x = vol.manche.y = 0; vol.manche.tenu = false; });

  /* réglages */
  const clic = (id, f) => $(id).addEventListener('click', () => { f(); Son.touche(); });
  clic('moins', () => Son.regler(-1)); clic('plus', () => Son.regler(1)); clic('fermer', () => { $('reglages').hidden = true; });
  clic('vers-route', entrerRoute); clic('reprendre', quitterRoute);
  clic('heure', () => { const h = Object.keys(HEURES); changerHeure(h[(h.indexOf(ambiance) + 1) % 3]); });
  tous('[data-reglage]').forEach(b => b.addEventListener('click', () => {
    const n = b.dataset.reglage; Son.basculer(n); Son.touche();
    if ((n === 'voix' && Son.reglages.voix) || n === 'radio') { Son.taire(); Son.dire('essai', 2); }
  }));
  Son.ecouter(r => { repliqueTexte = r[1]; if (r[0].startsWith('mission')) missionTexte = r[1]; }, r => {
    tous('[data-reglage]').forEach(b => b.setAttribute('aria-pressed', r[b.dataset.reglage]));
    tous('#barres i').forEach((i, n) => i.classList.toggle('on', r.actif && n < r.volume));
    $('barres').setAttribute('aria-label', 'Volume ' + r.volume + ' sur ' + Son.VOLUME_MAX);
  });

  /* clavier, pour essayer sur un ordinateur */
  const FL = { ArrowUp: ['y', 1], ArrowDown: ['y', -1], ArrowLeft: ['x', -1], ArrowRight: ['x', 1] }, bas = new Set();
  addEventListener('keydown', e => {
    if (!enMarche || enRoute) return;
    if (e.key === 'Escape') $('reglages').hidden = true;
    if (!$('reglages').hidden) return;
    if (FL[e.key]) { e.preventDefault(); bas.add(e.key); vol.manche[FL[e.key][0]] = FL[e.key][1]; vol.manche.tenu = true; }
    else if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) presserFeu(); }
  });
  addEventListener('keyup', e => {
    if (FL[e.key]) { bas.delete(e.key); vol.manche[FL[e.key][0]] = 0; if (!bas.size) vol.manche.tenu = false; }
    if (e.code === 'Space') { e.preventDefault(); relacherFeu(); }
  });

  $('demarrer').addEventListener('click', () => {
    Son.demarrer(); Son.reveiller(); enMarche = true; $('zones').inert = false; $('accueil').classList.add('parti');
    if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
    demanderPosition(); vol.basculerMoteur(); Son.taire(); Son.dire('parc', 1);
  });
  for (const ev of ['pointerdown', 'visibilitychange']) document.addEventListener(ev, Son.reveiller);
  let attente; addEventListener('resize', () => { clearTimeout(attente); attente = setTimeout(mesurer, 120); });
}

async function lancer() {
  await Promise.all([600, 700].map(g => document.fonts.load(g + ' 40px Barlow').catch(() => {})));
  try { renderer = new THREE.WebGLRenderer({ canvas: $('scene'), antialias: true, powerPreference: 'high-performance' }); }
  catch { texte($('demarrer'), '3D indisponible'); texte(document.querySelector('#accueil p'), 'Ce navigateur n’affiche pas la 3D. Essayez avec un autre navigateur.'); return; }
  renderer.autoClear = false; renderer.toneMapping = THREE.ACESFilmicToneMapping; ratio = Math.min(2, devicePixelRatio || 1);
  const relief = creerRelief();
  vol = new Vol(relief, annoncer); monde = new Monde(relief); cockpit = new Cockpit(renderer);
  changerHeure(ambiance); mesurer(); brancher();
  window.Planche = { vol, monde, cockpit, route, rendre, mesurer, changerHeure };      /* pour la console et les essais */
  texte($('demarrer'), 'Démarrer'); $('demarrer').disabled = false;
  requestAnimationFrame(t => { avant = t; boucle(t); });
}
lancer();
