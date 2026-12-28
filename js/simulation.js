/* Le vol, sans aucun affichage. Le pilotage est assisté : pas de train, de
   volets ni de décrochage, une seule action à la fois. */
window.Simulation = class {
  static OBUS = 300;
  static MISSILES = 4;
  static VITESSES = [450, 750, 1150];

  constructor(annoncer) {
    this.annoncer = annoncer;          /* (évènement, détail) => void */
    this.phase = 'parc';               /* parc | decollage | vol | retour */
    this.regime = 0; this.gaz = 1;
    this.vitesse = 0; this.altitude = 0; this.cap = 90; this.assiette = 0; this.roulis = 0;
    this.manche = { x: 0, y: 0 };
    this.carburant = 100; this.obus = 300; this.missiles = 4;
    this.degats = { nez: 0, gauche: 0, droite: 0, moteur: 0, queue: 0 };
    this.robot = null;
    this.arme = 'missile';
    this.contacts = []; this.tirs = []; this.cible = null; this.verrou = 0;
    this.abattus = 0; this.prochain = 6; this.mission = 0; this.trace = 0;
  }

  get etat() { return 100 - Math.max(...Object.values(this.degats)); }
  get munitions() {
    return (this.obus / Simulation.OBUS + this.missiles / Simulation.MISSILES) * 50;
  }
  get enVol() { return this.phase === 'vol' || this.phase === 'retour'; }
  /* ce que dira le bouton de tir : sol | vide | libre | visee | feu */
  get tir() {
    if (this.phase !== 'vol') return 'sol';
    if (!this.obus && !this.missiles) return 'vide';
    if (!this.cible) return 'libre';
    return this.verrou >= 1 ? 'feu' : 'visee';
  }

  action() {
    if (this.phase === 'parc') {
      if (this.carburant < 5) { this.annoncer('panne'); return; }
      this.phase = 'decollage'; this.annoncer('decollage');
    } else if (this.phase === 'vol') this.rentrer();
    else if (this.phase === 'retour' && this.carburant > 0 && this.altitude > 60) {
      this.phase = 'vol'; this.mission = 4;
    }
  }
  rentrer() {
    this.phase = 'retour'; this.contacts = []; this.cible = null; this.verrou = 0;
    this.annoncer('retour');
  }

  besoin(type) {
    return { carburant: this.carburant < 99.5, etat: this.etat < 100, munitions: this.munitions < 100 }[type];
  }
  envoyerRobot(type) {
    if (this.robot || !this.besoin(type)) return false;
    this.robot = { type, t: 0, duree: 4 };
    this.annoncer('robot', type);
    return true;
  }

  choisirArme(a) { this.arme = a; }
  tirer() {
    if (this.tir !== 'feu') return;
    if (this.arme === 'missile' && !this.missiles) this.arme = 'canon';
    if (this.arme === 'canon' && !this.obus) this.arme = 'missile';
    const cible = this.cible;
    if (this.arme === 'missile') {
      this.missiles--; this.tirs.push({ cible, t: 0, duree: 0.8 }); cible.vise = true;
      this.annoncer('missile');
      this.cible = null; this.verrou = 0;
    } else {
      this.obus = Math.max(0, this.obus - 5); this.trace = 0.08;
      this.annoncer('canon');
      cible.vie -= 0.2;
      if (cible.vie <= 0) this.detruire(cible);
    }
  }
  detruire(c) {
    const i = this.contacts.indexOf(c);
    if (i < 0) return;
    this.contacts.splice(i, 1); this.abattus++;
    if (this.cible === c) { this.cible = null; this.verrou = 0; }
    this.annoncer(this.abattus % 5 ? 'abattu' : 'serie');
  }

  avancer(dt) {
    const vers = (a, b, k) => a + (b - a) * Math.min(1, k * dt);
    const { phase, manche } = this;

    this.regime = vers(this.regime, phase === 'parc' ? 0 : phase === 'retour' ? 0.3 : [0.45, 0.7, 1][this.gaz], 0.9);
    if (phase !== 'parc' && this.robot?.type !== 'carburant') {
      this.carburant = Math.max(0, this.carburant - dt * [0.12, 0.25, 0.6][this.gaz]);
      if (!this.carburant && phase === 'vol') this.rentrer();
    }

    let assiette = 0, roulis = 0;
    if (phase === 'decollage') {
      this.vitesse = Math.min(420, this.vitesse + 75 * dt);
      if (this.vitesse > 260) { this.altitude += Math.min(90, (this.vitesse - 260) * 0.9) * dt; assiette = 9; }
      if (this.altitude > 500) { this.phase = 'vol'; this.mission = 0.5; }
    } else if (phase === 'vol') {
      this.vitesse = vers(this.vitesse, Simulation.VITESSES[this.gaz], 0.35);
      assiette = manche.y * 20; roulis = manche.x * 42;
      this.altitude += Math.sin(this.assiette * Math.PI / 180) * this.vitesse / 3.6 * 1.6 * dt;
      if (this.altitude < 200 && this.assiette < 0) {
        this.altitude = Math.max(150, this.altitude); assiette = Math.max(0, assiette);
        this.annoncer('sol');
      }
      this.altitude = Math.min(12000, this.altitude);
    } else if (phase === 'retour') {
      this.altitude = Math.max(0, this.altitude - Math.max(18, this.altitude * 0.14) * dt);
      if (this.altitude > 0) { this.vitesse = vers(this.vitesse, 260, 0.4); assiette = -4; }
      else {
        this.vitesse = Math.max(0, this.vitesse - 65 * dt);
        if (!this.vitesse) { this.phase = 'parc'; this.annoncer('pose'); }
      }
    }
    this.assiette = vers(this.assiette, assiette, 2.2);
    this.roulis = vers(this.roulis, roulis, 2.6);
    this.cap = (this.cap + this.roulis * 0.45 * dt + 360) % 360;

    if (this.phase === 'vol') {
      this.mission -= dt;
      if (this.mission <= 0) { this.mission = 45 + Math.random() * 30; this.annoncer('mission'); }
      this.combattre(dt);
    }
    if (this.robot) this.soutenir(dt);
    this.trace = Math.max(0, this.trace - dt);
  }

  combattre(dt) {
    this.prochain -= dt;
    if (this.prochain <= 0 && this.contacts.length < 3) {
      this.prochain = 7 + Math.random() * 8;
      const a = Math.random() * Math.PI * 2;
      this.contacts.push({ x: Math.cos(a), y: Math.sin(a), dist: 1, v: 0.024 + Math.random() * 0.016, vie: 1 });
      this.annoncer('contact');
    }
    for (const c of [...this.contacts]) {
      c.dist -= c.v * dt;
      if (c.dist <= 0.07) {
        this.contacts.splice(this.contacts.indexOf(c), 1);
        const zones = Object.keys(this.degats), z = zones[Math.floor(Math.random() * zones.length)];
        this.degats[z] = Math.min(95, this.degats[z] + 18 + Math.random() * 16);
        this.annoncer('touche');
      }
    }
    /* la visée se fait seule : le contact le plus proche, dans la zone utile */
    const proche = this.contacts.filter(c => !c.vise && c.dist < 0.78).sort((a, b) => a.dist - b.dist)[0] || null;
    if (proche !== this.cible) { this.cible = proche; this.verrou = 0; }
    if (this.cible && this.verrou < 1) {
      this.verrou = Math.min(1, this.verrou + dt * 0.7);
      if (this.verrou === 1) this.annoncer('verrou');
    }
    for (const m of [...this.tirs]) {
      m.t += dt;
      if (m.t >= m.duree) { this.tirs.splice(this.tirs.indexOf(m), 1); this.detruire(m.cible); }
    }
  }

  soutenir(dt) {
    const r = this.robot, part = dt / r.duree;
    r.t += dt;
    if (r.type === 'carburant') this.carburant = Math.min(100, this.carburant + part * 100);
    if (r.type === 'etat') for (const z in this.degats) this.degats[z] = Math.max(0, this.degats[z] - part * 95);
    if (r.type === 'munitions') {
      this.obus = Math.min(Simulation.OBUS, this.obus + part * Simulation.OBUS);
      r.missiles = (r.missiles || 0) + part * Simulation.MISSILES;
      while (r.missiles >= 1 && this.missiles < Simulation.MISSILES) { this.missiles++; r.missiles--; }
    }
    if (r.t >= r.duree || !this.besoin(r.type)) {
      if (r.type === 'carburant') this.carburant = 100;
      if (r.type === 'etat') for (const z in this.degats) this.degats[z] = 0;
      if (r.type === 'munitions') { this.obus = Simulation.OBUS; this.missiles = Simulation.MISSILES; }
      this.robot = null; this.annoncer('fini', r.type);
    }
  }
};
