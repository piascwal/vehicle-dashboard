(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const tous = (s, dans = document) => [...dans.querySelectorAll(s)];
  const app = $('app');
  const POINTS = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];
  const cardinal = cap => POINTS[Math.round(cap / 45) % 8];
  const milliers = n => String(n).replace(/\B(?=(\d{3})+$)/g, '\u202f');
  /* n'écrit dans la page que ce qui change */
  const texte = (el, v) => { v = String(v); if (el.textContent !== v) el.textContent = v; };
  const attribut = (el, n, v) => {
    if (v == null) { if (el.hasAttribute(n)) el.removeAttribute(n); }
    else if (el.getAttribute(n) !== String(v)) el.setAttribute(n, v);
  };
  const niveau = (v, bas = 25, critique = 10) => v <= critique ? 'danger' : v <= bas ? 'attention' : 'bon';

  /* ---------- annonces ---------- */
  const sim = new Simulation(annoncer);
  const DELAIS = { contact: 14, sol: 6, touche: 5, verrou: 5 };
  const derniereFois = {};
  let missionTexte = '', repliqueTexte = '';

  function annoncer(quoi, detail) {
    if (quoi === 'canon') return Son.canon();
    if (quoi === 'missile') return Son.missile();
    if (quoi === 'abattu' || quoi === 'serie') Son.explosion();
    if (quoi === 'verrou') Son.verrou();
    if (quoi === 'touche') {
      Son.impact();
      app.classList.remove('impact'); void app.offsetWidth; app.classList.add('impact');
      if (sim.etat <= 40) quoi = 'critique';
    }
    const t = performance.now() / 1000;
    if (t - (derniereFois[quoi] ?? -99) < (DELAIS[quoi] ?? 0)) return;
    const priorite = { mission: 0, contact: 0, parc: 0, critique: 3, panne: 3, touche: 2, sol: 2 }[quoi] ?? 1;
    if (Son.dire(quoi, priorite, detail && quoi + '-' + detail)) derniereFois[quoi] = t;
  }

  /* ---------- alertes : une seule à la fois, la plus grave, avec son remède ---------- */
  const envoyer = type => () => sim.envoyerRobot(type);
  const ALERTES = [
    { id: 'panne', si: () => sim.carburant <= 8, mot: 'Carburant', geste: 'Ravitailler', icone: 'carburant', type: 'carburant', grave: true, voix: 'panne' },
    { id: 'critique', si: () => sim.etat <= 40, mot: 'Appareil', geste: 'Réparer', icone: 'avion', type: 'etat', grave: true, voix: 'critique' },
    { id: 'vide', si: () => !sim.obus && !sim.missiles, mot: 'Munitions', geste: 'Réarmer', icone: 'munitions', type: 'munitions', grave: true, voix: 'vide' },
    { id: 'menace', si: () => vue !== 'combat' && sim.contacts.some(c => c.dist < 0.45), mot: 'Menace', geste: 'Combat', icone: 'cible', grave: true, faire: () => aller('combat') },
    { id: 'carburant', si: () => sim.carburant <= 25, mot: 'Carburant', geste: 'Ravitailler', icone: 'carburant', type: 'carburant', voix: 'carburant' },
    { id: 'munitions', si: () => sim.munitions <= 25, mot: 'Munitions', geste: 'Réarmer', icone: 'munitions', type: 'munitions', voix: 'munitions' },
  ];
  let alerte = null;
  function surveiller() {
    /* pendant qu'un robot travaille, son alerte est réglée ; les autres attendent leur tour */
    const a = vue === 'route' ? null : ALERTES.find(x => (!x.type || !sim.robot) && x.si()) || null;
    if (a === alerte) return;
    alerte = a;
    if (a) { Son.alarme(!!a.grave); if (a.voix) Son.dire(a.voix, a.grave ? 3 : 2); }
  }

  /* ---------- affichages ---------- */
  let vue = 'vol';
  function aller(v) {
    vue = v;
    app.dataset.vue = v;
    tous('#menu button').forEach(b => attribut(b, 'aria-current', b.dataset.vers === v ? 'page' : null));
    sim.manche.x = sim.manche.y = 0;
    relacherFeu();
    if (v === 'route') { Son.taire(); Son.moteur(0, 0); demanderPosition(); }
  }

  /* ---------- route : la position dit si la voiture roule ---------- */
  const route = { suivi: null, roule: false, vitesse: null, cap: null, vu: 0, rapides: 0, lentDepuis: 0, avant: null };
  function demanderPosition() {
    if (route.suivi !== null || !navigator.geolocation) return;
    route.suivi = navigator.geolocation.watchPosition(surPosition, e => {
      if (e.code === 1) { navigator.geolocation.clearWatch(route.suivi); route.suivi = null; }
    }, { enableHighAccuracy: true, maximumAge: 1000 });
  }
  function surPosition(p) {
    const { latitude: la, longitude: lo, speed, heading, accuracy } = p.coords, t = p.timestamp / 1000, r = Math.PI / 180;
    let ms = speed, cap = heading;
    const av = route.avant;
    if (ms == null || Number.isNaN(ms)) {
      /* certains navigateurs ne donnent pas la vitesse : on la déduit du déplacement */
      if (av && t - av.t < 1) return;
      if (av && t - av.t < 15) {
        const dx = (lo - av.lo) * r * Math.cos(la * r) * 6371000, dy = (la - av.la) * r * 6371000, d = Math.hypot(dx, dy);
        /* un déplacement plus petit que l'imprécision n'est pas un déplacement */
        const reel = d > Math.min(30, Math.max(accuracy, av.precision) * 0.5);
        ms = reel ? d / (t - av.t) : 0;
        if (reel) cap = (Math.atan2(dx, dy) / r + 360) % 360;
      }
      route.avant = { la, lo, t, precision: accuracy };
    }
    if (ms == null || Number.isNaN(ms)) return;
    route.vu = performance.now();
    route.vitesse = Math.round(ms * 3.6);
    if (cap != null && !Number.isNaN(cap) && route.vitesse > 5) route.cap = cap;

    route.rapides = route.vitesse > 7 ? route.rapides + 1 : 0;
    if (route.vitesse >= 3) route.lentDepuis = 0;
    else if (!route.lentDepuis) route.lentDepuis = route.vu;
    if (!route.roule && route.rapides >= 2) {
      route.roule = true;
      const deja = vue === 'route';
      aller('route');
      if (!deja) Son.dire('route', 3);
    } else if (route.roule && route.lentDepuis && route.vu - route.lentDepuis > 5000) {
      route.roule = false;
      Son.dire('arret', 1);
    }
  }

  /* ---------- commandes ---------- */
  const clic = (el, f) => el.addEventListener('click', () => { Son.touche(); f(); });
  tous('#menu button').forEach(b => clic(b, () => {
    const v = b.dataset.vers;
    const entree = v === 'route' && vue !== 'route';
    aller(v);
    if (entree) Son.dire('route', 2);
  }));
  clic($('radio'), () => {
    if (alerte) return (alerte.faire || envoyer(alerte.type))();
    Son.repeter();
  });
  clic($('action'), () => sim.action());
  clic($('gaz'), () => { sim.gaz = (sim.gaz + 1) % 3; });
  clic($('reprendre'), () => aller('vol'));
  tous('.arme').forEach(b => clic(b, () => sim.choisirArme(b.dataset.arme)));
  tous('.tuile').forEach(b => clic(b, envoyer(b.dataset.robot)));

  let rafale = null;
  function relacherFeu() { clearInterval(rafale); rafale = null; }
  function presserFeu() {
    relacherFeu();
    sim.tirer();
    if (sim.arme === 'canon') rafale = setInterval(() => sim.arme === 'canon' ? sim.tirer() : relacherFeu(), 110);
  }
  $('feu').addEventListener('pointerdown', e => { e.preventDefault(); presserFeu(); });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) $('feu').addEventListener(ev, relacherFeu);
  window.addEventListener('blur', relacherFeu);

  /* tout l'horizon sert de manche : on appuie du côté où l'on veut aller */
  const scene = $('scene');
  let doigt = null;
  const piloter = e => {
    const r = scene.getBoundingClientRect(), borne = v => Math.max(-1, Math.min(1, v));
    let x = borne((e.clientX - r.left - r.width / 2) / (r.width * 0.35)), y = borne(-(e.clientY - r.top - r.height * 0.46) / (r.height * 0.3));
    if (Math.abs(x) < 0.2) x = 0;
    if (Math.abs(y) < 0.2) y = 0;
    sim.manche.x = x; sim.manche.y = y;
  };
  scene.addEventListener('pointerdown', e => { doigt = e.pointerId; scene.setPointerCapture(doigt); piloter(e); });
  scene.addEventListener('pointermove', e => { if (e.pointerId === doigt) piloter(e); });
  for (const ev of ['pointerup', 'pointercancel']) scene.addEventListener(ev, e => {
    if (e.pointerId === doigt) { doigt = null; sim.manche.x = sim.manche.y = 0; }
  });

  /* réglages */
  $('muet').addEventListener('click', () => { Son.basculer('actif'); Son.touche(); });
  clic($('moins'), () => Son.regler(-1));
  clic($('plus'), () => Son.regler(1));
  tous('[data-reglage]').forEach(b => clic(b, () => {
    const nom = b.dataset.reglage;
    Son.basculer(nom);
    if ((nom === 'voix' && Son.reglages.voix) || nom === 'radio') { Son.taire(); Son.dire('essai', 2); }
  }));
  function ambiance(a) {
    document.documentElement.dataset.ambiance = a;
    $('ambiance').setAttribute('aria-pressed', a === 'jour');
    document.querySelector('meta[name=theme-color]').content = a === 'jour' ? '#dfe5ea' : '#080b0f';
    Dessin.couleurs();
    try { localStorage.setItem('planche-ambiance', a); } catch { /* stockage refusé */ }
  }
  clic($('ambiance'), () => ambiance(document.documentElement.dataset.ambiance === 'jour' ? 'nuit' : 'jour'));

  $('onde').innerHTML = '<i></i>'.repeat(6);
  Son.ecouter(r => {
    repliqueTexte = r[1];
    if (r[0].startsWith('mission')) missionTexte = r[1];
  }, r => {
    $('muet').setAttribute('aria-pressed', r.actif);
    $('muet').querySelector('use').setAttribute('href', r.actif ? '#i-son' : '#i-muet');
    tous('[data-reglage]').forEach(b => b.setAttribute('aria-pressed', r[b.dataset.reglage]));
    tous('#barres i').forEach((i, n) => i.classList.toggle('on', r.actif && n < r.volume));
    $('barres').setAttribute('aria-label', 'Volume ' + r.volume + ' sur ' + Son.VOLUME_MAX);
  });

  /* ---------- rendu ---------- */
  const MOTS = { parc: 'Décoller', decollage: 'Décollage', vol: 'Atterrir', retour: 'Remonter' };
  const TIR = { sol: 'Au sol', vide: 'Vide', libre: 'Ciel libre', visee: 'Visée', feu: 'Feu' };
  const barresGaz = tous('#gaz i'), barresOnde = tous('#onde i');

  function afficherBandeau() {
    const b = $('radio'), parle = Son.parle();
    attribut(b, 'data-alerte', alerte ? (alerte.grave ? 'danger' : 'attention') : null);
    b.classList.toggle('parle', parle && !alerte);
    attribut($('radio-icone').firstElementChild, 'href', '#i-' + (alerte ? alerte.icone : 'radio'));
    if (alerte) { texte($('radio-texte'), alerte.mot); texte($('radio-action'), alerte.geste); }
    else if (parle) texte($('radio-texte'), repliqueTexte);
    else {
      texte($('radio-texte'), vue === 'route' ? (route.roule ? 'En route' : 'À l’arrêt')
        : { parc: 'Au sol', decollage: 'Décollage', vol: missionTexte || 'En vol', retour: 'Retour base' }[sim.phase]);
    }
    const n = parle && Son.niveaux(barresOnde.length);
    if (n) barresOnde.forEach((el, i) => { el.style.transform = `scaleY(${Math.max(0.12, n[i]).toFixed(2)})`; });
  }

  const VUES = {
    vol(dt) {
      Dessin.horizon(scene, sim, dt);
      texte($('vitesse'), milliers(Math.round(sim.vitesse / 10) * 10));
      texte($('altitude'), milliers(Math.round(sim.altitude / 10) * 10));
      texte($('cap'), cardinal(sim.cap));
      texte($('action'), MOTS[sim.phase]);
      $('action').disabled = sim.phase === 'decollage' || (sim.phase === 'retour' && (sim.altitude <= 60 || !sim.carburant));
      $('vue-vol').classList.toggle('pilotable', sim.phase === 'vol');
      barresGaz.forEach((b, i) => b.classList.toggle('on', i <= sim.gaz));
      $('gaz').classList.toggle('plein', sim.gaz === 2);
    },
    combat() {
      Dessin.radar($('radar'), sim, performance.now() / 1000);
      attribut($('feu'), 'data-tir', sim.tir);
      texte($('feu-mot'), TIR[sim.tir]);
      $('feu-jauge').style.transform = `scaleY(${sim.tir === 'visee' ? sim.verrou.toFixed(2) : 0})`;
      texte($('n-missiles'), sim.missiles); texte($('n-obus'), Math.ceil(sim.obus));
      tous('.arme').forEach(b => {
        const canon = b.dataset.arme === 'canon';
        attribut(b, 'aria-pressed', sim.arme === b.dataset.arme);
        b.classList.toggle('vide', !(canon ? sim.obus : sim.missiles));
      });
    },
    soutien() {
      tous('.tuile').forEach(b => {
        const type = b.dataset.robot, v = Math.round(sim[type]);
        attribut(b, 'data-niveau', type === 'etat' ? niveau(v, 75, 40) : niveau(v));
        b.classList.toggle('robot', sim.robot?.type === type);
        b.querySelector('.niveau').style.transform = `scaleY(${v / 100})`;
        texte(b.querySelector('b'), v);
      });
      tous('#silhouette path').forEach(p => {
        const d = sim.degats[p.dataset.zone];
        attribut(p, 'data-abime', d >= 60 ? 'danger' : d >= 15 ? 'attention' : null);
      });
    },
    route() {
      app.classList.toggle('roule', route.roule);
      const frais = route.vitesse != null && performance.now() - route.vu < 10000;
      const heure = route.vitesse == null;
      /* sans position, la page reste utile : elle donne l'heure */
      texte($('route-chiffre'), heure ? new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : frais ? route.vitesse : '--');
      texte($('route-unite'), heure ? '' : 'km/h');
      texte($('route-cap'), route.cap == null || heure ? '' : cardinal(route.cap));
    },
    reglages() {},
  };

  let avant = 0, enMarche = false;
  function boucle(t) {
    const dt = Math.min(0.06, (t - avant) / 1000); avant = t;
    if (enMarche) {
      if (vue !== 'route') { sim.avancer(dt); Son.moteur(sim.regime, sim.vitesse); app.classList.remove('roule'); }
      surveiller();
      VUES[vue](dt);
      afficherBandeau();
    } else {
      Dessin.horizon($('scene-accueil'), { cap: t / 900 % 360, assiette: 4, roulis: Math.sin(t / 4000) * 5, altitude: 900, vitesse: 300 }, dt);
    }
    requestAnimationFrame(boucle);
  }

  clic($('demarrer'), () => {
    Son.demarrer(); Son.reveiller();
    $('accueil').hidden = true; app.inert = false; enMarche = true;
    if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
    demanderPosition();
    if (!route.roule) { aller('vol'); Son.dire('parc', 0); }
  });
  for (const ev of ['pointerdown', 'visibilitychange']) document.addEventListener(ev, Son.reveiller);

  /* clavier, pour essayer sur un ordinateur */
  const FLECHES = { ArrowUp: ['y', 1], ArrowDown: ['y', -1], ArrowLeft: ['x', -1], ArrowRight: ['x', 1] };
  window.addEventListener('keydown', e => {
    if (!enMarche || route.roule) return;
    if (FLECHES[e.key] && vue === 'vol') { const [axe, v] = FLECHES[e.key]; sim.manche[axe] = v; e.preventDefault(); }
    else if (e.code === 'Space' && vue === 'combat' && !e.repeat) { e.preventDefault(); presserFeu(); }
    else if (e.key >= '1' && e.key <= '5') tous('#menu button')[e.key - 1].click();
  });
  window.addEventListener('keyup', e => {
    if (FLECHES[e.key]) sim.manche[FLECHES[e.key][0]] = 0;
    if (e.code === 'Space') relacherFeu();
  });

  let depart = 'nuit';
  try { depart = localStorage.getItem('planche-ambiance') || depart; } catch { /* idem */ }
  ambiance(depart === 'jour' ? 'jour' : 'nuit');
  requestAnimationFrame(boucle);

  window.Planche = { sim, route, aller };      /* pour la console et les essais */
})();
