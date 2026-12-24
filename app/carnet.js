// Écrans des morceaux : bibliothèque, composition, listes.
import { accordsDuTon, nomParle, nomTon, RYTHMES } from './musique.js';
import {
  garderListe, garderMorceau, instantane, mesListes, mesMorceaux, morceauxDe, reglagesDe, restaurer, supprimerListe, supprimerMorceau, trouver,
} from './morceaux.js';
import { bouton, confirmerAbandon, el, fenetre, informer, surRetour, taire } from './interface.js';
import { STANDARDS } from './standards.js';

const vue = document.getElementById('vue-carnet');
let actions; // { jouer(morceau, liste), ecouter(accord), fermer(), dernierJeu(), oublierJeu() }
let hauteur = 0; // endroit de la bibliothèque où revenir

const etiquette = (b, nom) => { b.setAttribute('aria-label', nom); return b; };
const parNom = (a, b) => a.nom.localeCompare(b.nom, 'fr');
const compte = n => (n > 1 ? `${n} morceaux` : n ? '1 morceau' : 'Liste vide');

function montrer(titre, nomRetour, retour, ...contenu) {
  taire(); // un « Annuler » ne survit pas à son écran
  const h1 = el('h1', { textContent: titre, tabIndex: -1 });
  vue.replaceChildren(bouton(`‹ ${nomRetour}`, retour, { className: 'retour' }), h1, ...contenu);
  scrollTo(0, 0);
  h1.focus({ preventScroll: true });
  surRetour(retour);
}
function tenter(garder, erreur) {
  try { return garder(); } catch { erreur.textContent = 'Impossible d’enregistrer sur ce téléphone\u00a0: navigation privée ou mémoire pleine.'; return null; }
}
function effacer(nom, supprimer) {
  const avant = instantane();
  supprimer();
  bibliotheque();
  informer(`«\u00a0${nom}\u00a0» est effacé.`, 'Annuler', () => { restaurer(avant); bibliotheque(); });
}

export function ouvrirCarnet(a) {
  actions = a;
  bibliotheque();
}

function bibliotheque() {
  const quitter = suite => (...x) => { hauteur = scrollY; suite(...x); };
  const ligne = (nom, ouvrir, modifier) => el('li', {},
    bouton('', quitter(ouvrir)),
    etiquette(bouton('Modifier', quitter(modifier)), `Modifier ${nom}`));
  const remplir = (li, nom, detail) => { li.firstChild.append(nom, el('small', { textContent: detail })); return li; };
  const morceau = (m, modifier) => {
    const { ton } = reglagesDe(m);
    const detail = `${RYTHMES[m.rythme].nom}, ${nomTon(ton, m.mode)} ${m.mode}${m.note ? ` (${m.note})` : ''}`;
    return remplir(ligne(m.nom, () => actions.jouer(m), modifier), m.nom, detail);
  };
  const section = (titre, lignes, vide, creer, texteCreer) => [
    el('div', { className: 'intertitre' }, el('h2', { textContent: titre }), ...(creer ? [bouton(texteCreer, quitter(creer))] : [])),
    lignes.length ? el('ul', {}, ...lignes) : el('p', { textContent: vide }),
  ];

  const jeu = actions.dernierJeu(), contenu = [];
  if (jeu) {
    const noms = jeu.suite.map(place => accordsDuTon(jeu.ton, jeu.mode)[place].nom);
    contenu.push(bouton('', quitter(() => composer({ ...jeu, duJeu: true })), { className: 'principal' }));
    contenu[0].append('Garder ce que je viens de jouer', el('small', { textContent: noms.slice(0, 6).join('  ') + (noms.length > 6 ? ' …' : '') }));
  }
  contenu.push(
    ...section('Mes listes', [...mesListes()].sort(parNom).map(l => remplir(
      ligne(l.nom, () => (morceauxDe(l).length ? actions.jouer(morceauxDe(l)[0], l) : modifierListe(l)), () => modifierListe(l)),
      l.nom, compte(morceauxDe(l).length),
    )), 'Une liste enchaîne plusieurs morceaux, pour une séance par exemple.', () => modifierListe({ nom: '', morceaux: [] }), 'Nouvelle liste'),
    ...section('Mes morceaux', [...mesMorceaux()].sort(parNom).map(m => morceau(m, () => composer({ ...m, ...reglagesDe(m) }))),
      'Gardez ici les accords de vos chansons, dans l’ordre.',
      () => composer({ nom: '', rythme: 'valse', ton: 0, mode: 'majeur', tempo: RYTHMES.valse.tempo, suite: [] }), 'Nouveau morceau'),
    ...section('Chansons proposées', [...STANDARDS].sort(parNom).map(m => morceau(m, () => composer({
      ...m, ...reglagesDe(m), id: undefined, note: undefined, nom: `${m.nom} (ma version)`,
    }))), ''),
  );
  montrer('Morceaux', 'Jeu libre', () => { hauteur = 0; actions.fermer(); }, ...contenu);
  scrollTo(0, hauteur);
}

// Première étape : tout tient sur un écran, les neuf accords restent sous le doigt et se font entendre.
// `depart` : état d'origine, pour savoir s'il y a quelque chose à perdre.
function composer(origine, depart = empreinte(origine)) {
  const m = { ...origine, suite: [...origine.suite] };
  let choisi = m.suite.length - 1, accords;
  const choix = (nom, ...options) => {
    const s = el('select', {}, ...options);
    return [s, el('label', {}, nom, s)];
  };
  const [ton, lTon] = choix('Ton');
  const [mode, lMode] = choix('Mode', new Option('Majeur', 'majeur'), new Option('Mineur', 'mineur'));
  const [rythme, lRythme] = choix('Rythme', ...Object.entries(RYTHMES).map(([c, r]) => new Option(r.nom, c)));
  const suite = el('div', { className: 'suite' });
  const palette = el('div', { className: 'accords' });
  const deplacer = pas => {
    [m.suite[choisi], m.suite[choisi + pas]] = [m.suite[choisi + pas], m.suite[choisi]];
    choisi += pas;
    dessiner();
  };
  const plusTot = etiquette(bouton('‹ Plus tôt', () => deplacer(-1)), 'Placer cet accord plus tôt');
  const plusTard = etiquette(bouton('Plus tard ›', () => deplacer(1)), 'Placer cet accord plus tard');
  const enlever = etiquette(bouton('Enlever', () => {
    m.suite.splice(choisi, 1);
    choisi = Math.min(Math.max(0, choisi - 1), m.suite.length - 1);
    dessiner();
  }), 'Enlever cet accord');
  const continuer = bouton('Continuer', () => nommer(m, depart), { className: 'principal' });

  function dessiner() {
    accords = accordsDuTon(m.ton, m.mode);
    ton.replaceChildren(...Array.from({ length: 12 }, (_, i) => new Option(nomTon(i, m.mode), i)));
    ton.value = m.ton;
    mode.value = m.mode;
    rythme.value = m.rythme;
    suite.replaceChildren(...m.suite.map((place, i) => {
      const b = etiquette(bouton(accords[place].nom, () => { choisi = i; actions.ecouter(accords[place]); dessiner(); }), `${i + 1} : ${nomParle(accords[place])}`);
      b.setAttribute('aria-current', i === choisi);
      return b;
    }));
    if (!m.suite.length) suite.append(el('p', { textContent: 'Touchez les accords du bas, dans l’ordre de la chanson. Ils s’ajoutent ici.' }));
    plusTot.disabled = choisi <= 0;
    plusTard.disabled = choisi >= m.suite.length - 1;
    enlever.disabled = continuer.disabled = !m.suite.length;
    palette.replaceChildren(...accords.map((a, place) => etiquette(bouton(a.nom, () => {
      m.suite.splice(++choisi, 0, place);
      actions.ecouter(a);
      dessiner();
    }), `Ajouter ${nomParle(a)}`)));
    suite.children[choisi]?.scrollIntoView({ block: 'nearest' });
  }
  ton.onchange = () => { m.ton = +ton.value; dessiner(); };
  mode.onchange = () => { m.mode = mode.value; dessiner(); };
  rythme.onchange = () => { m.rythme = rythme.value; m.tempo = RYTHMES[m.rythme].tempo; };

  vue.classList.add('composer');
  montrer(m.id ? 'Modifier les accords' : 'Les accords', 'Morceaux', () => {
    if (empreinte(m) === depart) return fermer();
    surRetour(vueRetour);
    confirmerAbandon(fermer);
  }, el('div', { className: 'choix' }, lTon, lMode, lRythme), suite, el('div', { className: 'outils' }, plusTot, plusTard, enlever), palette, continuer);
  const vueRetour = vue.querySelector('.retour').onclick;
  function fermer() { vue.classList.remove('composer'); bibliotheque(); }
  dessiner();
}
const empreinte = ({ suite, ton, mode, rythme, nom }) => JSON.stringify([suite, ton, mode, rythme, nom]);

// Seconde étape : le titre. La vitesse se règle en jouant, l'app la retient.
function nommer(m, depart) {
  vue.classList.remove('composer');
  const nom = el('input', { value: m.nom, maxLength: 60, autocomplete: 'off', enterKeyHint: 'done' });
  const erreur = el('p', { className: 'erreur' });
  erreur.setAttribute('role', 'alert');
  const garder = () => {
    m.nom = nom.value.trim();
    if (!m.nom) { erreur.textContent = 'Donnez un titre à ce morceau.'; nom.focus(); return null; }
    const { duJeu, ...propre } = m;
    const garde = tenter(() => garderMorceau(propre), erreur);
    if (garde && duJeu) actions.oublierJeu();
    return garde;
  };
  const enregistrer = () => { if (garder()) { bibliotheque(); informer(`«\u00a0${m.nom}\u00a0» est enregistré.`); } };
  nom.oninput = () => { erreur.textContent = ''; };
  nom.onkeydown = e => { if (e.key === 'Enter') enregistrer(); };
  const contenu = [
    el('label', { className: 'champ' }, 'Titre de la chanson', nom), erreur,
    bouton('Enregistrer et jouer', () => { const g = garder(); if (g) actions.jouer(g); }, { className: 'principal' }),
    bouton('Enregistrer', enregistrer),
  ];
  if (m.id) contenu.push(bouton('Effacer ce morceau', () => effacer(m.nom, () => supprimerMorceau(m.id)), { className: 'effacer' }));
  montrer('Le titre', 'Les accords', () => { m.nom = nom.value.trim(); composer(m, depart); }, ...contenu);
  if (!m.nom) nom.focus();
}

function modifierListe(origine) {
  const l = { ...origine, morceaux: origine.morceaux.filter(trouver) };
  const depart = JSON.stringify([l.nom, l.morceaux]);
  const nom = el('input', { value: l.nom, maxLength: 60, placeholder: 'Jeudi après-midi', autocomplete: 'off', enterKeyHint: 'done' });
  const ordre = el('ol', { className: 'ordre' }), erreur = el('p', { className: 'erreur' });
  erreur.setAttribute('role', 'alert');
  const dessiner = () => {
    const echanger = (i, j) => { [l.morceaux[i], l.morceaux[j]] = [l.morceaux[j], l.morceaux[i]]; dessiner(); };
    ordre.replaceChildren(...l.morceaux.map((id, i) => {
      const titre = trouver(id).nom;
      return el('li', {}, el('span', { textContent: `${i + 1}. ${titre}` }),
        etiquette(bouton('▲', () => echanger(i, i - 1), { disabled: i === 0 }), `Monter ${titre}`),
        etiquette(bouton('▼', () => echanger(i, i + 1), { disabled: i === l.morceaux.length - 1 }), `Descendre ${titre}`),
        etiquette(bouton('✕', () => { l.morceaux.splice(i, 1); dessiner(); }), `Enlever ${titre} de la liste`));
    }));
    if (!l.morceaux.length) ordre.append(el('p', { textContent: 'Aucun morceau pour l’instant.' }));
  };
  // Cases à cocher : on choisit plusieurs morceaux d'un coup, dans l'ordre où on les touche.
  const choisir = () => {
    const d = fenetre('Choisir les morceaux', [el('div', { className: 'cases' },
      ...[...[...mesMorceaux()].sort(parNom), ...[...STANDARDS].sort(parNom)].map(m => {
        const e = el('input', { type: 'checkbox', checked: l.morceaux.includes(m.id) });
        e.onchange = () => {
          l.morceaux = l.morceaux.filter(id => id !== m.id);
          if (e.checked) l.morceaux.push(m.id);
          dessiner();
        };
        return el('label', {}, e, el('span', { textContent: m.nom }));
      }))], bouton('Terminé', () => d.close(), { className: 'principal' }));
  };
  const enregistrer = () => {
    l.nom = nom.value.trim();
    if (!l.nom) { erreur.textContent = 'Donnez un nom à cette liste.'; nom.focus(); return; }
    if (tenter(() => garderListe(l), erreur)) { bibliotheque(); informer(`«\u00a0${l.nom}\u00a0» est enregistrée.`); }
  };
  nom.oninput = () => { erreur.textContent = ''; };
  nom.onkeydown = e => { if (e.key === 'Enter') nom.blur(); };
  const contenu = [
    el('label', { className: 'champ' }, 'Nom de la liste', nom),
    el('div', { className: 'intertitre' }, el('h2', { textContent: 'Ordre des morceaux' })), ordre,
    bouton('Choisir les morceaux', choisir), erreur,
    bouton('Enregistrer', enregistrer, { className: 'principal' }),
  ];
  if (l.id) contenu.push(bouton('Effacer cette liste', () => effacer(origine.nom, () => supprimerListe(l.id)), { className: 'effacer' }));
  const partir = () => {
    if (JSON.stringify([nom.value.trim(), l.morceaux]) === depart) return bibliotheque();
    surRetour(partir);
    confirmerAbandon(bibliotheque);
  };
  dessiner();
  montrer(l.id ? 'Modifier la liste' : 'Nouvelle liste', 'Morceaux', partir, ...contenu);
}
