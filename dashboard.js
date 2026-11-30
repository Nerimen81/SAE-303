// Tableau de bord — récupère les mesures de l'API et les affiche.
// Dépend de config.js (CONFIG.API, CONFIG.PLANTES).

const etat = document.querySelector("#etat");
const grille = document.querySelector("#plantes");

// Affiche une valeur, ou un tiret si elle est absente (null).
function valeur(m) {
  if (m.v === null || m.v === undefined) return "—";
  const unite = m.unit ? " " + m.unit : "";
  return m.v + unite;
}

// Récupère une plante : .../plants/{code}
async function chargerPlante(code) {
  const res = await fetch(`${CONFIG.API}/plants/${code}`);
  if (!res.ok) throw new Error(`${code} : ${res.status}`);
  const json = await res.json();
  return json.data;
}

// Construit la carte HTML d'une plante.
function carte(p) {
  const hum = p.latest.find(m => m.sensor === "soil_moisture");
  const sol = p.soil_status || {};

  // Position du curseur sur la barre (entre min et max)
  let pos = 50;
  if (sol.moisture != null && sol.min != null && sol.max != null && sol.max > sol.min) {
    pos = ((sol.moisture - sol.min) / (sol.max - sol.min)) * 100;
    pos = Math.max(0, Math.min(100, pos));
  }

  // Les autres mesures (tout sauf l'humidité, déjà en gros)
  const autres = p.latest
    .filter(m => m.sensor !== "soil_moisture")
    .map(m => `<li><span>${m.label}</span><span>${valeur(m)}</span></li>`)
    .join("");

  const badgeClasse = sol.state || "unknown";
  const badgeTexte = sol.label ? `Sol ${sol.label}` : "Sol inconnu";
  const humTexte = hum ? valeur(hum) : "—";

  const div = document.createElement("div");
  div.className = "carte";
  div.innerHTML = `
    <div class="nom">${p.name}</div>
    <div class="espece">${p.species?.common_name ?? ""} · ${p.location?.note ?? ""}</div>

    <div class="hero">
      <div class="chiffre">${hum && hum.v !== null ? hum.v : "—"}<small> %</small></div>
      <span class="badge ${badgeClasse}">${badgeTexte}</span>
    </div>
    <div class="label-hum">Humidité du sol</div>

    <div class="barre">
      <div class="curseur" style="left:${pos}%"></div>
    </div>
    <div class="bornes">
      <span>${sol.min ?? "?"} %</span>
      <span>${sol.max ?? "?"} %</span>
    </div>

    <ul class="autres">${autres}</ul>
  `;
  return div;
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
    etat.textContent = `${plantes.length} plante(s) · mesures du jardin en direct`;
  } catch (e) {
    etat.className = "etat erreur";
    etat.textContent = "Erreur de chargement : " + e.message;
  }
}

demarrer();
