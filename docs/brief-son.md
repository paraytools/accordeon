# Brief son : accordéon musette pour Pads Louange

Dec 7, 2026 · @Jerome CHAMBARD

## Objectif

Le son à reproduire est un accordéon en registre musette (trois anches légèrement désaccordées par note), joué comme un pad : des accords tenus, polyphoniques, sans limite de durée. Les valeurs ci-dessous sont celles du MP3 « Valse musette », adaptées au jeu en nappes.

Adaptations par rapport au MP3 :

- Pas de mélodie, pas de décalages rythmiques imités du jeu humain. Le vivant vient du battement des anches, du soufflet et de micro-variations.
- Les variations de soufflet liées aux phrases deviennent une respiration lente et continue.
- Les clics de touches et les changements de sens du soufflet sont désactivés par défaut et restent en option.
- Les paramètres valent aussi bien pour une synthèse en temps réel que pour des échantillons pré-rendus par note et mis en boucle.

## Architecture d'une voix

Chaque note tenue = 3 oscillateurs à table d'onde (une par anche), mélangés puis mis en forme par l'enveloppe et la pression du soufflet. Chaîne du signal pour une note :

1. Trois oscillateurs à table d'onde, même note, désaccordés selon la section Accordage. Lecture par accumulateur de phase avec interpolation linéaire.
2. Gain par anche : 0,36 (juste), 0,33 (haute), 0,31 (basse).
3. Fondu entre deux tables, douce et brillante, piloté par la pression (section Timbre).
4. Enveloppe d'amplitude (section Enveloppes).
5. Gain de pression : P^1,3, P étant la pression du soufflet.
6. Micro-variation d'amplitude : bruit filtré passe-bas 60 Hz, environ 0,8 % RMS.
7. Envoi vers le bus main droite, puis spatialisation et réverb.

Une phase de départ aléatoire par oscillateur évite que les trois anches démarrent en phase.

## Accordage musette

Le désaccord est fixé en fréquence de battement, pas en cents fixes : le battement accélère doucement vers l'aigu (environ 5 Hz sur La4), comme sur un vrai accordéon musette. Pour une note de fréquence f (Hz) :

```latex
\begin{aligned}
b(f) &= 2{,}6 + 0{,}0055\,f \quad \text{(Hz)} \\
c(f) &= 1200 \, \log_2\!\left(\frac{f + b(f)}{f}\right) \quad \text{(cents)}
\end{aligned}
```

Les trois anches sont accordées à 0, +c et −0,92 × c. La légère asymétrie rend le battement moins mécanique.

| Note | Fréquence (Hz) | Battement b (Hz) | Anche haute (cents) | Anche basse (cents) |
| --- | --- | --- | --- | --- |
| Do3 | 130,8 | 3,3 | +43,4 | −39,9 |
| La3 | 220 | 3,8 | +29,7 | −27,3 |
| Do4 | 261,6 | 4,0 | +26,5 | −24,4 |
| La4 | 440 | 5,0 | +19,6 | −18,1 |
| La5 | 880 | 7,4 | +14,6 | −13,4 |
| Do6 | 1046,5 | 8,4 | +13,8 | −12,7 |

Variations par anche :

- Écart fixe de ±0,8 cent (tirage gaussien), fixé une fois par note pour imiter un instrument réel, et non retiré à chaque déclenchement.
- Micro-instabilité de hauteur : bruit filtré passe-bas 30 Hz, environ 0,3 cent RMS.
- Effet de la pression : −3 cents × (P − 0,8).

Sous Do3, le désaccord en cents devient large. Pour des nappes graves, limiter c à 30 cents ou passer la main gauche sur la couche basse sans musette.

## Timbre

Le timbre d'anche vient d'un spectre riche en harmoniques, avec deux bosses de résonance vers 1,9 kHz et 3,4 kHz. Ce sont elles qui donnent le côté nasal et « musette ». Amplitude de l'harmonique n, à la fréquence fₙ = n × f :

```latex
a_n = n^{-0{,}72} \left(1 + 1{,}6\, e^{-\ln^2(f_n/1900)/0{,}35} + 0{,}7\, e^{-\ln^2(f_n/3400)/0{,}15}\right) \cdot k_n \cdot \frac{1}{1 + (f_n/9000)^4} \cdot e^{-f_n/R}
```

- kₙ = 0,78 pour les harmoniques pairs, 1 pour les impairs (asymétrie de l'anche).
- R = 2 200 Hz pour la table douce, 7 500 Hz pour la table brillante.
- Harmoniques jusqu'à 15 kHz seulement, une table par note (limitée en bande, donc sans repliement).
- Phase de l'harmonique n : −π/2 × n + un écart aléatoire gaussien de 0,45 rad, tiré une fois par table. Cette phase cohérente donne la forme d'onde « pointue » d'une anche libre.
- Table de 4 096 points, construite par FFT inverse et normalisée à un pic de 1.

Fondu entre les deux tables, avec P la pression et env l'enveloppe (0 à 1) :

```latex
b = \mathrm{clip}\big(0{,}25 + 0{,}75\,(P - 0{,}55)\cdot env,\ 0,\ 1\big) \qquad s = (1-b)\,s_{douce} + b\,s_{brillante}
```

À la pression nominale (P = 0,8), b vaut environ 0,44 une fois la note établie. Plus on pousse le soufflet, plus le son s'ouvre.

## Enveloppes et transitoires

Une anche met quelques périodes à « parler » et s'arrête très vite. Ce sont l'attaque légèrement basse et les départs décalés qui rendent le son crédible.

| Élément | Main droite | Main gauche (basse) |
| --- | --- | --- |
| Attaque, forme | (1 − e^(−t/τa))^1,5 | idem |
| τa | 12 ms + 3 périodes (3/f s), soit 19 ms sur La4 | 30 ms (basse), 22 ms (accords) |
| Hauteur à l'attaque | −14 cents × e^(−t/28 ms) | idem |
| Décalage de départ entre anches | 0 à environ 6 ms, tiré par anche (valeur absolue d'une gaussienne d'écart-type 3 ms) | aucun |
| Relâche, forme | exponentielle | exponentielle |
| τ de relâche | 35 ms | 50 ms |
| Hauteur à la relâche | descente linéaire jusqu'à −6 cents en un τ | idem |
| Arrêt des oscillateurs | 6 × τ après le relâchement | idem |

En mode pad, la relâche réaliste de 35 ms peut sembler abrupte entre deux accords. Exposer un réglage de 35 ms (réaliste) à 600 ms (nappe), en gardant la descente de hauteur.

Pas de sustain décroissant : tant que la touche est tenue, le niveau ne dépend que de la pression P.

## Soufflet

Une seule pression P, partagée par toutes les notes, pilote le volume, la brillance et un léger effet sur la hauteur. C'est elle qui fait respirer le pad. Valeur nominale 0,78, bornée entre 0,2 et 1,2.

Effets de P sur chaque voix :

- Volume : multiplié par P^1,3.
- Brillance : fondu entre les tables douce et brillante (section Timbre).
- Hauteur : −3 cents × (P − 0,8).

Composantes de P en mode pad :

| Composante | Valeur dans le MP3 | Réglage proposé pour les pads |
| --- | --- | --- |
| Base | 0,78 | 0,78 |
| Dérive aléatoire | bruit filtré passe-bas 1,5 Hz, environ 1,8 % d'écart-type | identique |
| Respiration | demi-sinus de +0,14 sur chaque phrase de 4 mesures (environ 3,8 s) | sinus lent, période 8 à 12 s, amplitude ±0,07 |
| Changement de sens du soufflet | creux de 28 % (gaussien, σ = 35 ms) et souffle bref, toutes les 4 mesures | désactivé par défaut ; en option toutes les 8 à 12 s, avec un intervalle aléatoire |

Lissez toute modification de P (par exemple un lissage de 20 ms) pour éviter les craquements de type « zipper ».

## Registres et couche basse

Le registre musette est celui de référence. Les deux autres registres et la couche basse utilisent le même moteur avec d'autres anches.

| Registre | Anches (demi-tons ; cents) | Gains | Table de timbre |
| --- | --- | --- | --- |
| Musette (défaut) | 0 ; 0 — 0 ; +c — 0 ; −0,92 c | 0,36 — 0,33 — 0,31 | main droite |
| Basson | −12 ; 0 — 0 ; 0 | 0,71 chacune (1/√2) | main droite |
| Clarinette | 0 ; 0 | 1 | main droite |
| Basse main gauche | 0 — −12 — +12, chacune ±1,5 cent | 0,42 — 0,30 — 0,16 | basse |
| Accords main gauche | 0 — +12, chacune ±1,5 cent | 0,20 — 0,09 | basse |

La table de timbre « basse » est plus ronde que celle de la main droite. Elle suit la même construction (rolloff à 9 kHz, deux tables douce et brillante) avec :

```latex
a_n = n^{-0{,}85} \left(1 + 1{,}0\, e^{-\ln^2(f_n/1100)/0{,}5}\right) \cdot k_n \qquad k_n = 0{,}85 \text{ si } n \text{ pair}
```

Dans le MP3, la basse jouait entre Si1 et La2, et les accords entre Sol3 et Fa4. Pour les pads, la couche basse peut doubler la fondamentale de l'accord une octave en dessous, sans désaccord musette. Elle se place à environ −3 dB par rapport à la main droite.

## Bruits

Le souffle est indispensable : sans lui, le son paraît électronique. Les bruits mécaniques sont utiles pour la mélodie, mais gênants dans une nappe. Ils sont donc désactivés par défaut.

| Bruit | Filtre | Enveloppe | Niveau (amplitude linéaire) | Pads |
| --- | --- | --- | --- | --- |
| Souffle d'air | passe-bande ordre 2, 400–5 000 Hz | suit l'activité (signal redressé, passe-bas 8 Hz) × P | 0,035 × activité × P | activé |
| Changement de sens du soufflet | passe-bande 200–2 500 Hz | gaussienne, σ = 60 ms | 0,004 | avec l'option du soufflet |
| Clic de touche (attaque) | passe-bande 1,5–6 kHz | décroissance 6 ms, 4 ms avant la note | 0,010 | désactivé |
| Soupape qui se ferme (relâche) | passe-bande 150–700 Hz | décroissance 12 ms | 0,006 | désactivé |
| Bouton de basse | passe-bande 120–900 Hz | décroissance 15 ms | 0,030 | désactivé |
| Bouton d'accord | passe-bande 200–1 500 Hz | décroissance 10 ms | 0,016 | désactivé |

Les niveaux sont sur la même échelle que les voix d'anches : chaque table a une crête de 1, et une note musette atteint au plus environ 0,65 avant mixage (somme des gains 1,0 × vélocité 0,9 × P^1,3 à P = 0,78).

## Spatialisation, réverb et niveaux

L'image stéréo imite deux micros devant l'instrument : la main droite légèrement à droite, la basse légèrement à gauche. La réverb est celle d'une petite salle (0,9 s).

| Étage | Réglage |
| --- | --- |
| Main droite | gauche × 0,80, droite × 1,00, canal droit retardé de 0,25 ms |
| Basse et accords | gauche × 1,00, droite × 0,72, canal droit retardé de 0,35 ms |
| Bruits mécaniques | gauche × 0,9, droite × 0,8 (retard 0,2 ms) ; souffle retardé de 0,4 ms à droite |
| Réverb, queue | bruit à décroissance exponentielle, RT60 = 0,9 s, longueur 1,3 s, passe-bas 5 kHz, montée de 12 ms ; une réponse impulsionnelle décorrélée par canal |
| Réverb, premières réflexions | 7, 11, 17, 23, 31 et 43 ms, gains 0,5 – 0,4 – 0,35 – 0,3 – 0,25 – 0,2 (polarité aléatoire) ; +1,3 ms sur le canal droit |
| Dosage de la réverb | signal humide mis au même niveau RMS que le sec, puis mélangé à 0,42 |
| Égalisation | passe-haut 55 Hz (ordre 2), passe-bas 12 kHz (ordre 1) |
| Sortie | saturation douce tanh(0,9 x), crête à −1 dBFS |

Si l'app a déjà une grande réverb globale pour les nappes, garder la petite salle comme couleur de l'instrument et baisser son dosage vers 0,2. Deux réverbs longues empilées noient le battement musette.

Polyphonie : avec plusieurs notes tenues, appliquer un gain de 1/√n (n = nombre de notes) avant la sortie. On garde ainsi de la marge sans que l'accord paraisse plus faible qu'une note seule.

## Paramètres exposés

Dix réglages suffisent. Leurs valeurs par défaut reproduisent le son du MP3, adapté au jeu en nappe.

| Paramètre | Plage | Défaut | Ce qu'il change |
| --- | --- | --- | --- |
| Registre | musette, basson, clarinette | musette | jeu d'anches (section Registres) |
| Intensité musette | 0 à 1,5 | 1,0 | multiplie le désaccord c ; 0 = anches justes |
| Pression du soufflet | 0,5 à 1,1 | 0,78 | volume et brillance |
| Respiration | 0 à 0,2 | 0,07 | amplitude du sinus lent sur P |
| Brillance | −0,3 à +0,3 | 0 | décalage ajouté au fondu b entre les tables |
| Relâche | 35 à 600 ms | 35 ms | τ de relâche de la main droite |
| Souffle d'air | 0 à 2 | 1 | multiplie le niveau du souffle |
| Bruits mécaniques | 0 à 1 | 0 | clics de touches et de soupapes |
| Couche basse | activée ou désactivée | désactivée | fondamentale une octave en dessous, table de basse |
| Réverb de salle | 0 à 1 | 0,42 | dosage de la petite salle |

## Critères d'acceptation à l'écoute

Le son est validé quand un accord tenu 30 secondes sonne comme un accordéon musette joué en vrai, sans signe électronique. À vérifier avec les réglages par défaut :

- [ ] Un La4 seul fait entendre un battement net d'environ 5 Hz, qui frémit sans tourner au chorus.
- [ ] Le battement accélère de façon audible du grave vers l'aigu.
- [ ] Chaque attaque « parle » en quelques dizaines de millisecondes, avec une légère montée de hauteur, sans clic numérique.
- [ ] Un accord tenu 30 s ne laisse entendre ni boucle ni périodicité mécanique.
- [ ] Pousser la pression rend le son plus fort et plus ouvert, pas seulement plus fort.
- [ ] Le souffle d'air s'entend en arrière-plan quand des notes sonnent, et disparaît dans le silence.
- [ ] Six notes tenues ne saturent pas : crête sous −1 dBFS.
- [ ] Aucun craquement quand on bouge un réglage pendant qu'un accord sonne.
- [ ] Comparé au MP3 « Valse musette » sur une note tenue, le timbre et le battement sont les mêmes.
