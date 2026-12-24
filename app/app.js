import { accordsDuTon, nomTon, MAINS_DROITES, RYTHMES } from './musique.js';
import { SONS } from './sons.js';
import { Moteur } from './moteur.js';
import { ajuster, enMesures, morceauxDe, reglagesDe, suiteDepuis } from './morceaux.js';
import { ouvrirCarnet } from './carnet.js';
import { preparerHorsConnexion, preparerInstallation } from './installation.js';

const $ = id => document.getElementById(id);
const CLE = 'accordeon';

const reglages = { rythme: 'valse', ton: 0, mode: 'majeur', son: 'musette', droite: 'tenue', tempos: {} };
try { Object.assign(reglages, JSON.parse(localStorage.getItem(CLE))); } catch { /* réglages d'origine */ }
if (!RYTHMES[reglages.rythme]) reglages.rythme = 'valse';
if (!SONS[reglages.son]) reglages.son = 'musette';
if (!MAINS_DROITES[reglages.droite]) reglages.droite = 'tenue';
const garder = () => { if (!guide) try { localStorage.setItem(CLE, JSON.stringify(reglages)); } catch { /* navigation privée */ } };

// Sur iPhone, permet au son de sortir même quand le bouton silencieux est actif.
if (navigator.audioSession) navigator.audioSession.type = 'playback';

const ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
const moteur = new Moteur(ctx);
const reveiller = () => { if (ctx.state !== 'running') ctx.resume(); };
// Selon le navigateur, seul l'appui ou seul le relâchement autorise le son.
['pointerdown', 'pointerup', 'click', 'keydown'].forEach(e => document.addEventListener(e, reveiller, true));

let accords = [];
let guide = null; // morceau en cours : { morceau, liste, rang, depuis, avant }
let trace = [], dernierJeu = null; // accords touchés en jeu libre, pour en faire un morceau
const tempo = () => reglages.tempos[reglages.rythme] ?? RYTHMES[reglages.rythme].tempo;

// Réagit dès que le doigt se pose, et reste utilisable au clavier.
function auToucher(bouton, action) {
  bouton.addEventListener('pointerdown', e => { if (e.button === 0) action(); });
  bouton.addEventListener('click', e => { if (e.detail === 0) action(); });
}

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
    if (guide) return toucherEnGuide(i);
    noter(i);
    moteur.jouer(accords[i]);
    garderEcranAllume();
    suivre();
  });
  $('accords').append(b);
}

function noter(place) {
  if (!moteur.enJeu) trace = [];
  trace.push({ place, position: moteur.enJeu ? moteur.positionAppui : 0 });
}
// À appeler avant d'arrêter le moteur, tant que la position est connue.
function retenirJeu() {
  if (guide || !moteur.enJeu) return;
  const suite = suiteDepuis(trace, moteur.position);
  if (suite.length > 1) dernierJeu = { nom: '', rythme: reglages.rythme, ton: reglages.ton, mode: reglages.mode, tempo: tempo(), suite };
}

// Jeu guidé : les accords sont dans l'ordre, mais chacun ne part qu'au toucher.
function ouvrirMorceau(morceau, liste = null) {
  moteur.arreter();
  const avant = guide?.avant ?? structuredClone(reglages);
  const { ton, tempo: vitesse } = reglagesDe(morceau);
  guide = { morceau, liste, rang: -1, depuis: 0, avant };
  Object.assign(reglages, { rythme: morceau.rythme, ton, mode: morceau.mode, tempos: { ...reglages.tempos, [morceau.rythme]: vitesse } });
  installerReglages();
  montrerJeu();
}
function quitterMorceau() {
  moteur.arreter();
  const { son, droite } = reglages;
  Object.assign(reglages, guide.avant, { son, droite });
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
  guide.depuis = moteur.enJeu ? moteur.positionAppui : 0;
  moteur.jouer(accords[guide.morceau.suite[rang][0]]);
  garderEcranAllume();
  suivre();
}
// L'accord attendu fait avancer le morceau ; un autre se joue sans perdre sa place.
function toucherEnGuide(place) {
  guide.fini = false;
  if (guide.morceau.suite[rangSuivant()][0] === place) return jouerRang(rangSuivant());
  if (!moteur.enJeu) guide.rang = -1;
  moteur.jouer(accords[place]);
  garderEcranAllume();
  suivre();
}
const rangSuivant = () => (moteur.enJeu ? (guide.rang + 1) % guide.morceau.suite.length : 0);
function morceauSuivant() {
  if (!guide.liste) return null;
  const tous = morceauxDe(guide.liste);
  return tous[guide.place + 1] ?? null;
}

function montrerJeu() {
  $('vue-carnet').hidden = true;
  $('vue-jeu').hidden = false;
  scrollTo(0, 0);
  afficher();
}
function montrerCarnet() {
  retenirJeu();
  moteur.arreter();
  suivre();
  $('vue-jeu').hidden = true;
  $('vue-carnet').hidden = false;
  ouvrirCarnet({
    jouer: (m, liste) => { ouvrirMorceau(m, liste); guide.place = 0; afficher(); },
    fermer: montrerJeu,
    dernierJeu: () => dernierJeu,
  });
}
$('ouvrir-morceaux').onclick = montrerCarnet;
$('quitter-morceau').onclick = quitterMorceau;
auToucher($('suivant'), () => {
  const autre = !moteur.enSon && guide.fini && morceauSuivant();
  if (!autre) { guide.fini = false; return jouerRang(rangSuivant()); }
  const { liste, place } = guide;
  ouvrirMorceau(autre, liste);
  guide.place = place + 1;
  afficher();
});

function changerTon(ton, mode) {
  const place = accords.indexOf(moteur.accord);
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
$('ton-moins').onclick = () => changerTon(reglages.ton - 1, reglages.mode);
$('ton-plus').onclick = () => changerTon(reglages.ton + 1, reglages.mode);
$('mode').onchange = e => changerTon(reglages.ton, e.target.value);
for (const [cle, nom] of Object.entries(SONS)) $('son').add(new Option(nom, cle));
for (const [cle, nom] of Object.entries(MAINS_DROITES)) $('droite').add(new Option(nom, cle));
$('son').onchange = e => { reglages.son = e.target.value; preparer(); garder(); };
$('droite').onchange = e => { reglages.droite = e.target.value; moteur.changerDroite(reglages.droite); garder(); };
$('tempo-moins').onclick = () => changerTempo(-4);
$('tempo-plus').onclick = () => changerTempo(4);
$('finir').onclick = () => { retenirJeu(); if (guide) guide.fini = true; moteur.finir(accords[1]); suivre(); };
auToucher($('arreter'), () => { retenirJeu(); if (guide) guide.fini = true; moteur.arreter(); suivre(); });

function afficher() {
  const { mesure } = RYTHMES[reglages.rythme];
  $('ton').textContent = nomTon(reglages.ton, reglages.mode);
  $('mode').value = reglages.mode;
  $('son').value = reglages.son;
  $('droite').value = reglages.droite;
  $('tempo').textContent = tempo();
  for (const b of $('rythmes').children) b.setAttribute('aria-pressed', b.dataset.cle === reglages.rythme);
  [...$('accords').children].forEach((b, i) => { b.textContent = accords[i].nom; });
  $('voyants').innerHTML = '<i></i>'.repeat(mesure);
  for (const id of ['rythmes', 'choix']) $(id).hidden = !!guide;
  for (const id of ['titre-morceau', 'guide']) $(id).hidden = !guide;
  $('vue-jeu').classList.toggle('guidee', !!guide);
  if (guide) {
    guide.montre = null;
    $('nom-morceau').textContent = guide.morceau.nom;
    $('place-liste').textContent = guide.liste ? `${guide.liste.nom} : ${guide.place + 1} sur ${morceauxDe(guide.liste).length}` : '';
  }
  suivre();
}

function preparer() {
  const dire = texte => { message = texte; suivre(); };
  dire('Préparation du son…');
  moteur.preparer(accords, reglages.son, part => dire(part < 1 ? `Préparation du son… ${Math.round(part * 100)} %` : ''))
    .catch(() => {
      // Pas de réseau, par exemple : on garde le son qui marchait.
      reglages.son = moteur.son;
      garder();
      afficher();
      dire('Ce son n’a pas pu être chargé.');
      setTimeout(() => { if (message.startsWith('Ce son')) dire(''); }, 4000);
    });
}

function suivreMorceau() {
  const { suite } = guide.morceau, enJeu = moteur.enJeu && guide.rang >= 0 && !guide.fini;
  const rang = enJeu ? guide.rang : -1;
  const attendu = suite[rangSuivant()][0];
  [...$('accords').children].forEach((b, i) => b.classList.toggle('attendu', i === attendu));
  if (guide.montre !== rang) {
    guide.montre = rang;
    // L'accord précédent, celui en cours et les trois suivants : rien à faire défiler.
    const debut = Math.min(Math.max(0, rang - 1), Math.max(0, suite.length - 5));
    $('suite').replaceChildren(...suite.slice(debut, debut + 5).map(([place, n], k) => {
      const b = document.createElement('button'), fois = document.createElement('small'), i = debut + k;
      fois.textContent = `×${enMesures(n)}`;
      b.append(accords[place].nom, fois);
      b.setAttribute('aria-label', `${accords[place].nom}, ${enMesures(n)} mesure${n >= 2 ? 's' : ''}`);
      b.setAttribute('aria-current', i === rang);
      b.onclick = () => { guide.fini = false; jouerRang(i); };
      return b;
    }));
  }
  let part = 0, quand = 'Toucher pour commencer', nom = accords[suite[0][0]].nom;
  if (enJeu) {
    const n = suite[rang][1], ecoule = Math.max(0, moteur.position - guide.depuis), reste = Math.ceil(n - ecoule - .05);
    part = Math.min(1, Math.max(0, ecoule / n));
    nom = accords[suite[rangSuivant()][0]].nom;
    quand = reste > 0 ? `Dans ${reste} mesure${reste > 1 ? 's' : ''}` : 'Maintenant';
    if (rang === suite.length - 1) quand += ', on reprend au début';
  } else if (moteur.enSon && guide.fini) {
    quand = 'Fin du morceau';
  } else if (guide.fini && morceauSuivant()) {
    quand = 'Morceau suivant';
    nom = morceauSuivant().nom;
  }
  $('suivant').style.setProperty('--part', part.toFixed(3));
  $('suivant').classList.toggle('titre', quand === 'Morceau suivant');
  if ($('suivant-quand').textContent !== quand) $('suivant-quand').textContent = quand;
  if ($('suivant-nom').textContent !== nom) $('suivant-nom').textContent = nom;
}

let boucle = 0, message = '', annonce = '', nouvelleVersion = false;
function suivre() {
  cancelAnimationFrame(boucle);
  const temps = moteur.tempsCourant;
  [...$('voyants').children].forEach((v, i) => v.classList.toggle('allume', i === temps));
  [...$('accords').children].forEach((b, i) => {
    const actif = String(moteur.enJeu && accords[i] === moteur.accord);
    if (b.getAttribute('aria-pressed') !== actif) b.setAttribute('aria-pressed', actif);
  });
  if (guide) suivreMorceau();
  $('mettre-a-jour').hidden = !nouvelleVersion || moteur.enSon;
  $('finir').disabled = !moteur.enJeu;
  $('arreter').disabled = !moteur.enSon;
  const texte = message || annonce || (moteur.enJeu || guide ? '' : 'Touchez un accord pour commencer.');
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
accords = accordsDuTon(reglages.ton, reglages.mode);
afficher();
preparer();

preparerInstallation();
preparerHorsConnexion(
  texte => { annonce = texte; suivre(); setTimeout(() => { annonce = ''; suivre(); }, 8000); },
  installer => { nouvelleVersion = true; $('mettre-a-jour').onclick = installer; suivre(); },
);
