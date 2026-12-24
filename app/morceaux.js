// Morceaux et listes : données, sans affichage.
// Un accord est noté par sa place dans la grille du ton (0 à 8) : changer de ton ne change donc pas le morceau.
// `suite` : ces places, dans l'ordre de la chanson. Rien n'indique quand changer : c'est la personne qui décide.
import { RYTHMES } from './musique.js';
import { STANDARDS } from './standards.js';

const CLE = 'accordeon-morceaux';
const vide = () => ({ morceaux: [], listes: [], ajustements: {} });

export function valider(brut) {
  const d = { ...vide(), ...brut };
  // Les premiers morceaux gardaient aussi un nombre de mesures : [place, mesures].
  d.morceaux = d.morceaux.map(m => (Array.isArray(m?.suite) ? { ...m, suite: m.suite.map(x => (Array.isArray(x) ? x[0] : x)) } : m));
  d.morceaux = d.morceaux.filter(m => m?.id && RYTHMES[m.rythme] && Array.isArray(m.suite) && m.suite.length
    && m.suite.every(place => place >= 0 && place < 9));
  d.listes = d.listes.filter(l => l?.id && Array.isArray(l.morceaux));
  return d;
}

let donnees = vide();
try { donnees = valider(JSON.parse(localStorage.getItem(CLE))); } catch { /* premier lancement */ }

function garder() {
  localStorage.setItem(CLE, JSON.stringify(donnees));
  // Demande au navigateur de ne pas effacer ces données s'il manque de place.
  navigator.storage?.persist?.();
}
const nouvelId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
function ranger(liste, objet) {
  const complet = { ...objet, id: objet.id ?? nouvelId() };
  const i = liste.findIndex(x => x.id === complet.id);
  if (i < 0) liste.push(complet); else liste[i] = complet;
  garder();
  return complet;
}

export const mesMorceaux = () => donnees.morceaux;
export const mesListes = () => donnees.listes;
export const trouver = id => donnees.morceaux.find(m => m.id === id) ?? STANDARDS.find(m => m.id === id);
export const morceauxDe = liste => liste.morceaux.map(trouver).filter(Boolean);

export function garderMorceau(m) {
  const complet = ranger(donnees.morceaux, m);
  delete donnees.ajustements[complet.id];
  garder();
  return complet;
}
export const garderListe = l => ranger(donnees.listes, l);
export function supprimerMorceau(id) {
  donnees.morceaux = donnees.morceaux.filter(m => m.id !== id);
  donnees.listes.forEach(l => { l.morceaux = l.morceaux.filter(x => x !== id); });
  delete donnees.ajustements[id];
  garder();
}
export function supprimerListe(id) {
  donnees.listes = donnees.listes.filter(l => l.id !== id);
  garder();
}

// Pour annuler un effacement.
export const instantane = () => structuredClone(donnees);
export function restaurer(d) { donnees = d; garder(); }

// Le ton et la vitesse choisis en jouant un morceau sont retrouvés la fois suivante.
export const reglagesDe = m => ({ ton: m.ton, tempo: m.tempo, ...donnees.ajustements[m.id] });
export function ajuster(id, ajustement) {
  donnees.ajustements[id] = { ...donnees.ajustements[id], ...ajustement };
  garder();
}

// Transforme ce qui vient d'être joué, [{ place, quand }] en millisecondes, en suite d'accords.
export function suiteDepuis(trace) {
  return trace
    .filter((x, i) => !(trace[i + 1]?.quand - x.quand < 300)) // accord corrigé aussitôt
    .map(x => x.place)
    .filter((place, i, tous) => place !== tous[i - 1]);
}

// Rang atteint en touchant `place` depuis `rang` (-1 au départ), ou null si ce n'est pas la suite.
// Un accord répété n'a pas besoin d'être touché de nouveau.
export function avancer(suite, rang, place) {
  for (let pas = 1; pas <= suite.length; pas++) {
    const i = (rang + pas) % suite.length;
    if (suite[i] === place) return i;
    if (suite[i] !== suite[rang]) return null;
  }
  return null;
}
