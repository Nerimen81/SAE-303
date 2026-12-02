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
  // On note qu'on a ouvert l'AR aujourd'hui (la notif « Ta ciste 3D t'attend » disparaît).
  localStorage.setItem('ar-vu', new Date().toISOString().slice(0, 10));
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

  // Pépin, la mascotte, debout à côté de la plante : il sautille (animation A-Frame).
  const pepin = document.createElement('a-image');
  pepin.classList.add('pepin-ar');
  pepin.setAttribute('src', '#img-pepin');
  pepin.setAttribute('width', 0.42);
  pepin.setAttribute('height', 0.28);               // la mascotte fait 130 x 86 px (rapport 1,5)
  pepin.setAttribute('material', 'transparent: true; alphaTest: 0.3; shader: flat');
  pepin.setAttribute('position', '0.66 -0.12 0.3');
  pepin.setAttribute('animation', 'property: position; to: 0.66 -0.04 0.3; dir: alternate; loop: true; dur: 650; easing: easeInOutSine');
  pepin.setAttribute('visible', options.pepin);

  // Les mesures flottent en 3D à gauche de la plante (remplies par majInfos3D).
  const infos = document.createElement('a-entity');
  infos.classList.add('infos-ar');
  infos.setAttribute('position', '-0.68 0.05 0.3');
  // Elles "flottent" doucement de haut en bas.
  infos.setAttribute('animation', 'property: position; to: -0.68 0.1 0.3; dir: alternate; loop: true; dur: 1800; easing: easeInOutSine');
  infos.setAttribute('visible', options.infos);
  infos.append(creerPastille3D(0.12), creerPastille3D(-0.06));

  // On garde ces objets dans la cible, pour les retrouver plus tard (arrosage, mesures...).
  cible.ancre = ancre;
  cible.plante3d = plante3d;
  cible.infos = infos;

  // On met le texte sur le bandeau, puis le bandeau, la plante 3D, Pépin et les mesures dans l'ancre.
  ancre.append(bandeau, texte, plante3d, pepin, infos);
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
    cible.donnees = plants;      // on garde les mesures (pour Pépin, l'arrosage, la photo)
    majInfos3D(cible, plants);   // les mesures qui flottent en 3D
    const titre = document.createElement('h2');
    titre.className = 'panneau-titre';
    // Le titre est un bouton : on peut replier le panneau pour mieux voir la plante.
    const bouton = document.createElement('button');
    bouton.type = 'button';
    bouton.textContent = notre ? 'Notre tracker' : cible.tracker.name + ' (' + cible.tracker.group + ')';
    bouton.setAttribute('aria-expanded', !panneau.classList.contains('replie'));
    bouton.addEventListener('click', () => {
      const replie = panneau.classList.toggle('replie');
      bouton.setAttribute('aria-expanded', !replie);
    });
    titre.append(bouton);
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
  // Une petite vibration sur téléphone : "trouvé !"
  if (navigator.vibrate) navigator.vibrate(60);
  await majPanneau(cible);
  direBonjourAR(cible);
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

// ===================================================================
// Les fonctions "sympa" du mode AR
// ===================================================================

// Ce qui est affiché en 3D (on s'en souvient d'une visite à l'autre).
const options = {
  infos: localStorage.getItem('ar-infos') !== 'non',
  pepin: localStorage.getItem('ar-pepin') !== 'non',
};

// --- Les pastilles de mesures en 3D ---
// Une pastille = un petit rectangle sombre avec un texte dessus.
function creerPastille3D(y) {
  const fond = document.createElement('a-plane');
  fond.setAttribute('width', 0.5);
  fond.setAttribute('height', 0.14);
  fond.setAttribute('position', '0 ' + y + ' 0');
  fond.setAttribute('color', '#2b1620');
  fond.setAttribute('opacity', 0.88);
  const texte = document.createElement('a-text');
  texte.setAttribute('value', '...');
  texte.setAttribute('align', 'center');
  texte.setAttribute('width', 1.1);
  texte.setAttribute('position', '0 0 0.01');
  fond.append(texte);
  return fond;
}

// Met les vraies mesures dans les pastilles 3D (humidité + température du sol).
function majInfos3D(cible, plants) {
  const [p1, p2] = cible.infos.children;
  const hum = moyenne(plants, 'soil_moisture');
  const temp = moyenne(plants, 'soil_temperature');
  const etat = plants[0]?.soil_status?.state;
  // Pas d'accents ni de "°" : le texte 3D ne les connaît pas.
  p1.querySelector('a-text').setAttribute('value', 'Humidite ' + fmt(hum) + ' %');
  p2.querySelector('a-text').setAttribute('value', 'Sol ' + fmt(temp) + ' C');
  // Couleur de la pastille d'humidité selon l'état du sol (comme sur le tableau de bord).
  p1.setAttribute('color', etat === 'dry' ? '#d9472b' : etat === 'wet' ? '#2f6ea3' : '#4e1a2e');
}

// --- Pépin parle : une bulle en haut de l'écran ---
const bulle = document.querySelector('#bulle-ar');
const bulleTexte = document.querySelector('#bulle-ar-t');
let minuterieBulle = null;
function dire(texte, duree = 4500) {
  bulleTexte.textContent = texte;
  bulle.hidden = false;
  // On relance l'animation d'apparition.
  bulle.classList.remove('pop'); void bulle.offsetWidth; bulle.classList.add('pop');
  clearTimeout(minuterieBulle);
  minuterieBulle = setTimeout(() => { bulle.hidden = true; }, duree);
}

// Ce que dit Pépin quand on trouve un tracker.
function direBonjourAR(cible) {
  if (visible !== cible) return;
  const notre = cible.tracker.slug === MON_TRACKER;
  if (!notre) { dire(`Ici, ce sont les plantes du groupe ${cible.tracker.group}. Les nôtres sont sur la zone T05 !`); return; }
  const hum = fmt(moyenne(cible.donnees || [], 'soil_moisture'));
  const etat = cible.donnees?.[0]?.soil_status?.state;
  const phrase = etat === 'dry' ? `Ta ciste a soif : sol à ${hum} %. Appuie sur « Arroser » !`
    : etat === 'wet' ? `Sol à ${hum} % : il y a déjà bien assez d'eau.`
    : `Coucou ! Sol à ${hum} % : ta ciste va bien.`;
  // La première fois, on explique en plus qu'on peut faire tourner la plante.
  if (!localStorage.getItem('ar-astuce')) {
    localStorage.setItem('ar-astuce', 'oui');
    dire(phrase + ' Astuce : glisse ton doigt pour la faire tourner.', 7000);
  } else dire(phrase);
}

// --- Arrosage virtuel : des gouttes tombent sur la plante ---
function arroser() {
  if (!visible) { dire("Vise d'abord le tracker pour arroser ta ciste."); return; }
  const cible = visible;
  for (let i = 0; i < 16; i++) {
    const goutte = document.createElement('a-sphere');
    goutte.setAttribute('radius', 0.022);
    goutte.setAttribute('color', '#5aa9e6');
    goutte.setAttribute('scale', '1 1 1.6');               // une goutte un peu allongée
    // Position de départ au hasard au-dessus de la plante (l'axe Z sort du tracker).
    const x = (Math.random() - 0.5) * 0.35, y = (Math.random() - 0.5) * 0.35;
    goutte.setAttribute('position', `${x} ${y} 1.1`);
    // Elle tombe jusqu'à la plante, avec un petit décalage pour faire "pluie".
    goutte.setAttribute('animation', `property: position; to: ${x} ${y} 0.25; dur: 650; delay: ${i * 70}; easing: easeInQuad`);
    cible.ancre.append(goutte);
    // Une fois tombée, on l'enlève de la scène.
    setTimeout(() => goutte.remove(), 750 + i * 70);
  }
  // La plante "frissonne" de plaisir quand l'eau arrive.
  setTimeout(() => {
    cible.plante3d.removeAttribute('animation__pop');
    cible.plante3d.setAttribute('animation__pop', 'property: scale; from: 1 1 1; to: 1.08 1.08 1.08; dir: alternate; loop: 2; dur: 180');
  }, 700);
  // Pépin réagit selon le VRAI état du sol (pour apprendre à bien arroser).
  const etat = cible.donnees?.[0]?.soil_status?.state;
  const hum = fmt(moyenne(cible.donnees || [], 'soil_moisture'));
  setTimeout(() => dire(
    etat === 'dry' ? `Merci ! Avec un sol à ${hum} %, un vrai arrosage ce soir lui fera du bien.`
    : etat === 'wet' ? `Stop ! Le sol est déjà à ${hum} % : en vrai, n'arrose pas aujourd'hui.`
    : `Merci ! Mais en vrai, le sol est à ${hum} % : pas besoin d'arroser aujourd'hui.`
  ), 1300);
}

// --- Afficher / cacher Pépin et les mesures en 3D ---
function basculer(nom, bouton, classe) {
  options[nom] = !options[nom];
  localStorage.setItem('ar-' + nom, options[nom] ? 'oui' : 'non');
  bouton.setAttribute('aria-pressed', options[nom]);
  document.querySelectorAll('.' + classe).forEach((el) => el.setAttribute('visible', options[nom]));
}

// --- Faire tourner la plante en glissant le doigt (ou la souris) ---
let departX = null;
const zoneAR = document.querySelector('#ar');
zoneAR.addEventListener('pointerdown', (e) => { departX = e.clientX; });
window.addEventListener('pointerup', () => { departX = null; });
zoneAR.addEventListener('pointermove', (e) => {
  if (departX === null || !visible) return;
  // 1 pixel glissé = un petit angle (l'axe Z est celui qui sort du tracker).
  visible.plante3d.object3D.rotation.z += (e.clientX - departX) * 0.012;
  departX = e.clientX;
});

// --- La photo souvenir ---
// On "colle" l'image de la caméra, puis la 3D par-dessus, puis un cadre Cistea.
const imgPepin = document.querySelector('#img-pepin');
function prendrePhoto() {
  const video = zoneAR.querySelector('video');
  const W = zoneAR.clientWidth, H = zoneAR.clientHeight;
  const r = Math.min(window.devicePixelRatio || 1, 2);   // bonne qualité, sans fichier énorme
  const toile = document.createElement('canvas');
  toile.width = W * r; toile.height = H * r;
  const ctx = toile.getContext('2d');
  ctx.scale(r, r);
  ctx.fillStyle = '#1f0f17'; ctx.fillRect(0, 0, W, H);

  // 1) L'image de la caméra (MindAR la place parfois en dehors de l'écran pour la recadrer).
  const zone = zoneAR.getBoundingClientRect();
  if (video && video.readyState >= 2) {
    const v = video.getBoundingClientRect();
    ctx.drawImage(video, v.left - zone.left, v.top - zone.top, v.width, v.height);
  }
  // 2) La 3D (la plante, Pépin...) dessinée juste avant pour être sûr qu'elle est à jour.
  scene.renderer.render(scene.object3D, scene.camera);
  ctx.drawImage(scene.canvas, 0, 0, W, H);

  // 3) Le cadre Cistea : un bandeau en bas avec le nom, la date et les mesures.
  const h = Math.max(70, H * 0.12);
  const degrade = ctx.createLinearGradient(0, H - h * 1.6, 0, H);
  degrade.addColorStop(0, 'rgba(43,22,32,0)');
  degrade.addColorStop(1, 'rgba(43,22,32,.92)');
  ctx.fillStyle = degrade; ctx.fillRect(0, H - h * 1.6, W, h * 1.6);
  ctx.strokeStyle = '#fbf1ee'; ctx.lineWidth = 3;
  ctx.strokeRect(12, 12, W - 24, H - 24);
  const donnees = visible?.donnees || [];
  ctx.fillStyle = '#fbf1ee';
  ctx.font = `700 ${Math.round(h * 0.34)}px Kalnia, Georgia, serif`;
  ctx.fillText('Cistea · Mon jardin', 28, H - h * 0.58);
  ctx.font = `500 ${Math.round(h * 0.2)}px Poppins, sans-serif`;
  const date = new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', ...PARIS });
  const mesures = donnees.length ? ` · Sol ${fmt(moyenne(donnees, 'soil_moisture'))} % · ${fmt(moyenne(donnees, 'soil_temperature'))} °C` : '';
  ctx.fillText(date + mesures, 28, H - h * 0.24);
  // Pépin signe la photo, en bas à droite.
  if (imgPepin.complete) ctx.drawImage(imgPepin, W - 28 - h * 1.05, H - h * 0.95, h * 1.05, h * 0.7);

  // Le flash, puis l'aperçu.
  const flash = document.querySelector('#flash');
  flash.classList.remove('go'); void flash.offsetWidth; flash.classList.add('go');
  montrerPhoto(toile);
}

const souvenir = document.querySelector('#souvenir');
const boutonPartager = document.querySelector('#partager');
let fichierPhoto = null;
function montrerPhoto(toile) {
  const url = toile.toDataURL('image/jpeg', 0.9);
  document.querySelector('#souvenir-img').src = url;
  const lien = document.querySelector('#telecharger');
  lien.href = url;
  lien.download = 'cistea-ar-' + new Date().toISOString().slice(0, 10) + '.jpg';
  // Le bouton "Partager" n'apparaît que si le téléphone sait partager des images.
  toile.toBlob((blob) => {
    fichierPhoto = new File([blob], lien.download, { type: 'image/jpeg' });
    boutonPartager.hidden = !(navigator.canShare && navigator.canShare({ files: [fichierPhoto] }));
  }, 'image/jpeg', 0.9);
  souvenir.hidden = false;
  document.querySelector('#fermer').focus();
}
function fermerPhoto() { souvenir.hidden = true; document.querySelector('#b-photo').focus(); }

boutonPartager.addEventListener('click', () => {
  navigator.share({ files: [fichierPhoto], title: 'Ma ciste en AR', text: 'Ma ciste du jardin Cistea, en réalité augmentée !' }).catch(() => {});
});
document.querySelector('#fermer').addEventListener('click', fermerPhoto);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !souvenir.hidden) fermerPhoto(); });

// --- Les boutons de la barre d'outils ---
const bInfos = document.querySelector('#b-infos'), bPepin = document.querySelector('#b-pepin');
bInfos.setAttribute('aria-pressed', options.infos);
bPepin.setAttribute('aria-pressed', options.pepin);
document.querySelector('#b-photo').addEventListener('click', prendrePhoto);
document.querySelector('#b-eau').addEventListener('click', arroser);
bInfos.addEventListener('click', () => basculer('infos', bInfos, 'infos-ar'));
bPepin.addEventListener('click', () => basculer('pepin', bPepin, 'pepin-ar'));

// On lance le mode AR.
demarrerAR();
