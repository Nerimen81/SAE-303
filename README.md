# Jardin connecté — SAÉ 3.03

App web qui affiche les mesures du jardin de l'IUT (tableau de bord) et les montre
en réalité augmentée au-dessus du tracker (mode AR). Structure suivant le tuto
`cours.marill.dev/tuto-mindar-jardin`.

## Les 6 fichiers
```
index.html      → le tableau de bord
ar.html         → le mode AR (A-Frame 1.5.0 + MindAR du jardin)
style.css       → le design (DA « Planis »), dashboard + AR
commun.js       → code partagé : constantes + lireApi / lirePlants / creerCarte
dashboard.js    → remplit le tableau de bord
ar.js           → crée les ancres AR à partir du pack, affiche le tracker visé
```

## À régler (dans commun.js, en haut)
```js
const MON_TRACKER = 't05-sud-est'; // notre tracker (T05 · Sud-est → CIS-08, CIS-09)
const PACK = '';                   // le slug du pack du jardin, donné lundi soir
```
Le **tableau de bord marche déjà** avec `MON_TRACKER`.
Le **mode AR** démarrera une fois `PACK` renseigné (le pack est compilé lundi soir).

## Lancer en local
```bash
python3 -m http.server 5500
```
Puis http://localhost:5500 (un serveur est obligatoire : la caméra et `fetch`
ne marchent pas en `file://`).

## Tester l'AR sur téléphone
La caméra ne s'ouvre qu'en **HTTPS** : passez par web-mmi (le lien à rendre) ou
par ngrok (`ngrok http 5500`). Écran noir = pas en `https` ou caméra non autorisée.

## Le tracker (rappel)
- Dessin **SVG 10×10 cm monochrome** → déposé lundi. Les profs y ajoutent 5 carrés.
- Avant de rendre : exporter un **PNG 2000×2000**, le passer dans le compilateur
  MindAR (hiukim.github.io/mind-ar-js-doc/tools/compile/) et joindre la **capture**
  (beaucoup de points répartis partout = bon signe).
- Le `.mind` définitif est compilé par les profs à partir d'une photo du tracker fini.
