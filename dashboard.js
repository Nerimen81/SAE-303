// Tableau de bord — récupère les mesures de l'API et les affiche.
// Dépend de config.js (CONFIG.API, CONFIG.PLANTES).

const etat = document.querySelector("#etat");
const grille = document.querySelector("#plantes");

// Formate un nombre à la française (15.2 -> "15,2"), ou un tiret si absent.
function formate(m) {
  if (m.v === null || m.v === undefined) return "—";
  const nombre = m.v.toLocaleString("fr-FR");
  return m.unit ? `${nombre} ${m.unit}` : nombre;
}

// Récupère une plante : .../plants/{code}
async function chargerPlante(code) {
  const res = await fetch(`${CONFIG.API}/plants/${code}`);
  if (!res.ok) throw new Error(`${code} : ${res.status}`);
  const json = await res.json();
  return json.data;
}

// Construit la carte d'une plante.
function carte(p) {
  const hum = p.latest.find(m => m.sensor === "soil_moisture");
  const sol = p.soil_status || {};

  // Position du curseur sur la jauge (entre min et max)
  let pos = 50;
  if (sol.moisture != null && sol.min != null && sol.max != null && sol.max > sol.min) {
    pos = ((sol.moisture - sol.min) / (sol.max - sol.min)) * 100;
    pos = Math.max(4, Math.min(96, pos));
  }

  // Les autres mesures (tout sauf l'humidité, déjà en grand)
  const lignes = p.latest
    .filter(m => m.sensor !== "soil_moisture")
    .map(m => `<div class="ligne"><dt>${m.label}</dt><dd>${formate(m)}</dd></div>`)
    .join("");

  const etatSol = sol.state || "unknown";
  const texteSol = sol.label ? `Sol ${sol.label}` : "Sol inconnu";
  const valeurHum = hum && hum.v !== null ? hum.v.toLocaleString("fr-FR") : "—";

  const article = document.createElement("article");
  article.className = "carte";
  article.innerHTML = `
    <header class="carte-tete">
      <div>
        <h2 class="nom">${p.name}</h2>
        <p class="espece">${p.species?.common_name ?? ""}</p>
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
        <span>${sol.min ?? "?"} %</span>
        <span>idéal</span>
        <span>${sol.max ?? "?"} %</span>
      </div>
    </div>

    <dl class="details">${lignes}</dl>

    <p class="lieu">${p.tracker?.name ?? p.location?.note ?? ""}</p>
  `;
  return article;
}

// Lance tout.
async function demarrer() {
  if (!CONFIG.PLANTES || CONFIG.PLANTES.length === 0) {
    etat.textContent = "Ajoutez des codes de plantes dans config.js (PLANTES).";
    return;
  }
  try {
    const plantes = await Promise.all(CONFIG.PLANTES.map(chargerPlante));
    grille.innerHTML = "";
    plantes.forEach(p => grille.appendChild(carte(p)));
    etat.textContent = `${plantes.length} plante${plantes.length > 1 ? "s" : ""} — mesures du jardin en direct`;
  } catch (e) {
    etat.className = "etat erreur";
    etat.textContent = "Erreur de chargement : " + e.message;
  }
}

demarrer();
