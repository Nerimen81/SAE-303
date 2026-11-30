// Le tableau de bord : on lit notre tracker et on affiche une carte par plante.
// Les fonctions lireApi, lirePlants et creerCarte viennent de commun.js.

const titre = document.querySelector('#titre');
const grille = document.querySelector('#plants');

async function afficherTableauDeBord() {
  try {
    // On demande notre tracker à l'API : il nous donne son nom et la liste de ses plantes.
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
setInterval(afficherTableauDeBord, 60 * 1000); // on recharge chaque minute, les sondes ne mesurent pas plus souvent
