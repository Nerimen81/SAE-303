// Ce fichier est chargé par les deux pages (dashboard et mode AR).
// On met ici tout ce qui sert aux deux, pour éviter de l'écrire en double.

// On adapte juste ces 3 lignes selon notre groupe.
const API = 'https://web-mmi2.iutbeziers.fr/~damien.marill/jardin-api';
const MON_TRACKER = 't05-sud-est'; // notre tracker : T05 Sud-est (plantes CIS-08 et CIS-09)
const PACK = '';                   // le slug du pack du jardin, on l'aura lundi soir.
                                   // tant que c'est vide, le mode AR ne peut pas démarrer.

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
  if (mesure.v === null || mesure.v === undefined) return '—';
  const nombre = mesure.v.toLocaleString('fr-FR');
  return mesure.unit ? nombre + ' ' + mesure.unit : nombre;
}

// Fabrique la carte d'une plante. On s'en sert pour le dashboard et pour le panneau AR.
function creerCarte(plant) {
  const sol = plant.soil_status || {};
  const hum = plant.latest.find((m) => m.sensor === 'soil_moisture');

  // On place le curseur de la jauge entre le min et le max de l'humidité idéale.
  let pos = 50;
  if (sol.moisture != null && sol.min != null && sol.max != null && sol.max > sol.min) {
    pos = ((sol.moisture - sol.min) / (sol.max - sol.min)) * 100;
    pos = Math.max(4, Math.min(96, pos));
  }

  // Toutes les mesures sauf l'humidité (qu'on affiche déjà en gros au-dessus).
  const lignes = plant.latest
    .filter((m) => m.sensor !== 'soil_moisture')
    .map((m) => `<div class="ligne"><dt>${m.label}</dt><dd>${formateMesure(m)}</dd></div>`)
    .join('');

  const valeurHum = hum && hum.v !== null ? hum.v.toLocaleString('fr-FR') : '—';
  const etatSol = sol.state || 'unknown';
  const texteSol = sol.label ? 'Sol ' + sol.label : 'Sol inconnu';

  const carte = document.createElement('article');
  carte.className = 'carte';
  carte.dataset.sol = etatSol; // on garde l'état du sol pour colorer la carte en CSS
  carte.innerHTML = `
    <header class="carte-tete">
      <div>
        <h2 class="nom">${plant.name}</h2>
        <p class="espece">${plant.species?.common_name ?? ''}</p>
      </div>
      <span class="badge ${etatSol}">${texteSol}</span>
    </header>

    <div class="principale">
      <span class="valeur">${valeurHum}<span class="unite">%</span></span>
      <span class="intitule">Humidité du sol</span>
    </div>

    <div class="jauge">
      <div class="jauge-piste">
        <span class="jauge-zone"></span>
        <span class="jauge-curseur" style="left:${pos}%"></span>
      </div>
      <div class="jauge-bornes">
        <span>${sol.min ?? '?'} %</span>
        <span>idéal</span>
        <span>${sol.max ?? '?'} %</span>
      </div>
    </div>

    <dl class="details">${lignes}</dl>
  `;
  return carte;
}
