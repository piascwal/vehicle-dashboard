/* Relief périodique : la carte fait 41 km de côté et se referme sur elle-même,
   donc on peut voler sans fin et la base n'est jamais à plus de 29 km.
   Le même tableau sert à l'image et aux calculs de vol. */
export const TAILLE = 40960;
const N = 1024, PAS = TAILLE / N;

/* écart le plus court entre deux coordonnées, en tenant compte du bouclage */
export const ecart = a => a - TAILLE * Math.round(a / TAILLE);

function hasard(graine) {
  return () => {
    graine = graine + 0x6D2B79F5 | 0;
    let t = Math.imul(graine ^ graine >>> 15, 1 | graine);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
/* bruit de gradient qui boucle tous les f carreaux, ajouté à la carte */
function octave(f, graine, sortie) {
  const r = hasard(graine), gx = new Float32Array(f * f), gy = new Float32Array(f * f);
  for (let i = 0; i < f * f; i++) { const a = r() * Math.PI * 2; gx[i] = Math.cos(a); gy[i] = Math.sin(a); }
  const lisse = t => t * t * t * (t * (t * 6 - 15) + 10);
  for (let j = 0; j < N; j++) {
    const v = j / N * f, j0 = v | 0, fy = v - j0, a = j0 * f, b = (j0 + 1) % f * f, wy = lisse(fy);
    for (let i = 0; i < N; i++) {
      const u = i / N * f, i0 = u | 0, i1 = (i0 + 1) % f, fx = u - i0, wx = lisse(fx);
      const n00 = gx[a + i0] * fx + gy[a + i0] * fy, n10 = gx[a + i1] * (fx - 1) + gy[a + i1] * fy;
      const n01 = gx[b + i0] * fx + gy[b + i0] * (fy - 1), n11 = gx[b + i1] * (fx - 1) + gy[b + i1] * (fy - 1);
      const h = n00 + (n10 - n00) * wx;
      sortie(j * N + i, h + (n01 + (n11 - n01) * wx - h) * wy);
    }
  }
}
const pente = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function creerRelief() {
  const continent = new Float32Array(N * N), crete = new Float32Array(N * N), h = new Float32Array(N * N);
  [[3, 1], [7, .5], [15, .25]].forEach(([f, k], n) => octave(f, 11 + n, (i, v) => { continent[i] += v * k; }));
  [[8, 1], [17, .5], [35, .27], [71, .14], [143, .07], [287, .035]].forEach(([f, k], n) =>
    octave(f, 71 + n, (i, v) => { crete[i] += (1 - Math.abs(v) * 2.2) * k; }));
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = j * N + i, x = ecart(i * PAS), z = ecart(j * PAS);
    const terre = pente(-.22, .28, continent[k]);
    let y = -70 + terre * 260 + Math.pow(Math.max(0, crete[k] - .55) / 1.45, 2.1) * 3300 * pente(.35, .95, terre);
    /* la base est au centre, dans une vallée ouverte dans l'axe de la piste */
    const vallee = pente(1300, 5200, Math.abs(z)), long = pente(9000, 16000, Math.abs(x));
    y = 25 + (y - 25) * Math.max(vallee, long);
    h[k] = y;
  }
  const lire = (i, j) => h[(j + N) % N * N + (i + N) % N];
  /* hauteur + normale, prêtes pour la carte graphique */
  const donnees = new Float32Array(N * N * 4);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = (j * N + i) * 4, dx = (lire(i + 1, j) - lire(i - 1, j)) / (2 * PAS), dz = (lire(i, j + 1) - lire(i, j - 1)) / (2 * PAS), l = 1 / Math.hypot(dx, 1, dz);
    donnees[k] = lire(i, j); donnees[k + 1] = -dx * l; donnees[k + 2] = -dz * l; donnees[k + 3] = 1;
  }
  return {
    N, donnees,
    hauteur(x, z) {
      const u = (x / TAILLE % 1 + 1) % 1 * N, v = (z / TAILLE % 1 + 1) % 1 * N, i = u | 0, j = v | 0, fx = u - i, fz = v - j;
      const a = lire(i, j) * (1 - fx) + lire(i + 1, j) * fx, b = lire(i, j + 1) * (1 - fx) + lire(i + 1, j + 1) * fx;
      return Math.max(0, a + (b - a) * fz);
    },
  };
}
