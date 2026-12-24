import { accordsDuTon, nomParle, nomTon, MAINS_DROITES, RYTHMES } from './musique.js';
import { SONS } from './sons.js';
import { Moteur } from './moteur.js';
import { ajuster, avancer, morceauxDe, reglagesDe, suiteDepuis } from './morceaux.js';
import { ouvrirCarnet } from './carnet.js';
import { auToucher, el, fermableAutour, informer, repeter, surRetour, taire } from './interface.js';
import { preparerHorsConnexion, preparerInstallation } from './installation.js';

const $ = id => document.getElementById(id);
const CLE = 'accordeon';

const reglages = { rythme: 'valse', ton: 0, mode: 'majeur', son: 'hohner', droite: 'arpege', changement: 'direct', tempos: {}, touches: 0, sansInvitation: false };
try { Object.assign(reglages, JSON.parse(localStorage.getItem(CLE))); } catch { /* réglages d'origine */ }
// Musette et note tenue étaient les réglages d'origine : ceux qui les ont encore passent une fois aux nouveaux.
if (!reglages.origine2) {
  if (reglages.son === 'musette' && reglages.droite === 'tenue') Object.assign(reglages, { son: 'hohner', droite: 'arpege' });
  reglages.origine2 = true;
}
if (!RYTHMES[reglages.rythme]) reglages.rythme = 'valse';
if (!SONS[reglages.son]) reglages.son = 'hohner';
if (!MAINS_DROITES[reglages.droite]) reglages.droite = 'arpege';
// Dans un morceau, le rythme, le ton et la vitesse sont les siens ; le reste vaut partout.
const partout = () => ({ son: reglages.son, droite: reglages.droite, changement: reglages.changement });
const garder = () => {
  try { localStorage.setItem(CLE, JSON.stringify(guide ? { ...guide.avant, ...partout() } : reglages)); } catch { /* navigation privée */ }
};

// Sur iPhone, permet au son de sortir même quand le bouton silencieux est actif.
if (navigator.audioSession) navigator.audioSession.type = 'playback';

const ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
const moteur = new Moteur(ctx);
const reveiller = () => { if (ctx.state !== 'running') ctx.resume(); };
// Selon le navigateur, seul l'appui ou seul le relâchement autorise le son.
['pointerdown', 'pointerup', 'click', 'keydown'].forEach(e => document.addEventListener(e, reveiller, true));

let accords = [];
let guide = null; // morceau en cours : { morceau, liste, place, rang, avant }
let trace = [], dernierJeu = null; // accords touchés en jeu libre, pour en faire un morceau
const tempo = () => reglages.tempos[reglages.rythme] ?? RYTHMES[reglages.rythme].tempo;

for (const [cle, r] of Object.entries(RYTHMES)) {
  if (r.enMorceau) continue;
  const b = document.createElement('button');
  b.textContent = r.nom;
  b.dataset.cle = cle;
  b.onclick = () => { reglages.rythme = cle; moteur.changerRythme(cle, tempo()); afficher(); garder(); };
  $('rythmes').append(b);
}
for (let i = 0; i < 9; i++) {
  const b = document.createElement('button');
  auToucher(b, () => {
    if (guide) return toucherEnMorceau(i);
    noter(i);
    if (reglages.touches < 9) { reglages.touches++; garder(); }
    moteur.jouer(accords[i]);
    garderEcranAllume();
    suivre();
  });
  $('accords').append(b);
}

function noter(place) {
  if (!moteur.enJeu) trace = [];
  trace.push({ place, quand: performance.now() });
}
// À appeler avant d'arrêter le moteur.
function retenirJeu() {
  if (guide || !moteur.enJeu) return;
  const suite = suiteDepuis(trace);
  if (suite.length > 1) dernierJeu = { nom: '', rythme: reglages.rythme, ton: reglages.ton, mode: reglages.mode, tempo: tempo(), suite };
}

// Un morceau ouvert affiche sa progression au-dessus des accords. On joue comme d'habitude.
function ouvrirMorceau(morceau, liste = null, place = 0) {
  moteur.arreter();
  const avant = guide?.avant ?? structuredClone(reglages);
  const { ton, tempo: vitesse } = reglagesDe(morceau);
  guide = { morceau, liste, place, rang: -1, avant };
  Object.assign(reglages, { rythme: morceau.rythme, ton, mode: morceau.mode, tempos: { ...reglages.tempos, [morceau.rythme]: vitesse } });
  installerReglages();
  montrerJeu();
}
function quitterMorceau() {
  if (!guide) return;
  Object.assign(reglages, guide.avant, partout());
  guide = null;
  garder();
  installerReglages();
}
function installerReglages() {
  accords = accordsDuTon(reglages.ton, reglages.mode);
  moteur.changerRythme(reglages.rythme, tempo());
  afficher();
}
function jouerRang(rang) {
  guide.rang = rang;
  moteur.jouer(accords[guide.morceau.suite[rang]]);
  garderEcranAllume();
  suivre();
}
// Le repère suit quand on joue la progression ; un autre accord se joue sans le déplacer.
function toucherEnMorceau(place) {
  if (!moteur.enJeu) guide.rang = -1;
  const rang = avancer(guide.morceau.suite, guide.rang, place);
  if (rang !== null) return jouerRang(rang);
  moteur.jouer(accords[place]);
  garderEcranAllume();
  suivre();
}
const voisin = pas => (guide?.liste ? morceauxDe(guide.liste)[guide.place + pas] : null);

// Jeu libre ← Morceaux ← un morceau : le retour remonte toujours d'un cran.
function montrerJeu() {
  taire();
  $('vue-carnet').hidden = true;
  $('vue-jeu').hidden = false;
  scrollTo(0, 0);
  surRetour(guide ? montrerCarnet : null);
  afficher();
}
function montrerCarnet() {
  retenirJeu();
  moteur.arreter();
  quitterMorceau();
  suivre();
  $('vue-jeu').hidden = true;
  $('vue-carnet').hidden = false;
  ouvrirCarnet({
    jouer: ouvrirMorceau,
    ecouter: accord => moteur.essayer(accord),
    fermer: montrerJeu,
    dernierJeu: () => dernierJeu,
    oublierJeu: () => { dernierJeu = null; },
  });
}
$('ouvrir-morceaux').onclick = montrerCarnet;
for (const [id, pas] of [['morceau-precedent', -1], ['morceau-suivant', 1]]) {
  $(id).onclick = () => ouvrirMorceau(voisin(pas), guide.liste, guide.place + pas);
}

function changerTon(ton, mode) {
  const place = accords.indexOf(moteur.choisi);
  reglages.ton = (ton + 12) % 12;
  const modeAvant = reglages.mode;
  reglages.mode = mode;
  accords = accordsDuTon(reglages.ton, mode);
  // En cours de jeu, le même degré continue dans le nouveau ton.
  if (moteur.enJeu) moteur.jouer(accords[place]);
  if (guide) ajusterMorceau({ ton: reglages.ton });
  else if (mode !== modeAvant) trace = []; // les places n'ont plus le même sens
  afficher();
  garder();
}
const ajusterMorceau = a => { try { ajuster(guide.morceau.id, a); } catch { /* navigation privée */ } };
function changerTempo(pas) {
  const { min, max } = RYTHMES[reglages.rythme];
  moteur.tempo = reglages.tempos[reglages.rythme] = Math.min(max, Math.max(min, tempo() + pas));
  if (guide) ajusterMorceau({ tempo: tempo() });
  afficher();
  garder();
}
repeter($('ton-moins'), () => changerTon(reglages.ton - 1, reglages.mode));
repeter($('ton-plus'), () => changerTon(reglages.ton + 1, reglages.mode));
repeter($('tempo-moins'), () => changerTempo(-4));
repeter($('tempo-plus'), () => changerTempo(4));

// Fenêtres. La musique continue derrière : on entend ce qu'on règle.
for (const d of document.querySelectorAll('dialog')) {
  fermableAutour(d);
  d.querySelector('.fermer').onclick = () => d.close();
}
const anticiper = () => { if ($('reglages').open) moteur.anticiper(accords, Object.keys(SONS)); };
$('ouvrir-reglages').onclick = () => { $('reglages').showModal(); if (moteur.pret) anticiper(); };
$('reglages').addEventListener('close', () => moteur.oublierAvances());
$('ouvrir-aide').onclick = () => { $('reglages').close(); $('aide').showModal(); };

function choix(cle, options, changer) {
  $(`choix-${cle}`).append(el('div', { className: 'pastilles' }, ...Object.entries(options).map(([valeur, nom]) => {
    const entree = el('input', { type: 'radio', name: cle, value: valeur, onchange: () => changer(valeur) });
    return el('label', {}, entree, el('span', { textContent: nom }));
  })));
}
choix('son', SONS, son => { reglages.son = son; garder(); preparer(true); });
choix('droite', MAINS_DROITES, droite => { reglages.droite = droite; moteur.changerDroite(droite); garder(); });
choix('changement', { direct: 'Tout de suite', temps: 'Au prochain temps' }, quand => { reglages.changement = quand; moteur.auTemps = quand === 'temps'; garder(); });
choix('mode', { majeur: 'Majeur (gai)', mineur: 'Mineur (triste)' }, mode => changerTon(reglages.ton, mode));

$('finir').onclick = () => { retenirJeu(); moteur.finir(accords[1]); suivre(); };
auToucher($('arreter'), () => { retenirJeu(); moteur.arreter(); suivre(); });

function afficher() {
  const { mesure, min, max } = RYTHMES[reglages.rythme];
  $('ton').textContent = nomTon(reglages.ton, reglages.mode);
  for (const cle of ['son', 'droite', 'changement', 'mode']) for (const e of document.getElementsByName(cle)) e.checked = e.value === reglages[cle];
  $('tempo').textContent = tempo();
  $('tempo-moins').disabled = tempo() <= min;
  $('tempo-plus').disabled = tempo() >= max;
  for (const b of $('rythmes').children) b.setAttribute('aria-pressed', b.dataset.cle === reglages.rythme);
  [...$('accords').children].forEach((b, i) => { b.textContent = accords[i].nom; b.setAttribute('aria-label', nomParle(accords[i])); });
  $('voyants').innerHTML = '<i></i>'.repeat(mesure);
  for (const id of ['rythmes', 'voyants', 'choix-mode']) $(id).hidden = !!guide;
  for (const id of ['titre-morceau', 'progression']) $(id).hidden = !guide;
  $('vue-jeu').classList.toggle('morceau', !!guide);
  $('ouvrir-morceaux').textContent = guide ? '‹ Morceaux' : 'Morceaux';
  if (guide) {
    guide.debut = null;
    for (const [id, pas, texte] of [['morceau-precedent', -1, 'précédent'], ['morceau-suivant', 1, 'suivant']]) {
      const autre = voisin(pas);
      $(id).hidden = !guide.liste;
      $(id).disabled = !autre;
      $(id).setAttribute('aria-label', autre ? `Morceau ${texte} : ${autre.nom}` : `Pas de morceau ${texte}`);
    }
    $('nom-morceau').textContent = guide.morceau.nom;
    $('place-liste').textContent = guide.liste ? `${guide.liste.nom}, ${guide.place + 1} sur ${morceauxDe(guide.liste).length}` : '';
  }
  suivre();
}

function preparer(faireEntendre = false) {
  const dire = texte => { message = texte; suivre(); };
  let utilisable = false;
  dire('Préparation du son…');
  moteur.preparer(accords, reglages.son, part => { if (!utilisable) dire(`Préparation du son… ${Math.round(part * 100)} %`); }, () => {
    utilisable = true;
    if (faireEntendre) moteur.essayer(accords[1]);
    dire('');
  })
    .then(anticiper)
    .catch(() => {
      // Pas de réseau, par exemple : on garde le son qui marchait.
      const premier = !moteur.pret;
      reglages.son = moteur.son;
      if (premier) return preparer(); // Musette se calcule sans réseau ; le choix enregistré ne change pas
      garder();
      afficher();
      dire('');
      informer('Ce son n’a pas pu être chargé. L’app garde le précédent.');
    });
}

const PAR_LIGNE = 7, LIGNES = 3;
function suivreMorceau() {
  const { suite } = guide.morceau, rang = moteur.enJeu ? guide.rang : -1;
  // Presque toujours, tout le morceau est visible ; un très long avance d'une ligne à la fois.
  const lignes = Math.ceil(suite.length / PAR_LIGNE), ligne = Math.floor(Math.max(0, rang) / PAR_LIGNE);
  const debut = Math.max(0, Math.min(ligne - 1, lignes - LIGNES)) * PAR_LIGNE;
  if (guide.debut !== debut) {
    guide.debut = debut;
    $('progression').replaceChildren(...suite.slice(debut, debut + PAR_LIGNE * LIGNES).map((place, i) => {
      const b = document.createElement('button');
      b.textContent = accords[place].nom;
      b.setAttribute('aria-label', nomParle(accords[place]));
      auToucher(b, () => jouerRang(debut + i));
      return b;
    }));
  }
  [...$('progression').children].forEach((b, i) => {
    const ici = String(debut + i === rang);
    if (b.getAttribute('aria-current') !== ici) b.setAttribute('aria-current', ici);
  });
}

let boucle = 0, message = '', nouvelleVersion = false, installable = false;
function suivre() {
  cancelAnimationFrame(boucle);
  const temps = moteur.tempsCourant;
  [...$('voyants').children].forEach((v, i) => v.classList.toggle('allume', i === temps));
  [...$('accords').children].forEach((b, i) => {
    const actif = String(moteur.enJeu && accords[i] === moteur.choisi);
    if (b.getAttribute('aria-pressed') !== actif) b.setAttribute('aria-pressed', actif);
  });
  if (guide) suivreMorceau();
  $('mettre-a-jour').hidden = !nouvelleVersion || moteur.enSon || !!guide;
  // L'installation se propose une fois l'app essayée, et jamais par-dessus la musique.
  $('invitation').hidden = !installable || reglages.sansInvitation || reglages.touches < 3 || nouvelleVersion || moteur.enSon || !!guide;
  $('finir').disabled = !moteur.enJeu;
  $('arreter').disabled = !moteur.enSon;
  const texte = message
    || (moteur.finit ? 'Fin de la chanson…' : '')
    || (!moteur.enJeu ? 'Touchez un accord pour commencer.' : '')
    || (reglages.touches < 4 && !guide ? 'Touchez un autre accord pour changer.' : '');
  $('etat').setAttribute('aria-busy', !!message); // les pourcentages ne sont pas lus à voix haute
  if ($('etat').textContent !== texte) $('etat').textContent = texte;
  if (moteur.enSon) boucle = requestAnimationFrame(suivre);
  else libererEcran();
}

// L'écran ne s'éteint pas pendant une chanson (demande une adresse https ou localhost).
let verrou = null, demande = false;
async function garderEcranAllume() {
  if (verrou || demande || !navigator.wakeLock) return;
  demande = true;
  try {
    verrou = await navigator.wakeLock.request('screen');
    verrou.onrelease = () => { verrou = null; };
    if (!moteur.enSon) libererEcran();
  } catch { /* refusé, par exemple en économie d'énergie */ }
  demande = false;
}
function libererEcran() { verrou?.release(); }

// Écran éteint ou app quittée : on coupe plutôt que de laisser un rythme bancal.
document.addEventListener('visibilitychange', () => { if (document.hidden) { retenirJeu(); moteur.arreter(); suivre(); } });

moteur.changerRythme(reglages.rythme, tempo());
moteur.changerDroite(reglages.droite);
moteur.auTemps = reglages.changement === 'temps';
accords = accordsDuTon(reglages.ton, reglages.mode);
afficher();
preparer();

const installer = preparerInstallation(possible => {
  installable = possible;
  $('installer-reglages').hidden = !possible;
  suivre();
});
$('installer').onclick = installer;
$('installer-reglages').onclick = () => { $('reglages').close(); installer(); };
$('plus-tard').onclick = () => {
  reglages.sansInvitation = true;
  garder();
  suivre();
  informer('L’installation reste possible dans «\u00a0Son et réglages\u00a0».');
};
preparerHorsConnexion(informer, mettreAJour => { nouvelleVersion = true; $('mettre-a-jour').onclick = mettreAJour; suivre(); });
