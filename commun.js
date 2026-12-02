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

// --- File d'attente : on ne lance PAS trop de requêtes en même temps ---
// L'API du jardin limite le débit : si on envoie 12 requêtes d'un coup, elle
// répond 429 (Too Many Requests) et le dashboard plante. On limite donc à 3
// requêtes simultanées, et on réessaie en cas de 429 (petite pause qui augmente).
let _actifs = 0;
const _file = [];
function _attendrePlace() {
  if (_actifs < 3) return Promise.resolve();
  return new Promise((resoudre) => _file.push(resoudre));
}
function _libererPlace() {
  _actifs--;
  const suivant = _file.shift();
  if (suivant) suivant();
}
const _pause = (ms) => new Promise((r) => setTimeout(r, ms));

// "async" = cette fonction fait quelque chose qui prend un peu de temps (attendre l'API).
async function lireApi(chemin) {
  await _attendrePlace();
  _actifs++;
  try {
    for (let essai = 0; ; essai++) {
      const reponse = await fetch(API + chemin);
      // Trop de requêtes : on patiente puis on réessaie (jusqu'à 4 fois).
      if (reponse.status === 429 && essai < 4) { await _pause(500 * (essai + 1)); continue; }
      if (!reponse.ok) throw new Error(chemin + ' a répondu ' + reponse.status);
      const json = await reponse.json();
      return json.data;
    }
  } finally {
    _libererPlace();
  }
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
// Cette fonction est PARTAGÉE : le dashboard ET le panneau du mode AR l'utilisent
// (comme ça il n'y a qu'un seul style de carte à maintenir).
function creerCarte(plant) {
  // On récupère l'état du sol (ok/sec/humide). "|| {}" évite une erreur s'il est absent.
  const sol = plant.soil_status || {};
  // On cherche l'humidité et la température parmi les dernières mesures de la plante.
  const hum = plant.latest.find((m) => m.sensor === 'soil_moisture');
  const temp = plant.latest.find((m) => m.sensor === 'soil_temperature');
  // Le nom latin de l'espèce (ex. "Cistus creticus 'Bali'").
  const sp = plant.species || {};
  const latin = sp.display_name || sp.scientific_name || sp.common_name || '';
  // La vraie photo Wikimedia de l'API (repli sur une image locale si absente).
  const photo = (sp.photo && sp.photo.thumbnails && (sp.photo.thumbnails['320'] || sp.photo.file_url)) || photoDe(plant.code);

  // "classe d'état" : sert à colorer la pastille (vert = ok, orange = sec, bleu = humide).
  const classeEtat = 'state-' + (sol.state || 'unknown');

  // On crée la carte plante (photo en haut + infos en bas), stylée dans style.css.
  const el = document.createElement('div');
  el.className = 'pcard';
  el.innerHTML = `
    <div class="pcard-top">
      <span class="pchip ${classeEtat}">Sol ${sol.label ?? '?'}</span>
      <img class="pcard-photo" src="${photo}" alt="${plant.name}" loading="lazy">
    </div>
    <div class="pcard-body">
      <div class="nm">${plant.name}</div>
      <div class="sci">${latin}</div>
      <div class="chips">
        <span class="chip">${icone('soil_moisture')}${formateMesure(hum)}</span>
        <span class="chip">${icone('soil_temperature')}${formateMesure(temp)}</span>
      </div>
    </div>
  `;
  return el;
}
