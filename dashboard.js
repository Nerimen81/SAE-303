// dashboard.js — le tableau de bord. Lit NOTRE tracker et affiche une carte par plant.
// Dépend de commun.js (API, MON_TRACKER, lireApi, lirePlants, creerCarte).

const titre = document.querySelector('#titre');
const grille = document.querySelector('#plants');

async function afficherTableauDeBord() {
  try {
    // /ar/trackers/:slug donne le nom du tracker et la liste de ses plants.
    const tracker = await lireApi('/ar/trackers/' + MON_TRACKER);
    titre.textContent = tracker.name;

    const plants = await lirePlants(tracker.plants);
    grille.replaceChildren(...plants.map(creerCarte));
  } catch (e) {
    titre.textContent = 'Erreur de chargement';
    grille.innerHTML = `<p class="erreur">${e.message}</p>`;
  }
}

afficherTableauDeBord();
setInterval(afficherTableauDeBord, 60 * 1000); // les sondes n'envoient pas plus d'une mesure par minute
