// Remplit la page avec les vraies données : zone, indicateurs clés, graphique 24 h, plantes.
// Dépend de commun.js (lireApi, lirePlants, formateMesure, icone, creerCarte).

const zoneEl = document.querySelector('#zone');
const kpisEl = document.querySelector('#kpis');
const chartEl = document.querySelector('#chart');
const plantsEl = document.querySelector('#plants');
const toggleEl = document.querySelector('#toggle');
const axeDebut = document.querySelector('#axe-debut');
const axeFin = document.querySelector('#axe-fin');

let series = {};
let metricActive = 'soil_moisture';
const COULEUR = { soil_moisture: '#5aa9e6', soil_temperature: '#e85a28' };

function moyenne(plants, sensor) {
  const vals = plants.map((p) => p.latest.find((m) => m.sensor === sensor))
    .filter((m) => m && m.v != null).map((m) => m.v);
  if (!vals.length) return null;
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}

function kpi(label, valeur, unite, sensor) {
  const v = valeur == null ? '—' : valeur.toLocaleString('fr-FR', { maximumFractionDigits: 1 });
  const el = document.createElement('div');
  el.className = 'kpi';
  el.innerHTML = `<span class="kpi-ic">${icone(sensor)}</span>
    <span class="kpi-val">${v}<small>${valeur == null ? '' : unite}</small></span>
    <span class="kpi-lab">${label}</span>`;
  return el;
}

function dessinerGraphique(points, hex) {
  const vals = points.map((p) => p.v).filter((v) => v != null);
  if (!vals.length) { chartEl.innerHTML = '<p class="vide">Pas de données sur la période.</p>'; return; }
  const W = 600, H = 200, pad = 10;
  let min = Math.min(...vals), max = Math.max(...vals);
  if (min === max) { min -= 1; max += 1; }
  const n = points.length;
  const x = (i) => pad + i * (W - 2 * pad) / (n - 1);
  const y = (v) => H - pad - (v - min) / (max - min) * (H - 2 * pad);
  const pts = points.map((p, i) => x(i).toFixed(1) + ' ' + y(p.v == null ? min : p.v).toFixed(1));
  const ligne = 'M' + pts.join(' L');
  const aire = `M${x(0).toFixed(1)} ${H} L` + pts.join(' L') + ` L${x(n - 1).toFixed(1)} ${H} Z`;
  chartEl.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" class="chart">
      <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="${hex}" stop-opacity=".35"/>
        <stop offset="1" stop-color="${hex}" stop-opacity="0"/></linearGradient></defs>
      <path d="${aire}" fill="url(#g)"/>
      <path d="${ligne}" fill="none" stroke="${hex}" stroke-width="2.5"
            vector-effect="non-scaling-stroke" stroke-linejoin="round" stroke-linecap="round"/>
    </svg>`;
  const heure = (t) => new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  axeDebut.textContent = heure(points[0].t);
  axeFin.textContent = heure(points[n - 1].t);
}

function afficherGraphiqueActif() {
  dessinerGraphique(series[metricActive] || [], COULEUR[metricActive]);
}

function fraicheur(plants) {
  let recent = 0;
  for (const p of plants) for (const m of p.latest) { const t = Date.parse(m.t); if (t > recent) recent = t; }
  if (!recent) return 'en direct';
  const min = Math.round((Date.now() - recent) / 60000);
  if (min <= 1) return "à l'instant";
  if (min < 60) return 'il y a ' + min + ' min';
  return 'il y a ' + Math.round(min / 60) + ' h';
}

async function charger() {
  try {
    const tracker = await lireApi('/ar/trackers/' + MON_TRACKER);
    const plants = await lirePlants(tracker.plants);
    const device = plants[0]?.device?.device_id;

    zoneEl.textContent = 'Zone ' + tracker.name + ' · ' + fraicheur(plants);

    kpisEl.replaceChildren(
      kpi('Humidité moyenne', moyenne(plants, 'soil_moisture'), '%', 'soil_moisture'),
      kpi('Température', moyenne(plants, 'soil_temperature'), '°C', 'soil_temperature'),
      kpi('Conductivité', moyenne(plants, 'soil_EC'), 'mS/cm', 'soil_EC'),
      kpi('Plantes suivies', plants.length, '', 'default'),
    );

    plantsEl.replaceChildren(...plants.map(creerCarte));

    if (device) {
      const [hum, temp] = await Promise.all([
        lireApi(`/devices/${device}/measurements?metric=soil_moisture&from=-24h&interval=1h`),
        lireApi(`/devices/${device}/measurements?metric=soil_temperature&from=-24h&interval=1h`),
      ]);
      series.soil_moisture = hum.points || [];
      series.soil_temperature = temp.points || [];
      afficherGraphiqueActif();
    }
  } catch (e) {
    chartEl.innerHTML = `<p class="vide">Erreur de chargement : ${e.message}</p>`;
  }
}

toggleEl.addEventListener('click', (ev) => {
  const b = ev.target.closest('.t');
  if (!b) return;
  toggleEl.querySelectorAll('.t').forEach((x) => x.classList.remove('actif'));
  b.classList.add('actif');
  metricActive = b.dataset.metric;
  afficherGraphiqueActif();
});

charger();
setInterval(charger, 60 * 1000);
