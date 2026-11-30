// Le mode AR : on crée un repère par tracker, et on affiche les plantes du tracker visé.
// Les fonctions lireApi, lirePlants et creerCarte viennent de commun.js.

const scene = document.querySelector('a-scene');
const statut = document.querySelector('#statut');
const panneau = document.querySelector('#panneau');

// On attend que la scène A-Frame soit prête avant de lui ajouter des choses.
const scenePrete = new Promise((ok) => {
  if (scene.hasLoaded) ok();
  else scene.addEventListener('loaded', ok, { once: true });
});

async function demarrerAR() {
  // Tant que le pack du jardin n'existe pas (lundi soir), on ne peut pas démarrer.
  if (!PACK) {
    statut.textContent = 'Le pack du jardin arrive lundi soir : renseignez PACK dans commun.js.';
    return;
  }

  // Le pack, c'est un seul fichier .mind avec tous les trackers, plus leur liste dans l'ordre.
  const pack = await lireApi('/ar/packs/' + PACK);
  await scenePrete;

  // Un repère par tracker du pack.
  for (const cible of pack.targets) {
    scene.append(creerAncre(cible));
  }

  // On donne le .mind au moteur et on allume la caméra.
  const systeme = scene.systems['mindar-image-system'];
  systeme.imageTargetSrc = pack.mind.file_url;
  systeme.start();
  statut.textContent = 'Visez un tracker du jardin';
}

// Crée le repère 3D posé sur un tracker (un bandeau avec son nom).
function creerAncre(cible) {
  const notre = cible.tracker.slug === MON_TRACKER; // est-ce notre tracker à nous ?

  const ancre = document.createElement('a-entity');
  ancre.setAttribute('mindar-image-target', 'targetIndex: ' + cible.target_index);

  const bandeau = document.createElement('a-plane');
  bandeau.setAttribute('width', 1);
  bandeau.setAttribute('height', 0.25);
  bandeau.setAttribute('position', '0 0.65 0');
  bandeau.setAttribute('color', notre ? '#3f6b43' : '#552a28'); // vert pour le nôtre, sombre pour les autres
  bandeau.setAttribute('opacity', 0.9);

  const texte = document.createElement('a-text');
  texte.setAttribute('value', sansAccents(notre ? cible.tracker.name : cible.tracker.group));
  texte.setAttribute('align', 'center');
  texte.setAttribute('width', 0.95);
  texte.setAttribute('wrap-count', 30);
  texte.setAttribute('position', '0 0.65 0.01');

  ancre.append(bandeau, texte);
  ancre.addEventListener('targetFound', () => trackerTrouve(cible)); // la caméra voit le tracker
  ancre.addEventListener('targetLost', () => trackerPerdu(cible));   // elle ne le voit plus
  return ancre;
}

// Le texte 3D d'A-Frame ne gère que l'ASCII, alors on enlève les accents (sinon "Crète" devient "Crte").
function sansAccents(texte) {
  return texte.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[–—]/g, '-');
}

let visible = null; // le tracker affiché en ce moment

async function trackerTrouve(cible) {
  visible = cible;
  statut.hidden = true;
  const notre = cible.tracker.slug === MON_TRACKER;

  const titre = document.createElement('h2');
  titre.className = 'panneau-titre';
  titre.textContent = notre ? 'Notre tracker' : cible.tracker.name + ' (' + cible.tracker.group + ')';
  panneau.replaceChildren(titre);
  panneau.hidden = false;

  const plants = await lirePlants(cible.plants);
  // Le temps que l'API réponde, on a pu viser un autre tracker : on vérifie avant d'afficher.
  if (visible === cible) panneau.append(...plants.map(creerCarte));
}

function trackerPerdu(cible) {
  if (visible !== cible) return;
  visible = null;
  panneau.hidden = true;
  statut.hidden = false;
}

// Si la caméra ne s'ouvre pas, on explique pourquoi au lieu de laisser un écran noir.
scene.addEventListener('arError', () => {
  statut.hidden = false;
  statut.textContent = 'Caméra inaccessible : autorisez-la et vérifiez que la page est en HTTPS.';
});

demarrerAR();
