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

// --- Le menu (le même sur toutes les pages) ---

// Les 4 entrées du menu : la page, le texte, et le petit dessin SVG.
const MENU = [
  { id: 'accueil', href: 'index.html', label: 'Accueil',
    svg: '<path d="M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>' },
  { id: 'cistes', href: 'plantes.html', label: 'Mes cistes',
    svg: '<circle cx="12" cy="10" r="2.4"/><path d="M12 7.6C11 5 9 4 7.5 5S6.4 8.6 9.6 10M14.4 10c3.2-1.4 3.5-4 2.1-5S13 5 12 7.6M9.6 10c-3 1.2-3.4 3.9-2 4.9s3.4.2 4.4-2.5M12 12.4c1 2.7 3 3.5 4.4 2.5s1-3.7-2-4.9M12 13v8"/>' },
  { id: 'ar', href: 'ar.html', label: 'Mode AR', classe: 'mi-ar',
    svg: '<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3"/><path d="m12 7 4 2.3v4.6L12 16l-4-2.1V9.3z"/><path d="m8 9.3 4 2.2 4-2.2M12 11.5V16"/>' },
  { id: 'evolution', href: 'index.html#evolution', label: 'Évolution',
    svg: '<path d="M4 19h16"/><path d="m5 15 4-5 4 3 6-7"/>' },
];

// Construit le menu et l'ajoute au début de la page.
// La page dit elle-même quelle entrée est active avec <body data-page="...">.
function afficherMenu() {
  const actif = document.body.dataset.page;
  const nav = document.createElement('nav');
  nav.className = 'menu';
  nav.setAttribute('aria-label', 'Menu principal');
  // Pour chaque entrée, on fabrique un lien ; celui de la page courante reçoit la classe "on".
  const liens = MENU.map((m) => `
    <a class="mi ${m.classe || ''} ${m.id === actif ? 'on' : ''}" href="${m.href}" ${m.id === actif ? 'aria-current="page"' : ''}>
      <span class="ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${m.svg}</svg></span>
      <span>${m.label}</span>
    </a>`).join('');
  nav.innerHTML = `
    <a class="menu-logo" href="index.html"><img src="img/logo_cistea.png" alt="Cistea"></a>
    ${liens}
    <div class="menu-bas"><img src="img/mascotte.png" alt=""><span>Zone T05<br>Sud-est</span></div>`;
  document.body.prepend(nav);
}
afficherMenu();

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

// Récupère toutes les ESPÈCES du jardin, avec le vrai nombre de plants de chacune.
// (On compte dans la liste /plants : le champ plant_count de /species n'est pas à jour.)
async function lireEspeces() {
  const [especes, plants] = await Promise.all([lireApi('/species'), lireApi('/plants')]);
  for (const e of especes) e.plant_count = plants.filter((p) => p.species?.slug === e.slug).length;
  return especes;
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

  // On crée une rangée plante (même format que le dashboard, pour un seul style.css).
  const el = document.createElement('div');
  el.className = 'plant';
  el.innerHTML = `
    <div class="av"><img src="${photoDe(plant.code)}" alt="${plant.name}" loading="lazy"></div>
    <div class="nm"><b>${plant.name}</b><span>${plant.code} · Sol ${sol.label ?? '?'}</span></div>
    <div class="mini"><span class="pill">${formateMesure(hum)}</span><span class="pill">${formateMesure(temp)}</span></div>
  `;
  return el;
}
