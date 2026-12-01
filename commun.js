// ===================================================================
// commun.js
// Ce fichier est chargé par les DEUX pages (le dashboard et le mode AR).
// On y met tout ce qui sert aux deux, pour ne pas écrire le même code deux fois.
// ===================================================================

// --- Les 3 réglages de notre groupe (les seules lignes à changer) ---

// L'adresse de base de l'API du jardin. Toutes nos demandes commencent par là.
const API = 'https://web-mmi2.iutbeziers.fr/~damien.marill/jardin-api';

// Le "slug" (identifiant texte) de NOTRE tracker. Le nôtre : T05 Sud-est.
const MON_TRACKER = 't05-sud-est';

// Le slug du "pack" (le fichier qui regroupe tous les trackers pour l'AR).
// Vide pour l'instant : on l'aura quand les profs l'auront compilé.
const PACK = 'jardin';

// --- Les photos des plantes ---

// Un dictionnaire : à chaque code de plante on associe une image.
const PHOTOS = { 'CIS-08': 'img/cistus_magenta.png', 'CIS-09': 'img/cistus_pink.png' };

// Renvoie la photo d'une plante à partir de son code.
// Le "|| 'img/garrigue.jpg'" = si le code n'est pas dans la liste, on met une photo par défaut.
function photoDe(code) {
  return PHOTOS[code] || 'img/cistus_pink.png';
}

// --- Aller chercher des données dans l'API ---

// "async" = cette fonction fait quelque chose qui prend un peu de temps (attendre l'API).
async function lireApi(chemin) {
  // On envoie la demande à l'API et on ATTEND la réponse ("await").
  const reponse = await fetch(API + chemin);
  // Si l'API a renvoyé une erreur (adresse fausse, etc.), on arrête et on prévient.
  if (!reponse.ok) throw new Error(chemin + ' a répondu ' + reponse.status);
  // La réponse est du texte JSON : on le transforme en objet utilisable.
  const json = await reponse.json();
  // On renvoie seulement la partie "data" (le reste ne nous sert pas).
  return json.data;
}

// Récupère la fiche complète de PLUSIEURS plantes en même temps.
// Promise.all = on lance toutes les demandes d'un coup et on attend qu'elles finissent toutes.
// C'est plus rapide que de les faire une par une.
function lirePlants(plants) {
  return Promise.all(plants.map((plant) => lireApi('/plants/' + plant.code)));
}

// --- Afficher une mesure proprement ---

// Transforme une mesure en texte lisible (ex. 15.2 -> "15,2 %").
function formateMesure(mesure) {
  // Si la sonde n'a rien envoyé (valeur absente), on affiche un tiret au lieu de "null".
  if (!mesure || mesure.v === null || mesure.v === undefined) return '—';
  // toLocaleString('fr-FR') met le nombre au format français (la virgule au lieu du point).
  const nombre = mesure.v.toLocaleString('fr-FR');
  // On ajoute l'unité (%, °C...) s'il y en a une.
  return mesure.unit ? nombre + ' ' + mesure.unit : nombre;
}

// --- Les petites icônes (dessinées en SVG, pas des emojis) ---

// Renvoie le dessin SVG qui correspond à un type de mesure (pour les indicateurs du dashboard).
function icone(sensor) {
  // Selon le "sensor", on choisit le bon dessin dans cette liste.
  const d = {
    soil_moisture: '<path d="M12 3c3 4 6 7 6 11a6 6 0 0 1-12 0c0-4 3-7 6-11z"/>',
    soil_temperature: '<path d="M14 14.8V5a2 2 0 0 0-4 0v9.8a4 4 0 1 0 4 0z"/><path d="M12 9v6"/>',
    soil_EC: '<path d="M13 2 4 14h7l-1 8 9-12h-7l1-8z"/>',
    soil_pore_EC: '<path d="M3 8c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/><path d="M3 14c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/>',
    epsilon: '<circle cx="12" cy="12" r="3.2"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21"/>',
  }[sensor] || '<path d="M11 20c-4-1-7-5-7-10 5 0 9 2 10 7"/>'; // dessin par défaut (une feuille)
  // On entoure le dessin d'une balise <svg> et on renvoie le tout.
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + d + '</svg>';
}

// Les deux petites icônes des cartes plante : une goutte bleue et un thermomètre orange.
const ICONE_GOUTTE = '<svg viewBox="0 0 24 24" fill="#5aa9e6"><path d="M12 2s7 8 7 13a7 7 0 0 1-14 0c0-5 7-13 7-13z"/></svg>';
const ICONE_TEMP = '<svg viewBox="0 0 24 24" fill="none" stroke="#e85a28" stroke-width="2.4"><path d="M12 3v10"/><circle cx="12" cy="17" r="3"/></svg>';

// --- Fabriquer la carte d'une plante ---
// Cette fonction est PARTAGÉE : le dashboard ET le panneau du mode AR l'utilisent.
function creerCarte(plant) {
  // On récupère l'état du sol (ok/sec/humide). "|| {}" évite une erreur s'il est absent.
  const sol = plant.soil_status || {};
  // On cherche la mesure d'humidité parmi les dernières mesures de la plante.
  const hum = plant.latest.find((m) => m.sensor === 'soil_moisture');
  // Pareil pour la température.
  const temp = plant.latest.find((m) => m.sensor === 'soil_temperature');
  // Les infos de l'espèce (nom commun, nom latin, variété).
  const sp = plant.species || {};
  // On construit la ligne "espèce" : nom commun + nom latin en italique + variété.
  const meta = (sp.common_name || '') +
    (sp.scientific_name ? '<br><i>' + sp.scientific_name + '</i>' : '') +
    (sp.cultivar ? " '" + sp.cultivar + "'" : '');

  // On crée un bloc HTML vide (une "carte").
  const el = document.createElement('article');
  el.className = 'plant';
  // On garde l'état du sol dans un attribut, pour pouvoir colorer la carte en CSS.
  el.dataset.sol = sol.state || 'unknown';
  // On remplit la carte : photo, nom, espèce, et les 2 mesures.
  // Les ${...} veulent dire "mets ici la vraie valeur".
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
  // On renvoie la carte finie, prête à être mise dans la page.
  return el;
}
