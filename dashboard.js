// Le tableau de bord : on lit notre tracker et on remplit la page avec les vraies données.
// Les fonctions lireApi, lirePlants et creerCarte viennent de commun.js.
// On ne touche pas aux onglets (ils restent tels quels dans le HTML).

const zone = document.querySelector('#zone');
const liste = document.querySelector('#plants');

// "il y a X min" à partir de la mesure la plus récente.
function fraicheur(plants) {
  let recent = 0;
  for (const p of plants) for (const m of p.latest) {
    const t = Date.parse(m.t);
    if (t > recent) recent = t;
  }
  if (!recent) return 'en direct';
  const min = Math.round((Date.now() - recent) / 60000);
  if (min <= 1) return "à l'instant";
  if (min < 60) return 'il y a ' + min + ' min';
  return 'il y a ' + Math.round(min / 60) + ' h';
}

async function afficherTableauDeBord() {
  try {
    // On demande notre tracker : il nous donne son nom et la liste de ses plantes.
    const tracker = await lireApi('/ar/trackers/' + MON_TRACKER);
    const plants = await lirePlants(tracker.plants);

    if (zone) zone.textContent = 'Zone ' + tracker.name + ' · ' + fraicheur(plants);
    if (liste) liste.replaceChildren(...plants.map(creerCarte));
  } catch (e) {
    if (liste) liste.innerHTML = `<div class="erreur">Erreur de chargement : ${e.message}</div>`;
  }
}

afficherTableauDeBord();
setInterval(afficherTableauDeBord, 60 * 1000); // on recharge chaque minute, les sondes ne mesurent pas plus souvent
