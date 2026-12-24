import { accordsDuTon, nomTon, MAINS_DROITES, RYTHMES } from './musique.js';
import { SONS } from './sons.js';
import { Moteur } from './moteur.js';

const $ = id => document.getElementById(id);
const CLE = 'accordeon';

const reglages = { rythme: 'valse', ton: 0, mode: 'majeur', son: 'musette', droite: 'tenue', tempos: {} };
try { Object.assign(reglages, JSON.parse(localStorage.getItem(CLE))); } catch { /* réglages d'origine */ }
if (!RYTHMES[reglages.rythme]) reglages.rythme = 'valse';
if (!SONS[reglages.son]) reglages.son = 'musette';
if (!MAINS_DROITES[reglages.droite]) reglages.droite = 'tenue';
const garder = () => { try { localStorage.setItem(CLE, JSON.stringify(reglages)); } catch { /* navigation privée */ } };

// Sur iPhone, permet au son de sortir même quand le bouton silencieux est actif.
if (navigator.audioSession) navigator.audioSession.type = 'playback';

const ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
const moteur = new Moteur(ctx);
const reveiller = () => { if (ctx.state !== 'running') ctx.resume(); };
// Selon le navigateur, seul l'appui ou seul le relâchement autorise le son.
['pointerdown', 'pointerup', 'click', 'keydown'].forEach(e => document.addEventListener(e, reveiller, true));

let accords = [];
const tempo = () => reglages.tempos[reglages.rythme] ?? RYTHMES[reglages.rythme].tempo;

// Réagit dès que le doigt se pose, et reste utilisable au clavier.
function auToucher(bouton, action) {
  bouton.addEventListener('pointerdown', e => { if (e.button === 0) action(); });
  bouton.addEventListener('click', e => { if (e.detail === 0) action(); });
}

for (const [cle, r] of Object.entries(RYTHMES)) {
  const b = document.createElement('button');
  b.textContent = r.nom;
  b.dataset.cle = cle;
  b.onclick = () => { reglages.rythme = cle; moteur.changerRythme(cle, tempo()); afficher(); garder(); };
  $('rythmes').append(b);
}
for (let i = 0; i < 9; i++) {
  const b = document.createElement('button');
  auToucher(b, () => { moteur.jouer(accords[i]); garderEcranAllume(); suivre(); });
  $('accords').append(b);
}

function changerTon(ton, mode) {
  const place = accords.indexOf(moteur.accord);
  reglages.ton = (ton + 12) % 12;
  reglages.mode = mode;
  accords = accordsDuTon(reglages.ton, mode);
  // En cours de jeu, le même degré continue dans le nouveau ton.
  if (moteur.enJeu) moteur.jouer(accords[place]);
  afficher();
  garder();
}
function changerTempo(pas) {
  const { min, max } = RYTHMES[reglages.rythme];
  moteur.tempo = reglages.tempos[reglages.rythme] = Math.min(max, Math.max(min, tempo() + pas));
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
$('finir').onclick = () => { moteur.finir(accords[1]); suivre(); };
auToucher($('arreter'), () => { moteur.arreter(); suivre(); });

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

let boucle = 0, message = '', annonce = '';
function suivre() {
  cancelAnimationFrame(boucle);
  const temps = moteur.tempsCourant;
  [...$('voyants').children].forEach((v, i) => v.classList.toggle('allume', i === temps));
  [...$('accords').children].forEach((b, i) => {
    const actif = String(moteur.enJeu && accords[i] === moteur.accord);
    if (b.getAttribute('aria-pressed') !== actif) b.setAttribute('aria-pressed', actif);
  });
  $('finir').disabled = !moteur.enJeu;
  $('arreter').disabled = !moteur.enSon;
  const texte = message || annonce || (moteur.enJeu ? '' : 'Touchez un accord pour commencer.');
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
document.addEventListener('visibilitychange', () => { if (document.hidden) { moteur.arreter(); suivre(); } });

moteur.changerRythme(reglages.rythme, tempo());
moteur.changerDroite(reglages.droite);
accords = accordsDuTon(reglages.ton, reglages.mode);
afficher();
preparer();

// Hors connexion. Désactivé sur le PC de développement, où il cacherait les modifications en cours ;
// ajouter ?pwa à l'adresse pour l'essayer.
const local = ['localhost', '127.0.0.1'].includes(location.hostname);
if (navigator.serviceWorker && (!local || new URLSearchParams(location.search).has('pwa'))) {
  navigator.serviceWorker.onmessage = ({ data }) => {
    if (!data.horsLigne || !data.nouveaux) return;
    annonce = 'L’app marche maintenant sans connexion.';
    suivre();
    setTimeout(() => { annonce = ''; suivre(); }, 8000);
  };
  navigator.serviceWorker.register('sw.js')
    .then(() => navigator.serviceWorker.ready)
    .then(r => r.active.postMessage('garder-les-sons'))
    .catch(() => { /* l'app reste utilisable en ligne */ });
}
