# Oral SAÉ 3.03 — Jardin connecté (script 10 min)

**Groupe T05 Sud-est — Garrigue (CIS-08) & Rosée (CIS-09)**
Deux voix : **Créa (C)** et **Dev (D)**.

---

## 1. Intro — ensemble (30 s)

**(C)** « Bonjour. Notre SAÉ, c'est le jardin connecté. Dans le jardin, des sondes
mesurent en continu l'humidité du sol, la température, la conductivité. Ces
données existent déjà — le problème, c'est qu'elles sont invisibles pour
quelqu'un qui se tient devant une plante. »

**(D)** « Notre travail, c'était de les **rendre visibles** : d'un côté une
application web, le tableau de bord ; de l'autre un mode réalité augmentée, où on
pointe son téléphone sur le panneau gravé du jardin. Notre tracker, c'est **T05
Sud-est**, avec deux cistes : Garrigue et Rosée. On va vous montrer la création,
le code, puis une démo en direct. »

---

## 2. Le tracker (2 min)

**(C) — la création (~1 min)**
« On commence par le tracker : c'est le dessin gravé sur le panneau en bois, celui
que la caméra doit reconnaître. On a choisi un style graphique, contrasté et
végétal, parce qu'il fallait un visuel à la fois dans notre direction artistique
et **lisible par la machine** : des formes nettes, beaucoup de contraste, pas de
dégradés flous. C'est la rencontre entre une contrainte esthétique et une
contrainte technique — et c'est justement ce qui rend le dessin reconnaissable. »
*(Créa : ajoute tes principes — contraste, formes simples, cohérence avec la DA Cistea.)*

**(D) — la reconnaissance (~1 min)**
« Côté technique : pour que la caméra reconnaisse ce dessin, on l'a passé dans le
**compilateur MindAR**. MindAR ne lit pas le dessin en direct — il en extrait des
**points de repère** : les coins, les zones de fort contraste. Il range ces
points dans un fichier `.mind`, une sorte d'empreinte du dessin. Sur notre
capture, ces points couvrent tout le dessin, ce qui veut dire qu'il sera bien
reconnu, même sous un angle. Et chaque tracker du jardin reçoit en plus cinq
petits carrés ajoutés par les profs, pour qu'aucun tracker ne soit confondu avec
celui d'un autre groupe. »

---

## 3. Le dashboard (3 min)

**(C) — la maquette et le design (~1 min)**
« Le tableau de bord, maintenant. On voulait un **vrai dashboard** : un seul
écran, les informations les plus importantes **au-dessus de la ligne de
flottaison**, et le reste accessible au scroll — pas une appli éclatée en dix
pages. On a bâti l'univers **Cistea**, autour de la ciste. On applique des
principes de Gestalt : la **proximité** (les infos d'une même plante sont
regroupées dans une carte), la **similarité** (toutes les cartes se ressemblent,
donc on comprend tout de suite leur rôle), et une **hiérarchie** claire
(l'humidité, la donnée clé, est la plus grosse). Les boutons d'action — "Voir en
AR", "Détails" — sont ronds et en orange vif : ce sont nos appels à l'action. »

**(C) — le choix des couleurs (~45 s)**
« On nous demande souvent : pourquoi pas du vert, comme toutes les applis de
jardin ? C'est un choix réfléchi, pour trois raisons.
**D'abord, par fidélité au sujet.** Notre plante, c'est la ciste de Crète, une
plante de **garrigue méditerranéenne**. Son milieu, ce n'est pas la prairie verte
et humide : c'est la terre sèche, le soleil, la roche. Nos couleurs — terre
cuite, brique, bordeaux — viennent de ce biotope. Et le mauve-magenta est tiré
directement de la **fleur de la ciste**, qui est rose. Nos couleurs sortent de la
plante elle-même, pas du cliché "nature = vert".
**Ensuite, pour une raison fonctionnelle**, la plus importante : c'est un
dashboard de **données**. Le vert et le rouge y ont un sens — vert = tout va
bien, rouge = alerte. On s'en sert pour l'**état du sol** (sol correct, sol sec).
Si tout le fond était vert, on griserait ce signal. En gardant un fond neutre
sombre, on **réserve le vert et l'orange au statut des plantes**. C'est de l'UX,
pas de la déco.
**Enfin, pour la lisibilité.** Un fond sombre avec des accents chauds crée un fort
**contraste** : les chiffres ressortent, et ça reste lisible en plein soleil au
jardin, sur un téléphone. »

**(D) — les données en direct (~1 min 15)**
« Derrière ce design, tout est branché sur l'**API** du jardin. Une API, c'est un
service en ligne qu'on interroge à des adresses : on envoie une demande avec la
commande `fetch`, elle répond en **JSON**, du texte structuré. On est en lecture
seule : on récupère les mesures, on ne modifie rien.
Concrètement, à l'ouverture, le dashboard fait trois choses. D'abord il demande la
route `/ar/trackers/t05-sud-est`, qui renvoie notre tracker et nos deux plantes.
Ensuite, pour chaque plante, il demande `/plants/CIS-08` et récupère les dernières
mesures et l'état du sol. Enfin, il affiche une ligne par plante et calcule les
moyennes, qu'il place dans les cartes et les graphiques.
On soigne la justesse des valeurs : la bonne unité, l'**heure de Paris** — l'API
donne de l'UTC, donc on la reconvertit — et un **tiret** quand une sonde n'a rien
renvoyé, jamais de "null %" à l'écran. Un `setInterval` relance tout **chaque
minute**, sans recharger la page. Et si l'API ou une sonde lâche, on **l'affiche**
au lieu de laisser une page blanche. Tout passe par une seule fonction, `lireApi`,
qui fait le `fetch` et renvoie les données : c'est le cœur du code. Dernière chose :
les courbes ne sont **pas des images**, on les **dessine en SVG** à partir des
points renvoyés par l'API. »

---

## 4. Le mode AR (2 min)

**(C) — ce qu'on montre (~45 s)**
« Le mode réalité augmentée, c'est le prolongement du dashboard directement sur le
terrain. Quand on vise le tracker, on affiche par-dessus les infos de nos plantes,
dans le même univers visuel que l'app — mêmes couleurs, même logique — pour que
l'expérience reste cohérente entre l'écran et le jardin. »

**(D) — la technique (~1 min 15)**
« Techniquement, cette page utilise deux bibliothèques : **A-Frame** pour afficher
de la 3D dans le navigateur, et **MindAR** pour reconnaître le tracker dans la
caméra. Le code lit un **pack** — un seul fichier `.mind` qui réunit tous les
trackers du jardin, via la route `/ar/packs/jardin` — puis crée un repère par
tracker. On écoute ensuite deux événements : `targetFound` quand la caméra voit un
tracker, `targetLost` quand elle le perd. Sur le tracker, on affiche **les mêmes
mesures que sur le dashboard**, et elles se **rafraîchissent aussi chaque minute**
tant qu'on vise le tracker. Il y a un bouton pour passer en AR et un autre pour
revenir au dashboard, et la caméra se coupe quand on sort.
Un choix qu'on assume : on utilise la version de MindAR **fournie par le jardin**,
pas la version standard, parce qu'elle garde le tracker *le mieux* reconnu et pas
le premier qui ressemble — ça évite les confusions entre groupes.
Et on est allés un peu plus loin avec la partie **bonus** : au lieu d'un simple
bandeau, on fait **pousser une ciste en 3D** sur le tracker. La plante est
entièrement **générée par le code** avec three.js, le moteur 3D d'A-Frame — aucun
modèle à télécharger. Quand la caméra reconnaît le tracker, les branches
grandissent puis les fleurs s'ouvrent. »

---

## 5. Démo live — ensemble (2 min)

**(D)** « On vous montre en direct. Voici d'abord le tableau de bord en ligne sur
web-mmi : les deux plantes, l'humidité, la température, les courbes — tout vient de
l'API, c'est en temps réel. »
**(C)** « Et maintenant le mode AR : je vise le tracker avec le téléphone… la
caméra le reconnaît, les infos s'affichent, et la ciste 3D pousse dessus. »

**(D) — montrer son code (le barème demande que chacun en montre un bout)**
« Voici la fonction que j'ai écrite, `lireApi` : elle fait le `fetch`, attend la
réponse, la transforme en objet et renvoie les données. Tout le reste de l'app
passe par elle. Et `creerCarte` (ou `lignePlante`) : une **seule** fonction qui
fabrique la carte d'**une** plante — on l'appelle pour chaque plante au lieu de
copier le même bloc. »
*(Plan B si la caméra ou le réseau coince : avoir une courte vidéo de secours.)*

---

## 6. Conclusion — ensemble (30 s)

**(C)** « Pour résumer : on est partis de données invisibles dans la terre… »
**(D)** « …et on en a fait une application web branchée en direct sur l'API, plus
un mode réalité augmentée avec une plante 3D sur le tracker. Tout le code est
versionné sur **GitHub** — on a travaillé à deux avec `pull`, `commit`, `push`, et
on a même appris à résoudre un conflit. Le rendu, c'est le lien **web-mmi**, en
HTTPS pour la caméra. Merci, on répond à vos questions. »

---

## Annexe A — Défendre le choix des couleurs (si on creuse)

| Si on te dit… | Tu réponds… |
|---|---|
| « Le vert serait plus naturel » | La ciste pousse en **garrigue sèche**, pas en prairie. Nos tons terre sont plus fidèles à sa vraie plante que le vert. |
| « C'est juste de l'esthétique » | Non : le vert/rouge est **réservé au signal d'état** (sol ok / sol sec). Un fond vert tuerait ce code couleur. C'est fonctionnel. |
| « D'où sort le rose/mauve ? » | De la **fleur de la ciste**, qui est magenta. La couleur est tirée du sujet. |
| « Pourquoi un fond sombre ? » | **Contraste** maximal → les données ressortent, lisible en extérieur au soleil. |
| « Tout le monde fait du vert » | Le vert est devenu un **cliché** qui ne distingue rien. Notre DA Cistea rend le projet identifiable. |

**La phrase qui résume :** « Le vert, c'était le réflexe. Nous, on a regardé la
vraie plante et la fonction de l'outil : une plante de garrigue, et un dashboard
où le vert doit rester un **signal**, pas un décor. »

---

## Annexe B — Ce qu'un jury regarde (en attendant le vrai barème)

- **Répartition claire** entre les membres (chacun parle de son pôle).
- **Vocabulaire maîtrisé** : API, fetch, JSON, `.mind`, pack, HTTPS, SVG, three.js.
- **Justification des choix**, DA et technique (couleurs, version MindAR, web-mmi).
- **Démo qui marche** (+ un plan B vidéo).
- **Temps respecté** (~10 min, ne pas déborder).
- **Conclusion + questions** assumées.
