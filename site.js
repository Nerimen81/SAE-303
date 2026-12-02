// ===================================================================
// site.js
// Ce fichier fait vivre le TABLEAU DE BORD (index.html) :
// il va chercher les vraies données dans l'API et remplit la page avec.
// Les fonctions lireApi, lirePlants, photoDe, formateMesure viennent de commun.js.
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
  soil_moisture:    { unite: '%',     dec: 1, couleur: '#d9472b', ecart: 4 },
  soil_temperature: { unite: '°C',    dec: 1, couleur: '#f6e7e3', ecart: 4 },
  soil_EC:          { unite: 'mS/cm', dec: 2, couleur: '#b49aa8', ecart: 0.1 },
};

// --- Petites fonctions de calcul ---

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

// Les mois en toutes lettres (courts), pour la période de floraison.
const MOIS = ['janv.','févr.','mars','avr.','mai','juin','juil.','août','sept.','oct.','nov.','déc.'];

// Ajoute une diapo par ESPÈCE du jardin (toutes les fleurs), avec sa vraie photo.
// Même mise en page que les cartes de nos cistes : fond fleuri + fleur ronde à droite.
// La liste des espèces ne change pas : on ne la demande qu'une fois.
let especesChargees = false;
async function ajouterFleursDuJardin(){
  if(especesChargees) return;
  const especes = await lireEspeces();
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
      ${photo ? `<img class="fleur rond" src="${photo.thumbnails?.['320']||photo.file_url}" alt="${photo.alt_text||e.common_name}" loading="lazy">` : ''}
      <span class="kicker">Fleur du jardin · ${e.plant_count} plant${e.plant_count>1?'s':''}</span>
      <h3>${e.common_name}</h3>
      <p class="meta"><i>${e.display_name}</i><br>${e.plant_type||''} · ${e.family||''}</p>
      <div class="bas">
        ${floraison ? `<span class="badge">Floraison ${floraison}</span>` : ''}
        ${couleur ? `<span class="pill">${couleur}</span>` : ''}
      </div>
      ${photo ? `<span class="credit">${photo.attribution||''}</span>` : ''}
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
  $('#ev-line').setAttribute('stroke', info.couleur);
  $('#ev-s1').setAttribute('stop-color', info.couleur);
  $('#ev-s2').setAttribute('stop-color', info.couleur);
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
    $('#hum-cap').textContent = `moyenne de ${plants.length} plante${plants.length>1?'s':''}`;

    // Tuiles indicateurs.
    $('#k-temp').innerHTML = `${fmt(t)}<small>°C</small>`;
    $('#k-ec').innerHTML = `${fmt(ec,2)}<small>mS/cm</small>`;
    // Jauge : 5 % -> 16 % de la piste, 25 % -> 82 % (sans sortir des bords).
    if(h!=null){ let pos=16+(h-5)/20*66; pos=Math.max(4,Math.min(96,pos)); $('#sol-cur').style.left=pos+'%'; }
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
    ajouterFleursDuJardin().catch(()=>{});   // si ça échoue, on garde juste nos cistes

    // 6) Conseil du jour et mascotte selon l'état du sol.
    if(etat==='dry'){
      const sec=plants.find(p=>(p.soil_status||{}).state==='dry');
      $('#conseil').textContent = `Le sol est à ${fmt(h)} % : pense à arroser ${sec?sec.name:'ta plante'}.`;
      $('#masc-b').textContent="J'ai un peu soif…"; $('#masc-p').textContent="Un petit coup d'eau serait bienvenu.";
    } else if(etat==='wet'){
      $('#conseil').textContent = `Le sol est à ${fmt(h)} % : laisse-le sécher avant d'arroser.`;
      $('#masc-b').textContent="Un peu trop d'eau…"; $('#masc-p').textContent="On laisse respirer les racines.";
    } else {
      $('#conseil').textContent = `Le sol est à ${fmt(h)} % : pas besoin d'arroser aujourd'hui.`;
      $('#masc-b').textContent="Tout va bien\u00a0!"; $('#masc-p').textContent=plants.map(p=>p.name).join(' et ')+" ont assez d'eau.";
    }

    // 7) Mini-courbe d'humidité sur 24 h.
    if(device){
      const s=await lireApi(`/devices/${device}/measurements?metric=soil_moisture&from=-24h&interval=1h`);
      const tr=traces(s.points||[], 300, 92, 4, 6);
      if(tr) $('#hum-spark').innerHTML = `<defs><linearGradient id="sg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d9472b" stop-opacity=".85"/><stop offset="1" stop-color="#d9472b" stop-opacity=".1"/></linearGradient></defs><path d="${tr.area}" fill="url(#sg)"/><path d="${tr.line}" fill="none" stroke="#f0633c" stroke-width="2.5" vector-effect="non-scaling-stroke"/>`;
    }

    // 8) Le grand graphique.
    await majEvolution();
    $('#cap-etat').textContent = 'En ligne';
  }catch(e){
    // Si l'API ne répond pas, on le dit au lieu d'un écran vide.
    $('#conseil').textContent = 'Données indisponibles pour le moment.';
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

// "Mes actions" : cocher / décocher, et le compteur suit.
function majActions(){
  const faites=document.querySelectorAll('.todo.done').length, total=document.querySelectorAll('.todo').length;
  $('#act-c').textContent = faites+' / '+total;
}
document.querySelectorAll('.todo').forEach(t=>t.addEventListener('click',()=>{ t.classList.toggle('done'); majActions(); }));
// "Actions rapides" : un bouton actif à la fois + un petit message.
document.querySelectorAll('.qbtn').forEach(b=>b.addEventListener('click',()=>{
  document.querySelectorAll('.qbtn').forEach(x=>x.classList.remove('on')); b.classList.add('on');
  $('#retour-action').textContent = b.dataset.msg;
}));
majActions();

// On charge les données tout de suite, puis toutes les 60 secondes.
charger();
setInterval(charger, 60*1000);
