// ===================================================================
// assistant.js
// La page de Pépin, la mascotte : un petit "chatbot" qui répond aux questions
// du client avec les VRAIES données du jardin (pas d'IA : on reconnaît des mots-clés).
// Les fonctions lireApi, lirePlants, lireEspeces, moyenne, fmt... viennent de commun.js,
// construireNotifs, elementNotif... de notifs.js.
// ===================================================================

const $ = (s) => document.querySelector(s);
const messagesEl = $('#messages');

// Les données chargées une fois au début (puis mises à jour chaque minute).
let D = { tracker: null, plants: [], especes: [], serieHum: [] };
let notifs = [];

// Des mots trop courants pour désigner une espèce ("Iris des jardins", "Sauge à petites feuilles"...).
const MOTS_COMMUNS = ['jardins', 'petites', 'feuilles', 'subsp', 'royal'];

// Enlève les accents et met en minuscules : "Rosée ?" -> "rosee ?" (plus facile à comparer).
const simple = (t) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

// ===================================================================
// 1. LE CERVEAU DE PÉPIN : trouve une réponse à une question
// Chaque réponse = { texte, boutons } ; un bouton est un lien { label, href }
// ou une nouvelle question à poser { label, q }.
// ===================================================================
function repondre(question) {
  const q = simple(question);
  const { plants, especes } = D;
  const h = moyenne(plants, 'soil_moisture'), t = moyenne(plants, 'soil_temperature');
  const etat = etatGlobal(plants);
  const noms = plants.map((p) => p.name).join(' et ');

  // Une espèce du jardin est-elle citée ? (ex. "sauge", "iris", "joubarbe"...)
  const espece = especes.find((e) => simple(e.common_name + ' ' + e.display_name).split(/[^a-z]+/)
    .some((mot) => mot.length > 3 && !MOTS_COMMUNS.includes(mot) && q.includes(mot)));
  // Une de nos plantes est-elle citée ? (Garrigue, Rosée)
  const plante = plants.find((p) => q.includes(simple(p.name)));

  if (/jeu|jouer|devine|quiz/.test(q)) return { jeu: true };

  if (/bonjour|salut|coucou|hello|hey/.test(q))
    return { texte: `Coucou ! ${etat === 'ok' ? `${noms} vont bien aujourd'hui.` : 'Il y a quelque chose à surveiller au jardin.'} Que veux-tu savoir ?` };

  if (/merci|super|genial|cool|top/.test(q))
    return { texte: 'Avec plaisir ! Je surveille tes cistes jour et nuit.' };

  if (/qui es|ton nom|t'appelle|tu es qui|pepin/.test(q))
    return { texte: `Je suis ${MASCOTTE}, la petite pousse de Cistea. Je lis les mesures de la sonde de ta zone (T05) et je te dis quoi faire pour tes cistes.` };

  if (plante) {
    const sol = plante.soil_status || {};
    const m = (s) => formateMesure(plante.latest.find((x) => x.sensor === s));
    return { texte: `<b>${plante.name}</b> (${plante.code}) : sol <b>${sol.label ?? '?'}</b>. Humidité ${m('soil_moisture')}, température ${m('soil_temperature')}, conductivité ${m('soil_EC')}.`,
      boutons: [{ label: 'Voir sa fiche', href: 'plantes.html#' + plante.code }] };
  }

  if (/arros|\beau\b|soif|\bsec|humid|mouill/.test(q)) {
    if (etat === 'dry') { const p = plants.find((x) => x.soil_status?.state === 'dry');
      return { texte: `Oui ! ${p.name} a soif : le sol est à ${fmt(p.soil_status.moisture)} %, sous les 5 % conseillés. Arrose ce soir, au pied, sans mouiller les feuilles.` }; }
    if (etat === 'wet') return { texte: `Non, surtout pas : le sol est à ${fmt(h)} %, c'est trop humide. Attends qu'il redescende sous 25 %.` };
    return { texte: `Pas besoin ! Le sol est à <b>${fmt(h)} %</b>, pile dans la zone idéale (5 à 25 %). Les cistes aiment les sols plutôt secs : trop d'eau leur fait plus de mal que pas assez.`,
      boutons: [{ label: 'Voir la courbe 24 h', href: 'index.html#evolution' }] };
  }

  if (/temp|froid|chaud|degre|gel|hiver/.test(q))
    return { texte: `Le sol est à <b>${fmt(t)} °C</b>. ${t < 12 ? "C'est frais : tes cistes sont au repos pour l'hiver, c'est normal." : t > 28 ? 'Il fait chaud : arrose plutôt le soir.' : 'Une température confortable pour tes cistes.'}` };

  if (/engrais|nourri|fertili|compost/.test(q))
    return { texte: `${t != null && t < 12 ? "Pas maintenant : en hiver la plante dort et n'utilise pas l'engrais." : 'Un peu au printemps suffit.'} Les cistes poussent naturellement dans des sols pauvres, ils n'ont presque pas besoin d'engrais.` };

  if (espece) {
    const fl = espece.flowering;
    return { texte: `<b>${espece.common_name}</b> (<i>${espece.display_name}</i>) : ${espece.plant_count} plant${espece.plant_count > 1 ? 's' : ''} au jardin. ${fl ? `Floraison de ${MOIS[fl.start_month - 1]} à ${MOIS[fl.end_month - 1]}${enFleur(fl, moisActuel()) ? ' : elle est en fleur en ce moment !' : '.'}` : ''} ${(espece.summary || '').split('. ')[0]}.`,
      boutons: [{ label: 'Voir la fiche', href: 'plantes.html#' + espece.slug }] };
  }

  if (/fleur|floraison|fleuri/.test(q) && !/jardin/.test(q)) {
    const ciste = especes.find((e) => e.slug === plants[0]?.species?.slug);
    const fl = ciste?.flowering;
    if (!fl) return { texte: 'Je ne connais pas encore la date de floraison.' };
    const m = moisActuel();
    return { texte: enFleur(fl, m) ? `Tes cistes sont en fleur en ce moment, jusqu'en ${MOIS[fl.end_month - 1]} !`
      : `Tes cistes fleuriront en <b>${MOIS[fl.start_month - 1]}</b>, dans ${moisAvant(fl, m)} mois : de grandes fleurs roses froissées au cœur jaune.`,
      boutons: [{ label: 'Et le reste du jardin ?', q: 'Qu\'est-ce qui fleurit au jardin ?' }] };
  }

  if (/\bar\b|realite|camera|tracker|3d|scann/.test(q))
    return { texte: "Ouvre le mode AR sur ton téléphone, vise le tracker T05 de près (40 à 50 cm), puis recule d'environ 1 m : une ciste 3D pousse et tes mesures s'affichent en direct.",
      boutons: [{ label: 'Lancer le mode AR', href: 'ar.html' }] };

  if (/notif|alerte|nouveau|neuf|quoi de|resume/.test(q)) {
    const top = notifs.slice(0, 3).map((x) => '• ' + x.titre).join('<br>');
    return { texte: `Voici l'essentiel :<br>${top}`, boutons: [{ label: 'Toutes les notifications', href: '#notifs' }] };
  }

  if (/jardin|combien|espece|plante|fleurit/.test(q)) {
    const total = especes.reduce((n, e) => n + (e.plant_count || 0), 0);
    const m = moisActuel();
    const enF = especes.filter((e) => enFleur(e.flowering, m)).map((e) => e.common_name);
    return { texte: `Le jardin compte <b>${total} plants</b> de <b>${especes.length} espèces</b>. ${enF.length ? 'En fleur en ce moment : ' + enF.join(', ') + '.' : "Rien n'est en fleur ce mois-ci, c'est l'hiver."}`,
      boutons: [{ label: 'Voir toutes les fleurs', href: 'plantes.html' }] };
  }

  if (/capteur|sonde|mesure|donnee|batterie/.test(q)) {
    const dev = plants[0]?.device;
    return { texte: `La ${dev?.name || 'sonde'} (${dev?.device_id || '?'}) mesure le sol toutes les heures. Dernière mesure reçue ${fraicheur(plants)}.` };
  }

  // Rien de reconnu : on propose des idées.
  return { texte: "Hmm, je n'ai pas compris… Je sais parler d'arrosage, de température, de floraison, de tes plantes, du jardin et du mode AR. Essaie une de ces questions :" };
}

// ===================================================================
// 2. AFFICHER LA DISCUSSION
// ===================================================================

// Ajoute une bulle dans la discussion (qui = 'moi' ou 'pepin').
function bulle(qui, html, boutons = []) {
  const el = document.createElement('div');
  el.className = 'msg ' + qui;
  el.innerHTML = (qui === 'pepin' ? '<img class="av-msg" src="img/mascotte.png" alt="">' : '') + `<div class="txt">${sansDoublePoint(html)}</div>`;
  if (boutons.length) {
    const zone = document.createElement('div');
    zone.className = 'msg-boutons';
    for (const b of boutons) {
      const a = document.createElement(b.href ? 'a' : 'button');
      a.textContent = b.label;
      if (b.href) a.href = b.href;
      else a.addEventListener('click', () => {
        // Un choix du jeu ne se clique qu'une fois : on désactive les autres boutons.
        if (b.action) { zone.querySelectorAll('button').forEach((x) => { x.disabled = true; }); a.classList.add('choisi'); b.action(); }
        else poser(b.q);
      });
      zone.append(a);
    }
    el.querySelector('.txt').append(zone);
  }
  // Un petit haut-parleur sur chaque réponse de Pépin : il la lit à voix haute (pour les malvoyants).
  if (qui === 'pepin' && 'speechSynthesis' in window) {
    const ecoute = document.createElement('button');
    ecoute.type = 'button';
    ecoute.className = 'msg-ecoute';
    ecoute.setAttribute('aria-label', 'Écouter la réponse de Pépin');
    ecoute.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 8.5a5 5 0 0 1 0 7"/></svg>';
    // On lit seulement le texte (sans les boutons de réponse).
    ecoute.addEventListener('click', () => {
      const copie = el.querySelector('.txt').cloneNode(true);
      copie.querySelector('.msg-boutons')?.remove();
      lireAVoixHaute(copie.textContent);
    });
    el.append(ecoute);
  }
  messagesEl.append(el);
  messagesEl.scrollTop = messagesEl.scrollHeight;   // on descend en bas de la discussion
  return el;
}

// Le client pose une question : on l'affiche, Pépin "écrit…" puis répond.
function poser(question) {
  if (!question.trim()) return;
  // On note qu'on a parlé à Pépin aujourd'hui (étape du « parcours du jour »).
  localStorage.setItem('pepin-vu', new Date().toISOString().slice(0, 10));
  bulle('moi', question.replace(/</g, '&lt;'));   // on évite d'interpréter du HTML tapé par l'utilisateur
  const ecrit = bulle('pepin', '<span class="ecrit"><i></i><i></i><i></i></span>');
  // Un petit délai pour faire "vivant" (comme quelqu'un qui tape).
  setTimeout(() => {
    ecrit.remove();
    const r = repondre(question);
    if (r.jeu) { lancerJeu(); return; }
    const inconnu = r.texte.startsWith('Hmm');
    bulle('pepin', r.texte, inconnu ? SUGGESTIONS.slice(0, 4).map((s) => ({ label: s, q: s })) : (r.boutons || []));
    // Pépin saute de joie quand il répond.
    $('#perso').classList.remove('content'); void $('#perso').offsetWidth; $('#perso').classList.add('content');
    gagnerLien();
  }, 650 + Math.random() * 400);
}

// Les questions toutes prêtes (on clique au lieu d'écrire : plus rapide).
const SUGGESTIONS = ['Jouer : devine la fleur', 'Dois-je arroser ?', 'Comment va Garrigue ?', 'Quoi de neuf ?', 'Quand fleurissent mes cistes ?',
  "Comment marche l'AR ?", 'Parle-moi de la sauge', 'Combien de plantes au jardin ?'];
function afficherSuggestions() {
  $('#suggestions').replaceChildren(...SUGGESTIONS.map((s) => {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = s;
    b.addEventListener('click', () => poser(s));
    return b;
  }));
}

$('#saisie').addEventListener('submit', (ev) => {
  ev.preventDefault();          // sinon le formulaire recharge la page
  poser($('#question').value);
  $('#question').value = '';
});
$('#jouer').addEventListener('click', () => poser('Jouer : devine la fleur'));
$('#effacer').addEventListener('click', () => { messagesEl.replaceChildren(); direBonjour(); });

// ===================================================================
// 2 bis. LE JEU « DEVINE LA FLEUR » (l'option originale de Pépin)
// Pépin montre une fleur détourée du jardin, sans son nom, et propose 3 réponses.
// Ça fait découvrir les 11 espèces du jardin en s'amusant (et ça fait grandir le lien).
// ===================================================================
const scoreJeu = () => JSON.parse(localStorage.getItem('jeu-fleur') || '{"bon":0,"total":0}');

function lancerJeu() {
  const pool = D.especes;
  if (pool.length < 3) { bulle('pepin', 'Les fleurs du jardin sont encore en train de charger, réessaie dans un instant !'); return; }
  const bonne = pool[Math.floor(Math.random() * pool.length)];
  // 2 mauvaises réponses au hasard, puis on mélange les 3 choix.
  const autres = pool.filter((e) => e !== bonne).sort(() => Math.random() - 0.5).slice(0, 2);
  const choix = [bonne, ...autres].sort(() => Math.random() - 0.5);
  bulle('pepin', `<b>Devine la fleur !</b> Quelle plante du jardin se cache ici ?
    <span class="jeu-img"><img src="${fleurDe(bonne.slug)}" alt="Fleur mystère"></span>`,
    choix.map((e) => ({ label: e.common_name, action: () => verifierJeu(e, bonne) })));
}

function verifierJeu(choisie, bonne) {
  bulle('moi', choisie.common_name);
  const s = scoreJeu();
  s.total++;
  const gagne = choisie === bonne;
  if (gagne) s.bon++;
  localStorage.setItem('jeu-fleur', JSON.stringify(s));
  const fl = bonne.flowering;
  setTimeout(() => {
    bulle('pepin', `${gagne ? '<b>Bravo !</b> C\'est bien' : '<b>Raté…</b> C\'était'} la <b>${bonne.common_name}</b> (<i>${bonne.display_name}</i>) :
      ${bonne.plant_count} plant${bonne.plant_count > 1 ? 's' : ''} au jardin${fl ? `, en fleur de ${MOIS[fl.start_month - 1]} à ${MOIS[fl.end_month - 1]}` : ''}.<br>Ton score : <b>${s.bon} / ${s.total}</b>`,
      [{ label: gagne ? 'Encore une !' : 'Rejouer', action: lancerJeu }, { label: 'Voir sa fiche', href: 'plantes.html#' + bonne.slug }]);
    if (gagne) { $('#perso').classList.remove('content'); void $('#perso').offsetWidth; $('#perso').classList.add('content'); gagnerLien(); }
  }, 500);
}

// ===================================================================
// 3. LE LIEN AVEC PÉPIN (grandit quand on l'utilise, mémorisé dans le navigateur)
// ===================================================================
function majLien() {
  const n = Math.min(6, +(localStorage.getItem('lien-pepin') || 1));
  $('#lien-c').textContent = n + ' / 6';
  [...$('#lien-seg').children].forEach((s, i) => s.classList.toggle('on', i < n));
}
let questionsPosees = 0;
function gagnerLien() {
  questionsPosees++;
  // +1 cran toutes les 2 questions (max 6).
  if (questionsPosees % 2 === 0) localStorage.setItem('lien-pepin', Math.min(6, +(localStorage.getItem('lien-pepin') || 1) + 1));
  majLien();
}

// ===================================================================
// 4. LES NOTIFICATIONS (toutes)
// ===================================================================
function afficherNotifs() {
  $('#notifs-liste').replaceChildren(...notifs.map(elementNotif));
  const k = nbNonLues(notifs);
  $('#notif-n').textContent = k; $('#notif-n').hidden = k === 0;
}
document.addEventListener('notifs-maj', afficherNotifs);
$('#tout-lu').addEventListener('click', () => { notifs.forEach((x) => marquerLue(x.id)); afficherNotifs(); });

// ===================================================================
// 5. CHARGEMENT DES DONNÉES
// ===================================================================
function direBonjour() {
  const etat = etatGlobal(D.plants);
  const h = moyenne(D.plants, 'soil_moisture');
  bulle('pepin', `Coucou, moi c'est <b>${MASCOTTE}</b> ! ${D.plants.length ? (etat === 'ok'
    ? `Bonne nouvelle : ${D.plants.map((p) => p.name).join(' et ')} vont bien, le sol est à ${fmt(h)} %.`
    : 'Il y a quelque chose à surveiller au jardin, regarde tes notifications.') : ''} Pose-moi une question ou clique sur une idée en dessous.`);
}

async function charger() {
  try {
    D.tracker = await lireApi('/ar/trackers/' + MON_TRACKER);
    D.plants = await lirePlants(D.tracker.plants);
    if (!D.especes.length) D.especes = await lireEspeces().catch(() => []);
    const device = D.plants[0]?.device?.device_id;
    if (device) D.serieHum = (await lireApi(`/devices/${device}/measurements?metric=soil_moisture&from=-24h&interval=1h`)).points || [];

    // Le personnage : son humeur dépend de l'état du sol.
    const etat = etatGlobal(D.plants);
    $('#humeur').textContent = { ok: 'content', dry: 'assoiffé', wet: 'trempé' }[etat] || 'curieux';
    $('#halo').className = 'halo e-' + etat;
    $('#p-hum').textContent = fmt(moyenne(D.plants, 'soil_moisture')) + ' %';
    $('#p-sol').textContent = labelSol(etat).replace('Sol ', '');
    $('#p-sol').className = 'e-' + etat;
    $('#p-temp').textContent = fmt(moyenne(D.plants, 'soil_temperature')) + ' °C';

    notifs = construireNotifs(D);
    afficherNotifs();
  } catch (e) {
    $('#notifs-liste').innerHTML = '<p class="vide">Données indisponibles pour le moment.</p>';
  }
}

afficherSuggestions();
majLien();
charger().then(direBonjour);
setInterval(charger, 60 * 1000);

// "Écouter la page" (panneau Affichage) : on lit la dernière réponse de Pépin.
window.resumeVocal = () => {
  const derniers = document.querySelectorAll('.msg.pepin .txt');
  const t = derniers[derniers.length - 1]?.cloneNode(true);
  t?.querySelector('.msg-boutons')?.remove();
  return 'Discussion avec Pépin. ' + (t ? 'Dernière réponse : ' + t.textContent : '');
};
