// ===================================================================
// commun.js
// Ce fichier est chargé par les DEUX pages (le dashboard et le mode AR).
// On y met tout ce qui sert aux deux, pour ne pas écrire le même code deux fois.
// ===================================================================

// --- Les 3 réglages de notre groupe (les seules lignes à changer) ---

// L'adresse de base de l'API du jardin. Toutes nos demandes commencent par là.
const API = 'https://web-mmi2.iutbeziers.fr/~damien.marill/jardin-api';

// Le "slug" (identifiant texte) de NOTRE tracker. Le nôtre : T05 Sud-est.
const MON_TRACKER = 't05-sud-est';

// Le slug du "pack" (le fichier qui regroupe tous les trackers pour l'AR).
// Vide pour l'instant : on l'aura quand les profs l'auront compilé.
const PACK = 'jardin';

// --- Le menu (le même sur toutes les pages) ---

// Les 4 entrées du menu : la page, le texte, et le petit dessin SVG.
const MENU = [
  { id: 'accueil', href: 'index.html', label: 'Accueil',
    svg: '<path d="M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>' },
  { id: 'cistes', href: 'plantes.html', label: 'Mes cistes',
    svg: '<circle cx="12" cy="10" r="2.4"/><path d="M12 7.6C11 5 9 4 7.5 5S6.4 8.6 9.6 10M14.4 10c3.2-1.4 3.5-4 2.1-5S13 5 12 7.6M9.6 10c-3 1.2-3.4 3.9-2 4.9s3.4.2 4.4-2.5M12 12.4c1 2.7 3 3.5 4.4 2.5s1-3.7-2-4.9M12 13v8"/>' },
  { id: 'ar', href: 'ar.html', label: 'Mode AR', classe: 'mi-ar',
    svg: '<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3"/><path d="m12 7 4 2.3v4.6L12 16l-4-2.1V9.3z"/><path d="m8 9.3 4 2.2 4-2.2M12 11.5V16"/>' },
  { id: 'assistant', href: 'assistant.html', label: 'Pépin',
    svg: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/><path d="M9 11h.01M15 11h.01M9.5 14.5a3.5 3.5 0 0 0 5 0"/>' },
  { id: 'evolution', href: 'index.html#evolution', label: 'Évolution',
    svg: '<path d="M4 19h16"/><path d="m5 15 4-5 4 3 6-7"/>' },
];

// Construit le menu et l'ajoute au début de la page.
// La page dit elle-même quelle entrée est active avec <body data-page="...">.
function afficherMenu() {
  const actif = document.body.dataset.page;
  const nav = document.createElement('nav');
  nav.className = 'menu';
  nav.setAttribute('aria-label', 'Menu principal');
  // Pour chaque entrée, on fabrique un lien ; celui de la page courante reçoit la classe "on".
  const liens = MENU.map((m) => `
    <a class="mi ${m.classe || ''} ${m.id === actif ? 'on' : ''}" href="${m.href}" ${m.id === actif ? 'aria-current="page"' : ''}>
      <span class="ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${m.svg}</svg></span>
      <span>${m.label}</span>
    </a>`).join('');
  nav.innerHTML = `
    <a class="menu-logo" href="index.html"><img src="img/logo_cistea.png" alt="Cistea"></a>
    ${liens}
    <div class="menu-bas"><img src="img/mascotte.png" alt=""><span>Zone T05<br>Sud-est</span></div>`;
  document.body.prepend(nav);
}
afficherMenu();

// --- Le confort de lecture (accessibilité) ---
// Un bouton "Affichage" ouvre un petit panneau avec 4 réglages + la lecture à voix haute.
// Les choix sont gardés dans le navigateur et posés sur <html> (data-theme, data-texte...),
// le CSS fait le reste. Une petite ligne dans le <head> de chaque page les remet AVANT
// l'affichage, pour éviter un "flash" de la mauvaise couleur.
const REGLAGES = [
  { cle: 'theme',     on: 'clair', label: 'Mode clair',              aide: 'Fond crème, texte foncé' },
  { cle: 'texte',     on: 'grand', label: 'Grand texte',             aide: 'Tout est agrandi' },
  { cle: 'contraste', on: 'fort',  label: 'Contraste renforcé',      aide: 'Textes plus nets, bords marqués' },
  { cle: 'anim',      on: 'non',   label: 'Réduire les animations', aide: 'Plus de mouvements automatiques' },
];
const reglage = (cle) => localStorage.getItem('confort-' + cle) || '';
function appliquerReglages() {
  for (const r of REGLAGES) {
    if (reglage(r.cle)) document.documentElement.dataset[r.cle] = reglage(r.cle);
    else delete document.documentElement.dataset[r.cle];
  }
  // En grand texte, le tableau de bord n'a plus à tenir sur un seul écran : la page défile.
  document.body.classList.toggle('sans-ecran-unique', reglage('texte') === 'grand');
}

// Lit un texte à voix haute (voix française du téléphone / de l'ordinateur).
function lireAVoixHaute(texte) {
  if (!('speechSynthesis' in window)) return;
  speechSynthesis.cancel();
  const voix = new SpeechSynthesisUtterance(texte);
  voix.lang = 'fr-FR';
  voix.rate = 0.95;
  speechSynthesis.speak(voix);
}
// Chaque page peut dire ce qu'il faut lire (window.resumeVocal) ; sinon on lit le titre et le sous-titre.
function resumeDeLaPage() {
  if (window.resumeVocal) return window.resumeVocal();
  const h1 = document.querySelector('h1')?.textContent || document.title;
  const sous = document.querySelector('.sub')?.textContent || '';
  return h1 + '. ' + sous;
}

function afficherConfort() {
  const bouton = document.createElement('button');
  bouton.type = 'button';
  bouton.className = 'b-confort';
  bouton.setAttribute('aria-expanded', 'false');
  bouton.setAttribute('aria-controls', 'confort');
  bouton.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="4.5" r="1.8"/><path d="M5 8.5c4.5 1.3 9.5 1.3 14 0M12 10v4.5M9 21l3-6.5 3 6.5"/></svg><span>Affichage</span>`;

  const panneauC = document.createElement('div');
  panneauC.className = 'confort';
  panneauC.id = 'confort';
  panneauC.setAttribute('role', 'dialog');
  panneauC.setAttribute('aria-label', "Réglages d'affichage");
  panneauC.hidden = true;
  panneauC.innerHTML = `<p class="confort-t">Affichage</p>` + REGLAGES.map((r) => `
    <button type="button" class="interrupteur" role="switch" data-cle="${r.cle}" aria-checked="${reglage(r.cle) === r.on}">
      <span><b>${r.label}</b><small>${r.aide}</small></span><i aria-hidden="true"></i>
    </button>`).join('') + `
    <button type="button" class="btn-ar ecouter"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>Écouter la page</button>`;

  // Allumer / éteindre un réglage.
  panneauC.querySelectorAll('.interrupteur').forEach((b) => b.addEventListener('click', () => {
    const r = REGLAGES.find((x) => x.cle === b.dataset.cle);
    const actif = reglage(r.cle) === r.on;
    if (actif) localStorage.removeItem('confort-' + r.cle); else localStorage.setItem('confort-' + r.cle, r.on);
    b.setAttribute('aria-checked', !actif);
    appliquerReglages();
    document.dispatchEvent(new Event('confort-maj'));   // les pages peuvent réagir (ex. le carrousel)
  }));
  panneauC.querySelector('.ecouter').addEventListener('click', () => lireAVoixHaute(resumeDeLaPage()));
  if (!('speechSynthesis' in window)) panneauC.querySelector('.ecouter').hidden = true;

  // Ouvrir / fermer le panneau (Échap ou clic ailleurs le ferme aussi).
  const ouvrir = (oui) => {
    panneauC.hidden = !oui;
    bouton.setAttribute('aria-expanded', oui);
    if (oui) panneauC.querySelector('button').focus();
  };
  bouton.addEventListener('click', () => ouvrir(panneauC.hidden));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !panneauC.hidden) { ouvrir(false); bouton.focus(); } });
  document.addEventListener('click', (e) => { if (!panneauC.hidden && !panneauC.contains(e.target) && !bouton.contains(e.target)) ouvrir(false); });

  document.body.append(bouton, panneauC);
}

// Un lien "Aller au contenu" (le 1er élément atteint avec la touche Tab) pour sauter le menu.
function lienEvitement() {
  const cible = document.querySelector('main') || document.querySelector('#ar');
  if (!cible) return;
  cible.id ||= 'contenu';
  cible.setAttribute('tabindex', '-1');
  const a = document.createElement('a');
  a.className = 'evitement';
  a.href = '#' + cible.id;
  a.textContent = 'Aller au contenu';
  document.body.prepend(a);
}

appliquerReglages();
afficherConfort();
lienEvitement();

// --- Les photos des plantes ---

// Un dictionnaire : à chaque code de plante on associe une image.
const PHOTOS = { 'CIS-08': 'img/cistus_magenta.png', 'CIS-09': 'img/cistus_pink.png' };

// Renvoie la photo d'une plante à partir de son code.
// Le "|| 'img/garrigue.jpg'" = si le code n'est pas dans la liste, on met une photo par défaut.
function photoDe(code) {
  return PHOTOS[code] || 'img/cistus_pink.png';
}

// La fleur DÉTOURÉE (fond transparent) de chaque espèce du jardin, rangée dans img/fleurs/.
// (Photos Wikimedia Commons détourées : le crédit reste affiché sur les fiches.)
function fleurDe(slug) {
  return 'img/fleurs/' + slug + '.png';
}

// --- Aller chercher des données dans l'API ---

// --- File d'attente : on ne lance PAS trop de requêtes en même temps ---
// L'API du jardin limite le débit : si on envoie 12 requêtes d'un coup, elle
// répond 429 (Too Many Requests). On limite donc à 3 requêtes simultanées,
// et on réessaie en cas de 429 (petite pause qui augmente).
let _actifs = 0;
const _file = [];
function _attendrePlace() {
  if (_actifs < 3) return Promise.resolve();
  return new Promise((resoudre) => _file.push(resoudre));
}
function _libererPlace() {
  _actifs--;
  const suivant = _file.shift();
  if (suivant) suivant();
}
const _pause = (ms) => new Promise((r) => setTimeout(r, ms));

// "async" = cette fonction fait quelque chose qui prend un peu de temps (attendre l'API).
async function lireApi(chemin) {
  await _attendrePlace();
  _actifs++;
  try {
    for (let essai = 0; ; essai++) {
      // On envoie la demande à l'API et on ATTEND la réponse ("await").
      const reponse = await fetch(API + chemin);
      // Trop de requêtes : on patiente puis on réessaie (jusqu'à 4 fois).
      if (reponse.status === 429 && essai < 4) { await _pause(500 * (essai + 1)); continue; }
      // Si l'API a renvoyé une erreur (adresse fausse, etc.), on arrête et on prévient.
      if (!reponse.ok) throw new Error(chemin + ' a répondu ' + reponse.status);
      // La réponse est du texte JSON : on renvoie seulement la partie "data".
      const json = await reponse.json();
      return json.data;
    }
  } finally {
    _libererPlace();
  }
}

// Récupère la fiche complète de PLUSIEURS plantes en même temps.
// Promise.all = on lance toutes les demandes d'un coup et on attend qu'elles finissent toutes.
// C'est plus rapide que de les faire une par une.
function lirePlants(plants) {
  return Promise.all(plants.map((plant) => lireApi('/plants/' + plant.code)));
}

// Récupère toutes les ESPÈCES du jardin, avec le vrai nombre de plants de chacune.
// (On compte dans la liste /plants : le champ plant_count de /species n'est pas à jour.)
async function lireEspeces() {
  const [especes, plants] = await Promise.all([lireApi('/species'), lireApi('/plants')]);
  for (const e of especes) e.plant_count = plants.filter((p) => p.species?.slug === e.slug).length;
  return especes;
}

// --- Petites fonctions de calcul (partagées par toutes les pages) ---

// Fait la MOYENNE d'une mesure (ex. humidité) sur toutes nos plantes.
function moyenne(plants, sensor){
  const v = plants.map(p=>p.latest.find(m=>m.sensor===sensor))  // la dernière mesure de ce type
    .filter(m=>m&&m.v!=null)                                     // seulement celles qui ont une valeur
    .map(m=>m.v);                                                // on garde le nombre
  return v.length ? v.reduce((a,b)=>a+b,0)/v.length : null;     // somme / nombre (ou null si rien)
}

// Met un nombre au format français (virgule) avec d chiffres après la virgule.
function fmt(x,d=1){ return x==null ? '—' : x.toLocaleString('fr-FR',{maximumFractionDigits:d}); }

// Dit depuis combien de temps date la mesure la plus récente ("il y a 7 min").
function fraicheur(plants){
  let r=0; for(const p of plants) for(const m of p.latest){const t=Date.parse(m.t); if(t>r)r=t;}
  if(!r) return 'en direct';
  const min=Math.round((Date.now()-r)/60000);
  if(min<=1) return "il y a un instant";
  if(min<60) return 'il y a '+min+' min';
  return 'il y a '+Math.round(min/60)+' h';
}

// Donne l'état GLOBAL du sol à partir de l'état de chaque plante.
function etatGlobal(plants){
  const e=plants.map(p=>(p.soil_status||{}).state);
  if(e.includes('dry')) return 'dry';   // au moins une plante a soif
  if(e.includes('wet')) return 'wet';   // au moins une est trop arrosée
  if(e.length && e.every(x=>x==='ok')) return 'ok';
  return 'unknown';
}
function labelSol(etat){ return etat==='ok'?'Sol correct':etat==='dry'?'Sol sec':etat==='wet'?'Sol humide':'Sol inconnu'; }

// Heure de Paris (l'API donne de l'UTC) : on ne dépend pas du réglage du téléphone.
const PARIS = { timeZone:'Europe/Paris' };
const heure = (t)=>new Date(t).toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit',...PARIS});
const jour  = (t)=>new Date(t).toLocaleDateString('fr-FR',{day:'2-digit',month:'2-digit',...PARIS});

// Les mois en toutes lettres (courts), pour la période de floraison.
const MOIS = ['janv.','févr.','mars','avr.','mai','juin','juil.','août','sept.','oct.','nov.','déc.'];

// --- Les floraisons ---
// Le mois actuel à Paris (1 = janvier ... 12 = décembre).
function moisActuel() {
  return +new Date().toLocaleDateString('fr-FR', { month: 'numeric', timeZone: 'Europe/Paris' });
}
// Est-ce que le mois m est dans la période de floraison {start_month, end_month} ?
function enFleur(fl, m) {
  if (!fl) return false;
  return fl.start_month <= fl.end_month ? (m >= fl.start_month && m <= fl.end_month)
                                        : (m >= fl.start_month || m <= fl.end_month);
}
// Combien de mois avant le début de la floraison ?
function moisAvant(fl, m) { return (fl.start_month - m + 12) % 12; }

// --- Afficher une mesure proprement ---

// Transforme une mesure en texte lisible (ex. 15.2 -> "15,2 %").
function formateMesure(mesure) {
  // Si la sonde n'a rien envoyé (valeur absente), on affiche un tiret au lieu de "null".
  if (!mesure || mesure.v === null || mesure.v === undefined) return '—';
  // toLocaleString('fr-FR') met le nombre au format français (la virgule au lieu du point).
  const nombre = mesure.v.toLocaleString('fr-FR');
  // On ajoute l'unité (%, °C...) s'il y en a une.
  return mesure.unit ? nombre + ' ' + mesure.unit : nombre;
}

// --- Les petites icônes (dessinées en SVG, pas des emojis) ---

// Renvoie le dessin SVG qui correspond à un type de mesure (pour les indicateurs du dashboard).
function icone(sensor) {
  // Selon le "sensor", on choisit le bon dessin dans cette liste.
  const d = {
    soil_moisture: '<path d="M12 3c3 4 6 7 6 11a6 6 0 0 1-12 0c0-4 3-7 6-11z"/>',
    soil_temperature: '<path d="M14 14.8V5a2 2 0 0 0-4 0v9.8a4 4 0 1 0 4 0z"/><path d="M12 9v6"/>',
    soil_EC: '<path d="M13 2 4 14h7l-1 8 9-12h-7l1-8z"/>',
    soil_pore_EC: '<path d="M3 8c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/><path d="M3 14c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/>',
    epsilon: '<circle cx="12" cy="12" r="3.2"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21"/>',
  }[sensor] || '<path d="M11 20c-4-1-7-5-7-10 5 0 9 2 10 7"/>'; // dessin par défaut (une feuille)
  // On entoure le dessin d'une balise <svg> et on renvoie le tout.
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + d + '</svg>';
}

// Les deux petites icônes des cartes plante : une goutte bleue et un thermomètre orange.
const ICONE_GOUTTE = '<svg viewBox="0 0 24 24" fill="#5aa9e6"><path d="M12 2s7 8 7 13a7 7 0 0 1-14 0c0-5 7-13 7-13z"/></svg>';
const ICONE_TEMP = '<svg viewBox="0 0 24 24" fill="none" stroke="#e85a28" stroke-width="2.4"><path d="M12 3v10"/><circle cx="12" cy="17" r="3"/></svg>';

// --- Fabriquer la carte d'une plante ---
// Cette fonction est PARTAGÉE : le dashboard ET le panneau du mode AR l'utilisent.
function creerCarte(plant) {
  // On récupère l'état du sol (ok/sec/humide). "|| {}" évite une erreur s'il est absent.
  const sol = plant.soil_status || {};
  // On cherche la mesure d'humidité parmi les dernières mesures de la plante.
  const hum = plant.latest.find((m) => m.sensor === 'soil_moisture');
  // Pareil pour la température.
  const temp = plant.latest.find((m) => m.sensor === 'soil_temperature');
  // Les infos de l'espèce (nom commun, nom latin, variété).
  const sp = plant.species || {};
  // On construit la ligne "espèce" : nom commun + nom latin en italique + variété.
  const meta = (sp.common_name || '') +
    (sp.scientific_name ? '<br><i>' + sp.scientific_name + '</i>' : '') +
    (sp.cultivar ? " '" + sp.cultivar + "'" : '');

  // On crée une rangée plante (même format que le dashboard, pour un seul style.css).
  const el = document.createElement('div');
  el.className = 'plant';
  el.innerHTML = `
    <div class="av"><img src="${photoDe(plant.code)}" alt="${plant.name}" loading="lazy"></div>
    <div class="nm"><b>${plant.name}</b><span>${plant.code} · Sol ${sol.label ?? '?'}</span></div>
    <div class="mini"><span class="pill">${formateMesure(hum)}</span><span class="pill">${formateMesure(temp)}</span></div>
  `;
  return el;
}
