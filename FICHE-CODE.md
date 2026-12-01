# Fiche — Comprendre le code du Jardin connecté

Fiche de révision pour le pôle dev (pour toi + pour l'oral). Tout ce qu'il faut
comprendre, sans jargon inutile.

---

## 1. Vue d'ensemble : à quoi sert quoi

L'app a **2 pages** et **3 fichiers JS** + **1 CSS**.

| Fichier | Rôle |
|---|---|
| `index.html` | La page **Tableau de bord** (structure de la page, les cases vides) |
| `ar.html` | La page **Mode AR** (la caméra) |
| `commun.js` | Le code **partagé** par les deux pages (API, photos, mise en forme) |
| `site.js` | Fait vivre le **dashboard** : va chercher les données et remplit `index.html` |
| `ar.js` | Fait vivre le **mode AR** : caméra + reconnaissance des trackers |
| `style.css` | **Tout** le design (un seul fichier, dashboard + mode AR) |

> Idée clé : le **HTML** = le squelette (les cases vides avec des `id`).
> Le **JS** = ce qui remplit les cases avec les vraies données.
> Le **CSS** = l'habillage (couleurs, polices, disposition).

**Chaque page charge `commun.js` EN PREMIER**, puis son fichier à elle :
- `index.html` → `commun.js` puis `site.js`
- `ar.html` → `commun.js` puis `ar.js`

---

## 2. L'API : c'est quoi ?

Une **API**, c'est un service en ligne à qui on **demande des données**. On lui
envoie une adresse (une « route »), elle répond du **JSON** (du texte structuré).

Notre API (en lecture seule) :
`https://web-mmi2.iutbeziers.fr/~damien.marill/jardin-api`

Les routes qu'on utilise :

| Route | Ce qu'elle renvoie |
|---|---|
| `/ar/trackers/t05-sud-est` | Notre tracker + la liste de ses plantes |
| `/plants/{code}` | La fiche complète d'une plante (mesures, espèce, état du sol) |
| `/devices/{id}/measurements?metric=…&from=…&interval=…` | L'historique d'une mesure (pour les courbes) |
| `/ar/packs/jardin` | Le **pack** AR (fichier `.mind` + tous les trackers) |

La réponse a toujours la forme `{ "data": …, "meta": … }`.
→ Dans le code, on ne garde que **`data`** (c'est ce que fait `lireApi`).

**À retenir pour l'oral :** « On ne code aucune donnée en dur. Tout vient de
l'API en direct, et la page se rafraîchit toute seule toutes les 60 secondes. »

---

## 3. `commun.js` — le partagé

Les **3 réglages** du groupe (les seules lignes à changer) :
```js
const API = 'https://web-mmi2.iutbeziers.fr/~damien.marill/jardin-api';
const MON_TRACKER = 't05-sud-est'; // notre tracker
const PACK = 'jardin';             // le pack AR (vide = AR désactivé)
```

Les fonctions utiles :
- **`lireApi(chemin)`** → envoie une demande à l'API et renvoie le `data`.
  C'est la brique de base : tout le reste s'en sert.
- **`lirePlants(plants)`** → récupère la fiche de **plusieurs** plantes
  **en même temps** (plus rapide) grâce à `Promise.all`.
- **`formateMesure(m)`** → transforme `15.2` en `"15,2 %"` (format français),
  ou un tiret si la sonde n'a rien renvoyé.
- **`photoDe(code)`** → la photo d'une plante selon son code.
- **`creerCarte(plant)`** → fabrique une carte plante. **Partagée** : le mode AR
  l'utilise pour son panneau.

---

## 4. `site.js` — le dashboard

Le cœur, c'est la fonction **`charger()`**. Elle fait, dans l'ordre :

1. Lit le tracker, puis les plantes (`lireApi` + `lirePlants`).
2. Remplit l'en-tête (titre, date, fraîcheur des données).
3. Affiche la liste des plantes (`lignePlante`).
4. Calcule les **moyennes** (humidité, température, conductivité) → `moyenne()`.
5. Remplit les cartes (dernière mesure, humidité, capteur).
6. Choisit le **conseil + la mascotte** selon l'état du sol (sec / ok / humide).
7. Place le curseur de la jauge « État du sol ».
8. Dessine la mini-courbe + le grand graphique (`majEvolution`).

À la fin :
```js
charger();                 // on charge tout de suite
setInterval(charger, 60*1000); // puis toutes les 60 s (rafraîchissement)
```

**Le point important à savoir expliquer :** le lien HTML ↔ JS se fait par les
**`id`**. Exemple : dans `index.html` il y a `<div id="hum-val"></div>` (vide),
et dans `site.js` on écrit `$('#hum-val').innerHTML = …` pour le remplir.

---

## 5. Les courbes (SVG) — `traces()`

Les graphiques ne sont **pas** des images : ils sont **dessinés** à partir des
chiffres de l'API.

- L'API renvoie une liste de points `{ t: date, v: valeur }`.
- `traces()` transforme ces points en un **chemin SVG** : une suite de
  coordonnées `M x y L x y L …` (`M` = se placer, `L` = tracer une ligne).
- Astuce à connaître : en SVG, **le 0 est en haut**. C'est pour ça qu'on calcule
  `y = H - …` (on retourne verticalement pour que les grandes valeurs montent).

---

## 6. `ar.js` + le « pack » — le mode AR

**Le pack**, c'est ce que les profs ont compilé le lundi soir. C'est **un seul
fichier `.mind`** qui regroupe **tous les trackers** de la promo. Chaque tracker
a un numéro (`target_index`). On récupère ce pack avec `/ar/packs/jardin`.

Déroulé de `ar.js` :
1. On lit le pack (`lireApi('/ar/packs/jardin')`).
2. Pour chaque tracker, on crée une **ancre** 3D (`creerAncre`) = un bandeau avec
   le nom, qui apparaîtra **collé** sur l'image quand la caméra la reconnaît.
3. On donne le `.mind` au moteur **MindAR** et on allume la caméra.
4. **`targetFound`** (caméra reconnaît un tracker) → on affiche le panneau avec
   ses plantes. **`targetLost`** (caméra le perd) → on cache le panneau.

Deux pièges qu'on a réglés (bon à citer) :
- On utilise le **MindAR du jardin** (pas celui de jsDelivr) : il garde le
  tracker **le mieux reconnu**, pas le premier venu.
- La caméra exige **HTTPS** (c'est pour ça qu'on dépose sur web-mmi, pas en local).

---

## 7. Les mots de JavaScript à savoir expliquer

| Mot / symbole | En clair |
|---|---|
| `const` / `let` | Créer une variable (`const` = ne change pas) |
| `async` / `await` | « attendre » une réponse qui prend du temps (l'API) |
| `fetch()` | Envoyer la demande à l'API |
| `document.querySelector('#id')` | Attraper un élément de la page par son `id` |
| `.textContent` / `.innerHTML` | Écrire du texte / du HTML dans un élément |
| `.map()` | Transformer chaque élément d'une liste |
| `.filter()` | Garder seulement les éléments qui respectent une condition |
| `Promise.all([...])` | Lancer plusieurs demandes **en parallèle** |
| `` `… ${x} …` `` | Un texte où l'on insère des valeurs (template literal) |
| `addEventListener('click', …)` | Réagir à un clic |
| `setInterval(fn, 60000)` | Répéter `fn` toutes les 60 s |

---

## 8. Questions probables à l'oral (et la réponse courte)

- **« D'où viennent les données ? »** → D'une API en ligne, en direct. Rien n'est
  écrit en dur. La fonction `lireApi` fait la demande, la page se met à jour
  toute seule toutes les 60 s.
- **« Comment le JS remplit la page ? »** → Le HTML a des cases vides avec des
  `id`. Le JS attrape chaque `id` avec `querySelector` et y écrit la donnée.
- **« C'est quoi le pack ? »** → Un seul fichier `.mind` qui regroupe tous les
  trackers de la promo ; on le récupère via l'API `/ar/packs/jardin`.
- **« Comment marche la reconnaissance AR ? »** → MindAR compare l'image de la
  caméra aux trackers du pack ; quand il en reconnaît un (`targetFound`), on
  affiche ses plantes par-dessus.
- **« Les graphiques sont des images ? »** → Non, ils sont dessinés en SVG à
  partir des points renvoyés par l'API.
- **« Pourquoi web-mmi et pas en local ? »** → La caméra exige du HTTPS ;
  web-mmi fournit le HTTPS.
