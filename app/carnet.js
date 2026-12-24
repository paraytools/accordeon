// Écrans du carnet : bibliothèque, modification d'un morceau, modification d'une liste.
import { accordsDuTon, nomTon, RYTHMES } from './musique.js';
import {
  enMesures, garderListe, garderMorceau, mesListes, mesMorceaux, morceauxDe, supprimerListe, supprimerMorceau, trouver,
} from './morceaux.js';
import { STANDARDS } from './standards.js';

const vue = document.getElementById('vue-carnet');
let actions; // { jouer(morceau, liste), fermer(), dernierJeu() }

function el(nom, props = {}, ...enfants) {
  const e = Object.assign(document.createElement(nom), props);
  e.append(...enfants);
  return e;
}
const bouton = (texte, onclick, props) => el('button', { type: 'button', textContent: texte, onclick, ...props });
const icone = (texte, nom, onclick, disabled = false) => {
  const b = bouton(texte, onclick, { disabled });
  b.setAttribute('aria-label', nom);
  return b;
};
const entete = (titre, retour) => el('header', { className: 'entete' }, el('div', {}, el('h1', { textContent: titre })), bouton('Retour', retour));
const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;

function montrer(...contenu) {
  vue.replaceChildren(...contenu);
  scrollTo(0, 0);
}

// Demande une seconde pression avant d'effacer.
function boutonEffacer(texte, effacer) {
  const b = bouton(texte, () => {
    if (b.dataset.sur) return effacer();
    b.dataset.sur = '1';
    b.textContent = 'Toucher encore pour effacer';
    setTimeout(() => { delete b.dataset.sur; b.textContent = texte; }, 4000);
  });
  return b;
}
function essayer(garder, erreur) {
  try { return garder(); } catch { erreur.textContent = 'Impossible d’enregistrer sur ce téléphone (navigation privée ou mémoire pleine).'; return null; }
}

export function ouvrirCarnet(a) {
  actions = a;
  bibliotheque();
}

function bibliotheque() {
  const detail = m => `${m.note ? `${m.note}, ` : ''}${RYTHMES[m.rythme].nom.toLowerCase()}, en ${nomTon(m.ton, m.mode)} ${m.mode}`;
  const ligne = (m, ...boutons) => el('li', {}, bouton('', () => actions.jouer(m)), ...boutons);
  const remplir = (li, nom, texte) => { li.firstChild.append(nom, el('small', { textContent: texte[0].toUpperCase() + texte.slice(1) })); return li; };
  const jeu = actions.dernierJeu();
  const contenu = [entete('Morceaux', actions.fermer)];
  if (jeu) contenu.push(bouton(`Garder ce que je viens de jouer (${jeu.suite.length} accords)`, () => modifierMorceau(jeu), { className: 'principal' }));

  contenu.push(el('h2', { textContent: 'Mes listes' }));
  if (mesListes().length) {
    contenu.push(el('ul', {}, ...mesListes().map(l => {
      const n = morceauxDe(l).length;
      const li = el('li', {}, bouton('', () => (n ? actions.jouer(morceauxDe(l)[0], l) : modifierListe(l))), bouton('Modifier', () => modifierListe(l)));
      return remplir(li, l.nom, n ? (n > 1 ? `${n} morceaux` : '1 morceau') : 'Liste vide');
    })));
  }
  contenu.push(bouton('Nouvelle liste', () => modifierListe({ nom: '', morceaux: [] })));

  contenu.push(el('h2', { textContent: 'Mes morceaux' }));
  if (mesMorceaux().length) {
    contenu.push(el('ul', {}, ...mesMorceaux().map(m => remplir(ligne(m, bouton('Modifier', () => modifierMorceau(m))), m.nom, detail(m)))));
  }
  contenu.push(bouton('Nouveau morceau', () => modifierMorceau({ nom: '', rythme: 'valse', ton: 0, mode: 'majeur', tempo: RYTHMES.valse.tempo, suite: [] })));

  if (STANDARDS.length) {
    contenu.push(el('h2', { textContent: 'Standards' }));
    contenu.push(el('ul', {}, ...STANDARDS.map(m => remplir(
      ligne(m, bouton('Copier', () => modifierMorceau({ ...m, id: undefined, note: undefined, nom: `${m.nom} (copie)` }))), m.nom, detail(m),
    ))));
  }
  montrer(...contenu);
}

// Première étape : tout tient sur un écran, les neuf accords restent sous le doigt.
function modifierMorceau(origine) {
  const m = { ...origine, suite: origine.suite.map(x => [...x]) };
  let choisi = m.suite.length - 1;
  const choix = (nom, ...options) => {
    const s = el('select', {}, ...options);
    return [s, el('label', {}, nom, s)];
  };
  const [ton, lTon] = choix('Ton');
  const [mode, lMode] = choix('Mode', new Option('Majeur', 'majeur'), new Option('Mineur', 'mineur'));
  const [rythme, lRythme] = choix('Rythme', ...Object.entries(RYTHMES).map(([c, r]) => new Option(r.nom, c)));
  const suite = el('div', { className: 'suite' }), outils = el('div', { className: 'outils' }), palette = el('div', { className: 'accords' });
  const continuer = bouton('Continuer', () => nommerMorceau(m), { className: 'principal' });

  const dessiner = () => {
    const accords = accordsDuTon(m.ton, m.mode), x = m.suite[choisi];
    ton.replaceChildren(...Array.from({ length: 12 }, (_, i) => new Option(nomTon(i, m.mode), i)));
    ton.value = m.ton;
    mode.value = m.mode;
    rythme.value = m.rythme;
    suite.replaceChildren(...m.suite.map(([place, n], i) => {
      const b = bouton(accords[place].nom, () => { choisi = i; dessiner(); });
      b.append(el('small', { textContent: `×${enMesures(n)}` }));
      b.setAttribute('aria-current', i === choisi);
      b.setAttribute('aria-label', `${accords[place].nom}, ${enMesures(n)} mesure${n >= 2 ? 's' : ''}`);
      return b;
    }));
    if (!m.suite.length) suite.append(el('p', { textContent: 'Touchez les accords dans l’ordre de la chanson, une fois par mesure : deux fois le même accord, c’est deux mesures.' }));
    const deplacer = pas => {
      [m.suite[choisi], m.suite[choisi + pas]] = [m.suite[choisi + pas], m.suite[choisi]];
      choisi += pas;
      dessiner();
    };
    outils.replaceChildren(
      icone('−', 'Une mesure de moins', () => { x[1]--; dessiner(); }, !x || x[1] <= 1),
      icone('+', 'Une mesure de plus', () => { x[1]++; dessiner(); }, !x),
      icone('◀', 'Placer cet accord plus tôt', () => deplacer(-1), choisi <= 0),
      icone('▶', 'Placer cet accord plus tard', () => deplacer(1), choisi >= m.suite.length - 1),
      icone('✕', 'Enlever cet accord', () => {
        m.suite.splice(choisi, 1);
        choisi = Math.min(Math.max(0, choisi - 1), m.suite.length - 1);
        dessiner();
      }, !x),
    );
    palette.replaceChildren(...accords.map((a, place) => bouton(a.nom, () => {
      // Un toucher par mesure : le même accord deux fois de suite dure deux mesures.
      if (m.suite[choisi]?.[0] === place) m.suite[choisi][1]++;
      else m.suite.splice(++choisi, 0, [place, 1]);
      dessiner();
    })));
    continuer.disabled = !m.suite.length;
    suite.children[choisi]?.scrollIntoView({ block: 'nearest' });
  };
  ton.onchange = () => { m.ton = +ton.value; dessiner(); };
  mode.onchange = () => { m.mode = mode.value; dessiner(); };
  rythme.onchange = () => { m.rythme = rythme.value; m.tempo = RYTHMES[m.rythme].tempo; };
  montrer(el('div', { className: 'composer' },
    entete(m.id ? 'Modifier les accords' : 'Suite des accords', bibliotheque),
    el('div', { className: 'choix' }, lTon, lMode, lRythme), suite, outils, palette, continuer));
  dessiner();
}

// Seconde étape : le titre et la vitesse.
function nommerMorceau(m) {
  const r = RYTHMES[m.rythme];
  const nom = el('input', { value: m.nom, maxLength: 60, placeholder: 'Titre de la chanson', autocomplete: 'off' });
  const tempo = el('input', { type: 'number', inputMode: 'numeric', min: r.min, max: r.max, value: m.tempo });
  const erreur = el('p', { className: 'erreur' });
  erreur.setAttribute('role', 'alert');
  const lire = () => {
    m.nom = nom.value.trim();
    m.tempo = Math.min(r.max, Math.max(r.min, Math.round(+tempo.value) || r.tempo));
  };
  const garder = () => {
    lire();
    if (!m.nom) { erreur.textContent = 'Donnez un titre au morceau.'; nom.focus(); return null; }
    return essayer(() => garderMorceau(m), erreur);
  };
  const contenu = [
    entete('Titre et vitesse', () => { lire(); modifierMorceau(m); }),
    el('label', { className: 'champ' }, 'Titre', nom),
    el('label', { className: 'champ' }, `Vitesse (de ${r.min} à ${r.max})`, tempo), erreur,
    bouton('Enregistrer', () => { if (garder()) bibliotheque(); }, { className: 'principal' }),
    bouton('Enregistrer et jouer', () => { const g = garder(); if (g) actions.jouer(g); }),
  ];
  if (m.id) contenu.push(boutonEffacer('Effacer ce morceau', () => { supprimerMorceau(m.id); bibliotheque(); }));
  montrer(...contenu);
}

function modifierListe(origine) {
  const l = { ...origine, morceaux: [...origine.morceaux] };
  const nom = el('input', { value: l.nom, maxLength: 60, placeholder: 'Par exemple : jeudi après-midi', autocomplete: 'off' });
  const ordre = el('ul'), ajout = el('select'), erreur = el('p', { className: 'erreur' });
  erreur.setAttribute('role', 'alert');
  const dessiner = () => {
    l.morceaux = l.morceaux.filter(trouver);
    const echanger = (i, j) => { [l.morceaux[i], l.morceaux[j]] = [l.morceaux[j], l.morceaux[i]]; dessiner(); };
    ordre.replaceChildren(...l.morceaux.map((id, i) => {
      const titre = trouver(id).nom;
      return el('li', {}, el('span', { textContent: `${i + 1}. ${titre}` }),
        icone('▲', `Monter ${titre}`, () => echanger(i, i - 1), i === 0),
        icone('▼', `Descendre ${titre}`, () => echanger(i, i + 1), i === l.morceaux.length - 1),
        icone('✕', `Enlever ${titre}`, () => { l.morceaux.splice(i, 1); dessiner(); }));
    }));
    ajout.replaceChildren(new Option('Choisir un morceau…', ''),
      ...[...mesMorceaux(), ...STANDARDS].map(m => new Option(m.nom, m.id)));
  };
  ajout.onchange = () => { if (ajout.value) { l.morceaux.push(ajout.value); dessiner(); } };
  const garder = () => {
    l.nom = nom.value.trim();
    if (!l.nom) { erreur.textContent = 'Donnez un nom à la liste.'; nom.focus(); return null; }
    return essayer(() => garderListe(l), erreur);
  };
  const contenu = [
    entete(l.id ? 'Modifier la liste' : 'Nouvelle liste', bibliotheque),
    el('label', { className: 'champ' }, 'Nom', nom),
    el('h2', { textContent: 'Ordre des morceaux' }), ordre,
    el('label', { className: 'champ' }, 'Ajouter un morceau', ajout), erreur,
    bouton('Enregistrer', () => { if (garder()) bibliotheque(); }, { className: 'principal' }),
  ];
  if (l.id) contenu.push(boutonEffacer('Effacer cette liste', () => { supprimerListe(l.id); bibliotheque(); }));
  dessiner();
  montrer(...contenu);
}
