// ===================================================================
// ar.js
// Le mode réalité augmentée : la caméra reconnaît un tracker du jardin
// et affiche les plantes de ce tracker par-dessus.
// Les fonctions lireApi, lirePlants et creerCarte viennent de commun.js.
// ===================================================================

// On récupère les éléments de la page : la scène 3D, le message de statut, le panneau d'infos.
const scene = document.querySelector('a-scene');
const statut = document.querySelector('#statut');
const panneau = document.querySelector('#panneau');
const viseur = document.querySelector('#viseur');

// La scène A-Frame met un peu de temps à se charger.
// Cette "promesse" nous dira quand elle est prête (pour ne rien faire trop tôt).
const scenePrete = new Promise((ok) => {
  if (scene.hasLoaded) ok();                                  // déjà prête
  else scene.addEventListener('loaded', ok, { once: true });  // sinon on attend l'événement "loaded"
});

// Démarre le mode AR.
async function demarrerAR() {
  // Tant que le pack n'est pas renseigné (dans commun.js), on ne peut pas démarrer.
  if (!PACK) {
    statut.textContent = 'Le pack du jardin arrive lundi soir : renseignez PACK dans commun.js.';
    return;
  }

  // On demande le pack à l'API : il contient le fichier .mind et la liste des trackers.
  const pack = await lireApi('/ar/packs/' + PACK);
  // On attend que la scène 3D soit prête avant de lui ajouter des choses.
  await scenePrete;

  // Pour chaque tracker du pack, on crée un repère (une "ancre") dans la scène.
  for (const cible of pack.targets) {
    scene.append(creerAncre(cible));
  }

  // On donne le fichier .mind au moteur MindAR, puis on allume la caméra.
  const systeme = scene.systems['mindar-image-system'];
  systeme.imageTargetSrc = pack.mind.file_url;
  systeme.start();
  statut.textContent = 'Visez un tracker du jardin';
}

// Crée le repère 3D posé sur un tracker : un bandeau avec le nom du tracker.
function creerAncre(cible) {
  // Est-ce NOTRE tracker ? (pour le colorer différemment)
  const notre = cible.tracker.slug === MON_TRACKER;

  // L'ancre = l'objet qui se "colle" sur l'image n° target_index quand la caméra la voit.
  const ancre = document.createElement('a-entity');
  ancre.setAttribute('mindar-image-target', 'targetIndex: ' + cible.target_index);

  // Un rectangle (bandeau) posé au-dessus du tracker.
  const bandeau = document.createElement('a-plane');
  bandeau.setAttribute('width', 1);
  bandeau.setAttribute('height', 0.25);
  bandeau.setAttribute('position', '0 0.65 0');
  bandeau.setAttribute('color', notre ? '#d9472b' : '#4e1a2e'); // brique (couleur Cistea) pour le nôtre, sombre pour les autres
  bandeau.setAttribute('opacity', 0.9);

  // Le texte (le nom) écrit sur le bandeau.
  const texte = document.createElement('a-text');
  texte.setAttribute('value', sansAccents(notre ? cible.tracker.name : cible.tracker.group));
  texte.setAttribute('align', 'center');
  texte.setAttribute('width', 0.95);
  texte.setAttribute('wrap-count', 30);
  texte.setAttribute('position', '0 0.65 0.01');

  // La ciste 3D qui poussera sur ce tracker (composant défini dans ciste-3d.js).
  const plante3d = document.createElement('a-entity');
  plante3d.setAttribute('ciste-3d', '');

  // On met le texte sur le bandeau, puis le bandeau et la plante 3D dans l'ancre.
  ancre.append(bandeau, texte, plante3d);
  // Deux événements : quand la caméra trouve le tracker, et quand elle le perd.
  ancre.addEventListener('targetFound', () => {
    // On (re)lance la pousse de la plante 3D, puis on affiche le panneau d'infos.
    plante3d.components['ciste-3d']?.pousser();
    trackerTrouve(cible);
  });
  ancre.addEventListener('targetLost', () => {
    // On replie la plante (elle repoussera au prochain passage) et on cache le panneau.
    plante3d.components['ciste-3d']?.reset();
    trackerPerdu(cible);
  });
  return ancre;
}

// Le texte 3D d'A-Frame ne gère que les caractères simples (ASCII).
// Sans ça, "Crète" s'afficherait "Crte" : on enlève donc les accents pour le texte 3D.
function sansAccents(texte) {
  return texte.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[–—]/g, '-');
}

// Le tracker actuellement visé par la caméra (ou null si aucun).
let visible = null;
// L'identifiant du rafraîchissement automatique du panneau (pour pouvoir l'arrêter).
let rafraichir = null;

// Remplit le panneau : le titre + une carte par plante (les MÊMES mesures que le dashboard).
async function majPanneau(cible) {
  try {
    const notre = cible.tracker.slug === MON_TRACKER;
    // On va chercher les plantes (et leurs dernières mesures) de ce tracker.
    const plants = await lirePlants(cible.plants);
    // Le temps que l'API réponde, on a pu viser un autre tracker : on vérifie.
    if (visible !== cible) return;
    const titre = document.createElement('h2');
    titre.className = 'panneau-titre';
    titre.textContent = notre ? 'Notre tracker' : cible.tracker.name + ' (' + cible.tracker.group + ')';
    // replaceChildren = on remet le titre + les cartes à jour d'un coup.
    panneau.replaceChildren(titre, ...plants.map(creerCarte));
  } catch (e) {
    // Coupure réseau pendant un rafraîchissement : on le dit, sans erreur dans la console.
    if (visible === cible) panneau.textContent = 'Mesures indisponibles pour le moment.';
  }
}

// Appelée quand la caméra RECONNAÎT un tracker.
async function trackerTrouve(cible) {
  visible = cible;
  statut.hidden = true;   // on cache le message "Visez un tracker"
  viseur.hidden = true;   // et le viseur
  panneau.hidden = false; // on montre le panneau
  await majPanneau(cible);
  // Comme le dashboard, on rafraîchit les mesures du panneau chaque minute.
  clearInterval(rafraichir);
  rafraichir = setInterval(() => majPanneau(cible), 60 * 1000);
}

// Appelée quand la caméra PERD le tracker.
function trackerPerdu(cible) {
  if (visible !== cible) return; // ce n'était pas celui affiché : on ignore.
  visible = null;
  clearInterval(rafraichir);     // on arrête de rafraîchir quand le tracker disparaît
  panneau.hidden = true;         // on cache le panneau
  statut.hidden = false;         // et on remontre le message
  viseur.hidden = false;         // et le viseur
}

// Si la caméra n'arrive pas à s'ouvrir, on explique pourquoi (au lieu d'un écran noir).
scene.addEventListener('arError', () => {
  statut.hidden = false;
  statut.textContent = 'Caméra inaccessible : autorisez-la et vérifiez que la page est en HTTPS.';
});

// On lance le mode AR.
demarrerAR();
