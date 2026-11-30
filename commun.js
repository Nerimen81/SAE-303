// commun.js — code partagé par le tableau de bord (dashboard.js) et le mode AR (ar.js).
// Les 3 constantes ci-dessous sont les SEULES lignes à adapter à votre groupe.

const API = 'https://web-mmi2.iutbeziers.fr/~damien.marill/jardin-api';
const MON_TRACKER = 't05-sud-est'; // le slug de NOTRE tracker (T05 · Sud-est → CIS-08, CIS-09)
const PACK = '';                   // ⏳ le slug du pack du jardin : donné lundi soir (page des trackers).
                                   //    Tant qu'il est vide, le mode AR ne peut pas démarrer.

// Lit une route de l'API et renvoie le contenu de "data".
async function lireApi(chemin) {
  const reponse = await fetch(API + chemin);
  if (!reponse.ok) throw new Error(chemin + ' a répondu ' + reponse.status);
  const json = await reponse.json();
  return json.data;
}

// Récupère la fiche complète de chaque plant (mesures + état du sol), en parallèle.
function lirePlants(plants) {
  return Promise.all(plants.map((plant) => lireApi('/plants/' + plant.code)));
}

// Formate un nombre à la française (15.2 -> "15,2"), ou un tiret si la mesure est absente.
function formateMesure(mesure) {
  if (mesure.v === null || mesure.v === undefined) return '—';
  const nombre = mesure.v.toLocaleString('fr-FR');
  return mesure.unit ? nombre + ' ' + mesure.unit : nombre;
}

// Une carte HTML par plant — design "Planis", utilisée par le dashboard ET par le panneau AR.
function creerCarte(plant) {
  const sol = plant.soil_status || {};
  const hum = plant.latest.find((m) => m.sensor === 'soil_moisture');

  // Position du curseur sur la jauge (entre min et max).
  let pos = 50;
  if (sol.moisture != null && sol.min != null && sol.max != null && sol.max > sol.min) {
    pos = ((sol.moisture - sol.min) / (sol.max - sol.min)) * 100;
    pos = Math.max(4, Math.min(96, pos));
  }

  const lignes = plant.latest
    .filter((m) => m.sensor !== 'soil_moisture')
    .map((m) => `<div class="ligne"><dt>${m.label}</dt><dd>${formateMesure(m)}</dd></div>`)
    .join('');

  const valeurHum = hum && hum.v !== null ? hum.v.toLocaleString('fr-FR') : '—';
  const etatSol = sol.state || 'unknown';
  const texteSol = sol.label ? 'Sol ' + sol.label : 'Sol inconnu';

  const carte = document.createElement('article');
  carte.className = 'carte';
  carte.dataset.sol = etatSol; // sert à colorer la carte en CSS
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
