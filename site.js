// ===================================================================
// site.js
// Ce fichier fait vivre le TABLEAU DE BORD (index.html) :
// il va chercher les vraies données dans l'API et remplit la page avec.
// Les fonctions lireApi, lirePlants, photoDe, formateMesure viennent de commun.js.
// ===================================================================

// Petit raccourci : $('#truc') = document.querySelector('#truc').
// Ça évite de réécrire "document.querySelector" partout.
const $ = (s) => document.querySelector(s);

// L'identifiant du capteur (device) de notre tracker.
// On le remplira une fois les plantes chargées ; il sert aux graphiques.
let device = null;

// --- Petites fonctions de calcul ---

// Fait la MOYENNE d'une mesure (ex. humidité) sur toutes nos plantes.
function moyenne(plants, sensor){
  // Pour chaque plante, on prend sa dernière mesure du bon type...
  const v = plants.map(p=>p.latest.find(m=>m.sensor===sensor))
    // ...on garde seulement celles qui ont vraiment une valeur...
    .filter(m=>m&&m.v!=null)
    // ...et on ne garde que le nombre.
    .map(m=>m.v);
  // Moyenne = somme / nombre. Si rien, on renvoie null.
  return v.length ? v.reduce((a,b)=>a+b,0)/v.length : null;
}

// Met un nombre au format français (virgule) avec d chiffres après la virgule.
// Si la valeur est absente (null), on affiche un tiret.
function fmt(x,d=1){ return x==null ? '—' : x.toLocaleString('fr-FR',{maximumFractionDigits:d}); }

// Dit depuis combien de temps date la mesure la plus récente ("il y a 7 min").
function fraicheur(plants){
  // On cherche la date la plus récente parmi toutes les mesures.
  let r=0; for(const p of plants) for(const m of p.latest){const t=Date.parse(m.t); if(t>r)r=t;}
  if(!r) return 'en direct';
  // Différence entre maintenant et cette date, convertie en minutes.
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
  if(e.length && e.every(x=>x==='ok')) return 'ok'; // toutes sont correctes
  return 'unknown';
}

// Traduit l'état du sol en texte lisible pour l'écran.
function labelSol(etat){ return etat==='ok'?'Sol correct':etat==='dry'?'Sol sec':etat==='wet'?'Sol humide':'Sol inconnu'; }

// --- Dessiner une courbe ---

// À partir d'une liste de points {t: date, v: valeur}, calcule deux tracés SVG :
// la LIGNE de la courbe et l'AIRE colorée en dessous.
// W et H = largeur et hauteur du dessin ; pad = marge pour ne pas coller aux bords.
function traces(points, W, H, pad){
  // On ne garde que les valeurs réelles pour trouver le min et le max.
  const vals=points.map(p=>p.v).filter(v=>v!=null);
  if(!vals.length) return null; // aucun point : pas de dessin
  let min=Math.min(...vals), max=Math.max(...vals);
  if(min===max){min-=1;max+=1;}   // si tout est identique, on évite une division par zéro
  const n=points.length;
  // x(i) : position horizontale du point n° i (réparti sur la largeur).
  const x=i=>pad+i*(W-2*pad)/(n-1);
  // y(v) : position verticale d'une valeur (en SVG, le 0 est en HAUT, d'où le "H - ...").
  const y=v=>H-pad-(v-min)/(max-min)*(H-2*pad);
  // On transforme chaque point en coordonnées "x y".
  const pts=points.map((p,i)=>x(i).toFixed(1)+' '+y(p.v==null?min:p.v).toFixed(1));
  return {
    // "M x y L x y L..." = le langage des chemins SVG : M = se déplacer, L = tracer une ligne.
    line:'M'+pts.join(' L'),
    // L'aire : la même courbe, mais refermée jusqu'en bas pour pouvoir la colorier.
    area:`M${x(0).toFixed(1)} ${H} L${pts.join(' L')} L${x(n-1).toFixed(1)} ${H}Z`,
    min, max
  };
}

// --- Fabriquer une ligne "plante" dans la colonne de gauche ---
function lignePlante(p){
  const sol=p.soil_status||{};
  // On cherche l'humidité et la température dans les dernières mesures de la plante.
  const hum=p.latest.find(m=>m.sensor==='soil_moisture'), temp=p.latest.find(m=>m.sensor==='soil_temperature');
  // On crée une petite carte : photo + nom + deux pastilles de mesures.
  const el=document.createElement('div'); el.className='plant';
  el.innerHTML=`<div class="av"><img src="${photoDe(p.code)}" alt="${p.name}" loading="lazy"></div>
    <div class="nm"><b>${p.name}</b><span>${p.code} · Sol ${sol.label??'?'}</span></div>
    <div class="mini"><span class="pill">${formateMesure(hum)}</span><span class="pill">${formateMesure(temp)}</span></div>`;
  return el;
}

// --- Le grand graphique d'évolution (24 h / 7 j / 30 j) ---
async function majEvolution(heures){
  if(!device) return; // pas de capteur connu : on ne peut rien tracer
  // Selon la période choisie, on demande plus ou moins loin dans le passé,
  // avec un point toutes les heures, toutes les 6 h, ou tous les jours.
  const from = heures>=720 ? '-30d' : heures>=168 ? '-7d' : '-24h';
  const interval = heures>=720 ? '1d' : heures>=168 ? '6h' : '1h';
  // On demande les trois séries en même temps (humidité, température, conductivité).
  const [hum,temp,ec] = await Promise.all([
    lireApi(`/devices/${device}/measurements?metric=soil_moisture&from=${from}&interval=${interval}`),
    lireApi(`/devices/${device}/measurements?metric=soil_temperature&from=${from}&interval=${interval}`),
    lireApi(`/devices/${device}/measurements?metric=soil_EC&from=${from}&interval=${interval}`),
  ]);
  // On dessine la courbe d'humidité (aire + ligne) dans le grand graphique.
  const t = traces(hum.points||[], 580, 200, 6);
  if(t){ $('#ev-area').setAttribute('d', t.area); $('#ev-line').setAttribute('d', t.line); }
  // Petit utilitaire : affiche "min X · max Y unité" sous chaque statistique.
  const mm=(s,u,d=1)=>{ const v=s.points.map(p=>p.v).filter(x=>x!=null); return v.length?`min ${fmt(Math.min(...v),d)} · max ${fmt(Math.max(...v),d)} ${u}`:'—'; };
  $('#ev-hum-mm').textContent = mm(hum,'%');
  $('#ev-temp-mm').textContent = mm(temp,'°C');
  $('#ev-ec-mm').textContent = mm(ec,'mS/cm',2);
  // Sous le graphique : la date du premier point (à gauche) et "maintenant" (à droite).
  const pts=hum.points||[];
  if(pts.length){
    const d=new Date(pts[0].t);
    // Sur 7 j / 30 j on affiche une date ; sur 24 h, une heure.
    $('#ev-axis').firstElementChild.textContent = heures>=168 ? d.toLocaleDateString('fr-FR',{day:'2-digit',month:'2-digit',timeZone:'Europe/Paris'}) : d.toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Paris'});
  }
}

// --- La fonction principale : remplit toute la page avec les données de l'API ---
async function charger(){
  try{
    // 1) On lit notre tracker, puis la fiche complète de ses plantes.
    const tracker = await lireApi('/ar/trackers/'+MON_TRACKER);
    const plants = await lirePlants(tracker.plants);
    // On retient le capteur (device) de la première plante pour les graphiques.
    device = plants[0]?.device?.device_id;
    const dev = plants[0]?.device;
    const frais = fraicheur(plants);

    // 2) En-tête (sous-titre + date du jour + sous-titre de la carte "Nos cistes").
    $('#sub').textContent = `Mes plantes · Zone ${tracker.name} · Données du capteur mises à jour ${frais}`;
    // On force l'heure de Paris (l'API donne de l'UTC) pour ne pas dépendre du réglage du téléphone.
    $('#now').textContent = new Date().toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'long',timeZone:'Europe/Paris'})+' · '+new Date().toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Paris'});
    $('#hero-sub').textContent = `Zone ${tracker.name} · ${frais}`;

    // 3) Liste des plantes (colonne de gauche).
    $('#nb-plantes').textContent = plants.length+' plante'+(plants.length>1?'s':'')+' suivie'+(plants.length>1?'s':'');
    // replaceChildren = on vide la liste et on remet les nouvelles cartes.
    $('#plants').replaceChildren(...plants.map(lignePlante));

    // 4) Les moyennes (humidité, température, conductivité) et l'état du sol.
    const h=moyenne(plants,'soil_moisture'), t=moyenne(plants,'soil_temperature'), ec=moyenne(plants,'soil_EC');
    const etat=etatGlobal(plants), lab=labelSol(etat);

    // Dernière mesure (colonne de gauche).
    $('#mes-hum').innerHTML = `${fmt(h,0)}<i>%</i>`;
    $('#mes-temp').textContent = `${fmt(t)} °C`;

    // Carte "Humidité du sol".
    $('#hum-val').innerHTML = `${fmt(h)}<i>%</i>`;
    $('#hum-temp').textContent = `${fmt(t)} °C`;
    $('#hum-cap').textContent = `d'humidité du sol · ${lab}`;

    // Chiffres du grand graphique.
    $('#ev-hum').textContent = `${fmt(h)} %`;
    $('#ev-temp').textContent = `${fmt(t)} °C`;
    $('#ev-ec').textContent = `${fmt(ec,2)} mS/cm`;

    // 5) Infos du capteur (zone, sonde, synchro).
    if(dev){ $('#cap-zone').textContent = tracker.name; $('#cap-sonde').textContent = dev.device_id; $('#cap-sync').textContent = frais; }
    $('#ev-sub').textContent = `Capteur ${tracker.name} · sonde ${dev?dev.device_id:''} · ${plants.map(p=>p.name).join(' & ')} · mesure toutes les heures`;

    // 6) Le conseil du jour et la mascotte changent selon l'état du sol.
    if(etat==='dry'){
      const sec=plants.find(p=>(p.soil_status||{}).state==='dry');
      $('#conseil').textContent = `Le sol est à ${fmt(h)} % : pense à arroser ta ${sec?sec.name:'plante'}.`;
      $('#masc-b').textContent="J'ai un peu soif…"; $('#masc-p').textContent="Un petit coup d'eau serait bienvenu.";
    } else if(etat==='wet'){
      $('#conseil').textContent = `Le sol est à ${fmt(h)} % : laisse-le sécher avant d'arroser.`;
      $('#masc-b').textContent="Un peu trop d'eau…"; $('#masc-p').textContent="On laisse respirer les racines.";
    } else {
      $('#conseil').textContent = `Le sol est à ${fmt(h)} % : pas besoin d'arroser aujourd'hui.`;
      $('#masc-b').textContent="Tout va bien !"; $('#masc-p').textContent=plants.map(p=>p.name).join(' et ')+" ont assez d'eau.";
    }

    // 7) Jauge "État du sol" : on place le curseur selon l'humidité
    //    (5 % -> 16 % de la piste, 25 % -> 82 %), sans sortir des bords.
    $('#sol-badge').textContent = lab;
    if(h!=null){ let pos=16+(h-5)/20*66; pos=Math.max(4,Math.min(96,pos)); $('#sol-cur').style.left=pos+'%'; }

    // 8) La mini-courbe d'humidité de la carte "Humidité du sol" (24 h).
    if(device){
      const s=await lireApi(`/devices/${device}/measurements?metric=soil_moisture&from=-24h&interval=1h`);
      const tr=traces(s.points||[], 300, 70, 2);
      if(tr) $('#hum-spark').innerHTML = `<defs><linearGradient id="sg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d9472b" stop-opacity=".8"/><stop offset="1" stop-color="#d9472b" stop-opacity=".15"/></linearGradient></defs><path d="${tr.area}" fill="url(#sg)"/><path d="${tr.line}" fill="none" stroke="#f0633c" stroke-width="2.5" vector-effect="non-scaling-stroke"/>`;
    }

    // 9) On remplit le grand graphique sur 24 h par défaut.
    await majEvolution(24);
  }catch(e){
    // Si quelque chose échoue (API coupée, etc.), on l'affiche au lieu d'un écran vide.
    $('#conseil').textContent = 'Erreur de chargement : '+e.message;
  }
}

// --- Les petites interactions de la page (prototype visuel) ---

// Boutons 24 h / 7 j / 30 j : on surligne celui cliqué et on redessine le graphique.
$('#ev-periods').addEventListener('click', ev=>{
  const p=ev.target.closest('.p'); if(!p) return;
  $('#ev-periods').querySelectorAll('.p').forEach(x=>x.classList.remove('on')); p.classList.add('on');
  majEvolution(+p.dataset.h); // "+p.dataset.h" transforme le texte "168" en nombre 168
});
// Liste "Mes actions" : cliquer coche / décoche une tâche.
document.querySelectorAll('.todo').forEach(t=>t.addEventListener('click',()=>t.classList.toggle('done')));
// "Actions rapides" : un seul bouton actif à la fois.
document.querySelectorAll('.qbtn').forEach(b=>b.addEventListener('click',()=>{
  document.querySelectorAll('.qbtn').forEach(x=>x.classList.remove('on')); b.classList.add('on');
}));

// On charge les données tout de suite...
charger();
// ...puis on rafraîchit automatiquement toutes les 60 secondes (60 * 1000 millisecondes).
setInterval(charger, 60*1000);
