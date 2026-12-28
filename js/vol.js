/* Le vol et le combat, sans aucun affichage.
   Repère : x vers l'est, y vers le haut, z vers le sud ; mètres, secondes, degrés. */
import { ecart } from './relief.js';

const RAD = Math.PI / 180;
const borne = (v, a, b) => Math.max(a, Math.min(b, v));
const vers = (a, b, k) => a + (b - a) * Math.min(1, k);
const angle = a => a - 360 * Math.round(a / 360);
export const cap = (dx, dz) => (Math.atan2(dx, -dz) / RAD + 360) % 360;
export const direction = (c, p) => ({ x: Math.sin(c * RAD) * Math.cos(p * RAD), y: Math.sin(p * RAD), z: -Math.cos(c * RAD) * Math.cos(p * RAD) });

export const OBUS = 300, MISSILES = 4, PISTE = { longueur: 3000, largeur: 60, seuil: -1400 };
const PORTEE = 8000, PORTEE_CANON = 2200;

export class Vol {
  constructor(relief, annoncer) {
    this.relief = relief; this.annoncer = annoncer;
    this.moteur = false; this.regime = 0; this.gaz = 0;
    this.train = true; this.trainPos = 1; this.volets = true; this.voletsPos = 1;
    this.auto = true; this.plan = 'sol';      /* sol | decollage | patrouille | retour | finale */
    this.manche = { x: 0, y: 0, tenu: false };
    this.carburant = 100; this.obus = OBUS; this.missiles = MISSILES;
    this.degats = { nez: 0, gauche: 0, droite: 0, moteur: 0, queue: 0 };
    this.robot = null; this.arme = 'missile';
    this.contacts = []; this.tirs = []; this.cible = null; this.verrou = 0; this.trace = 0;
    this.abattus = 0; this.prochain = 8; this.mission = 3;
    this.sauvetage = 0; this.decroche = false; this.temps = 0; this.gazMain = 0;      /* secondes pendant lesquelles la main garde les gaz */
    this.charge = 1;
    this.capVoulu = 80; this.replacer();
  }
  replacer() {
    this.x = PISTE.seuil; this.z = 0; this.y = this.relief.hauteur(this.x, 0) + 3;
    this.v = 0; this.cap = 90; this.assiette = 0; this.pente = 0; this.roulis = 0;
    this.auSol = true; this.plan = 'sol';
  }

  get vitesse() { return this.v * 3.6; }
  get altitude() { return this.y; }
  get sol() { return this.relief.hauteur(this.x, this.z); }
  get hauteur() { return this.y - this.sol - 3; }
  get etat() { return 100 - Math.max(...Object.values(this.degats)); }
  get munitions() { return (this.obus / OBUS + this.missiles / MISSILES) * 50; }
  get surPiste() { return Math.abs(ecart(this.x)) < PISTE.longueur / 2 + 500 && Math.abs(ecart(this.z)) < 150; }

  /* ce que dira la commande de tir : sol | vide | libre | visee | feu */
  get tir() {
    if (this.auSol) return 'sol';
    if (!this.obus && !this.missiles) return 'vide';
    if (!this.cible) return 'libre';
    if (this.arme === 'canon') return this.cible.angle < 9 && this.cible.dist < PORTEE_CANON ? 'feu' : 'visee';
    return this.verrou >= 1 ? 'feu' : 'visee';
  }

  /* ---------- commandes ---------- */
  basculerMoteur() {
    if (this.moteur && !this.auSol) return false;       /* pas de coupure en vol */
    if (!this.moteur && this.carburant < 5) { this.annoncer('panne'); return false; }
    this.moteur = !this.moteur;
    if (this.moteur) this.annoncer('moteur'); else { this.gaz = 0; this.plan = 'sol'; }
    return true;
  }
  basculerTrain() {
    if (this.auSol) return false;
    this.train = !this.train; this.annoncer(this.train ? 'trainSorti' : 'trainRentre');
    return true;
  }
  /* le grand bouton : décoller au sol, rentrer en vol, repartir pendant le retour */
  manoeuvre() {
    if (this.auSol) {
      if (this.plan === 'decollage' || this.v > 5) return;
      if (this.carburant < 5) { this.annoncer('panne'); return; }
      this.moteur = true; this.auto = true; this.volets = true; this.plan = 'decollage'; this.annoncer('decollage');
    } else if (this.plan === 'retour' || this.plan === 'finale') {
      this.plan = 'patrouille'; this.train = false; this.volets = false;
    } else {
      this.plan = 'retour'; this.auto = true; this.contacts = []; this.cible = null; this.verrou = 0; this.annoncer('retour');
    }
  }
  besoin(type) {
    return { carburant: this.carburant < 99.5, etat: this.etat < 100, munitions: this.munitions < 100 }[type];
  }
  envoyerRobot(type) {
    if (this.robot || !this.besoin(type)) return false;
    this.robot = { type, t: 0, duree: 7 }; this.annoncer('robot', type);
    return true;
  }
  tirer() {
    if (this.arme === 'missile' && !this.missiles) this.arme = 'canon';
    if (this.arme === 'canon' && !this.obus) this.arme = 'missile';
    if (this.auSol) return;
    if (this.arme === 'canon') {
      if (!this.obus) return;
      this.obus = Math.max(0, this.obus - 4); this.trace = .12; this.annoncer('canon');
      if (this.tir === 'feu') { this.cible.vie -= .14; this.cible.touche = .15; if (this.cible.vie <= 0) this.detruire(this.cible); }
    } else if (this.tir === 'feu') {
      const d = direction(this.cap, this.assiette);
      this.missiles--; this.cible.vise = true;
      this.tirs.push({ x: this.x, y: this.y - 4, z: this.z, d, v: this.v + 60, cible: this.cible, t: 0 });
      this.cible = null; this.verrou = 0; this.annoncer('missile');
    }
  }
  detruire(c) {
    const i = this.contacts.indexOf(c);
    if (i < 0) return;
    this.contacts.splice(i, 1); this.abattus++;
    if (this.cible === c) { this.cible = null; this.verrou = 0; }
    this.annoncer('explosion', c);
    this.annoncer(this.abattus % 5 ? 'abattu' : 'serie');
  }

  /* ---------- un pas de temps ---------- */
  avancer(dt) {
    this.temps += dt; this.gazMain = Math.max(0, this.gazMain - dt);
    const m = this.manche;
    let roulis = m.x * 72, assiette = m.y * 32;
    if (this.auto && !m.tenu) [roulis, assiette] = this.pilote(dt);
    else if (this.plan === 'decollage' && !this.auSol) this.plan = 'patrouille';

    /* moteur */
    const moteur = this.moteur && this.carburant > 0;
    this.regime = vers(this.regime, moteur ? .08 + .92 * this.gaz : 0, dt * (moteur ? .9 : .4));
    if (moteur && this.robot?.type !== 'carburant') this.carburant = Math.max(0, this.carburant - dt * (.05 + .2 * this.regime + (this.regime > .92 ? .35 : 0)));
    if (!this.carburant && !this.robot && !this.auSol) this.envoyerRobot('carburant');

    this.trainPos = vers(this.trainPos, this.train ? 1 : 0, dt * 1.6);
    this.voletsPos = vers(this.voletsPos, this.volets ? 1 : 0, dt * 1.6);
    const r = this.regime, usure = 1 - this.degats.moteur / 250;
    const poussee = (r < .9 ? 8.2 * r / .9 : 8.2 + (r - .9) * 58) * usure;
    const trainee = this.v * this.v * (.000121 + .00012 * this.trainPos + .00006 * this.voletsPos);
    let a = poussee - trainee;

    if (this.auSol) {
      a -= this.gaz < .1 ? Math.min(6, this.v * 2) : .3;
      if (r < .15 && this.v < .5) a = 0;
      this.v = Math.max(0, this.v + a * dt);
      if (this.v < 60) assiette = 0;
      this.roulis = vers(this.roulis, 0, dt * 4);
      this.assiette = vers(this.assiette, Math.max(0, assiette), dt * 1.2);
      this.cap = (this.cap + (m.tenu ? m.x * Math.min(12, this.v) * dt : angle(cap(1500, -ecart(this.z)) - this.cap) * dt * .5) + 360) % 360;
      this.pente = 0;
      if (this.v > (this.volets ? 66 : 80) && this.assiette > 4) { this.auSol = false; this.prochain = 14; if (this.plan === 'sol') this.plan = 'patrouille'; this.pente = 2; this.y += .5; }
    } else {
      this.v = Math.max(45, this.v + (a - 9.81 * Math.sin(this.pente * RAD) * .6) * dt);
      const decroche = this.v < (this.volets ? 56 : 66);
      if (decroche && !this.decroche) this.annoncer('decrochage');
      this.decroche = decroche;
      if (decroche) assiette = Math.min(assiette, -10);
      [roulis, assiette] = this.antiSol(dt, roulis, assiette);
      const souple = this.sauvetage > 0 ? 2 : 1;
      this.roulis = vers(this.roulis, roulis, dt * 2.1 * souple);
      this.assiette = vers(this.assiette, assiette, dt * 1.5 * souple);
      this.pente = vers(this.pente, this.assiette, dt * 2.2);
      const taux = 9.81 * Math.tan(borne(this.roulis, -74, 74) * RAD) / Math.max(70, this.v) * 1.5 / RAD;
      this.cap = (this.cap + taux * dt + 360) % 360;
      this.charge = vers(this.charge, 1 / Math.cos(borne(this.roulis, -74, 74) * RAD) + (assiette - this.assiette) * .08, dt * 3);
    }
    const d = direction(this.cap, this.pente);
    this.x = ecart(this.x + d.x * this.v * dt); this.z = ecart(this.z + d.z * this.v * dt); this.y += d.y * this.v * dt;
    if (this.auSol) this.y = this.sol + 3;
    else {
      if (this.hauteur <= 0 && this.pente < 1) this.toucher();
      else this.y = Math.max(this.sol + 3, this.y);
      this.y = Math.min(9000, this.y);
    }

    if (!this.auSol && this.plan === 'patrouille') {
      this.mission -= dt;
      if (this.mission <= 0) { this.mission = 50 + Math.random() * 30; this.annoncer('mission'); }
      this.apparitions(dt);
    }
    this.combattre(dt);
    if (this.robot) this.soutenir(dt);
    this.trace = Math.max(0, this.trace - dt);
  }

  toucher() {
    this.y = this.sol + 3;
    if (this.train && this.surPiste) {
      this.auSol = true; this.pente = 0; this.gaz = 0; this.annoncer('toucher');
      this.plan = 'roulage';
    } else { this.assiette = Math.max(this.assiette, 8); this.pente = Math.max(this.pente, 6); }
  }
  /* protection anti-sol, comme sur les chasseurs récents : elle reprend la main */
  antiSol(dt, roulis, assiette) {
    this.sauvetage = Math.max(0, this.sauvetage - dt);
    const pose = this.train && Math.abs(ecart(this.z)) < 400 && Math.abs(ecart(this.x)) < 9500;
    if (!pose) {
      const d = direction(this.cap, this.pente);
      for (const t of [1, 2.5, 4.5, 7]) {
        const p = this.v * t;
        if (this.y + d.y * p - this.relief.hauteur(this.x + d.x * p, this.z + d.z * p) < 70) {
          if (!this.sauvetage) this.annoncer('sol');
          this.sauvetage = 1; break;
        }
      }
    }
    return this.sauvetage ? [roulis * .3, 30] : [roulis, assiette];
  }

  /* ---------- pilote automatique : rend [roulis, assiette] voulus et tient les gaz ---------- */
  pilote(dt) {
    const gaz = g => { if (!this.gazMain) this.gaz += borne(g - this.gaz, -dt * .5, dt * .5); };
    const vise = kmh => gaz(borne(.55 + (kmh - this.vitesse) / 130, 0, .89));
    const virer = c => borne(angle(c - this.cap) * 1.7, -58, 58);
    const monter = (alt, max = 14) => borne(Math.atan2(alt - this.y, this.v * 8) / RAD, -11, max);
    const x = ecart(this.x), z = ecart(this.z);

    if (this.auSol) {
      if (this.plan === 'decollage') { gaz(1); return [0, this.v > 74 ? 11 : 0]; }
      if (this.plan === 'roulage') {
        gaz(0);
        if (this.v < 1) { this.v = 0; this.plan = 'sol'; this.annoncer('pose'); }
      }
      return [0, 0];
    }
    if (this.plan === 'decollage') {
      if (this.hauteur > 50 && this.train) { this.train = false; this.annoncer('trainRentre'); }
      if (this.hauteur > 180) this.volets = false;
      if (this.hauteur > 600) this.plan = 'patrouille';
      return [0, 12];
    }
    if (this.plan === 'retour') {
      /* rejoindre l'axe de piste à 9 km du seuil, face à l'est */
      vise(620);
      const dx = ecart(-10500 - this.x), dz = -z, dist = Math.hypot(dx, dz);
      if (dist < 1500) { this.plan = 'finale'; return [0, 0]; }
      return [virer(cap(dx, dz)), monter(Math.max(900, this.plafond() + 350))];
    }
    if (this.plan === 'finale') {
      const reste = PISTE.seuil + 250 - x;
      vise(reste > 5000 ? 420 : 300);
      if (reste < 7000) { this.volets = true; if (!this.train) { this.train = true; this.annoncer('trainSorti'); } }
      if (reste < 0 && this.hauteur > 120) { this.plan = 'retour'; this.train = false; return [0, 8]; }
      const alt = this.sol + 3 + Math.max(0, Math.min(700, reste * .075));
      const bas = this.hauteur < 14;
      return [bas ? 0 : borne(virer(cap(Math.max(900, Math.min(2500, reste)), -z)), -40, 40),
        bas ? -.6 : borne(Math.atan2(alt - this.y, this.v * 4) / RAD, -9, 6)];
    }
    /* patrouille : va vers la cible, sinon change doucement de cap */
    vise(820);
    if (this.train && this.hauteur > 120) { this.train = false; this.volets = false; this.annoncer('trainRentre'); }
    const proie = this.cible || this.contacts.filter(c => !c.vise).sort((a, b) => a.dist - b.dist)[0];
    const mini = this.plafond() + 450;
    if (proie && proie.dist < 12000) {
      const site = Math.atan2(proie.y - this.y, proie.dist) / RAD;
      return [virer(proie.cap), this.y < mini ? monter(mini + 200, 18) : borne(site, -14, 16)];
    }
    if (Math.random() < dt / 25) this.capVoulu = this.cap + (Math.random() - .5) * 140;
    return [borne(virer(this.capVoulu), -32, 32), monter(Math.max(1500, mini + 250))];
  }
  /* point le plus haut sur les 6 km à venir */
  plafond() {
    const d = direction(this.cap, 0); let h = this.sol;
    for (let p = 500; p <= 6000; p += 500) h = Math.max(h, this.relief.hauteur(this.x + d.x * p, this.z + d.z * p));
    return h;
  }

  /* ---------- combat ---------- */
  apparitions(dt) {
    this.prochain -= dt;
    if (this.prochain > 0 || this.contacts.length >= 3) return;
    this.prochain = 14 + Math.random() * 14;
    const c = this.cap + (Math.random() - .5) * 100, d = direction(c, 0), p = 6500 + Math.random() * 1500;
    const x = ecart(this.x + d.x * p), z = ecart(this.z + d.z * p);
    this.contacts.push({
      x, z, y: Math.max(this.relief.hauteur(x, z) + 600, this.y + (Math.random() - .4) * 700),
      d: { x: -d.x, y: 0, z: -d.z }, v: 185 + Math.random() * 45, roulis: 0, vie: 1, fuite: 0, tir: 0, dist: p, cap: c, angle: 90,
    });
    this.annoncer('contact');
  }
  combattre(dt) {
    const nez = direction(this.cap, this.assiette);
    for (const c of this.contacts) {
      let dx = ecart(this.x - c.x), dy = this.y - c.y, dz = ecart(this.z - c.z);
      c.dist = Math.hypot(dx, dy, dz) || 1; c.cap = cap(-dx, -dz);
      c.angle = Math.acos(borne(-(dx * nez.x + dy * nez.y + dz * nez.z) / c.dist, -1, 1)) / RAD;
      c.fuite = Math.max(0, c.fuite - dt); c.touche = Math.max(0, (c.touche || 0) - dt); c.tir = Math.max(0, c.tir - dt);
      if (c.dist < 700 && !c.fuite) c.fuite = 7 + Math.random() * 3;
      const s = c.fuite ? -1 : 1;
      let vx = s * dx / c.dist, vy = s * dy / c.dist * .6 + (c.y < this.relief.hauteur(c.x + c.d.x * 1200, c.z + c.d.z * 1200) + 350 ? .7 : 0), vz = s * dz / c.dist;
      /* virage limité, pour qu'il manoeuvre comme un avion */
      const avantCap = Math.atan2(c.d.x, -c.d.z), voulu = Math.atan2(vx, -vz), tourne = borne(angle((voulu - avantCap) / RAD), -21 * dt, 21 * dt);
      const nc = avantCap + tourne * RAD, py = c.d.y + borne(borne(vy, -.4, .5) - c.d.y, -.3 * dt, .3 * dt), h = Math.sqrt(1 - py * py);
      c.d = { x: Math.sin(nc) * h, y: py, z: -Math.cos(nc) * h };
      c.roulis = vers(c.roulis, dt ? tourne / dt * 3 : 0, dt * 2);
      c.x = ecart(c.x + c.d.x * c.v * dt); c.z = ecart(c.z + c.d.z * c.v * dt);
      c.y = Math.max(this.relief.hauteur(c.x, c.z) + 120, c.y + c.d.y * c.v * dt);
      const face = (c.d.x * dx + c.d.y * dy + c.d.z * dz) / c.dist;
      if (!c.vise && c.dist < 2200 && face > .985 && Math.random() < dt * .12) {
        c.tir = .5; const zones = Object.keys(this.degats), q = zones[Math.random() * zones.length | 0];
        this.degats[q] = Math.min(95, this.degats[q] + 14 + Math.random() * 14); this.annoncer('touche');
      }
    }
    this.contacts = this.contacts.filter(c => c.dist < 16000 || c.vise);
    const choix = this.auSol ? null : this.contacts.filter(c => !c.vise && c.dist < PORTEE && c.angle < (c === this.cible ? 45 : 32)).sort((a, b) => a.angle + a.dist / 400 - b.angle - b.dist / 400)[0] || null;
    if (choix !== this.cible && !(this.cible && this.contacts.includes(this.cible) && !this.cible.vise && this.cible.angle < 45 && this.cible.dist < PORTEE)) { this.cible = choix; this.verrou = 0; }
    if (this.cible && this.verrou < 1 && this.cible.angle < 28) {
      this.verrou = Math.min(1, this.verrou + dt * .55);
      if (this.verrou === 1) this.annoncer('verrou');
    }
    for (const m of [...this.tirs]) {
      m.t += dt; m.v = Math.min(780, m.v + 420 * dt);
      const c = m.cible, vivant = this.contacts.includes(c);
      if (vivant) {
        const dx = ecart(c.x - m.x), dy = c.y - m.y, dz = ecart(c.z - m.z), l = Math.hypot(dx, dy, dz) || 1, k = Math.min(1, dt * (1.5 + m.t * 2));
        const nx = m.d.x + (dx / l - m.d.x) * k, ny = m.d.y + (dy / l - m.d.y) * k, nz = m.d.z + (dz / l - m.d.z) * k, n = Math.hypot(nx, ny, nz);
        m.d = { x: nx / n, y: ny / n, z: nz / n };
        if (l < Math.max(60, m.v * dt * 1.5) || m.t > 14) { this.tirs.splice(this.tirs.indexOf(m), 1); this.detruire(c); continue; }
      } else if (m.t > 3) { this.tirs.splice(this.tirs.indexOf(m), 1); continue; }
      m.x = ecart(m.x + m.d.x * m.v * dt); m.y += m.d.y * m.v * dt; m.z = ecart(m.z + m.d.z * m.v * dt);
    }
  }

  soutenir(dt) {
    const r = this.robot;
    r.t += dt;
    /* deux secondes d'approche, puis le travail */
    const part = r.t > 2 ? dt / (r.duree - 2) : 0;
    if (r.type === 'carburant') this.carburant = Math.min(100, this.carburant + part * 100);
    if (r.type === 'etat') for (const z in this.degats) this.degats[z] = Math.max(0, this.degats[z] - part * 95);
    if (r.type === 'munitions') {
      this.obus = Math.min(OBUS, this.obus + part * OBUS);
      r.missiles = (r.missiles || 0) + part * MISSILES;
      while (r.missiles >= 1 && this.missiles < MISSILES) { this.missiles++; r.missiles--; }
    }
    if (r.t >= r.duree || !this.besoin(r.type)) {
      if (r.type === 'carburant') this.carburant = 100;
      if (r.type === 'etat') for (const z in this.degats) this.degats[z] = 0;
      if (r.type === 'munitions') { this.obus = OBUS; this.missiles = MISSILES; }
      this.robot = null; this.annoncer('fini', r.type);
    }
  }
}
