// ===================================================================
// site.js — fait vivre le TABLEAU DE BORD (index.html).
// Données en direct via l'API (lireApi vient de commun.js).
//
// CHOIX DES INFOS MISES EN AVANT (justification) :
// Le jardin est surveillé pour garder les plantes en bonne santé.
//  - Humidité du sol : décide l'arrosage -> l'action n°1 -> carte reine.
//  - Température du sol & Conductivité : racines et nutriments.
//  - État du jardin : combien de plantes vont bien MAINTENANT (actionnable).
// Le reste (station météo) est un BONUS, regroupé dans un seul bloc en bas.
// ===================================================================

const $ = (s) => document.querySelector(s);

// Les 3 sondes de sol du jardin (chacune porte déjà SES plantes).
const SONDES = ['capteur-jardin-sol1', 'capteur-jardin-sol2', 'capteur-jardin-sol3'];
const STATION_METEO = 'station-meteo-jardin1';

// Plage d'humidité idéale (cistes : soil_status min/max).
const IDEAL_MIN = 5, IDEAL_MAX = 25;
function etatDe(h){
  if(h==null) return 'unknown';
  if(h < IDEAL_MIN) return 'dry';
  if(h > IDEAL_MAX) return 'wet';
  return 'ok';
}
const COUL_ETAT = { ok:'#5fbf7f', dry:'#e6833f', wet:'#5a93c7', unknown:'#8a7680' };
const LABEL_ETAT = { ok:'Correct', dry:'À arroser', wet:'Trop humide', unknown:'Inconnu' };

// Vrai au tout premier chargement : joue les animations une seule fois.
let premier = true;
// Métrique et période affichées par le grand graphe.
let metricCourant = 'soil_moisture', heuresCourant = 24;

// --- Petites fonctions ---
function moyenne(plants, sensor){
  const v = plants.map(p=>p.latest.find(m=>m.sensor===sensor)).filter(m=>m&&m.v!=null).map(m=>m.v);
  return v.length ? v.reduce((a,b)=>a+b,0)/v.length : null;
}
function fmt(x,d=1){ return x==null ? '—' : x.toLocaleString('fr-FR',{maximumFractionDigits:d}); }
function depuis(texte){
  const t=Date.parse(texte); if(!t) return 'en direct';
  const min=Math.round((Date.now()-t)/60000);
  if(min<=1) return 'il y a un instant';
  if(min<60) return 'il y a '+min+' min';
  return 'il y a '+Math.round(min/60)+' h';
}
function fraicheur(plants){
  let r=0; for(const p of plants) for(const m of p.latest){const t=Date.parse(m.t); if(t>r)r=t;}
  if(!r) return 'en direct';
  const min=Math.round((Date.now()-r)/60000);
  if(min<=1) return 'il y a un instant';
  if(min<60) return 'il y a '+min+' min';
  return 'il y a '+Math.round(min/60)+' h';
}
function iconeSVG(d){ return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+d+'</svg>'; }

// COMPTEUR : fait monter un nombre jusqu'à sa valeur (petite anim, 1 seule fois).
function compteur(el, to, d=1){
  if(!el) return;
  if(to==null){ el.textContent='—'; return; }
  const dur=900, t0=performance.now();
  (function pas(t){
    const k=Math.min(1,(t-t0)/dur), e=1-Math.pow(1-k,3);
    el.textContent = fmt(to*e, d);
    if(k<1) requestAnimationFrame(pas);
  })(performance.now());
}

// --- Tracés ---
// Courbe + aire d'une liste de points, avec la position du dernier point.
function traces(points, W, H, pad){
  const vals=points.map(p=>p.v).filter(v=>v!=null);
  if(!vals.length) return null;
  let min=Math.min(...vals), max=Math.max(...vals);
  if(min===max){min-=1;max+=1;}
  const n=points.length;
  const x=i=> n<2 ? W/2 : pad+i*(W-2*pad)/(n-1);
  const y=v=>H-pad-(v-min)/(max-min)*(H-2*pad);
  const pts=points.map((p,i)=>x(i).toFixed(1)+' '+y(p.v==null?min:p.v).toFixed(1));
  return {
    line:'M'+pts.join(' L'),
    area:`M${x(0).toFixed(1)} ${H} L${pts.join(' L')} L${x(n-1).toFixed(1)} ${H}Z`,
    lastX:x(n-1), lastY:y(points[n-1].v==null?min:points[n-1].v), min, max,
  };
}
function tracerCourbe(path){
  if(!path) return;
  const L=path.getTotalLength();
  path.style.transition='none';
  path.style.strokeDasharray=L; path.style.strokeDashoffset=L;
  requestAnimationFrame(()=>{ path.style.transition='stroke-dashoffset 1.2s ease'; path.style.strokeDashoffset=0; });
}
// Mini-courbe (sparkline) pour les cartes KPI.
function sparkline(svg, points){
  const t=traces(points, 120, 42, 3);
  if(!t) return;
  svg.querySelector('.spark-area').setAttribute('d', t.area);
  svg.querySelector('.spark-line').setAttribute('d', t.line);
}
// Anneau à segments (répartition par état).
function donutMulti(segs, {size=170, stroke=22}={}){
  const r=(size-stroke)/2, c=2*Math.PI*r;
  const total=segs.reduce((a,s)=>a+s.v,0)||1;
  let acc=0;
  const arcs=segs.filter(s=>s.v>0).map(s=>{
    const len=s.v/total*c, gap=c-len, off=-acc; acc+=len;
    return `<circle cx="${size/2}" cy="${size/2}" r="${r}" fill="none" stroke="${s.color}" stroke-width="${stroke}"
      stroke-dasharray="${len.toFixed(1)} ${gap.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}"
      transform="rotate(-90 ${size/2} ${size/2})" stroke-linecap="butt"/>`;
  }).join('');
  return `<svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">
    <circle cx="${size/2}" cy="${size/2}" r="${r}" fill="none" stroke="rgba(255,255,255,.07)" stroke-width="${stroke}"/>
    ${arcs}</svg>`;
}
function boussole(deg){
  return `<svg class="compass" viewBox="0 0 72 72" aria-hidden="true">
    <circle class="comp-ring" cx="36" cy="36" r="30" fill="none" stroke-width="2"/>
    <g class="comp-card" font-size="9" text-anchor="middle"><text x="36" y="15">N</text><text x="36" y="62">S</text><text x="60" y="39">E</text><text x="12" y="39">O</text></g>
    <g transform="rotate(${deg||0} 36 36)"><path class="comp-needle" d="M36 12 L41 38 L36 33 L31 38 Z"/></g></svg>`;
}
function cardinal(deg){ return ['N','NE','E','SE','S','SO','O','NO'][Math.round((deg||0)/45)%8]; }
function niveauUV(v){ if(v<3)return'Faible'; if(v<6)return'Modéré'; if(v<8)return'Élevé'; if(v<11)return'Très élevé'; return'Extrême'; }

// ===================================================================
// LE GRAND GRAPHE
// ===================================================================
async function fetchSerie(metric, heures){
  const from = heures>=720 ? '-30d' : heures>=168 ? '-7d' : '-24h';
  const interval = heures>=720 ? '1d' : heures>=168 ? '6h' : '1h';
  // Moyenne des 3 sondes, point par point.
  const parSonde = await Promise.all(SONDES.map(id=>
    lireApi(`/devices/${id}/measurements?metric=${metric}&from=${from}&interval=${interval}`)));
  const base = parSonde[0].points || [];
  return base.map((pt,i)=>{
    const vals = parSonde.map(s=>(s.points||[])[i]).filter(p=>p&&p.v!=null).map(p=>p.v);
    return { t:pt.t, v: vals.length ? vals.reduce((a,b)=>a+b,0)/vals.length : null };
  });
}
function dessineGraphe(points, metric, heures){
  const unite = metric==='soil_temperature' ? '°C' : '%';
  const d = metric==='soil_temperature' ? 1 : 0;
  const t = traces(points, 600, 240, 12);
  if(!t){ return; }
  $('#ev-area').setAttribute('d', t.area);
  const ligne=$('#ev-line'); ligne.setAttribute('d', t.line);
  const dot=$('#ev-dot'); dot.setAttribute('cx', t.lastX.toFixed(1)); dot.setAttribute('cy', t.lastY.toFixed(1)); dot.style.opacity='1';
  if(premier) tracerCourbe(ligne);
  $('#ev-mm').textContent = `min ${fmt(t.min,d)} · max ${fmt(t.max,d)} ${unite}`;
  if(points.length){
    const d0=new Date(points[0].t), d1=new Date(points[points.length-1].t);
    const opt = heures>=168 ? {day:'2-digit',month:'2-digit',timeZone:'Europe/Paris'} : {hour:'2-digit',minute:'2-digit',timeZone:'Europe/Paris'};
    const f = heures>=168 ? 'toLocaleDateString' : 'toLocaleTimeString';
    $('#ev-axis').firstElementChild.textContent = d0[f]('fr-FR',opt);
    $('#ev-axis').lastElementChild.textContent = d1[f]('fr-FR',opt);
  }
}
async function majGraphe(){
  const pts = await fetchSerie(metricCourant, heuresCourant);
  dessineGraphe(pts, metricCourant, heuresCourant);
}

// ===================================================================
// STATION MÉTÉO (un seul rectangle)
// ===================================================================
const ICONES_METEO = {
  air_temperature:'<path d="M14 14.8V5a2 2 0 0 0-4 0v9.8a4 4 0 1 0 4 0z"/>',
  air_humidity:'<path d="M12 3c3 4 6 7 6 11a6 6 0 0 1-12 0c0-4 3-7 6-11z"/>',
  air_pressure:'<circle cx="12" cy="12" r="8"/><path d="M12 12l4-2"/>',
  light_intensity:'<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M4 12H2M22 12h-2M6 6l1 1M17 17l1 1M18 6l-1 1M7 17l-1 1"/>',
  UV_index:'<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M4 12H2M22 12h-2M6 6l1 1M17 17l1 1M18 6l-1 1M7 17l-1 1"/>',
  wind_speed:'<path d="M3 8h11a2.5 2.5 0 1 0-2.5-2.5M3 16h15a2.5 2.5 0 1 1-2.5 2.5M3 12h9a2.5 2.5 0 1 0-2.5-2.5"/>',
  peak_wind_gust:'<path d="M3 8h11a2.5 2.5 0 1 0-2.5-2.5M3 16h15a2.5 2.5 0 1 1-2.5 2.5M3 12h9a2.5 2.5 0 1 0-2.5-2.5"/>',
  rainfall:'<path d="M6 14a5 5 0 0 1 1-9.9A6 6 0 0 1 18.5 6 4 4 0 0 1 18 14M8 18l-1 2M12 18l-1 2M16 18l-1 2"/>',
  rain_accumulation:'<path d="M12 3c3 4 6 7 6 11a6 6 0 0 1-12 0c0-4 3-7 6-11z"/>',
};
function wxItem(sensor, label, valHtml, subHtml){
  return `<div class="wx-item"><div class="wi-top"><span class="wi-ic">${iconeSVG(ICONES_METEO[sensor]||'')}</span><span class="wi-lbl">${label}</span><span class="wi-val" style="margin-left:auto">${valHtml}</span></div>
    ${subHtml?`<div class="wi-sub">${subHtml}</div>`:''}</div>`;
}
async function majMeteo(){
  const station = await lireApi('/devices/'+STATION_METEO);
  const mesures = station.latest || [];
  const get = s => mesures.find(m=>m.sensor===s) || {};
  const temp=get('air_temperature'), hum=get('air_humidity'), pres=get('air_pressure'),
        lux=get('light_intensity'), uv=get('UV_index'), vent=get('wind_speed'),
        rafale=get('peak_wind_gust'), dir=get('wind_direction'), pluie=get('rainfall'), cumul=get('rain_accumulation');

  // Mise en avant : température + condition + humidité de l'air.
  if(premier) compteur($('#wx-temp'), temp.v, 1); else $('#wx-temp').textContent = fmt(temp.v,1);
  const condition = (pluie.v>0) ? 'Pluie' : (lux.v>15000?'Ensoleillé':lux.v>4000?'Nuageux':'Faible lumière');
  $('#wx-cond').textContent = condition;
  $('#wx-humair').textContent = fmt(hum.v,0);

  const hpa = pres.v!=null ? pres.v/100 : null;
  const luxPct = Math.min(100,(lux.v||0)/20000*100);
  // 5 tuiles uniformes (vent+rafale ensemble, pluie+cumul ensemble) : compact et lisible.
  const items = [
    wxItem('air_pressure','Pression', `${fmt(hpa,0)}<i>hPa</i>`, hpa==null?'':(hpa>=1013?'stable':'variable')),
    wxItem('UV_index','Indice UV', `${fmt(uv.v,0)}`, niveauUV(uv.v||0)),
    wxItem('wind_speed','Vent', `${fmt(vent.v,1)}<i>m/s</i>`, `${cardinal(dir.v)} · raf. ${fmt(rafale.v,1)}`),
    wxItem('rainfall','Pluie', `${fmt(pluie.v,1)}<i>mm/h</i>`, `cumul ${fmt(cumul.v,1)} mm`),
    `<div class="wx-item wx-wide"><div class="wi-top"><span class="wi-ic">${iconeSVG(ICONES_METEO.light_intensity)}</span><span class="wi-lbl">Luminosité</span><span class="wi-val" style="margin-left:auto">${fmt(lux.v,0)}<i>lux</i></span></div>
      <div class="wi-bar"><span style="width:${luxPct.toFixed(0)}%"></span></div></div>`,
  ];
  $('#wx-grid').innerHTML = items.join('');

  const t = mesures[0] && mesures[0].t;
  $('#meteo-maj').textContent = depuis(t);
  return mesures;
}

// ===================================================================
// MASCOTTE
// ===================================================================
let mascMsgs = [], mascI = 0;
function afficheMasc(anime){
  if(!mascMsgs.length) return;
  const m = mascMsgs[mascI];
  $('#masc-b').textContent = m.t; $('#masc-p').textContent = m.p;
  if(anime){ const el=$('#bot-avatar'); el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); }
}
function construireMascotte(nb, etat, h, mesures){
  const msgs = [];
  if(etat==='dry')      msgs.push({t:"Un peu soif", p:`Sol du jardin à ${fmt(h)} % en moyenne : certaines zones ont besoin d'eau.`});
  else if(etat==='wet') msgs.push({t:"Trop d'eau", p:`Sol à ${fmt(h)} % en moyenne : on laisse sécher un peu.`});
  else                  msgs.push({t:"Tout va bien", p:`Les ${nb} plantes du jardin ont assez d'eau (sol à ${fmt(h)} % en moyenne).`});
  const get = s => mesures && mesures.find(m=>m.sensor===s);
  const air=get('air_temperature'), uv=get('UV_index'), pluie=get('rainfall'), vent=get('wind_speed');
  if(air) msgs.push({t:"Côté météo", p:`Il fait ${fmt(air.v)} °C dans l'air en ce moment.`});
  if(pluie && pluie.v>0) msgs.push({t:"Il pleut", p:`${fmt(pluie.v)} mm/h : pas besoin d'arroser aujourd'hui.`});
  else if(vent) msgs.push({t:"Temps sec", p:`Pas de pluie, vent à ${fmt(vent.v)} m/s.`});
  if(uv) msgs.push({t:"Indice UV", p:`UV ${fmt(uv.v,0)} (${niveauUV(uv.v)}).`});
  msgs.push({t:"À bientôt", p:"Reviens me voir, je surveille le jardin en continu."});
  mascMsgs = msgs; mascI = 0; afficheMasc(false);
}

// ===================================================================
// CHARGEMENT PRINCIPAL
// ===================================================================
async function charger(){
  try{
    // 1) Les 3 sondes -> toutes les plantes du jardin + l'info par zone.
    const sondes = await Promise.all(SONDES.map(id=>lireApi('/devices/'+id)));
    const plants = [];
    const zones = sondes.map((d,i)=>{
      const g = s => (d.latest||[]).find(m=>m.sensor===s) || {};
      const hum=g('soil_moisture'), temp=g('soil_temperature'), ec=g('soil_EC');
      const etat = etatDe(hum.v);
      (d.plants||[]).forEach(p=>plants.push(Object.assign({}, p, {
        latest:[hum,temp,ec].filter(m=>m.sensor),
        soil_status:{ state:etat, min:IDEAL_MIN, max:IDEAL_MAX, moisture:hum.v },
      })));
      return { nom:d.name||('Sonde '+(i+1)), nb:(d.plants||[]).length, hum:hum.v, temp:temp.v, etat };
    });
    const frais = fraicheur(plants);

    // 2) Haut de page : date + état capteurs.
    $('#now').textContent = new Date().toLocaleDateString('fr-FR',{day:'2-digit',month:'short',timeZone:'Europe/Paris'})
      +' · '+new Date().toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Paris'});
    const ss=$('#side-sync'); if(ss) ss.textContent = `${SONDES.length} sondes · ${frais}`;

    // 3) KPIs.
    const h=moyenne(plants,'soil_moisture'), t=moyenne(plants,'soil_temperature'), ec=moyenne(plants,'soil_EC');
    if(premier){ compteur($('#k-hum'),h,0); compteur($('#k-temp'),t,1); compteur($('#k-ec'),ec,2); }
    else { $('#k-hum').textContent=fmt(h,0); $('#k-temp').textContent=fmt(t,1); $('#k-ec').textContent=fmt(ec,2); }

    // État : répartition des plantes par état.
    const parEtat = { ok:0, dry:0, wet:0, unknown:0 };
    plants.forEach(p=>parEtat[p.soil_status.state]++);
    const total = plants.length, pctOk = total? Math.round(parEtat.ok/total*100) : 0;
    // Carrousel : nombre de plantes + fraîcheur.
    const cn=$('#car-nb'); if(cn){ if(premier) compteur(cn,total,0); else cn.textContent=total; }
    const cm=$('#car-maj'); if(cm) cm.textContent=frais;
    $('#k-ok').textContent = parEtat.ok;
    $('#k-etat-note').textContent = `sur ${total} plantes`;
    const trEtat=$('#k-etat-tr'); trEtat.textContent = `${pctOk}% sains`;
    trEtat.className = 'kpi-trend ' + (pctOk>=80?'up':pctOk>=50?'flat':'down');
    $('#k-ring').innerHTML = donutMulti(
      [{v:parEtat.ok,color:COUL_ETAT.ok},{v:parEtat.dry,color:COUL_ETAT.dry},{v:parEtat.wet,color:COUL_ETAT.wet},{v:parEtat.unknown,color:COUL_ETAT.unknown}],
      {size:46, stroke:7});

    // 4) Donut "plantes par état" + légende.
    $('#pie').innerHTML = donutMulti(
      [{v:parEtat.ok,color:COUL_ETAT.ok},{v:parEtat.dry,color:COUL_ETAT.dry},{v:parEtat.wet,color:COUL_ETAT.wet},{v:parEtat.unknown,color:COUL_ETAT.unknown}],
      {size:170, stroke:22});
    if(premier) compteur($('#pie-total'), total, 0); else $('#pie-total').textContent = total;
    $('#pie-legend').innerHTML = ['ok','dry','wet','unknown'].filter(k=>parEtat[k]>0).map(k=>
      `<li><span class="lg-dot" style="background:${COUL_ETAT[k]}"></span><span class="lg-name">${LABEL_ETAT[k]}</span><span class="lg-val">${parEtat[k]}</span></li>`).join('');

    // 5) Tableau des zones.
    $('#zones-body').innerHTML = zones.map(z=>
      `<div class="trow">
        <span class="z-name"><span class="z-dot" style="background:${COUL_ETAT[z.etat]}"></span>${z.nom}</span>
        <span>${z.nb}</span>
        <span>${fmt(z.hum,0)} %</span>
        <span>${fmt(z.temp,1)} °C</span>
        <span class="badge ${z.etat}">${LABEL_ETAT[z.etat]}</span>
      </div>`).join('');

    // 6) Alerte repliée (1 ligne) sous le tableau : les zones hors plage idéale.
    const soucis = zones.filter(z=>z.etat==='dry'||z.etat==='wet');
    const al = $('#alert-line');
    if(al){
      if(soucis.length){
        const z=soucis[0];
        al.innerHTML = `<span class="al-dot" style="background:${COUL_ETAT[z.etat]}"></span>
          <span><b>${soucis.length} zone${soucis.length>1?'s':''} à surveiller</b> · ${z.nom} : ${z.etat==='dry'?'à arroser':'laisser sécher'} (${fmt(z.hum,0)} %)</span>`;
      } else {
        al.innerHTML = `<span class="al-dot" style="background:var(--ok)"></span>
          <span>Toutes les zones sont dans la plage idéale (${IDEAL_MIN}–${IDEAL_MAX} %).</span>`;
      }
    }

    // 7) Sparklines + tendances des KPIs (série 24 h du jardin).
    //    Elles bougent peu en 1 min : on ne les charge qu'au premier affichage
    //    (et on rafraîchit seulement le grand graphe ensuite) -> moins de requêtes.
    $('#ev-sub').textContent = `moyenne du jardin · ${SONDES.length} sondes · ${total} plantes`;
    if(premier){
      const [sHum,sTemp,sEc] = await Promise.all([
        fetchSerie('soil_moisture',24), fetchSerie('soil_temperature',24), fetchSerie('soil_EC',24)]);
      majSpark('#sp-hum','#k-hum-tr', sHum, 0);
      majSpark('#sp-temp','#k-temp-tr', sTemp, 1);
      majSpark('#sp-ec','#k-ec-tr', sEc, 2);
      // 8) Grand graphe (métrique/période par défaut) sans refetch.
      dessineGraphe(metricCourant==='soil_temperature'?sTemp:sHum, metricCourant, 24);
    } else {
      await majGraphe();   // rafraîchit le grand graphe avec les dernières données
    }

    // 9) Météo (bonus) puis mascotte.
    const globalEtat = parEtat.dry? 'dry' : parEtat.wet? 'wet' : 'ok';
    const mesures = await majMeteo();
    construireMascotte(total, globalEtat, h, mesures);

    premier = false;
  }catch(e){
    console.error('Cistea — erreur de chargement :', e);
    const ss=$('#side-sync'); if(ss) ss.textContent = 'hors ligne';
    const mp=$('#masc-p'); if(mp) mp.textContent = 'Données indisponibles, nouvelle tentative dans 1 min.';
  }
}
// Remplit une sparkline + sa tendance (1er vs dernier point).
function majSpark(selSpark, selTrend, points, d){
  const svg=$(selSpark); if(svg) sparkline(svg, points);
  const vals=points.map(p=>p.v).filter(v=>v!=null);
  const tr=$(selTrend); if(!tr) return;
  if(vals.length<2){ tr.textContent='—'; tr.className='kpi-trend flat'; return; }
  const diff=vals[vals.length-1]-vals[0];
  const pct = vals[0]? Math.round(diff/Math.abs(vals[0])*100) : 0;
  const sens = diff>0.05?'up':diff<-0.05?'down':'flat';
  tr.className='kpi-trend '+sens;
  tr.textContent = (diff>0?'▲ ':diff<0?'▼ ':'• ') + (Math.abs(pct)>=1? Math.abs(pct)+'%' : fmt(Math.abs(diff),d)) + ' / 24 h';
}

// ===================================================================
// INTERACTIONS
// ===================================================================
$('#ev-metric').addEventListener('click', e=>{
  const s=e.target.closest('.s'); if(!s) return;
  $('#ev-metric').querySelectorAll('.s').forEach(x=>x.classList.remove('on')); s.classList.add('on');
  metricCourant = s.dataset.m; majGraphe();
});
$('#ev-periods').addEventListener('click', e=>{
  const p=e.target.closest('.p'); if(!p) return;
  $('#ev-periods').querySelectorAll('.p').forEach(x=>x.classList.remove('on')); p.classList.add('on');
  heuresCourant = +p.dataset.h; majGraphe();
});

const botBulle = $('#bot-bubble');
function ouvrirBot(ouvrir){ botBulle.hidden=!ouvrir; if(ouvrir){ $('#bot-ping').hidden=true; afficheMasc(false); } }
$('#bot-avatar').addEventListener('click', ()=> ouvrirBot(botBulle.hidden));
$('#bot-close').addEventListener('click', ()=> ouvrirBot(false));
$('#bot-next').addEventListener('click', ()=>{ if(!mascMsgs.length) return; mascI=(mascI+1)%mascMsgs.length; afficheMasc(true); });

// --- Carrousel (slides décoratives qui mènent aux plantes / AR) ---
(function initCarousel(){
  const track=$('#cslides'); if(!track) return;
  const n=track.children.length, dots=$('#cdots');
  let ci=0, timer=null, x0=null;
  for(let i=0;i<n;i++){
    const d=document.createElement('span');
    d.className='cdot'+(i===0?' on':'');
    d.addEventListener('click', e=>{ e.preventDefault(); go(i); relance(); });
    dots.appendChild(d);
  }
  function go(i){
    ci=(i+n)%n;
    track.style.transform=`translateX(-${ci*100}%)`;
    [...dots.children].forEach((d,k)=>d.classList.toggle('on',k===ci));
  }
  function relance(){ clearInterval(timer); timer=setInterval(()=>go(ci+1), 5000); }
  track.addEventListener('touchstart', e=>{ x0=e.touches[0].clientX; }, {passive:true});
  track.addEventListener('touchend', e=>{
    if(x0==null) return;
    const dx=e.changedTouches[0].clientX-x0;
    if(Math.abs(dx)>40){ go(ci + (dx<0?1:-1)); relance(); }
    x0=null;
  });
  relance();
})();

charger();
setInterval(charger, 60*1000);
