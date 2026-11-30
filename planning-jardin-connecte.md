# SAÉ 3.03 — Jardin connecté · Planning du groupe

> Groupe de 4. Remplacez **A / B / C / D** par vos prénoms.
> Rendu chaque soir **18h30 sur Moodle** · Point chaque matin **avant 10h** · Oral **vendredi 4 déc, 14h–16h45**.

## Les rôles

| Rôle | Prénom | Chantier principal | Pôle note |
|------|--------|--------------------|-----------|
| **A — Créa / Tracker** | … | Dessin SVG des plantes + test compilateur MindAR + fichier `.mind` | Créa |
| **B — Dev Dashboard** | … | Brancher l'API, afficher les mesures | Dev |
| **C — Dev AR** | … | A-Frame + MindAR, données sur le tracker | Dev |
| **D — Intégration / UI** | … | Design du dashboard, mise en ligne web-mmi (HTTPS), tests téléphone (ngrok), GitHub | Créa + Dev |

**Responsable du jour** (point matin + dépôt soir) : Lun = A · Mar = B · Mer = C · Jeu = D.

---

## To-do par jour

### Lundi 30/11 — Rendu 18h30 : SVG du tracker + capture MindAR + 1ʳᵉ page en ligne
- [ ] **A** — Dessiner le tracker en SVG (10×10 cm, noir/blanc, traits épais, 2 mots max)
- [ ] **A** — Tester l'export PNG dans le compilateur MindAR → faire la **capture d'écran** (points partout)
- [ ] **B + C** — Monter le squelette du projet (HTML/CSS/JS + A-Frame + MindAR) d'après le tuto
- [ ] **D** — Créer le dépôt GitHub + mettre une 1ʳᵉ page en ligne sur **web-mmi**
- [ ] **A (resp.)** — Déposer sur Moodle : SVG + capture MindAR + lien web-mmi

### Mardi 1/12 — Rendu 18h30 : maquette + dashboard branché sur l'API
- [ ] **B** — Appeler l'API (`/plants`, `/plants/{code}`), récupérer les mesures
- [ ] **D** — Design du dashboard : gros chiffre + barre + badge « Sol correct » (pas de texte brut)
- [ ] **A + C** — Préparer le mode AR (charger le `.mind`, placer les textes)
- [ ] **B (resp.)** — Déposer sur Moodle : maquette + dashboard qui affiche de vraies données

### Mercredi 2/12 — Rendu 18h30 : vidéo 20 s du test en RA sur le vrai tracker
- [ ] **C** — Finaliser le mode AR (caméra reconnaît le tracker → affiche les données)
- [ ] **A** — Filmer la démo de 20 s au jardin
- [ ] **B + D** — Corriger les bugs (HTTPS, autorisation caméra)
- [ ] **C (resp.)** — Déposer sur Moodle : la vidéo

### Jeudi 3/12 — Rendu 18h30 : dépôt final (GitHub + lien web-mmi)
- [ ] **Tous** — Nettoyer le code + README
- [ ] **D** — Vérifier que le lien web-mmi marche sur téléphone
- [ ] **D (resp.)** — Déposer sur Moodle : lien GitHub + lien web-mmi

### Vendredi 4/12 — Oral 15 min (10 démo + 5 questions)
- [ ] **Tous** — Chacun révise sa partie **et** sait répondre sur le reste
- [ ] **Groupe** — Réserver le créneau sur Moodle
- [ ] **Chacun** — Remplir sa rétrospective après l'oral

---

## Barème (sur 20) — à garder en tête

| Créa (M. Therond) — 10 pts | Dev (M. Marill) — 10 pts |
|----------------------------|--------------------------|
| Le tracker — 4 pts | Des données exactes et à jour — 3 pts |
| Le dashboard — 3 pts | La RA sur le vrai tracker — 3 pts |
| Le mode AR — 3 pts | Un code propre et en ligne — 2 pts |
| | La régularité des rendus — 2 pts |

---

## Les 3 pièges

1. **Tracker reconnaissable** : contours nets, remplit le carré, **pas** de gris/flou, **pas** de motif répété, traits épais. Testez tôt dans le compilateur MindAR.
2. **Caméra = HTTPS obligatoire** : web-mmi (en ligne) ou ngrok (tunnel) pour tester sur téléphone. Écran noir = adresse pas en `https` ou caméra non autorisée.
3. **Régularité** (2 pts) : un rendu chaque soir 18h30, même imparfait.

---

# Annexe technique — pour B, C et D

Tout est public, en lecture seule, **sans clé d'API**. Limite : 120 requêtes/min/IP.

**URL de base :**
```
https://web-mmi2.iutbeziers.fr/~damien.marill/jardin-api
```

**Format des réponses :** succès = `{ "data": …, "meta": … }` · erreur = `{ "error": { "code", "message", "details" } }`.
Dates en ISO 8601 UTC. Une mesure absente = `null` → **l'afficher en tiret**, jamais « null % ».

> ⚠️ Les données d'exemple sont du « replay » de fixtures (codes `FAKE-01`…). **Commencez par `GET /plants`** pour voir les vrais codes de plantes (format `CIS-01`, `CIS-08`…) et travaillez avec ceux-là.

## Chantier B — Le dashboard (brancher l'API)

**Endpoints utiles :**
| Besoin | Endpoint |
|--------|----------|
| Liste des plantes | `GET /plants` |
| Une plante + ses dernières mesures + état du sol | `GET /plants/{code}` |
| Liste des capteurs | `GET /devices` |
| Mesures d'un capteur dans le temps | `GET /devices/{device}/measurements?metric=soil_moisture&from=-24h&interval=1h` |
| Catalogue des métriques | `GET /metrics` |

**Les 3 métriques du sol :**
- `soil_moisture` — Humidité du sol — `%` (0–100)
- `soil_temperature` — Température du sol — `°C`
- `soil_EC` — Conductivité du sol — `mS/cm`

**Exemple de code (dashboard d'une plante) :**
```js
const BASE = "https://web-mmi2.iutbeziers.fr/~damien.marill/jardin-api";

async function chargerPlante(code) {
  const res = await fetch(`${BASE}/plants/${code}`);
  const { data } = await res.json();

  // Nom de la plante
  document.querySelector("#nom").textContent = data.name;

  // Dernières mesures : data.latest = [{ sensor, label, unit, v, t }, ...]
  for (const m of data.latest) {
    const valeur = (m.v === null) ? "—" : `${m.v} ${m.unit}`;
    console.log(`${m.label} : ${valeur}`);
  }

  // État du sol : data.soil_status = { state:"ok", label:"correct", min, max, moisture }
  const sol = data.soil_status;
  document.querySelector("#badge").textContent = `Sol ${sol.label}`;
  // Barre : placer sol.moisture entre sol.min et sol.max (slide 12 : 5 % ——●—— 25 %)
}

chargerPlante("CIS-01"); // vérifier le vrai code via GET /plants
```

**Design (D)** : transformer « Humidité : 15.4 % » en **gros chiffre + barre + badge**, lisible en 2 s au soleil, téléphone tendu vers le tracker.

## Chantier A + C — Le tracker et le mode AR

**Deux façons d'obtenir le fichier `.mind`** (c'est lui que MindAR reconnaît) :

1. **Via l'API (le plus simple)** — chaque pack de trackers expose son `.mind` déjà compilé :
   - `GET /ar/trackers?group=Groupe X` → liste des trackers de votre groupe (chacun a un `slug`, ex. `t01-sud-ouest`)
   - `GET /ar/packs/{slug}` → renvoie `mind.file_url` (le `.mind`) + `targets[]` avec, pour chaque `target_index`, le `tracker` et les `plants` associées.
   → Utilisez **le slug**, pas l'URL de l'image : l'image change quand le prof ajoute les 5 carrés.

2. **Le compiler vous-même** (pour tester en salle avant que le prof ajoute les carrés) :
   - Aller sur **https://hiukim.github.io/mind-ar-js-doc/tools/compile/**
   - Charger un **PNG** de votre tracker, cliquer **Start**, télécharger le `targets.mind`.

**Structure HTML de la scène AR (A-Frame + MindAR) :**
```html
<head>
  <script src="https://cdn.jsdelivr.net/npm/aframe@1.5.0/dist/aframe.min.js"></script>
  <script src="https://cdn.jsdelivr.net/npm/mind-ar@1.2.5/dist/mindar-image-aframe.prod.js"></script>
</head>
<body>
  <a-scene mindar-image="imageTargetSrc: ./targets.mind;"
           color-space="sRGB" embedded
           renderer="colorManagement: true;"
           device-orientation-permission-ui="enabled: false">
    <a-camera position="0 0 0" look-controls="enabled: false"></a-camera>

    <!-- Entité attachée à la cible n°0 (target_index 0 = votre tracker) -->
    <a-entity mindar-image-target="targetIndex: 0">
      <a-text id="mesure" value="Chargement…"
              position="0 0 0" align="center" color="#000"
              width="1.2"></a-text>
    </a-entity>
  </a-scene>
</body>
```
> La version de MindAR doit correspondre à celle du tracker (le pack indique `mindar_version`, ex. `1.2.5`).

**Relier l'AR aux données (C)** : au chargement, faire le même `fetch` que le dashboard pour la/les plante(s) de ce `target_index`, puis mettre à jour le `value` du `<a-text>`.

**Test sur téléphone :** servir le site en **HTTPS** (web-mmi) ou lancer `ngrok http 5500` et ouvrir l'URL `https://…` sur le téléphone, caméra autorisée.
