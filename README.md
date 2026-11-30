# Jardin connecté — SAÉ 3.03

App web qui affiche les mesures du jardin de l'IUT (dashboard) et les montre en
réalité augmentée au-dessus du tracker (mode AR).

## Fichiers
```
index.html      → le tableau de bord (dashboard)
ar.html         → le mode AR (A-Frame + MindAR)
style.css       → le style du dashboard
dashboard.js    → récupère les données de l'API et les affiche
config.js       → ⚙️ le SEUL fichier à régler : l'URL de l'API + vos plantes
targets.mind    → (à ajouter) le fichier reconnu par MindAR
```

## Démarrer en local
1. Dans `config.js`, mettez les codes de vos plantes dans `PLANTES`.
   (Les codes réels sont listés ici : <API>/plants — ex. `CIS-08`, `ALO-01`.)
2. Servez le dossier avec un serveur local (la caméra AR exige http(s), pas `file://`) :
   ```bash
   python3 -m http.server 5500
   ```
   Puis ouvrez http://localhost:5500

## Tester l'AR sur téléphone
La caméra ne s'ouvre **qu'en HTTPS**. Deux options :
- **web-mmi** : publiez le dossier, ouvrez le lien `https://…` sur le téléphone.
- **ngrok** : `ngrok http 5500`, ouvrez l'URL `https://…` fournie.
> Écran noir = adresse pas en `https` ou caméra non autorisée.

## L'API (rappel)
- Base : `https://web-mmi2.iutbeziers.fr/~damien.marill/jardin-api`
- `GET /plants` → liste + codes
- `GET /plants/{code}` → `latest` (mesures) + `soil_status` (état du sol)
- `GET /ar/packs/{slug}` → `mind.file_url` (le .mind) + correspondance target_index ↔ plantes
- Une mesure absente = `null` → affichée en tiret.
