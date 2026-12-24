// Chansons proposées d'office : des suites d'accords seulement, ni paroles ni mélodie.
// Grilles tirées de recueils et partitions libres (Weckerlin 1870, Wikipédia, Mutopia, Open Hymnal, recueils ABC), simplifiées
// pour les neuf accords de l'app. Places : 0 IV, 1 I, 2 V7, 3 ii, 4 vi, 5 iii, 6 II7, 7 VI7, 8 I7.
// La suite commence sur le premier temps fort : une levée se chante avant de toucher.
const deuxFois = suite => [...suite, ...suite];

export const STANDARDS = [
  {
    id: 's-bon-tabac', nom: 'J’ai du bon tabac', rythme: 'marche', ton: 7, mode: 'majeur', tempo: 104,
    suite: [[1, 1], [2, 2], [1, 2], [2, 2], [1, 3], [2, 3], [1, 1], [2, 2], [1, 1], [2, 2], [1, 2], [2, 2], [1, 1]],
  },
  {
    id: 's-clair-lune', nom: 'Au clair de la lune', rythme: 'marche', ton: 0, mode: 'majeur', tempo: 92,
    suite: [
      [1, 3], [2, 1], [1, 1], [2, 1], [1, 5], [2, 1], [1, 1], [2, 1], [1, 2],
      [3, 2], [4, 2], [6, 2], [2, 2],
      [1, 3], [2, 1], [1, 1], [2, 1], [1, 2],
    ],
  },
  {
    id: 's-blonde', nom: 'Auprès de ma blonde', note: 'couplet puis refrain', rythme: 'marche68', ton: 7, mode: 'majeur', tempo: 100,
    suite: [
      ...deuxFois([[1, 2.5], [6, .5], [2, 1]]), [7, 1], [3, 1], [2, 1],
      [1, 1.5], [2, .5], [1, 1], [3, .5], [2, .5], [1, 1.5], [2, .5], [1, 1], [3, .5], [2, .5], [1, 1],
    ],
  },
  {
    id: 's-table-ronde', nom: 'Chevaliers de la table ronde', rythme: 'marche', ton: 7, mode: 'majeur', tempo: 116,
    suite: [[1, 3], [2, 1.5], [1, 4.5], [2, 1.5], [1, 1.5], ...deuxFois([[0, 2], [1, 2], [2, 1.5], [1, 1.5]])],
  },
  {
    id: 's-douce-nuit', nom: 'Douce nuit', rythme: 'valse', ton: 10, mode: 'majeur', tempo: 92,
    suite: [[1, 4], [2, 2], [1, 2], [0, 2], [1, 2], [0, 2], [1, 2], [2, 2], [1, 3], [2, 1], [1, 2]],
  },
  {
    id: 's-petit-navire', nom: 'Il était un petit navire', note: 'couplet puis refrain', rythme: 'marche', ton: 5, mode: 'majeur', tempo: 104,
    suite: [
      [1, 1.5], [2, 3], [1, 1.5], [7, 2], [3, 1], [2, 2], [1, 1], [2, 2],
      [1, 1], [7, 1], [3, 2], [2, 2], [1, 3], [7, 1], [3, 2], [2, 2], [1, 1],
    ],
  },
  {
    id: 's-cerises', nom: 'Le temps des cerises', note: 'accords à vérifier', rythme: 'valse', ton: 5, mode: 'majeur', tempo: 112,
    suite: [
      [1, 2], [3, 2], [5, 2], [0, 2], [1, 1], [6, 1], [2, 1], [8, 1], [0, 3], [1, 1],
      [5, 1], [4, 1], [6, 1], [2, 2], [1, 2], [3, 2], [1, 1], [6, 1], [2, 1], [1, 2],
    ],
  },
  {
    id: 's-plaisir', nom: 'Plaisir d’amour', note: 'refrain', rythme: 'valse', ton: 7, mode: 'majeur', tempo: 100,
    suite: [[1, 1], [2, 1], [1, 2], [0, 1], [1, 1], [2, 2], [0, 1], [2, 1], [1, 1], [0, 1], [1, 1], [2, 1], [1, 2]],
  },
  {
    id: 's-avignon', nom: 'Sur le pont d’Avignon', note: 'refrain puis couplet', rythme: 'marche', ton: 7, mode: 'majeur', tempo: 96,
    suite: [[1, 1], [2, 1], [1, 1], [2, 1], [1, 1], [2, 1], [1, 1], [2, .5], [1, 1.5], [3, .5], [1, 1.5], [3, .5], [1, .5]],
  },
  {
    id: 's-vive-le-vent', nom: 'Vive le vent', note: 'couplet puis refrain', rythme: 'marche', ton: 7, mode: 'majeur', tempo: 104,
    suite: [
      [1, 3], [0, 1], [3, 1], [2, 2], [1, 4], [0, 1], [3, 1], [1, 1], [2, 1],
      [1, 4], [8, 1], [0, 1], [1, 1], [6, 1], [2, 1], [1, 3], [8, 1], [0, 1], [1, 1], [2, 1], [1, 1],
    ],
  },
];
