/* Son : voix enregistrées passées dans un filtre radio, bruitages et moteur.
   Tout passe par Web Audio, donc la voix fonctionne même quand le navigateur
   de la voiture n'a aucune voix de synthèse installée. */
window.Son = (() => {
  'use strict';
  const VOLUME_MAX = 5;
  const CLE = 'planche-son';
  const reglages = { actif: true, voix: true, moteur: true, radio: true, volume: 3 };
  try { Object.assign(reglages, JSON.parse(localStorage.getItem(CLE) || '{}')); } catch { /* stockage refusé */ }
  reglages.volume = Math.max(1, Math.min(VOLUME_MAX, Math.round(+reglages.volume) || 3));

  let ctx, sortie, busVoix, busRadio, busNet, busBruit, busMoteur, analyseur, souffle;
  let osc1, osc2, filtreMoteur, gainMoteur, gainVent;
  const tampons = new Map();      /* id -> Promise<AudioBuffer|null> */
  const dernier = {};             /* famille -> index du dernier tirage */
  let enCours = null;             /* { priorite, source, fin } */
  let surReplique = () => {};
  let surChangement = () => {};
  let derniereReplique = null;

  const sauver = () => { try { localStorage.setItem(CLE, JSON.stringify(reglages)); } catch { /* idem */ } };
  const bruitBlanc = s => {
    const b = ctx.createBuffer(1, ctx.sampleRate * s, ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  };
  const gain = (v, vers) => { const g = ctx.createGain(); g.gain.value = v; g.connect(vers); return g; };
  const filtre = (type, f, vers, q = 0.7) => {
    const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; n.connect(vers); return n;
  };
  const boucle = (tampon, vers) => {
    const s = ctx.createBufferSource(); s.buffer = tampon; s.loop = true; s.connect(vers); s.start();
  };

  function demarrer() {
    if (ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    const limiteur = ctx.createDynamicsCompressor();
    limiteur.connect(ctx.destination);
    sortie = gain(0, limiteur);

    /* voix : une branche « radio » (bande étroite, légère saturation) et une branche nette */
    analyseur = ctx.createAnalyser(); analyseur.fftSize = 256; analyseur.smoothingTimeConstant = 0.6;
    busVoix = gain(1, sortie); busVoix.connect(analyseur);
    busNet = gain(0, busVoix);
    const bas = filtre('lowpass', 3100, busVoix);
    const sature = ctx.createWaveShaper();
    const courbe = new Float32Array(257);
    for (let i = 0; i < 257; i++) courbe[i] = Math.tanh((i / 128 - 1) * 2.4) * 0.8;
    sature.curve = courbe; sature.connect(bas);
    busRadio = gain(1, filtre('highpass', 380, sature));
    souffle = gain(0, sortie);
    const blanc = bruitBlanc(2);
    boucle(blanc, filtre('bandpass', 1900, souffle, 0.8));

    busBruit = gain(0.8, sortie);
    busMoteur = gain(1, sortie);
    gainMoteur = gain(0, busMoteur);
    filtreMoteur = filtre('lowpass', 500, gainMoteur);
    osc1 = ctx.createOscillator(); osc2 = ctx.createOscillator();
    osc1.type = osc2.type = 'sawtooth'; osc2.detune.value = 9;
    osc1.connect(filtreMoteur); osc2.connect(filtreMoteur); osc1.start(); osc2.start();
    boucle(blanc, filtre('bandpass', 900, gain(0.5, filtreMoteur), 0.6));
    gainVent = gain(0, busMoteur);
    boucle(blanc, filtre('highpass', 1800, gainVent));
    appliquer();
    Object.values(window.REPLIQUES).flat().forEach(([id]) => charger(id));
  }

  function appliquer() {
    sauver();
    if (ctx) {
      const t = ctx.currentTime;
      sortie.gain.setTargetAtTime(reglages.actif ? Math.pow(reglages.volume / VOLUME_MAX, 1.6) * 1.3 : 0, t, 0.03);
      busRadio.gain.setTargetAtTime(reglages.radio ? 0.9 : 0, t, 0.03);
      busNet.gain.setTargetAtTime(reglages.radio ? 0 : 1, t, 0.03);
      if (!reglages.actif || !reglages.voix) taire();
    }
    surChangement(reglages);
  }

  function charger(id) {
    if (!tampons.has(id)) {
      tampons.set(id, fetch('voix/' + id + '.mp3')
        .then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
        .then(b => new Promise((ok, ko) => ctx.decodeAudioData(b, ok, ko)))
        .catch(() => null));
    }
    return tampons.get(id);
  }

  function bip(f, duree, quand = 0, force = 0.1, type = 'sine', vers = busBruit) {
    if (!ctx) return;
    const t = ctx.currentTime + quand, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(force, t + 0.008);
    g.gain.setValueAtTime(force, t + Math.max(0.01, duree - 0.02)); g.gain.linearRampToValueAtTime(0.0001, t + duree);
    o.connect(g); g.connect(vers); o.start(t); o.stop(t + duree + 0.02);
  }
  function rafale(duree, f0, f1, force, type = 'lowpass') {
    if (!ctx) return;
    const t = ctx.currentTime, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = bruitBlanc(duree); f.type = type;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + duree * 0.8);
    g.gain.setValueAtTime(force, t); g.gain.exponentialRampToValueAtTime(0.001, t + duree);
    s.connect(f); f.connect(g); g.connect(busBruit); s.start(t);
  }

  function taire() {
    const e = enCours; enCours = null;
    if (!e) return;
    clearTimeout(e.minuterie);
    if (e.source) { e.source.onended = null; try { e.source.stop(); } catch { /* pas encore lancée */ } }
    if (window.speechSynthesis) speechSynthesis.cancel();
    finir();
  }
  function finir() {
    if (!ctx) return;
    const t = ctx.currentTime;
    souffle.gain.setTargetAtTime(0, t, 0.05);
    busMoteur.gain.setTargetAtTime(1, t, 0.3);
  }

  function tirer(famille, id) {
    const liste = window.REPLIQUES[famille];
    if (id) return liste.find(r => r[0] === id);
    let i = Math.floor(Math.random() * liste.length);
    if (liste.length > 1 && i === dernier[famille]) i = (i + 1) % liste.length;
    dernier[famille] = i;
    return liste[i];
  }

  /* priorité : 0 ambiance, 1 information, 2 alerte, 3 urgence.
     Une réplique coupe celle en cours seulement si elle est plus importante. */
  function dire(famille, priorite = 1, id) {
    if (enCours && enCours.priorite >= priorite) return false;
    jouer(tirer(famille, id), priorite);
    return true;
  }
  async function jouer(replique, priorite) {
    taire();
    derniereReplique = replique;
    const moi = enCours = { priorite };
    surReplique(replique);
    const audible = ctx && reglages.actif && reglages.voix;
    const libre = delai => { moi.minuterie = setTimeout(() => { if (enCours === moi) { enCours = null; finir(); } }, delai); };
    if (!audible) { libre(2200); return; }
    const tampon = await charger(replique[0]);
    if (enCours !== moi) return;
    const t = ctx.currentTime;
    busMoteur.gain.setTargetAtTime(0.25, t, 0.08);
    if (tampon) {
      const avant = reglages.radio ? 0.16 : 0;
      if (reglages.radio) {
        souffle.gain.setTargetAtTime(0.018, t, 0.03);
        bip(1250, 0.09, 0, 0.09, 'sine', sortie);
      }
      const s = moi.source = ctx.createBufferSource();
      s.buffer = tampon; s.connect(busRadio); s.connect(busNet);
      s.onended = () => {
        if (enCours !== moi) return;
        if (reglages.radio) bip(980, 0.07, 0, 0.07, 'sine', sortie);
        enCours = null; finir();
      };
      s.start(t + avant);
    } else if (window.speechSynthesis) {
      /* enregistrement introuvable : voix du navigateur, s'il en a une */
      const u = new SpeechSynthesisUtterance(replique[2]);
      u.lang = 'fr-FR'; u.volume = reglages.volume / VOLUME_MAX;
      u.onend = u.onerror = () => { if (enCours === moi) { clearTimeout(moi.minuterie); enCours = null; finir(); } };
      speechSynthesis.speak(u); libre(9000);
    } else libre(2200);
  }

  const spectre = new Uint8Array(128);
  return {
    reglages, VOLUME_MAX, demarrer, dire, taire,
    repeter() { if (derniereReplique) jouer(derniereReplique, 1); },
    parle: () => !!enCours,
    ecouter(replique, changement) { surReplique = replique; surChangement = changement; changement(reglages); },
    basculer(nom) { reglages[nom] = !reglages[nom]; appliquer(); },
    regler(pas) {
      reglages.volume = Math.max(1, Math.min(VOLUME_MAX, reglages.volume + pas));
      reglages.actif = true; appliquer();
    },
    /* niveaux 0..1 de la voix, pour l'onde affichée */
    niveaux(n) {
      if (!analyseur || !enCours) return null;
      analyseur.getByteFrequencyData(spectre);
      return Array.from({ length: n }, (_, i) => spectre[4 + i * 3] / 255);
    },
    moteur(regime, vitesse) {
      if (!ctx) return;
      const t = ctx.currentTime, on = reglages.moteur && regime > 0.02;
      osc1.frequency.setTargetAtTime(48 + regime * 130, t, 0.1);
      osc2.frequency.setTargetAtTime((48 + regime * 130) * 1.5, t, 0.1);
      filtreMoteur.frequency.setTargetAtTime(260 + regime * 1300, t, 0.15);
      gainMoteur.gain.setTargetAtTime(on ? 0.05 + regime * 0.07 : 0, t, 0.2);
      gainVent.gain.setTargetAtTime(on ? Math.min(0.05, vitesse / 24000) : 0, t, 0.3);
    },
    touche: () => bip(660, 0.045, 0, 0.08, 'triangle'),
    verrou: () => { bip(1500, 0.07); bip(1500, 0.07, 0.11); },
    alarme(rouge) { [0, 0.2, ...(rouge ? [0.4] : [])].forEach(d => bip(rouge ? 880 : 620, 0.13, d, 0.13, 'triangle')); },
    canon: () => rafale(0.09, 1800, 700, 0.35, 'bandpass'),
    missile: () => rafale(1.4, 2600, 300, 0.4, 'bandpass'),
    explosion: () => rafale(1.1, 2000, 70, 0.7),
    impact: () => rafale(0.45, 700, 60, 0.8),
    /* veille / retour d'appel : le navigateur suspend parfois le contexte */
    reveiller() { if (ctx && ctx.state !== 'running') ctx.resume().catch(() => {}); },
  };
})();
