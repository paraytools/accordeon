// Accords et rythmes : des données et du calcul, sans son ni affichage.

const mod12 = n => ((n % 12) + 12) % 12;
const LETTRES = ['Do', 'Ré', 'Mi', 'Fa', 'Sol', 'La', 'Si'];
const NATURELLES = [0, 2, 4, 5, 7, 9, 11];

// Lettre de la tonique pour chacun des 12 tons, choisie pour limiter les altérations.
const TONIQUES = {
  majeur: [0, 1, 1, 2, 2, 3, 3, 4, 5, 5, 6, 6],
  mineur: [0, 0, 1, 2, 2, 3, 3, 4, 4, 5, 6, 6],
};

const INTERVALLES = { M: [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10] };

// [degré (0 = tonique), demi-tons, nature]. Première ligne : les trois accords principaux,
// dans l'ordre des basses d'un accordéon (quarte, tonique, quinte).
const GRILLES = {
  majeur: [[3, 5, 'M'], [0, 0, 'M'], [4, 7, '7'], [1, 2, 'm'], [5, 9, 'm'], [2, 4, 'm'], [1, 2, '7'], [5, 9, '7'], [0, 0, '7']],
  mineur: [[3, 5, 'm'], [0, 0, 'm'], [4, 7, '7'], [5, 8, 'M'], [2, 3, 'M'], [6, 10, 'M'], [1, 2, '7'], [6, 10, '7'], [0, 0, '7']],
};

function nomNote(lettre, hauteur) {
  const l = lettre % 7, ecart = mod12(hauteur - NATURELLES[l] + 6) - 6;
  return LETTRES[l] + (ecart > 0 ? '♯'.repeat(ecart) : '♭'.repeat(-ecart));
}

export const nomTon = (ton, mode) => nomNote(TONIQUES[mode][ton], ton);

const GAMMES = { majeur: NATURELLES, mineur: [0, 2, 3, 5, 7, 8, 10] };

// Gamme du ton, retouchée pour contenir les notes de l'accord : fa♯ remplace fa sur un Ré7 en Do.
function gammeSur(ton, mode, racine, nature) {
  const gamme = new Set(GAMMES[mode].map(i => mod12(ton + i)));
  for (const i of INTERVALLES[nature]) {
    const h = mod12(racine + i);
    if (gamme.has(h)) continue;
    gamme.delete(mod12(i === 10 ? h + 1 : h - 1));
    gamme.add(h);
  }
  return [...gamme];
}

export function accordsDuTon(ton, mode) {
  return GRILLES[mode].map(([degre, demi, nature]) => {
    const racine = mod12(ton + demi);
    return {
      nom: nomNote(TONIQUES[mode][ton] + degre, racine) + (nature === 'M' ? '' : nature),
      racine,
      nature,
      gamme: gammeSur(ton, mode, racine, nature),
    };
  });
}

const placer = (hauteur, plancher) => plancher + mod12(hauteur - plancher);

const GRAVE = 69, AIGU = 81; // étendue de la main droite, de La4 à La5
const dansAigu = hauteurs => hauteurs
  .flatMap(h => [placer(h, GRAVE), placer(h, GRAVE) + 12])
  .filter(m => m <= AIGU)
  .sort((a, b) => a - b);

// Notes jouées pour un accord. `precedente` : dernière note tenue, pour bouger le moins possible.
export function notesDe({ racine, nature }, precedente = 76) {
  const hauteurs = INTERVALLES[nature].map(i => mod12(racine + i));
  // Un bouton d'accord de septième n'a pas de quinte sur un accordéon.
  const gauche = nature === '7' ? hauteurs.filter((_, i) => i !== 2) : hauteurs;
  const aigues = dansAigu(hauteurs);
  return {
    fondamentale: placer(racine, 35),
    quinte: placer(racine + 7, 35),
    accord: gauche.map(h => placer(h, 55)).sort((a, b) => a - b),
    tenue: aigues.reduce((a, b) => Math.abs(b - precedente) < Math.abs(a - precedente) ? b : a),
  };
}

// Chaque coup : t = position en temps, joue = F (fondamentale), Q (quinte) ou A (accord),
// d = durée en temps, v = force. `longueur` = durée du motif, `mesure` = temps par mesure.
const coup = (t, joue, d, v) => ({ t, joue, d, v });
export const RYTHMES = {
  valse: {
    nom: 'Valse', mesure: 3, longueur: 6, tempo: 156, min: 90, max: 220,
    coups: [
      coup(0, 'F', .8, 1), coup(1, 'A', .5, .85), coup(2, 'A', .5, .78),
      coup(3, 'Q', .8, .95), coup(4, 'A', .5, .85), coup(5, 'A', .5, .78),
    ],
  },
  java: {
    nom: 'Java', mesure: 3, longueur: 6, tempo: 180, min: 110, max: 240,
    coups: [
      coup(0, 'F', .5, 1), coup(1, 'A', .3, .7), coup(2, 'A', .65, 1),
      coup(3, 'Q', .5, 1), coup(4, 'A', .3, .7), coup(5, 'A', .65, 1),
    ],
  },
  marche: {
    nom: 'Marche', mesure: 2, longueur: 2, tempo: 104, min: 60, max: 150,
    coups: [coup(0, 'F', .4, 1), coup(.5, 'A', .28, .85), coup(1, 'Q', .4, .95), coup(1.5, 'A', .28, .85)],
  },
  // Proposée pour les morceaux seulement : la rangée du jeu libre est pleine.
  marche68: {
    nom: 'Marche 6/8', mesure: 2, longueur: 2, tempo: 104, min: 60, max: 140, ternaire: true, enMorceau: true,
    coups: [coup(0, 'F', .5, 1), coup(2 / 3, 'A', .25, .85), coup(1, 'Q', .5, .95), coup(5 / 3, 'A', .25, .85)],
  },
  tango: {
    nom: 'Tango', mesure: 4, longueur: 4, tempo: 112, min: 70, max: 150,
    coups: [
      coup(0, 'F', .45, 1), coup(0, 'A', .3, .8), coup(1, 'A', .3, .8), coup(2, 'Q', .45, .95),
      coup(2, 'A', .3, .8), coup(3, 'A', .3, .9), coup(3.5, 'A', .35, 1),
    ],
  },
  slow: {
    nom: 'Slow', mesure: 4, longueur: 4, tempo: 76, min: 50, max: 110,
    coups: [coup(0, 'F', 1.6, 1), coup(1, 'A', .8, .75), coup(2, 'Q', 1.6, .9), coup(3, 'A', .8, .75)],
  },
};

export const MAINS_DROITES = { aucune: 'Aucune', tenue: 'Note tenue', arpege: 'Arpège', melodie: 'Mélodie' };

// Cellules de mélodie d'une mesure : [position, durée] en temps.
// La première est un repos : elle termine chaque phrase et laisse respirer le chant.
const CELLULES = {
  2: [[[0, 1.8]], [[0, .9], [1, .9]], [[0, .45], [.5, .45], [1, .9]], [[0, 1.4], [1.5, .45]], [[0, .9], [1, .45], [1.5, .45]]],
  '2t': [[[0, 1.8]], [[0, .9], [1, .9]], [[0, .6], [2 / 3, .3], [1, .9]], [[0, .9], [1, .6], [5 / 3, .3]], [[0, .6], [2 / 3, .3], [1, .6], [5 / 3, .3]]],
  3: [[[0, 2.8]], [[0, 1.9], [2, .9]], [[0, .9], [1, .9], [2, .9]], [[0, 1.4], [1.5, .45], [2, .9]], [[0, 1.9], [2, .45], [2.5, .45]]],
  4: [[[0, 3.4]], [[0, 1.4], [1.5, .45], [2, 1.9]], [[0, .9], [1, .9], [2, 1.4], [3.5, .45]], [[0, .45], [.5, .45], [1, .9], [2, 1.9]], [[0, 1.9], [2, .9], [3, .9]]],
};

// Une phrase de quatre mesures : idée, réponse, idée reprise, repos.
export function phrase({ mesure, ternaire }, hasard = Math.random) {
  const [repos, ...idees] = CELLULES[ternaire ? `${mesure}t` : mesure];
  const a = Math.floor(hasard() * idees.length);
  const b = (a + 1 + Math.floor(hasard() * (idees.length - 1))) % idees.length;
  return [idees[a], idees[b], idees[a], repos];
}

// « Rém » → « Ré mineur », pour les lecteurs d'écran.
export const nomParle = ({ nom }) => nom.replace(/m$/, ' mineur').replace(/7$/, ' septième').replace('♭', ' bémol').replace('♯', ' dièse');

export const convient = (midi, { racine, nature }) => INTERVALLES[nature].includes(mod12(midi - racine));

export function arpege({ mesure, tempo, ternaire }) {
  const parTemps = ternaire ? 3 : tempo > 170 ? 1 : 2; // en croches, ou en noires quand le rythme est vif
  return Array.from({ length: mesure * parTemps }, (_, i) => [i / parTemps, .9 / parTemps]);
}

// Choisit la note suivante. `ligne` retient la dernière note et le sens du mouvement.
export function noteSuivante(style, accord, ligne, appuyee, hasard = Math.random) {
  const notes = dansAigu(INTERVALLES[accord.nature].map(i => mod12(accord.racine + i)));
  const de = ligne.midi ?? 74;
  const vers = (liste, sens) => liste.filter(m => (m - de) * sens > 0).sort((a, b) => Math.abs(a - de) - Math.abs(b - de));
  if (style === 'melodie' && hasard() < .3) ligne.sens = -ligne.sens;
  const liste = style === 'arpege' || appuyee ? notes : dansAigu(accord.gamme);
  let choix = vers(liste, ligne.sens);
  if (!choix.length) { ligne.sens = -ligne.sens; choix = vers(liste, ligne.sens); }
  // Sur un temps appuyé, la mélodie saute parfois une note de l'accord pour ne pas toujours monter en escalier.
  const saut = style === 'melodie' && appuyee && choix.length > 1 && hasard() < .3 ? 1 : 0;
  ligne.midi = choix[saut];
  return ligne.midi;
}
