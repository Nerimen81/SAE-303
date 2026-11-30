// Chargé par les deux pages (dashboard et mode AR). Code partagé.

// On adapte juste ces 3 lignes selon notre groupe.
const API = 'https://web-mmi2.iutbeziers.fr/~damien.marill/jardin-api';
const MON_TRACKER = 't05-sud-est'; // notre tracker : T05 Sud-est (plantes CIS-08 et CIS-09)
const PACK = '';                   // le slug du pack du jardin, on l'aura lundi soir.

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

// Récupère la fiche de chaque plante en même temps (plus rapide qu'une par une).
function lirePlants(plants) {
  return Promise.all(plants.map((plant) => lireApi('/plants/' + plant.code)));
}

// Met un nombre au format français (15.2 -> "15,2"), ou un tiret si absent.
function formateMesure(mesure) {
  if (!mesure || mesure.v === null || mesure.v === undefined) return '—';
  const nombre = mesure.v.toLocaleString('fr-FR');
  return mesure.unit ? nombre + ' ' + mesure.unit : nombre;
}

// Petite icône dessinée selon la mesure (pour les KPIs). Pas d'emoji.
function icone(sensor) {
  const d = {
    soil_moisture: '<path d="M12 3c3 4 6 7 6 11a6 6 0 0 1-12 0c0-4 3-7 6-11z"/>',
    soil_temperature: '<path d="M14 14.8V5a2 2 0 0 0-4 0v9.8a4 4 0 1 0 4 0z"/><path d="M12 9v6"/>',
    soil_EC: '<path d="M13 2 4 14h7l-1 8 9-12h-7l1-8z"/>',
    soil_pore_EC: '<path d="M3 8c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/><path d="M3 14c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/>',
    epsilon: '<circle cx="12" cy="12" r="3.2"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21"/>',
  }[sensor] || '<path d="M11 20c-4-1-7-5-7-10 5 0 9 2 10 7"/>';
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + d + '</svg>';
}

// Icônes des mini-mesures dans les cartes plante (goutte bleue, température orange).
const ICONE_GOUTTE = '<svg viewBox="0 0 24 24" fill="#5aa9e6"><path d="M12 2s7 8 7 13a7 7 0 0 1-14 0c0-5 7-13 7-13z"/></svg>';
const ICONE_TEMP = '<svg viewBox="0 0 24 24" fill="none" stroke="#e85a28" stroke-width="2.4"><path d="M12 3v10"/><circle cx="12" cy="17" r="3"/></svg>';

// Carte d'une plante (liste du dashboard ET panneau AR) — style de ta maquette.
function creerCarte(plant) {
  const sol = plant.soil_status || {};
  const hum = plant.latest.find((m) => m.sensor === 'soil_moisture');
  const temp = plant.latest.find((m) => m.sensor === 'soil_temperature');
  const sp = plant.species || {};
  const meta = (sp.common_name || '') +
    (sp.scientific_name ? '<br><i>' + sp.scientific_name + '</i>' : '') +
    (sp.cultivar ? " '" + sp.cultivar + "'" : '');

  const el = document.createElement('article');
  el.className = 'plant';
  el.dataset.sol = sol.state || 'unknown';
  el.innerHTML = `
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
  return el;
}
