// ===================================================================
// notifs.js
// Les NOTIFICATIONS que reçoit le client. Elles ne sont pas écrites "en dur" :
// on les calcule à partir des vraies données (état du sol, température,
// évolution sur 24 h, floraisons du jardin...).
// Utilisé par le tableau de bord (index.html) et la page de la mascotte (assistant.html).
// ===================================================================

// Le prénom de notre mascotte (le petit personnage de Cistea).
const MASCOTTE = 'Pépin';

// Les petits dessins des notifications, selon leur type.
const ICONES_NOTIF = {
  alerte: '<path d="M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11z"/><path d="M12 10v3M12 16h.01"/>',
  ok: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
  tendance: '<path d="M4 19h16"/><path d="m5 15 4-5 4 3 6-7"/>',
  froid: '<path d="M14 14.8V5a2 2 0 0 0-4 0v9.8a4 4 0 1 0 4 0z"/><path d="M12 9v6"/>',
  fleur: '<circle cx="12" cy="10" r="2.4"/><path d="M12 7.6C11 5 9 4 7.5 5S6.4 8.6 9.6 10M14.4 10c3.2-1.4 3.5-4 2.1-5S13 5 12 7.6M9.6 10c-3 1.2-3.4 3.9-2 4.9s3.4.2 4.4-2.5M12 12.4c1 2.7 3 3.5 4.4 2.5s1-3.7-2-4.9M12 13v8"/>',
  ar: '<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3"/><path d="m12 7 4 2.3v4.6L12 16l-4-2.1V9.3z"/>',
  capteur: '<path d="M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0"/><circle cx="12" cy="19.5" r="1"/>',
};

// (moisActuel, enFleur, moisAvant sont dans commun.js)

// --- Construit la liste des notifications (les plus importantes d'abord) ---
// ctx = { plants, especes, serieHum } : les données déjà chargées par la page.
function construireNotifs({ plants = [], especes = [], serieHum = [] }) {
  const n = [];
  const m = moisActuel();
  const aujourdhui = new Date().toISOString().slice(0, 10);   // ex. "2026-12-02" (pour les notifs du jour)

  // 1) L'état du sol de chaque plante : une ALERTE si une plante a soif ou trop d'eau.
  const ok = [];
  for (const p of plants) {
    const sol = p.soil_status || {};
    const v = fmt(sol.moisture);
    if (sol.state === 'dry') n.push({ id: 'sec-' + p.code, type: 'alerte', titre: `${p.name} a soif`,
      texte: `Sol à ${v} % (idéal 5 à 25 %). Un arrosage ce soir lui fera du bien.`, lien: 'plantes.html#' + p.code });
    else if (sol.state === 'wet') n.push({ id: 'humide-' + p.code, type: 'alerte', titre: `Trop d'eau pour ${p.name}`,
      texte: `Sol à ${v} %. Attends qu'il sèche avant d'arroser, sinon les racines pourrissent.`, lien: 'plantes.html#' + p.code });
    else if (sol.state === 'ok') ok.push(`${p.name} ${v} %`);
  }
  if (ok.length) n.push({ id: 'sol-ok-' + aujourdhui, type: 'ok', titre: ok.length > 1 ? 'Tes cistes vont bien' : 'Ta ciste va bien',
    texte: `${ok.join(' · ')} : pas besoin d'arroser aujourd'hui.`, img: 'img/mascotte.png' });

  // 2) La température du sol (moyenne).
  const t = moyenne(plants, 'soil_temperature');
  if (t != null && t < 12) n.push({ id: 'froid-' + aujourdhui, type: 'froid', titre: `Sol frais : ${fmt(t)} °C`,
    texte: "Tes cistes sont au repos pour l'hiver. Pas d'engrais avant le printemps." });
  else if (t != null && t > 28) n.push({ id: 'chaud-' + aujourdhui, type: 'alerte', titre: `Sol chaud : ${fmt(t)} °C`,
    texte: "Arrose plutôt le soir, quand il fait plus frais : l'eau s'évapore moins." });

  // 3) L'évolution de l'humidité sur 24 h.
  const vals = serieHum.map((p) => p.v).filter((v) => v != null);
  if (vals.length > 1) {
    const ecart = vals[vals.length - 1] - vals[0];
    if (Math.abs(ecart) < 0.5) n.push({ id: 'stable-' + aujourdhui, type: 'tendance', titre: 'Humidité stable sur 24 h',
      texte: `Entre ${fmt(Math.min(...vals))} et ${fmt(Math.max(...vals))} % depuis hier : le sol garde bien l'eau.`, lien: 'index.html#evolution' });
    else n.push({ id: 'tendance-' + aujourdhui, type: 'tendance', titre: ecart < 0 ? `Le sol sèche : ${fmt(ecart)} pts` : `Le sol s'humidifie : +${fmt(ecart)} pts`,
      texte: ecart < 0 ? "L'humidité baisse depuis hier. Surveille-la demain." : "Pluie ou arrosage récent : l'humidité remonte.", lien: 'index.html#evolution' });
  }

  // 4) La floraison de NOS cistes.
  const ciste = plants[0]?.species && especes.find((e) => e.slug === plants[0].species.slug);
  if (ciste?.flowering) {
    const fl = ciste.flowering;
    if (enFleur(fl, m)) n.push({ id: 'fleur-ciste-' + m, type: 'fleur', titre: 'Tes cistes sont en fleur !',
      texte: 'Fleurs roses jusqu\'en ' + MOIS[fl.end_month - 1] + '. Va les voir en AR.', lien: 'ar.html' });
    else { const k = moisAvant(fl, m); n.push({ id: 'fleur-ciste-' + m, type: 'fleur', titre: `Floraison dans ${k} mois`,
      texte: `Les fleurs roses de tes cistes arrivent en ${MOIS[fl.start_month - 1]}.`, lien: 'plantes.html' }); }
  }

  // 5) Ce qui fleurit au jardin en ce moment, ou la prochaine floraison.
  const autres = especes.filter((e) => e.slug !== ciste?.slug && e.flowering);
  const enCeMoment = autres.filter((e) => enFleur(e.flowering, m));
  if (enCeMoment.length) n.push({ id: 'jardin-fleur-' + m, type: 'fleur', titre: 'En fleur au jardin',
    texte: enCeMoment.map((e) => e.common_name).join(', ') + '.', lien: 'plantes.html#' + enCeMoment[0].slug, img: fleurDe(enCeMoment[0].slug) });
  else if (autres.length) {
    const proch = [...autres].sort((a, b) => moisAvant(a.flowering, m) - moisAvant(b.flowering, m))[0];
    n.push({ id: 'jardin-proch-' + m, type: 'fleur', titre: 'Prochaine floraison au jardin',
      texte: `${proch.common_name}, en ${MOIS[proch.flowering.start_month - 1]}.`, lien: 'plantes.html#' + proch.slug, img: fleurDe(proch.slug) });
  }

  // 6) La découverte du jour : une espèce différente chaque jour.
  if (autres.length) {
    const jourAn = Math.floor(Date.now() / 86400000);
    const e = autres[jourAn % autres.length];
    n.push({ id: 'decouverte-' + aujourdhui, type: 'fleur', titre: `À découvrir : ${e.common_name}`,
      texte: `${e.plant_count} plant${e.plant_count > 1 ? 's' : ''} au jardin. ${e.plant_type ? 'Une ' + e.plant_type + ' ' : ''}à fleurs ${(e.flower_colors || '').split(/[,;(]/)[0].trim()}.`,
      lien: 'plantes.html#' + e.slug, img: fleurDe(e.slug) });
  }

  // 7) Le mode AR (si on ne l'a pas encore ouvert aujourd'hui).
  if (localStorage.getItem('ar-vu') !== aujourdhui) n.push({ id: 'ar-' + aujourdhui, type: 'ar', titre: "Ta ciste 3D t'attend",
    texte: 'Scanne le tracker T05 pour la voir pousser en réalité augmentée.', lien: 'ar.html' });

  // 8) Le capteur : alerte s'il ne répond plus depuis plus de 2 h.
  const frais = fraicheur(plants);
  if (/ h$/.test(frais) && parseInt(frais.replace(/\D/g, '')) >= 2) n.push({ id: 'capteur-' + aujourdhui, type: 'alerte',
    titre: 'Le capteur ne répond plus', texte: `Dernière mesure ${frais}. Vérifie la sonde de la zone T05.` });
  else n.push({ id: 'capteur-ok', type: 'capteur', titre: 'Capteur connecté', texte: `Dernière mesure reçue ${frais}.` });

  return n;
}

// --- Notifications lues / non lues (mémorisées dans le navigateur) ---
const notifsLues = () => JSON.parse(localStorage.getItem('notifs-lues') || '[]');
function marquerLue(id) {
  const l = notifsLues();
  if (!l.includes(id)) localStorage.setItem('notifs-lues', JSON.stringify([...l, id]));
}
function nbNonLues(notifs) { const l = notifsLues(); return notifs.filter((x) => !l.includes(x.id)).length; }

// "en oct.." -> "en oct." (les mois abrégés finissent déjà par un point).
const sansDoublePoint = (t) => t.replace(/\.\./g, '.');

// --- Fabrique l'élément HTML d'une notification ---
function elementNotif(x) {
  const el = document.createElement(x.lien ? 'a' : 'div');
  if (x.lien) el.href = x.lien;
  el.className = 'notif n-' + x.type + (notifsLues().includes(x.id) ? ' lue' : '');
  // Une photo si la notif concerne une espèce, sinon une petite icône.
  const visuel = x.img
    ? `<img src="${x.img}" alt="">`
    : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONES_NOTIF[x.type]}</svg>`;
  el.innerHTML = `<span class="ni">${visuel}</span><span class="nt"><b>${x.titre}</b><span>${sansDoublePoint(x.texte)}</span></span><span class="np"></span>`;
  // Cliquer sur une notif la marque comme lue.
  el.addEventListener('click', () => { marquerLue(x.id); el.classList.add('lue'); document.dispatchEvent(new Event('notifs-maj')); });
  return el;
}
