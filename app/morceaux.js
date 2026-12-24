// Morceaux et listes : données, sans affichage.
// Un accord est noté par sa place dans la grille du ton (0 à 8) : changer de ton ne change donc pas le morceau.
// `suite` : [place, nombre de mesures]. Le nombre de mesures n'est qu'un repère, l'accord change au toucher.
import { RYTHMES } from './musique.js';
import { STANDARDS } from './standards.js';

const CLE = 'accordeon-morceaux';
const vide = () => ({ morceaux: [], listes: [], ajustements: {} });

export function valider(brut) {
  const d = { ...vide(), ...brut };
  d.morceaux = d.morceaux.filter(m => m?.id && RYTHMES[m.rythme] && Array.isArray(m.suite) && m.suite.length
    && m.suite.every(([place, n]) => place >= 0 && place < 9 && n > 0));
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

// Le ton et la vitesse choisis en jouant un morceau sont retrouvés la fois suivante.
export const reglagesDe = m => ({ ton: m.ton, tempo: m.tempo, ...donnees.ajustements[m.id] });
export function ajuster(id, ajustement) {
  donnees.ajustements[id] = { ...donnees.ajustements[id], ...ajustement };
  garder();
}

// 1.5 → « 1½ »
export const enMesures = n => `${Math.floor(n) || ''}${n % 1 ? '½' : ''}`;

// Transforme ce qui vient d'être joué en suite d'accords : [{ place, position }] en mesures, puis position de fin.
export function suiteDepuis(trace, fin) {
  const suite = [];
  trace.forEach(({ place, position }, i) => {
    const suivant = trace[i + 1];
    // Au demi près entre deux accords ; la fin, coupée n'importe où, compte en mesures entières.
    const n = suivant ? Math.round((suivant.position - position) * 2) / 2 : Math.max(1, Math.round(fin - position));
    if (!n) return; // accord corrigé aussitôt
    const dernier = suite.at(-1);
    if (dernier?.[0] === place) dernier[1] += n;
    else suite.push([place, n]);
  });
  return suite;
}
