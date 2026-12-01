// Prototype desktop : remplit le tableau de bord avec les vraies données.
// Dépend de commun.js (lireApi, lirePlants, formateMesure, MON_TRACKER, photoDe).

const $ = (sel) => document.querySelector(sel);

// L'horloge en haut à droite.
function majHorloge() {
  $('#clock').textContent = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}

// Moyenne d'une mesure sur toutes les plantes.
function moyenne(plants, sensor) {
  const vals = plants.map((p) => p.latest.find((m) => m.sensor === sensor))
    .filter((m) => m && m.v != null).map((m) => m.v);
  if (!vals.length) return null;
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}

// "il y a X min" d'après la mesure la plus récente.
function fraicheur(plants) {
  let recent = 0;
  for (const p of plants) for (const m of p.latest) { const t = Date.parse(m.t); if (t > recent) recent = t; }
  if (!recent) return 'en direct';
  const min = Math.round((Date.now() - recent) / 60000);
  if (min <= 1) return "à l'instant";
  if (min < 60) return 'il y a ' + min + ' min';
  return 'il y a ' + Math.round(min / 60) + ' h';
}

// Dessine la courbe d'humidité sur 24 h (SVG en aire).
function dessinerChart(points) {
  const vals = points.map((p) => p.v).filter((v) => v != null);
  if (!vals.length) { $('#chart').innerHTML = ''; return; }
  const W = 400, H = 120, pad = 6;
  let min = Math.min(...vals), max = Math.max(...vals);
  if (min === max) { min -= 1; max += 1; }
  const n = points.length;
  const x = (i) => pad + i * (W - 2 * pad) / (n - 1);
  const y = (v) => H - pad - (v - min) / (max - min) * (H - 2 * pad);
  const pts = points.map((p, i) => x(i).toFixed(1) + ' ' + y(p.v == null ? min : p.v).toFixed(1));
  const aire = `M${x(0).toFixed(1)} ${H} L` + pts.join(' L') + ` L${x(n - 1).toFixed(1)} ${H} Z`;
  $('#chart').innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">
    <defs><linearGradient id="gc" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#e85a28" stop-opacity=".4"/>
      <stop offset="1" stop-color="#e85a28" stop-opacity="0"/></linearGradient></defs>
    <path d="${aire}" fill="url(#gc)"/>
    <path d="M${pts.join(' L')}" fill="none" stroke="#e85a28" stroke-width="2.5"
      vector-effect="non-scaling-stroke" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
}

// L'état du sol le plus "inquiétant" parmi les plantes (pour les conseils + la mascotte).
function etatGlobal(plants) {
  const etats = plants.map((p) => (p.soil_status || {}).state);
  if (etats.includes('dry')) return 'dry';
  if (etats.includes('wet')) return 'wet';
  if (etats.every((e) => e === 'ok')) return 'ok';
  return 'unknown';
}

// Un conseil et une bulle de mascotte selon l'état du sol.
function textesSelonEtat(etat, plants) {
  const sec = plants.find((p) => (p.soil_status || {}).state === 'dry');
  if (etat === 'dry') return { conseil: `Le sol est un peu sec, pense à arroser ta ${sec ? sec.name : 'plante'} !`, bulle: "J'ai un peu soif…" };
  if (etat === 'wet') return { conseil: 'Le sol est bien gorgé d\'eau, laisse-le sécher un peu.', bulle: 'Un peu trop d\'eau…' };
  if (etat === 'ok') return { conseil: 'Tout est au vert aujourd\'hui, continue comme ça !', bulle: 'Tout va bien aujourd\'hui !' };
  return { conseil: 'Pas de nouvelles des sondes pour le moment.', bulle: 'Hmm… pas de nouvelles.' };
}

// Une "santé" du jardin en % (combien de plantes ont un sol correct).
function sante(plants) {
  if (!plants.length) return 0;
  const score = plants.reduce((s, p) => {
    const e = (p.soil_status || {}).state;
    return s + (e === 'ok' ? 100 : e === 'unknown' ? 0 : 55);
  }, 0);
  return Math.round(score / plants.length);
}

// Un onglet (chip) de filtre.
function faireChip(txt, actif) {
  const b = document.createElement('button');
  b.className = 'chip' + (actif ? ' on' : '');
  b.textContent = txt;
  b.addEventListener('click', () => {
    document.querySelectorAll('#chips .chip').forEach((c) => c.classList.remove('on'));
    b.classList.add('on');
  });
  return b;
}

// Une rangée de plante.
function lignePlante(p) {
  const sol = p.soil_status || {};
  const hum = p.latest.find((m) => m.sensor === 'soil_moisture');
  const temp = p.latest.find((m) => m.sensor === 'soil_temperature');
  const sp = p.species || {};
  const el = document.createElement('div');
  el.className = 'plant';
  el.innerHTML = `
    <img src="${photoDe(p.code)}" alt="${p.name}" loading="lazy">
    <div class="pi"><div class="pn">${p.name}</div><div class="pm">${p.code} · ${sp.common_name ?? ''}</div></div>
    <div class="pv"><span class="st">${formateMesure(hum)}</span><span class="st">${formateMesure(temp)}</span></div>`;
  return el;
}

// Charge tout depuis l'API et remplit la page.
async function charger() {
  try {
    const tracker = await lireApi('/ar/trackers/' + MON_TRACKER);
    const plants = await lirePlants(tracker.plants);
    const device = plants[0]?.device?.device_id;

    // Carte gauche
    $('#zone').textContent = 'Zone ' + tracker.name + ' · ' + fraicheur(plants);
    $('#chips').replaceChildren(faireChip('Tout', true), ...plants.map((p) => faireChip(p.name, false)));
    $('#plantes').replaceChildren(...plants.map(lignePlante));

    // Humidité + température (moyennes)
    const h = moyenne(plants, 'soil_moisture');
    const t = moyenne(plants, 'soil_temperature');
    $('#hum').innerHTML = (h == null ? '—' : h.toLocaleString('fr-FR', { maximumFractionDigits: 1 })) + '<small> %</small>';
    $('#temp').textContent = (t == null ? '—' : t.toLocaleString('fr-FR', { maximumFractionDigits: 1 })) + ' °C';

    // Conseils + mascotte selon l'état du sol
    const etat = etatGlobal(plants);
    const txt = textesSelonEtat(etat, plants);
    $('#conseil').textContent = txt.conseil;
    $('#bubble').textContent = txt.bulle;

    // Santé du jardin
    const s = sante(plants);
    $('#sante').textContent = s + ' %';
    $('#sante-bar').style.width = s + '%';
    $('#sante-sub').textContent = s >= 80 ? 'Tes plantes vont bien.' : s >= 50 ? 'À surveiller un peu.' : 'Elles ont besoin de toi.';

    // Graphique 24 h
    if (device) {
      const serie = await lireApi(`/devices/${device}/measurements?metric=soil_moisture&from=-24h&interval=1h`);
      dessinerChart(serie.points || []);
    }
  } catch (e) {
    $('#conseil').textContent = 'Erreur de chargement : ' + e.message;
  }
}

// --- Petites interactions (prototype) ---
// Cocher / décocher une action.
document.querySelectorAll('.act').forEach((a) => a.addEventListener('click', () => a.classList.toggle('done')));
// Choisir une action rapide.
document.querySelectorAll('.rapid .r').forEach((r) => r.addEventListener('click', () => {
  document.querySelectorAll('.rapid .r').forEach((x) => x.classList.remove('on'));
  r.classList.add('on');
}));

majHorloge();
setInterval(majHorloge, 30 * 1000);
charger();
setInterval(charger, 60 * 1000); // les sondes ne mesurent pas plus souvent
