// ===================================================================
// site.js
// Ce fichier fait vivre le TABLEAU DE BORD (index.html) :
// il va chercher les vraies données dans l'API et remplit la page avec.
// Les fonctions lireApi, lirePlants, photoDe, formateMesure, moyenne, fmt... viennent de commun.js.
// ===================================================================

// Petit raccourci : $('#truc') = document.querySelector('#truc').
const $ = (s) => document.querySelector(s);

// L'identifiant du capteur (device) de notre tracker (sert aux graphiques).
let device = null;
// Réglages actuels du grand graphique : la période (en heures) et la mesure affichée.
let periode = 24;
let mesureGraph = 'soil_moisture';

// Pour chaque mesure du graphique : son unité, ses décimales, sa couleur et l'écart minimum de l'axe.
const INFO_MESURE = {
  soil_moisture:    { unite: '%',     dec: 1, couleur: 'var(--brique)', ecart: 4 },
  soil_temperature: { unite: '°C',    dec: 1, couleur: 'var(--ink)', ecart: 4 },
  soil_EC:          { unite: 'mS/cm', dec: 2, couleur: 'var(--courbe-ec)', ecart: 0.1 },
};

// (moyenne, fmt, fraicheur, etatGlobal, labelSol, heure, jour, MOIS sont dans commun.js)

// --- Dessiner une courbe ---
// À partir de points {t, v}, calcule la LIGNE et l'AIRE (en dessous) au format SVG.
// ecartMini : l'écart minimum affiché entre le bas et le haut (sinon 15,0 -> 15,2 % ressemblerait à une chute énorme).
function traces(points, W, H, pad, ecartMini=0){
  const vals=points.map(p=>p.v).filter(v=>v!=null);
  if(vals.length<2) return null;            // il faut au moins 2 points pour une courbe
  let min=Math.min(...vals), max=Math.max(...vals);
  if(max-min<ecartMini){ const milieu=(min+max)/2; min=milieu-ecartMini/2; max=milieu+ecartMini/2; }
  if(min===max){min-=1;max+=1;}             // évite une division par zéro
  const n=points.length;
  const x=i=>pad+i*(W-2*pad)/(n-1);          // position horizontale du point n° i
  const y=v=>H-pad-(v-min)/(max-min)*(H-2*pad); // position verticale (0 = en HAUT en SVG)
  const pts=points.map((p,i)=>x(i).toFixed(1)+' '+y(p.v==null?min:p.v).toFixed(1));
  return {
    line:'M'+pts.join(' L'),
    area:`M${x(0).toFixed(1)} ${H} L${pts.join(' L')} L${x(n-1).toFixed(1)} ${H}Z`,
    min, max
  };
}

// --- Une ligne "plante" (carte Mes plantes) : un lien vers sa fiche ---
function lignePlante(p){
  const sol=p.soil_status||{};
  const hum=p.latest.find(m=>m.sensor==='soil_moisture'), temp=p.latest.find(m=>m.sensor==='soil_temperature');
  const el=document.createElement('a'); el.className='plant'; el.href='plantes.html#'+p.code;
  el.innerHTML=`<div class="av"><img src="${photoDe(p.code)}" alt="${p.name}" loading="lazy"></div>
    <div class="nm"><b>${p.name}</b><span>${p.code} · Sol ${sol.label??'?'}</span></div>
    <div class="mini"><span class="pill">${formateMesure(hum)}</span><span class="pill">${formateMesure(temp)}</span></div>`;
  return el;
}

// ===================================================================
// LE CARROUSEL "Nos cistes"
// Les diapos sont côte à côte dans .slides, qui défile horizontalement
// (scroll-snap en CSS = chaque diapo se "cale" toute seule, et le swipe au doigt marche).
// ===================================================================
const slides = $('#slides');
const dotsEl = $('#dots');
let indexDiapo = 0;   // la diapo affichée
let auto = null;      // le minuteur du défilement automatique

// Les diapos (la zone + une par plante).
const diapos = () => [...slides.children];

// Va à la diapo n° i (si on dépasse la fin, on revient au début).
function allerA(i){
  const n = diapos().length;
  indexDiapo = (i + n) % n;
  slides.scrollTo({ left: indexDiapo * slides.clientWidth, behavior: 'smooth' });
  majDots();
}

// Allume le bon point sous le carrousel.
function majDots(){
  [...dotsEl.children].forEach((d,i)=>d.classList.toggle('on', i===indexDiapo));
  // Le compteur "3 / 13" en haut à droite (pratique quand il y a beaucoup de fleurs).
  $('#compteur').textContent = (indexDiapo+1)+' / '+diapos().length;
}

// Recrée les points (un par diapo) ; un clic sur un point affiche sa diapo.
function creerDots(){
  dotsEl.replaceChildren(...diapos().map((_,i)=>{
    const b=document.createElement('button');
    b.setAttribute('aria-label','Diapo '+(i+1));
    b.addEventListener('click',()=>{ allerA(i); relancerAuto(); });
    return b;
  }));
  majDots();
}

// Défilement automatique toutes les 5 secondes.
function relancerAuto(){
  clearInterval(auto);
  // "Réduire les animations" (panneau Affichage) : le carrousel ne défile plus tout seul.
  if (document.documentElement.dataset.anim === 'non') return;
  auto = setInterval(()=>allerA(indexDiapo+1), 5000);
}

// Quand l'utilisateur fait défiler au doigt, on met les points à jour.
slides.addEventListener('scroll', ()=>{
  const i = Math.round(slides.scrollLeft / slides.clientWidth);
  if(i!==indexDiapo){ indexDiapo=i; majDots(); }
}, { passive:true });
$('#prev').addEventListener('click', ()=>{ allerA(indexDiapo-1); relancerAuto(); });
$('#next').addEventListener('click', ()=>{ allerA(indexDiapo+1); relancerAuto(); });
// On met en pause quand la souris est dessus (pour avoir le temps de lire).
$('#carrousel').addEventListener('mouseenter', ()=>clearInterval(auto));
$('#carrousel').addEventListener('mouseleave', relancerAuto);
slides.addEventListener('touchstart', ()=>clearInterval(auto), { passive:true });
slides.addEventListener('touchend', relancerAuto, { passive:true });
// Si on redimensionne la fenêtre, on recale la diapo courante.
window.addEventListener('resize', ()=>slides.scrollTo({ left: indexDiapo * slides.clientWidth }));
creerDots();

// Remplit (ou met à jour) une diapo par plante : fond fleuri, fleur, nom, mesures.
function majCarrousel(tracker, plants){
  // La 1re diapo (la zone) : la vraie photo de l'espèce donnée par l'API.
  const photo = plants[0]?.species?.photo;
  if(photo && $('#zone-photo').dataset.src !== photo.file_url){
    $('#zone-photo').dataset.src = photo.file_url;
    $('#zone-photo').src = photo.thumbnails?.['640'] || photo.file_url;
    $('#zone-photo').alt = photo.alt_text || 'Ciste de Crète';
    $('#zone-credit').textContent = photo.attribution || '';
  }
  const sp = plants[0]?.species || {};
  $('#zone-meta').innerHTML = `${sp.common_name||'Ciste'} · <i>${sp.scientific_name||''}</i><br>${plants.length} touffe${plants.length>1?'s':''} suivie${plants.length>1?'s':''} · ${fraicheur(plants)}`;
  $('#zone-pills').innerHTML = `<span class="pill">${ICONE_GOUTTE}${fmt(moyenne(plants,'soil_moisture'))} %</span><span class="pill">${ICONE_TEMP}${fmt(moyenne(plants,'soil_temperature'))} °C</span>`;

  // Une diapo par plante : on la crée la 1re fois, puis on met juste son contenu à jour
  // (comme ça, le rafraîchissement toutes les minutes ne fait pas sauter le carrousel).
  let nouvelles = false;
  for(const p of plants){
    let s = slides.querySelector(`[data-code="${p.code}"]`);
    if(!s){ s=document.createElement('article'); s.className='slide fleuri'; s.dataset.code=p.code; slides.append(s); nouvelles=true; }
    const sol=p.soil_status||{}, esp=p.species||{};
    const hum=p.latest.find(m=>m.sensor==='soil_moisture'), temp=p.latest.find(m=>m.sensor==='soil_temperature');
    s.innerHTML = `
      <img class="fleur" src="${photoDe(p.code)}" alt="">
      <span class="kicker">${p.code}</span>
      <h3>${p.name}</h3>
      <p class="meta">${esp.common_name||''}${esp.cultivar?" '"+esp.cultivar+"'":''}<br><i>${esp.scientific_name||''}</i></p>
      <div class="bas">
        <span class="badge ${sol.state==='ok'?'':'calme'}">Sol ${sol.label??'?'}</span>
        <span class="pill">${ICONE_GOUTTE}${formateMesure(hum)}</span>
        <span class="pill">${ICONE_TEMP}${formateMesure(temp)}</span>
      </div>
      <a class="round-btn" href="plantes.html#${p.code}" aria-label="Fiche de ${p.name}"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M5 12h14M13 6l6 6-6 6"/></svg></a>`;
  }
  if(nouvelles || dotsEl.children.length!==diapos().length){ creerDots(); relancerAuto(); }
}


// Ajoute une diapo par ESPÈCE du jardin (toutes les fleurs), avec sa vraie photo.
// Même mise en page que les cartes de nos cistes : fond fleuri + fleur détourée à droite.
// La liste des espèces ne change pas : on ne la demande qu'une fois.
let especesChargees = false;
function ajouterFleursDuJardin(especes){
  if(especesChargees || !especes.length) return;
  especesChargees = true;
  for(const e of especes){
    if(e.slug === 'cistus-creticus-bali') continue;   // nos cistes ont déjà leurs diapos
    const s=document.createElement('article');
    s.className='slide fleuri slide-espece'; s.dataset.code=e.slug;
    const fl=e.flowering;
    const floraison = fl ? MOIS[fl.start_month-1]+' → '+MOIS[fl.end_month-1] : '';
    // On garde seulement la 1re couleur ("rose, rouge, pourpre…" -> "rose").
    const couleur = (e.flower_colors||'').split(/[,;(]/)[0].trim();
    const photo = e.photo;
    s.innerHTML = `
      <img class="fleur" src="${fleurDe(e.slug)}" alt="${e.common_name}" loading="lazy">
      <span class="kicker">Fleur du jardin · ${e.plant_count} plant${e.plant_count>1?'s':''}</span>
      <h3>${e.common_name}</h3>
      <p class="meta"><i>${e.display_name}</i></p>
      <div class="bas">
        ${floraison ? `<span class="badge">Floraison ${floraison}</span>` : ''}
        ${couleur ? `<span class="pill">${couleur}</span>` : ''}
      </div>
      <a class="round-btn" href="plantes.html#${e.slug}" aria-label="Fiche ${e.common_name}"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M5 12h14M13 6l6 6-6 6"/></svg></a>`;
    slides.append(s);
  }
  creerDots(); relancerAuto();
}

// ===================================================================
// LE GRAND GRAPHIQUE (24 h / 7 j / 30 j, et humidité / température / conductivité)
// ===================================================================
let seriesGraph = {};   // les 3 séries chargées pour la période en cours

async function majEvolution(){
  if(!device) return;
  const from = periode>=720 ? '-30d' : periode>=168 ? '-7d' : '-24h';
  const interval = periode>=720 ? '1d' : periode>=168 ? '6h' : '1h';
  // On demande les trois séries en même temps.
  const [hum,temp,ec] = await Promise.all(['soil_moisture','soil_temperature','soil_EC'].map(m=>
    lireApi(`/devices/${device}/measurements?metric=${m}&from=${from}&interval=${interval}`)));
  seriesGraph = { soil_moisture: hum.points||[], soil_temperature: temp.points||[], soil_EC: ec.points||[] };

  // Sous chaque chiffre : "min X · max Y".
  const mm=(pts,u,d=1)=>{ const v=pts.map(p=>p.v).filter(x=>x!=null); return v.length?`min ${fmt(Math.min(...v),d)} · max ${fmt(Math.max(...v),d)} ${u}`:'—'; };
  $('#ev-hum-mm').textContent = mm(seriesGraph.soil_moisture,'%');
  $('#ev-temp-mm').textContent = mm(seriesGraph.soil_temperature,'°C');
  $('#ev-ec-mm').textContent = mm(seriesGraph.soil_EC,'mS/cm',2);
  $('#ev-titre').textContent = 'Évolution sur '+(periode>=720?'30 jours':periode>=168?'7 jours':'24 h');
  dessinerGraphique();
}

// Dessine la mesure choisie (sans recharger l'API).
function dessinerGraphique(){
  const info = INFO_MESURE[mesureGraph];
  const pts = seriesGraph[mesureGraph] || [];
  const t = traces(pts, 580, 220, 8, info.ecart);
  if(!t) return;
  $('#ev-area').setAttribute('d', t.area);
  $('#ev-line').setAttribute('d', t.line);
  // En style (et pas en attribut) : on peut utiliser les variables CSS, qui changent en mode clair.
  $('#ev-line').style.stroke = info.couleur;
  $('#ev-s1').style.stopColor = info.couleur;
  $('#ev-s2').style.stopColor = info.couleur;
  $('#ev-ymax').textContent = fmt(t.max, info.dec)+' '+info.unite;
  $('#ev-ymin').textContent = fmt(t.min, info.dec)+' '+info.unite;
  // L'axe du bas : 5 repères répartis sur la période (heure sur 24 h, date sur 7 j / 30 j).
  const reperes = [0, .25, .5, .75].map(f=>pts[Math.round(f*(pts.length-1))]);
  const spans = $('#ev-axis').children;
  reperes.forEach((p,i)=>{ spans[i].textContent = p ? (periode>=168 ? jour(p.t) : heure(p.t)) : ''; });
}

// ===================================================================
// LA FONCTION PRINCIPALE : remplit toute la page avec les données de l'API
// ===================================================================
async function charger(){
  try{
    // 1) Notre tracker, puis la fiche complète de ses plantes.
    const tracker = await lireApi('/ar/trackers/'+MON_TRACKER);
    const plants = await lirePlants(tracker.plants);
    const dev = plants[0]?.device;
    device = dev?.device_id;
    const frais = fraicheur(plants);

    // 2) En-tête.
    $('#sub').textContent = `${plants.map(p=>p.name).join(' & ')} · Zone ${tracker.name} · données du capteur ${frais}`;
    $('#now').textContent = new Date().toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'long',...PARIS})+' · '+heure(Date.now());

    // 3) Les moyennes et l'état du sol.
    const h=moyenne(plants,'soil_moisture'), t=moyenne(plants,'soil_temperature'), ec=moyenne(plants,'soil_EC');
    const etat=etatGlobal(plants), lab=labelSol(etat);

    // Carte Humidité.
    $('#hum-val').innerHTML = `${fmt(h)}<i>%</i>`;
    $('#hum-badge').textContent = lab;
    $('#hum-cap').textContent = etat==='ok' ? 'Idéal : pas besoin d\'arroser' : etat==='dry' ? 'Trop sec : arrose ce soir' : etat==='wet' ? 'Trop humide : attends' : 'moyenne de la zone';

    // Tuiles indicateurs.
    $('#k-temp').innerHTML = `${fmt(t)}<small>°C</small>`;
    $('#k-ec').innerHTML = `${fmt(ec,2)}<small>mS/cm</small>`;
    // Sous chaque chiffre, ce qu'il VEUT DIRE (pour comprendre sans être jardinier).
    $('#k-temp-l').textContent = t==null ? '—' : t<12 ? 'Frais : normal en hiver' : t>28 ? 'Chaud : arrose le soir' : 'Température idéale';
    $('#k-ec-l').textContent = ec==null ? '—' : ec<0.5 ? 'Sol pauvre : parfait pour les cistes' : 'Sol riche en sels';
    // Jauge : 5 % -> 16 % de la piste, 25 % -> 82 % (sans sortir des bords).
    if(h!=null){ let pos=16+(h-5)/20*66; pos=Math.max(4,Math.min(96,pos)); $('#sol-cur').style.left=pos+'%'; }
    // L'état en GROS, avec une couleur : vert = correct, orange = sec, bleu = humide (lisible de loin).
    $('#sol-txt').textContent = lab.replace('Sol ','');
    $('#sol-txt').className = 'kv etat e-'+etat;
    $('#hum-badge').className = 'badge e-'+etat;
    if(dev){ $('#cap-sonde').textContent = dev.name || dev.device_id; $('#cap-sync').textContent = frais; }

    // Chiffres du graphique.
    $('#ev-hum').textContent = `${fmt(h)} %`;
    $('#ev-temp').textContent = `${fmt(t)} °C`;
    $('#ev-ec').textContent = `${fmt(ec,2)} mS/cm`;
    $('#ev-sub').textContent = `Sonde ${dev?dev.device_id:''} · ${plants.map(p=>p.name).join(' & ')}`;

    // 4) Liste des plantes.
    $('#plants').replaceChildren(...plants.map(lignePlante));

    // 5) Le carrousel : nos cistes, puis toutes les fleurs du jardin.
    majCarrousel(tracker, plants);
    // Les espèces ne changent pas : on ne les demande qu'une fois (et si ça échoue, liste vide).
    especesP ||= lireEspeces().catch(()=>[]);
    const especes = await especesP;
    ajouterFleursDuJardin(especes);

    // 6) Conseil du jour et mascotte selon l'état du sol.
    //    La mascotte a plusieurs choses à dire : on les fait défiler dans sa bulle.
    if(etat==='dry'){
      const sec=plants.find(p=>(p.soil_status||{}).state==='dry');
      paroles = [["J'ai un peu soif…", `Le sol est à ${fmt(h)} % : pense à arroser ${sec?sec.name:'ta plante'}.`]];
    } else if(etat==='wet'){
      paroles = [["Un peu trop d'eau…", `Le sol est à ${fmt(h)} % : laisse-le sécher avant d'arroser.`]];
    } else {
      paroles = [["Tout va bien\u00a0!", `Le sol est à ${fmt(h)} % : ${plants.map(p=>p.name).join(' et ')} n'ont pas besoin d'eau aujourd'hui.`]];
    }

    // 7) Mini-courbe d'humidité sur 24 h.
    let serieHum = [];
    if(device){
      const s=await lireApi(`/devices/${device}/measurements?metric=soil_moisture&from=-24h&interval=1h`);
      serieHum = s.points||[];
      const tr=traces(s.points||[], 300, 92, 4, 6);
      if(tr) $('#hum-spark').innerHTML = `<defs><linearGradient id="sg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d9472b" stop-opacity=".85"/><stop offset="1" stop-color="#d9472b" stop-opacity=".1"/></linearGradient></defs><path d="${tr.area}" fill="url(#sg)"/><path d="${tr.line}" fill="none" stroke="#f0633c" stroke-width="2.5" vector-effect="non-scaling-stroke"/>`;
    }

    // 8) Les notifications (calculées dans notifs.js à partir de toutes ces données).
    notifs = construireNotifs({ plants, especes, serieHum });
    afficherNotifs();
    // Le résumé lu à voix haute (bouton "Écouter la page" du panneau Affichage) : l'essentiel, en phrases.
    window.resumeVocal = () => `Tableau de bord de ${plants.map(p=>p.name).join(' et ')}. `
      + `Humidité du sol : ${fmt(h)} pour cent, ${lab.toLowerCase()}. ${$('#hum-cap').textContent}. `
      + `Température du sol : ${fmt(t)} degrés. ${$('#k-temp-l').textContent}. `
      + `${nbNonLues(notifs)} notification${nbNonLues(notifs)>1?'s':''} non lue${nbNonLues(notifs)>1?'s':''}. `
      + notifs.slice(0,3).map(x=>x.titre).join('. ') + '.';
    // Pépin reprend aussi les 2 notifs les plus utiles (hors état du sol, déjà dit) + une invitation.
    for(const x of notifs.filter(x=>!/^sol-ok|^sec-|^humide-/.test(x.id)).slice(0,2)) paroles.push([x.titre, x.texte]);
    paroles.push(['Une question\u00a0?', `Clique sur moi pour parler à ${MASCOTTE}.`]);
    if(!bulleLancee){ bulleLancee=true; direSuivant(); setInterval(direSuivant, 6000); }

    // 9) Le grand graphique.
    await majEvolution();
    $('#cap-etat').textContent = 'En ligne';
  }catch(e){
    // Si l'API ne répond pas, on le dit au lieu d'un écran vide.
    $('#masc-p').textContent = 'Données indisponibles pour le moment.';
    $('#cap-etat').textContent = 'Hors ligne';
    console.warn('Chargement impossible :', e.message);
  }
}

// --- Les interactions de la page ---

// Boutons 24 h / 7 j / 30 j.
$('#ev-periods').addEventListener('click', ev=>{
  const p=ev.target.closest('.p'); if(!p) return;
  $('#ev-periods').querySelectorAll('.p').forEach(x=>x.classList.remove('on')); p.classList.add('on');
  periode = +p.dataset.h;   // "+" transforme le texte "168" en nombre 168
  majEvolution();
});
// Clic sur Humidité / Température / Conductivité : on change la courbe.
$('#ev-stats').addEventListener('click', ev=>{
  const b=ev.target.closest('.es'); if(!b) return;
  $('#ev-stats').querySelectorAll('.es').forEach(x=>x.classList.remove('on')); b.classList.add('on');
  mesureGraph = b.dataset.m;
  dessinerGraphique();
});

// "Ton parcours du jour" : chaque étape se coche TOUTE SEULE quand elle est faite
// (on le sait grâce au navigateur : AR ouverte aujourd'hui, question posée à Pépin, notifs lues).
function majParcours(){
  const auj = new Date().toISOString().slice(0,10);
  $('#et-notifs').classList.toggle('faite', notifs.length>0 && nbNonLues(notifs)===0);
  $('#et-ar').classList.toggle('faite', localStorage.getItem('ar-vu')===auj);
  $('#et-pepin').classList.toggle('faite', localStorage.getItem('pepin-vu')===auj);
  const faites = document.querySelectorAll('.etape.faite').length, total = document.querySelectorAll('.etape').length;
  $('#parcours-c').textContent = faites+' / '+total;
  $('#parcours-barre').style.width = (faites/total*100)+'%';
}
document.addEventListener('notifs-maj', majParcours);

// --- La bulle de la mascotte : elle "parle" (une phrase toutes les 6 secondes) ---
let paroles = [], indexParole = -1, bulleLancee = false;
function direSuivant(){
  if(!paroles.length) return;
  indexParole = (indexParole+1) % paroles.length;
  const [titre, texte] = paroles[indexParole];
  const bulle = $('.masc .bubble');
  bulle.classList.remove('parle'); void bulle.offsetWidth;   // relance l'animation "pop"
  bulle.classList.add('parle');
  $('#masc-b').textContent = titre;
  $('#masc-p').textContent = texte;
}

// --- Les notifications reçues ---
let notifs = [], especesP = null;
function afficherNotifs(){
  // Sur le tableau de bord, on montre les 2 premières (les plus importantes).
  $('#notifs-dash').replaceChildren(...notifs.slice(0,2).map(elementNotif));
  majPastilles();
  majParcours();
}
// Le nombre de notifs non lues, sur la cloche et dans le titre de la carte.
function majPastilles(){
  const k = nbNonLues(notifs);
  for(const id of ['#cloche-n','#notif-n']){ $(id).textContent = k; $(id).hidden = k===0; }
}
document.addEventListener('notifs-maj', majPastilles);

// On charge les données tout de suite, puis toutes les 60 secondes.
majParcours();
charger();
setInterval(charger, 60*1000);

// Si on change les réglages d'affichage, le carrousel s'arrête (ou repart) tout de suite.
document.addEventListener('confort-maj', relancerAuto);
