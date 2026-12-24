# Accordéon

App web pour accompagner le chant à l'accordéon depuis un téléphone. On touche un accord, l'accordéon joue le rythme
en boucle, et on change d'accord au doigt. Elle s'installe sur l'écran d'accueil et marche sans connexion.

**État : première version jouable.** Elle n'a pas encore été essayée sur un vrai téléphone.

| Fichier | Rôle |
|---|---|
| `app/index.html`, `app.js`, `style.css` | l'écran |
| `app/musique.js` | accords, rythmes (valse, java, marche, tango, slow), arpège et mélodie automatiques |
| `app/moteur.js` | enchaînement des notes, soufflet, salle, niveau de sortie |
| `app/morceaux.js`, `app/carnet.js` | morceaux et listes : données, écrans |
| `app/interface.js` | outils d'écran : boutons, retour du téléphone, messages, fenêtres |
| `app/standards.js` | chansons proposées d'office |
| `app/installation.js` | installation sur l'écran d'accueil et mise à jour |
| `app/synthese.js` | calcul du son Musette |
| `app/sons.js`, `app/sons/`, `app/enregistrement.js` | les six accordéons enregistrés et leur mise au format du moteur |
| `app/calcul.js` | fil séparé qui prépare les notes |
| `app/credits.html` | origine et licences des sons (à garder : les licences l'exigent) |
| `app/sw.js`, `app/manifest.webmanifest`, `app/icones/` | installation et usage sans connexion |
| `outils/sceller.js` | mise à jour de la copie hors connexion |
| `tests/` | tests automatiques |

## Lancer

`npm run serve`, puis http://localhost:8010/app/. Tests : `npm test`.

La copie hors connexion est désactivée sur `localhost`. Pour l'essayer : http://localhost:8010/app/?pwa

## Publier

Avant chaque envoi : `npm run sceller` (un test vérifie que c'est fait).

`.github/workflows/pages.yml` publie le dossier `app/` à chaque envoi sur `main`. À faire une fois : dans le dépôt GitHub,
Settings → Pages → Source : « GitHub Actions ».

Les téléphones où l'app est installée proposent ensuite « Nouvelle version : mettre à jour », jamais pendant qu'on joue.

## Morceaux et listes

- Un morceau est une progression d'accords affichée au-dessus du clavier. L'app n'indique jamais quand changer : c'est la
  personne qui chante qui décide.
- Les accords sont notés par leur place dans la grille (0 à 8), pas par leur nom : changer de ton transpose tout.
- Tout est gardé sur le téléphone, sans compte ni envoi. Effacer les données du navigateur efface les morceaux.

## Les sons

- Les noms (« Vibrant doux », « Tango brillant »…) décrivent la brillance et le tremblement mesurés, pas un modèle d'accordéon.
  Le type réel n'est connu que pour le Hohner.
- L'app prépare les 37 notes du son choisi au chargement, puis ne fait que les relire : c'est ce qui la rend légère sur téléphone.
