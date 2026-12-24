// Met une note enregistrée au format du moteur : départ net, tenue prolongée, volume égalisé.
import { DEBUT_BOUCLE, BOUCLE, DUREE_COURTE } from './synthese.js';

const NIVEAUX = { basse: -20.5, accord: -24, droite: -15.5 }; // dB par note, ceux de la Musette

export function adapterNote({ type, sr, x, vitesse, a, b }) {
  let crete = 0;
  for (const v of x) crete = Math.max(crete, Math.abs(v));
  let depart = 0;
  while (depart < x.length && Math.abs(x[depart]) < .15 * crete) depart++;

  const fondu = Math.round(.05 * sr), tour = b - a;
  const lire = p => { const j = Math.floor(p), u = p - j; return (x[j] ?? 0) * (1 - u) + (x[j + 1] ?? 0) * u; };
  // Lit l'original en répétant la zone de tenue, avec un fondu à chaque raccord.
  const source = p => {
    const q = p < b ? p : a + (p - a) % tour, reste = b - q;
    if (reste > fondu) return lire(q);
    const k = (1 - reste / fondu) * Math.PI / 2;
    return lire(q) * Math.cos(k) + lire(q - tour) * Math.sin(k);
  };
  const tenue = type === 'droite', n = Math.round(sr * (tenue ? DEBUT_BOUCLE + BOUCLE : DUREE_COURTE));
  const y = new Float32Array(n);
  for (let i = 0; i < n; i++) y[i] = source(depart + i * vitesse) * Math.min(1, i / (.006 * sr));
  if (tenue) {
    const debut = Math.round(DEBUT_BOUCLE * sr);
    for (let i = 0; i < fondu; i++) {
      const k = i / fondu * Math.PI / 2, fin = n - fondu + i;
      y[fin] = y[fin] * Math.cos(k) + y[debut - fondu + i] * Math.sin(k);
    }
  }

  let e = 0;
  const de = Math.round(.1 * sr), jusque = Math.round(.8 * sr);
  for (let i = de; i < jusque; i++) e += y[i] * y[i];
  const gain = 10 ** (NIVEAUX[type] / 20) / Math.sqrt(e / (jusque - de));
  for (let i = 0; i < n; i++) y[i] *= gain;
  return y;
}
