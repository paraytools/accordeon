// Outils d'écran partagés : éléments, appuis, retour, messages et questions.
export function el(nom, props = {}, ...enfants) {
  const e = Object.assign(document.createElement(nom), props);
  e.append(...enfants);
  return e;
}
export const bouton = (texte, onclick, props) => el('button', { type: 'button', textContent: texte, onclick, ...props });

// Réagit dès que le doigt se pose, et reste utilisable au clavier.
export function auToucher(b, action) {
  b.addEventListener('pointerdown', e => { if (e.button === 0) action(); });
  b.addEventListener('click', e => { if (e.detail === 0) action(); });
}

// Doigt gardé sur − ou + : la valeur continue de défiler.
export function repeter(b, action) {
  let minuterie;
  const arreter = () => clearTimeout(minuterie);
  auToucher(b, action);
  b.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    const suite = () => { if (b.disabled) return; action(); minuterie = setTimeout(suite, 160); };
    arreter();
    minuterie = setTimeout(suite, 500);
  });
  for (const fin of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(fin, arreter);
  b.addEventListener('contextmenu', e => e.preventDefault());
}

// Le retour du téléphone remonte d'un écran au lieu de quitter l'app.
// Chaque écran donne ici ce que fait son retour ; le jeu libre n'en a pas.
let retour = null, garde = false, ignorer = false;
export function surRetour(action) {
  retour = action;
  if (action && !garde) { history.pushState(null, ''); garde = true; }
  if (!action && garde) { garde = false; ignorer = true; history.back(); }
}
addEventListener('popstate', () => {
  if (ignorer) { ignorer = false; return; }
  garde = false;
  const ouverte = document.querySelector('dialog[open]');
  if (!ouverte) return retour?.();
  ouverte.close();
  if (retour) surRetour(retour);
});

// Message bref en bas de l'écran, avec une action possible (« Annuler »).
let minuterieMessage;
export function taire() {
  clearTimeout(minuterieMessage);
  document.getElementById('message').replaceChildren();
}
export function informer(texte, nomAction, action) {
  const boite = document.getElementById('message');
  taire();
  boite.append(el('span', { textContent: texte }));
  if (action) boite.append(bouton(nomAction, () => { taire(); action(); }));
  minuterieMessage = setTimeout(taire, action ? 10000 : 4000);
}

// Une fenêtre se ferme aussi en touchant à côté.
export function fermableAutour(dialogue) {
  dialogue.addEventListener('click', e => { if (e.target === dialogue) dialogue.close(); });
}
export function fenetre(titre, contenu, ...boutons) {
  const d = el('dialog', {}, el('div', { className: 'feuille' }, el('h2', { textContent: titre }), ...contenu, ...boutons));
  d.setAttribute('aria-label', titre);
  fermableAutour(d);
  d.addEventListener('close', () => d.remove());
  document.body.append(d);
  d.showModal();
  return d;
}
export function confirmerAbandon(quitter) {
  const d = fenetre('Quitter sans enregistrer\u00a0?', [el('p', { textContent: 'Vos modifications seront perdues.' })],
    bouton('Continuer à modifier', () => d.close(), { className: 'principal' }),
    bouton('Quitter sans enregistrer', () => { d.close(); quitter(); }));
}
