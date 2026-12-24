// Calcul des notes de l'accordéon musette.
// Aucune dépendance au navigateur : chaque note est rendue une fois en mémoire,
// puis simplement relue pendant le jeu. C'est ce qui rend l'app légère sur téléphone.

export const PRESSION = 0.78;
export const VELOCITE = 0.9;
export const BOUCLE = 4; // durée (s) de la partie bouclée de la note tenue
export const DEBUT_BOUCLE = 1;
export const DUREE_COURTE = 2.2; // durée (s) d'une basse ou d'un accord

const TAILLE = 4096;
const COS = Float64Array.from({ length: TAILLE / 2 }, (_, i) => Math.cos(2 * Math.PI * i / TAILLE));
const SIN = Float64Array.from({ length: TAILLE / 2 }, (_, i) => Math.sin(2 * Math.PI * i / TAILLE));

// FFT inverse sur place (taille TAILLE, sans normalisation).
function fftInverse(re, im) {
  for (let i = 1, j = 0; i < TAILLE; i++) {
    let bit = TAILLE >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let l = 2; l <= TAILLE; l *= 2) {
    const m = l / 2, pas = TAILLE / l;
    for (let i = 0; i < TAILLE; i += l) for (let k = 0; k < m; k++) {
      const c = COS[k * pas], s = SIN[k * pas], a = i + k, b = a + m;
      const x = re[b] * c - im[b] * s, y = re[b] * s + im[b] * c;
      re[b] = re[a] - x; im[b] = im[a] - y;
      re[a] += x; im[a] += y;
    }
  }
}

export const freq = m => 440 * 2 ** ((m - 69) / 12);
export const battement = f => 2.6 + 0.0055 * f;

function hasard(graine) {
  let s = graine % 2147483646 + 1;
  return () => (s = s * 16807 % 2147483647) / 2147483647;
}
const gauss = r => Math.sqrt(-2 * Math.log(r() || 1e-9)) * Math.cos(2 * Math.PI * r());

// Anches : [demi-tons, gain, décalage de battement en multiples de b(f)].
const JEUX = {
  basse: { graine: 35, anches: [[0, .42, 0], [-12, .30, 0], [12, .16, 0]], tau: () => .03, clic: [120, 900, .015, .030] },
  accord: { graine: 42, anches: [[0, .20, 0], [12, .09, 0]], tau: () => .022, clic: [200, 1500, .010, .016] },
  droite: { graine: 49, anches: [[0, .36, 0], [0, .33, 1], [0, .31, -.92]], tau: f => .012 + 3 / f },
};

const bosse = (f, centre, largeur) => Math.exp(-(Math.log(f / centre) ** 2) / largeur);

// Deux tables d'onde par anche : douce et brillante, chacune de crête 1.
function tables(f, grave, r) {
  const n = Math.max(1, Math.floor(15000 / f));
  const phases = Array.from({ length: n + 1 }, (_, k) => -Math.PI / 2 * k + .45 * gauss(r));
  return [2200, 7500].map(R => {
    const t = new Float32Array(TAILLE + 1), re = new Float64Array(TAILLE), im = new Float64Array(TAILLE);
    for (let k = 1; k <= n; k++) {
      const fk = k * f;
      const spectre = grave
        ? k ** -.85 * (1 + bosse(fk, 1100, .5)) * (k % 2 ? 1 : .85)
        : k ** -.72 * (1 + 1.6 * bosse(fk, 1900, .35) + .7 * bosse(fk, 3400, .15)) * (k % 2 ? 1 : .78);
      const a = spectre / (1 + (fk / 9000) ** 4) * Math.exp(-fk / R);
      re[k] = a * Math.cos(phases[k]);
      im[k] = a * Math.sin(phases[k]);
    }
    fftInverse(re, im);
    t.set(re);
    let crete = 0;
    for (let i = 0; i < TAILLE; i++) crete = Math.max(crete, Math.abs(t[i]));
    for (let i = 0; i < TAILLE; i++) t[i] /= crete;
    t[TAILLE] = t[0];
    return t;
  });
}

// Bruit filtré qui se raccorde à lui-même : le filtre fait un tour à vide avant d'écrire.
function bruit(n, sr, bas, haut, r) {
  const b = new Float32Array(n), brut = new Float32Array(n);
  for (let i = 0; i < n; i++) brut[i] = r() - .5;
  const a = Math.exp(-2 * Math.PI * haut / sr), h = Math.exp(-2 * Math.PI * bas / sr);
  let y = 0, z = 0, somme = 0;
  for (let i = 0; i < 2 * n; i++) {
    y = a * y + (1 - a) * brut[i % n];
    z = h * z + (1 - h) * y;
    if (i >= n) { b[i - n] = y - z; somme += (y - z) ** 2; }
  }
  const k = 1 / Math.sqrt(somme / n);
  for (let i = 0; i < n; i++) b[i] *= k;
  return b;
}

export function rendreNote(type, midi, sr) {
  const jeu = JEUX[type], tenue = type === 'droite', f0 = freq(midi);
  const r = hasard(midi * 131 + jeu.graine);
  const n = Math.round(sr * (tenue ? DEBUT_BOUCLE + BOUCLE : DUREE_COURTE));
  const tour = Math.round(sr * (tenue ? BOUCLE : DUREE_COURTE));
  const sortie = new Float32Array(n);
  const tau = jeu.tau(f0);

  for (const [demi, gain, b] of jeu.anches) {
    const base = freq(midi + demi);
    let f = tenue
      ? base + b * battement(f0) + base * (2 ** (.8 * gauss(r) / 1200) - 1)
      : base * 2 ** (1.5 * (2 * r() - 1) / 1200);
    // Un nombre entier de périodes par boucle, pour un raccord inaudible.
    if (tenue) f = Math.round(f * BOUCLE) / BOUCLE;
    const [douce, brillante] = tables(base, !tenue, r);
    const depart = tenue ? Math.abs(gauss(r)) * .003 : 0;
    const variation = bruit(tour, sr, .5, 60, r);
    let phase = r();
    for (let i = Math.ceil(depart * sr); i < n; i++) {
      const t = i / sr - depart;
      const attaque = t < .3 ? Math.exp(-t / .028) : 0;
      phase += f * (attaque ? 2 ** (-14 * attaque / 1200) : 1) / sr;
      phase -= Math.floor(phase);
      const env = t < 1 ? (1 - Math.exp(-t / tau)) ** 1.5 : 1;
      const eclat = .25 + .75 * (PRESSION - .55) * env;
      const x = phase * TAILLE, j = x | 0, u = x - j;
      const s = douce[j] + u * (douce[j + 1] - douce[j]);
      const v = brillante[j] + u * (brillante[j + 1] - brillante[j]);
      sortie[i] += gain * VELOCITE * env * (1 + .008 * variation[i % tour]) * (s + eclat * (v - s));
    }
  }

  // Souffle d'air : suit la note, donc disparaît avec elle.
  const air = bruit(tour, sr, 400, 5000, r), niveau = .035 * PRESSION * (type === 'accord' ? .1 : .25);
  for (let i = 0; i < n; i++) sortie[i] += niveau * (1 - Math.exp(-i / sr / tau)) * air[i % tour];

  if (jeu.clic) {
    const [bas, haut, chute, force] = jeu.clic, c = bruit(Math.round(sr * chute * 8), sr, bas, haut, r);
    for (let i = 0; i < c.length; i++) sortie[i] += force * Math.exp(-i / sr / chute) * Math.min(1, i / 32) * c[i];
  }
  return sortie;
}

// Petite salle : réflexions précoces puis queue de 0,9 s, une réponse par canal.
export function rendreSalle(sr) {
  const r = hasard(777), n = Math.floor(1.1 * sr), a = Math.exp(-2 * Math.PI * 5000 / sr);
  const reflexions = [[7, .5], [11, .4], [17, .35], [23, .3], [31, .25], [43, .2]];
  return [0, 1.3].map(retard => {
    const d = new Float32Array(n);
    const normer = () => {
      let e = 0;
      for (const x of d) e += x * x;
      for (let i = 0; i < n; i++) d[i] /= Math.sqrt(e);
    };
    let y = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      y = a * y + (1 - a) * gauss(r);
      d[i] = y * Math.exp(-6.908 * t / .9) * Math.min(1, t / .012);
    }
    normer();
    for (const [ms, g] of reflexions) d[Math.round((ms + retard) * sr / 1000)] += g * (r() < .5 ? -1 : 1);
    normer();
    return d;
  });
}
