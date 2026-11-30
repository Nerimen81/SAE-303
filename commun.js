// Ce fichier est chargé par les deux pages (dashboard et mode AR).
// On met ici tout ce qui leur sert aux deux, pour éviter de l'écrire en double.

// On adapte juste ces 3 lignes selon notre groupe.
const API = 'https://web-mmi2.iutbeziers.fr/~damien.marill/jardin-api';
const MON_TRACKER = 't05-sud-est'; // notre tracker : T05 Sud-est (plantes CIS-08 et CIS-09)
const PACK = '';                   // le slug du pack du jardin, on l'aura lundi soir.
                                   // tant que c'est vide, le mode AR ne peut pas démarrer.

// Une photo par plante (sinon une par défaut).
const PHOTOS = { 'CIS-08': 'img/garrigue.jpg', 'CIS-09': 'img/rosee.jpg' };
function photoDe(code) { return PHOTOS[code] || 'img/garrigue.jpg'; }

// Va chercher les données d'une route de l'API et renvoie le contenu "data".
async function lireApi(chemin) {
  const reponse = await fetch(API + chemin);
  if (!reponse.ok) throw new Error(chemin + ' a répondu ' + reponse.status);
  const json = await reponse.json();
  return json.data;
}

// Récupère la fiche de chaque plante en même temps (c'est plus rapide qu'une par une).
function lirePlants(plants) {
  return Promise.all(plants.map((plant) => lireApi('/plants/' + plant.code)));
}

// Met un nombre au format français (15.2 devient 15,2), ou un tiret s'il n'y a pas de mesure.
function formateMesure(mesure) {
  if (!mesure || mesure.v === null || mesure.v === undefined) return '—';
  const nombre = mesure.v.toLocaleString('fr-FR');
  return mesure.unit ? nombre + ' ' + mesure.unit : nombre;
}

// Deux petites icônes pour les mesures (goutte bleue, température orange).
const ICONE_GOUTTE = '<svg viewBox="0 0 24 24" fill="#5aa9e6"><path d="M12 2s7 8 7 13a7 7 0 0 1-14 0c0-5 7-13 7-13z"/></svg>';
const ICONE_TEMP = '<svg viewBox="0 0 24 24" fill="none" stroke="#e85a28" stroke-width="2.4"><path d="M12 3v10"/><circle cx="12" cy="17" r="3"/></svg>';

// Une rangée "Mes plantes" : photo + nom + espèce + mesures (humidité et température).
function creerCarte(plant) {
  const sol = plant.soil_status || {};
  const hum = plant.latest.find((m) => m.sensor === 'soil_moisture');
  const temp = plant.latest.find((m) => m.sensor === 'soil_temperature');
  const sp = plant.species || {};
  const meta = (sp.common_name || '') +
    (sp.scientific_name ? '<br><i>' + sp.scientific_name + '</i>' : '') +
    (sp.cultivar ? " '" + sp.cultivar + "'" : '');

  const li = document.createElement('div');
  li.className = 'plant';
  li.dataset.sol = sol.state || 'unknown';
  li.innerHTML = `
    <div class="thumb"><img src="${photoDe(plant.code)}" alt="${plant.name}" loading="lazy"></div>
    <div class="p-info">
      <div class="name">${plant.name}</div>
      <div class="meta">${meta}</div>
    </div>
    <div class="p-stats">
      <div class="stat">${ICONE_GOUTTE}${formateMesure(hum)}</div>
      <div class="stat">${ICONE_TEMP}${formateMesure(temp)}</div>
    </div>
  `;
  return li;
}
