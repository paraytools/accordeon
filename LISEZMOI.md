# Accordéon

App web dédiée à l'accordéon musette, demandée par des personnes qui travaillent en EHPAD.
Elle est indépendante de l'app Pads de louange.

**État : l'app n'est pas commencée.** Le dépôt contient le brief sonore et une page d'écoute.

| Dossier / fichier | Rôle |
|---|---|
| `docs/brief-son.md` | brief sonore d'origine, écrit pour Pads de louange |
| `prototype/index.html` | page d'écoute : le son en cours d'essai, à comparer avec la référence |
| `prototype/ref/Valse_musette.mp3` | son de référence |

## Lancer la page d'écoute

```
npm run serve
```

Puis ouvrir http://localhost:8010/prototype/.

## Ce qu'on sait du son

- Des accords tenus, même en registre musette, ont été jugés trop proches d'un orgue à l'écoute.
- Le MP3 de référence joue une mélodie aiguë en musette (de Si4 à La5 dans les passages mesurés) sur une main gauche de valse :
  basse au premier temps, accords courts aux deux suivants, une mesure toutes les 0,93 s environ.
- La page d'écoute joue une note musette tenue entre La4 et La5 sur cette main gauche. Ce son n'est pas encore validé.
- Le moteur demandait 2,4 à 3,4 fois plus de calcul que la nappe Chaud de Pads de louange
  (mesuré sur ordinateur, accords tenus). À alléger avant un usage sur téléphone ou tablette.
