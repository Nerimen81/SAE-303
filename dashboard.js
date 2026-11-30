// ===================================================================
// dashboard.js
// Remplit le tableau de bord avec les vraies données de l'API :
// la zone, les indicateurs clés, le graphique 24 h et la liste des plantes.
// Les fonctions lireApi, lirePlants, formateMesure, icone et creerCarte
// viennent de commun.js (chargé AVANT ce fichier dans le HTML).
// ===================================================================

// On va chercher les zones de la page qu'on devra remplir (par leur id).
const zoneEl = document.querySelector('#zone');
const kpisEl = document.querySelector('#kpis');
const chartEl = document.querySelector('#chart');
const plantsEl = document.querySelector('#plants');
const toggleEl = document.querySelector('#toggle');
const axeDebut = document.querySelector('#axe-debut');
const axeFin = document.querySelector('#axe-fin');

// On garde l'historique 24 h ici une fois qu'on l'a chargé (pour ne pas le redemander).
let series = {};
// La mesure affichée dans le graphique au départ (humidité).
let metricActive = 'soil_moisture';
// La couleur de la courbe selon la mesure.
const COULEUR = { soil_moisture: '#5aa9e6', soil_temperature: '#e85a28' };

// Calcule la MOYENNE d'une mesure sur toutes les plantes (ex. humidité moyenne).
function moyenne(plants, sensor) {
  // Pour chaque plante, on prend la mesure voulue, on garde celles qui ont une valeur,
  // puis on ne garde que la valeur (le nombre).
  const vals = plants.map((p) => p.latest.find((m) => m.sensor === sensor))
    .filter((m) => m && m.v != null).map((m) => m.v);
  // S'il n'y a aucune valeur, on renvoie "null" (rien à afficher).
  if (!vals.length) return null;
  // Sinon on additionne tout (reduce) et on divise par le nombre de valeurs.
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}

// Fabrique une tuile d'indicateur clé (icône + valeur + libellé).
function kpi(label, valeur, unite, sensor) {
  // Si pas de valeur -> tiret ; sinon on arrondit à 1 chiffre après la virgule.
  const v = valeur == null ? '—' : valeur.toLocaleString('fr-FR', { maximumFractionDigits: 1 });
  const el = document.createElement('div');
  el.className = 'kpi';
  el.innerHTML = `<span class="kpi-ic">${icone(sensor)}</span>
    <span class="kpi-val">${v}<small>${valeur == null ? '' : unite}</small></span>
    <span class="kpi-lab">${label}</span>`;
  return el;
}

// Dessine le graphique (une courbe en aire) à partir d'une liste de points {t, v}.
function dessinerGraphique(points, hex) {
  // On récupère uniquement les valeurs qui existent.
  const vals = points.map((p) => p.v).filter((v) => v != null);
  // S'il n'y a rien, on affiche un petit message et on s'arrête.
  if (!vals.length) { chartEl.innerHTML = '<p class="vide">Pas de données sur la période.</p>'; return; }
  // Taille de la zone de dessin (en unités SVG) et marge.
  const W = 600, H = 200, pad = 10;
  // La plus petite et la plus grande valeur (pour savoir où placer la courbe en hauteur).
  let min = Math.min(...vals), max = Math.max(...vals);
  // Si toutes les valeurs sont égales, on écarte un peu pour éviter une division par zéro.
  if (min === max) { min -= 1; max += 1; }
  const n = points.length;
  // x(i) = position horizontale du point n°i.
  const x = (i) => pad + i * (W - 2 * pad) / (n - 1);
  // y(v) = position verticale d'une valeur (en SVG, plus y est petit, plus c'est haut).
  const y = (v) => H - pad - (v - min) / (max - min) * (H - 2 * pad);
  // La liste des points "x y" de la courbe.
  const pts = points.map((p, i) => x(i).toFixed(1) + ' ' + y(p.v == null ? min : p.v).toFixed(1));
  // Le tracé de la ligne.
  const ligne = 'M' + pts.join(' L');
  // Le tracé de l'aire (la ligne + on redescend en bas pour colorer dessous).
  const aire = `M${x(0).toFixed(1)} ${H} L` + pts.join(' L') + ` L${x(n - 1).toFixed(1)} ${H} Z`;
  // On met le SVG dans la page (un dégradé pour l'aire + la ligne par-dessus).
  chartEl.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" class="chart">
      <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="${hex}" stop-opacity=".35"/>
        <stop offset="1" stop-color="${hex}" stop-opacity="0"/></linearGradient></defs>
      <path d="${aire}" fill="url(#g)"/>
      <path d="${ligne}" fill="none" stroke="${hex}" stroke-width="2.5"
            vector-effect="non-scaling-stroke" stroke-linejoin="round" stroke-linecap="round"/>
    </svg>`;
  // Petites étiquettes de l'axe : l'heure du premier et du dernier point.
  const heure = (t) => new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  axeDebut.textContent = heure(points[0].t);
  axeFin.textContent = heure(points[n - 1].t);
}

// Redessine le graphique avec la mesure actuellement choisie (humidité ou température).
function afficherGraphiqueActif() {
  dessinerGraphique(series[metricActive] || [], COULEUR[metricActive]);
}

// Calcule depuis combien de temps date la mesure la plus récente ("il y a X min").
function fraicheur(plants) {
  let recent = 0;
  // On parcourt toutes les mesures de toutes les plantes et on garde la date la plus récente.
  for (const p of plants) for (const m of p.latest) { const t = Date.parse(m.t); if (t > recent) recent = t; }
  if (!recent) return 'en direct';
  // Différence entre maintenant et la mesure, convertie en minutes.
  const min = Math.round((Date.now() - recent) / 60000);
  if (min <= 1) return "à l'instant";
  if (min < 60) return 'il y a ' + min + ' min';
  return 'il y a ' + Math.round(min / 60) + ' h';
}

// LA fonction principale : elle charge tout et remplit la page.
async function charger() {
  try {
    // 1. On demande notre tracker à l'API (il donne son nom et ses plantes).
    const tracker = await lireApi('/ar/trackers/' + MON_TRACKER);
    // 2. On récupère la fiche de chaque plante.
    const plants = await lirePlants(tracker.plants);
    // Le capteur (sonde) rattaché à nos plantes, pour l'historique du graphique.
    const device = plants[0]?.device?.device_id;

    // On écrit la zone et la fraîcheur ("Zone T05 · il y a 4 min").
    zoneEl.textContent = 'Zone ' + tracker.name + ' · ' + fraicheur(plants);

    // On remplace les anciens indicateurs par les nouveaux (4 tuiles).
    kpisEl.replaceChildren(
      kpi('Humidité moyenne', moyenne(plants, 'soil_moisture'), '%', 'soil_moisture'),
      kpi('Température', moyenne(plants, 'soil_temperature'), '°C', 'soil_temperature'),
      kpi('Conductivité', moyenne(plants, 'soil_EC'), 'mS/cm', 'soil_EC'),
      kpi('Plantes suivies', plants.length, '', 'default'),
    );

    // On affiche une carte par plante (creerCarte vient de commun.js).
    plantsEl.replaceChildren(...plants.map(creerCarte));

    // 3. On charge l'historique 24 h (humidité ET température) pour le graphique.
    if (device) {
      const [hum, temp] = await Promise.all([
        lireApi(`/devices/${device}/measurements?metric=soil_moisture&from=-24h&interval=1h`),
        lireApi(`/devices/${device}/measurements?metric=soil_temperature&from=-24h&interval=1h`),
      ]);
      // On garde les deux séries en mémoire.
      series.soil_moisture = hum.points || [];
      series.soil_temperature = temp.points || [];
      // Et on dessine la courbe de la mesure active.
      afficherGraphiqueActif();
    }
  } catch (e) {
    // Si quelque chose s'est mal passé, on affiche l'erreur au lieu de planter.
    chartEl.innerHTML = `<p class="vide">Erreur de chargement : ${e.message}</p>`;
  }
}

// Le bouton "Humidité / Température" sous le graphique.
toggleEl.addEventListener('click', (ev) => {
  // On regarde sur quel bouton on a cliqué.
  const b = ev.target.closest('.t');
  if (!b) return; // clic à côté : on ne fait rien.
  // On enlève la surbrillance de tous les boutons, puis on la met sur celui cliqué.
  toggleEl.querySelectorAll('.t').forEach((x) => x.classList.remove('actif'));
  b.classList.add('actif');
  // On change la mesure active et on redessine la courbe.
  metricActive = b.dataset.metric;
  afficherGraphiqueActif();
});

// On lance le chargement une première fois dès l'ouverture de la page.
charger();
// Puis on recommence toutes les 60 secondes (les sondes ne mesurent pas plus souvent).
setInterval(charger, 60 * 1000);
