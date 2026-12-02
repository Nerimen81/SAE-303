// ===================================================================
// plantes.js
// La page "Vos cistes" : une fiche complète par plante de notre tracker
// (photo, état du sol, toutes les mesures, infos sur l'espèce).
// Les fonctions lireApi, lirePlants, photoDe, formateMesure viennent de commun.js.
// ===================================================================

const fichesEl = document.querySelector('#fiches');

// Trouve une mesure par son type dans les dernières mesures d'une plante.
const mesure = (p, sensor) => p.latest.find((m) => m.sensor === sensor);

// Fabrique la fiche d'une plante.
function creerFiche(p) {
  const sol = p.soil_status || {};
  const sp = p.species || {};
  const hum = mesure(p, 'soil_moisture');
  // Position du curseur sur la jauge (même calcul que le tableau de bord).
  let pos = 46;
  if (hum && hum.v != null) pos = Math.max(4, Math.min(96, 16 + (hum.v - 5) / 20 * 66));
  // Date de la dernière mesure, à l'heure de Paris.
  const quand = hum ? new Date(hum.t).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' }) : '—';
  const photo = sp.photo;

  const el = document.createElement('article');
  el.className = 'card fiche';
  el.id = p.code;   // permet d'arriver directement sur la fiche avec plantes.html#CIS-08
  el.innerHTML = `
    <div class="fiche-tete fleuri">
      <img class="fleur" src="${photoDe(p.code)}" alt="">
      <span class="kicker">${p.code} · ${p.status || ''}</span>
      <h2>${p.name}</h2>
      <p class="meta">${sp.common_name || ''}${sp.cultivar ? " '" + sp.cultivar + "'" : ''}<br><i>${sp.scientific_name || ''}</i></p>
      <span class="badge ${sol.state === 'ok' ? '' : 'calme'}">Sol ${sol.label ?? '?'}</span>
    </div>
    <div class="fiche-corps">
      <div class="bloc">
        <div class="titre-carte"><b><svg viewBox="0 0 24 24" fill="#5aa9e6"><path d="M12 2s7 8 7 13a7 7 0 01-14 0c0-5 7-13 7-13z"/></svg>Humidité du sol</b><span class="legende">${quand}</span></div>
        <div class="big" style="margin-top:10px">${hum && hum.v != null ? hum.v.toLocaleString('fr-FR') : '—'}<i>%</i></div>
        <div class="track"><div class="cur" style="left:${pos}%"></div></div>
        <div class="leg"><span>Sec</span><span class="mid">Idéal ${sol.min ?? 5} – ${sol.max ?? 25} %</span><span>Humide</span></div>
      </div>
      <div class="tuiles">
        <div class="tuile"><div class="k">Température du sol</div><div class="v">${formateMesure(mesure(p, 'soil_temperature'))}</div></div>
        <div class="tuile"><div class="k">Conductivité</div><div class="v">${formateMesure(mesure(p, 'soil_EC'))}</div></div>
        <div class="tuile"><div class="k">Eau du sol (EC)</div><div class="v">${formateMesure(mesure(p, 'soil_pore_EC'))}</div></div>
        <div class="tuile"><div class="k">Permittivité</div><div class="v">${formateMesure(mesure(p, 'epsilon'))}</div></div>
      </div>
      <div class="espece">
        ${photo ? `<img src="${photo.thumbnails?.['320'] || photo.file_url}" alt="${photo.alt_text || ''}" loading="lazy">` : ''}
        <p>${p.location?.note || ''}<br>Sonde : ${p.device?.name || '—'}
          ${photo ? `<small>${photo.attribution || ''}</small>` : ''}</p>
      </div>
    </div>`;
  return el;
}

// Les mois (courts) pour la période de floraison.
const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

// Fabrique la carte d'une espèce du jardin : même mise en page que les fiches (fond fleuri + fleur).
function creerCarteEspece(e) {
  const fl = e.flowering;
  const photo = e.photo;
  const el = document.createElement('article');
  el.className = 'card fiche';
  el.id = e.slug;   // plantes.html#lomelosia-cretica arrive directement sur la carte
  el.innerHTML = `
    <div class="fiche-tete fleuri">
      ${photo ? `<img class="fleur rond" src="${photo.thumbnails?.['320'] || photo.file_url}" alt="${photo.alt_text || e.common_name}" loading="lazy">` : ''}
      <span class="kicker">${e.plant_count} plant${e.plant_count > 1 ? 's' : ''} au jardin</span>
      <h2>${e.common_name}</h2>
      <p class="meta"><i>${e.display_name}</i><br>${e.family || ''}</p>
      ${fl ? `<span class="badge">Floraison ${MOIS[fl.start_month - 1]} → ${MOIS[fl.end_month - 1]}</span>` : ''}
    </div>
    <div class="fiche-corps">
      <p class="resume">${e.summary || ''}</p>
      <div class="tuiles">
        <div class="tuile"><div class="k">Type</div><div class="v petit">${e.plant_type || '—'}</div></div>
        <div class="tuile"><div class="k">Feuillage</div><div class="v petit">${e.foliage || '—'}</div></div>
      </div>
      <div class="tuile"><div class="k">Couleurs des fleurs</div><div class="v petit">${e.flower_colors || '—'}</div></div>
      ${photo ? `<small class="legende">${photo.attribution || ''}</small>` : ''}
    </div>`;
  return el;
}

// Les espèces ne changent pas : on les charge une seule fois.
async function chargerEspeces() {
  try {
    const especes = await lireEspeces();
    document.querySelector('#nb-especes').textContent = especes.length + ' espèces · ' +
      especes.reduce((n, e) => n + (e.plant_count || 0), 0) + ' plants';
    document.querySelector('#especes').replaceChildren(...especes.map(creerCarteEspece));
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  } catch (e) {
    document.querySelector('#especes').innerHTML = '<p class="vide">Fleurs du jardin indisponibles pour le moment.</p>';
  }
}
chargerEspeces();

let premierChargement = true;
async function charger() {
  try {
    const tracker = await lireApi('/ar/trackers/' + MON_TRACKER);
    const plants = await lirePlants(tracker.plants);
    document.querySelector('#sub').textContent = `Zone ${tracker.name} · ${plants.length} plante${plants.length > 1 ? 's' : ''} suivie${plants.length > 1 ? 's' : ''} par le capteur`;
    document.querySelector('#maj').textContent = 'Mesures en direct';
    fichesEl.replaceChildren(...plants.map(creerFiche));
    // Si on arrive avec #CIS-08 dans l'adresse, on fait défiler jusqu'à la bonne fiche.
    // (seulement la 1re fois, sinon le rafraîchissement ferait sauter la page)
    if (premierChargement && location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
    premierChargement = false;
  } catch (e) {
    fichesEl.innerHTML = '<p class="vide">Fiches indisponibles pour le moment.</p>';
  }
}

charger();
setInterval(charger, 60 * 1000);
