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


// Fabrique la carte d'une espèce du jardin : même mise en page que les fiches de nos cistes
// (fond fleuri + fleur DÉTOURÉE posée à droite).
function creerCarteEspece(e) {
  const fl = e.flowering;
  const photo = e.photo;
  const el = document.createElement('article');
  el.className = 'card fiche espece-carte';
  el.id = e.slug;                       // plantes.html#lomelosia-cretica arrive directement sur la carte
  el.dataset.type = e.plant_type || ''; // sert aux filtres
  el.innerHTML = `
    <div class="fiche-tete fleuri">
      <img class="fleur" src="${fleurDe(e.slug)}" alt="${e.common_name}" loading="lazy">
      <span class="kicker">${e.plant_count} plant${e.plant_count > 1 ? 's' : ''} au jardin</span>
      <h2>${e.common_name}</h2>
      <p class="meta"><i>${e.display_name}</i></p>
      ${fl ? `<span class="badge ${enFleur(fl, moisActuel()) ? '' : 'calme'}">${enFleur(fl, moisActuel()) ? 'En fleur' : 'Floraison'} ${MOIS[fl.start_month - 1]} → ${MOIS[fl.end_month - 1]}</span>` : ''}
    </div>
    <div class="fiche-corps">
      <div class="tuiles trois">
        <div class="tuile"><div class="k">Type</div><div class="v petit">${e.plant_type || '—'}</div></div>
        <div class="tuile"><div class="k">Feuillage</div><div class="v petit">${e.foliage || '—'}</div></div>
        <div class="tuile"><div class="k">Famille</div><div class="v petit">${e.family || '—'}</div></div>
      </div>
      <div class="couleurs"><span class="k">Fleurs</span> ${(e.flower_colors || '—').split(/[,;]/)[0].trim()}</div>
      <p class="resume">${e.summary || ''}</p>
      ${photo ? `<small class="legende">${photo.attribution || ''} (détourée)</small>` : ''}
    </div>`;
  return el;
}

// Les filtres au-dessus des fiches : Toutes / Arbustes / Succulentes / ...
function creerFiltres(especes) {
  const types = [...new Set(especes.map((e) => e.plant_type).filter(Boolean))];
  const zone = document.querySelector('#filtres');
  const bouton = (label, type) => {
    const b = document.createElement('button');
    b.textContent = label + ' (' + (type ? especes.filter((e) => e.plant_type === type).length : especes.length) + ')';
    b.className = type ? '' : 'on';
    b.addEventListener('click', () => {
      zone.querySelectorAll('button').forEach((x) => x.classList.remove('on'));
      b.classList.add('on');
      // On cache les cartes qui ne sont pas du type choisi.
      document.querySelectorAll('.espece-carte').forEach((c) => { c.hidden = type && c.dataset.type !== type; });
    });
    return b;
  };
  zone.replaceChildren(bouton('Toutes', ''), ...types.map((t) => bouton(t[0].toUpperCase() + t.slice(1) + 's', t)));
}

// Les espèces ne changent pas : on les charge une seule fois.
async function chargerEspeces() {
  try {
    const especes = await lireEspeces();
    // Rangées : d'abord celles en fleur, puis par nombre de plants au jardin.
    const m = moisActuel();
    especes.sort((a, b) => (enFleur(b.flowering, m) - enFleur(a.flowering, m)) || b.plant_count - a.plant_count);
    document.querySelector('#nb-especes').textContent = especes.length + ' espèces · ' +
      especes.reduce((n, e) => n + (e.plant_count || 0), 0) + ' plants';
    creerFiltres(especes);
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

// ===================================================================
// Le jardin par zone : les 3 sondes du jardin, avec toutes leurs plantes.
// Chaque sonde mesure le sol d'une zone : ses plantes partagent donc le même état.
// ===================================================================
const SONDES = ['capteur-jardin-sol1', 'capteur-jardin-sol2', 'capteur-jardin-sol3'];
const ETAT_ZONE = { ok: 'Sol correct', dry: 'À arroser', wet: 'Trop humide', unknown: 'Inconnu' };
// Même règle que l'API : l'idéal est entre 5 et 25 % d'humidité.
const etatHumidite = (h) => h == null ? 'unknown' : h < 5 ? 'dry' : h > 25 ? 'wet' : 'ok';

function creerZone(d) {
  const mesure = (s) => (d.latest || []).find((m) => m.sensor === s);
  const hum = mesure('soil_moisture')?.v, temp = mesure('soil_temperature')?.v;
  const etat = etatHumidite(hum);
  const plants = d.plants || [];
  // Est-ce la zone de NOS cistes ? (sa carte est mise en avant)
  const notre = plants.some((p) => p.code === 'CIS-08');
  const el = document.createElement('article');
  el.className = 'card zone' + (notre ? ' notre' : '');
  el.innerHTML = `
    <div class="titre-carte"><b>${d.name || d.slug}</b>${notre ? '<span class="badge">Ta zone</span>' : ''}</div>
    <div class="zone-chiffres">
      <div><span class="legende">Humidité</span><b>${fmt(hum)} %</b></div>
      <div><span class="legende">Sol</span><b>${fmt(temp)} °C</b></div>
      <div><span class="legende">Plantes</span><b>${plants.length}</b></div>
    </div>
    <p class="zone-etat etat e-${etat}">${ETAT_ZONE[etat]}</p>
    <details>
      <summary>Voir les ${plants.length} plantes</summary>
      <ul class="zone-liste">${plants.map((p) => `<li><b>${p.name}</b> <span>${p.code}</span></li>`).join('')}</ul>
    </details>`;
  return el;
}

async function chargerZones() {
  try {
    const sondes = await Promise.all(SONDES.map((id) => lireApi('/devices/' + id)));
    const total = sondes.reduce((n, d) => n + (d.plants || []).length, 0);
    document.querySelector('#nb-zones').textContent = `${sondes.length} sondes · ${total} plantes`;
    document.querySelector('#zones').replaceChildren(...sondes.map(creerZone));
  } catch (e) {
    document.querySelector('#zones').innerHTML = '<p class="vide">Zones indisponibles pour le moment.</p>';
  }
}
chargerZones();
