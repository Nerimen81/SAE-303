// Branche la page sur l'API du jardin. Dépend de commun.js.
const $ = (s) => document.querySelector(s);

let device = null;

function moyenne(plants, sensor){
  const v = plants.map(p=>p.latest.find(m=>m.sensor===sensor)).filter(m=>m&&m.v!=null).map(m=>m.v);
  return v.length ? v.reduce((a,b)=>a+b,0)/v.length : null;
}
function fmt(x){ return x==null ? '—' : x.toLocaleString('fr-FR',{maximumFractionDigits:1}); }
function fraicheur(plants){
  let r=0; for(const p of plants) for(const m of p.latest){const t=Date.parse(m.t); if(t>r)r=t;}
  if(!r) return 'en direct';
  const min=Math.round((Date.now()-r)/60000);
  if(min<=1) return "il y a un instant";
  if(min<60) return 'il y a '+min+' min';
  return 'il y a '+Math.round(min/60)+' h';
}
function etatGlobal(plants){
  const e=plants.map(p=>(p.soil_status||{}).state);
  if(e.includes('dry')) return 'dry';
  if(e.includes('wet')) return 'wet';
  if(e.length && e.every(x=>x==='ok')) return 'ok';
  return 'unknown';
}

// Dessine une aire SVG dans un conteneur.
function aire(el, points, h, w){
  const vals=points.map(p=>p.v).filter(v=>v!=null);
  if(!vals.length){ el.innerHTML=''; return; }
  const W=w||400, H=h||150, pad=6;
  let min=Math.min(...vals), max=Math.max(...vals); if(min===max){min-=1;max+=1;}
  const n=points.length;
  const x=i=>pad+i*(W-2*pad)/(n-1);
  const y=v=>H-pad-(v-min)/(max-min)*(H-2*pad);
  const pts=points.map((p,i)=>x(i).toFixed(1)+' '+y(p.v==null?min:p.v).toFixed(1));
  el.innerHTML=`<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">
    <defs><linearGradient id="${el.id}g" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#e85a28" stop-opacity=".4"/><stop offset="1" stop-color="#e85a28" stop-opacity="0"/></linearGradient></defs>
    <path d="M${x(0).toFixed(1)} ${H} L${pts.join(' L')} L${x(n-1).toFixed(1)} ${H}Z" fill="url(#${el.id}g)"/>
    <path d="M${pts.join(' L')}" fill="none" stroke="#e85a28" stroke-width="2.5" vector-effect="non-scaling-stroke" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
}

function lignePlante(p){
  const sp=p.species||{}, sol=p.soil_status||{};
  const hum=p.latest.find(m=>m.sensor==='soil_moisture'), temp=p.latest.find(m=>m.sensor==='soil_temperature');
  const el=document.createElement('div'); el.className='plant';
  el.innerHTML=`<img class="ph" src="${photoDe(p.code)}" alt="${p.name}" loading="lazy">
    <div class="pi"><div class="pn">${p.name}</div><div class="pm">${p.code} · Sol ${sol.label??'?'}</div></div>
    <div class="pv"><span class="st">${formateMesure(hum)}</span><span class="st">${formateMesure(temp)}</span></div>`;
  return el;
}

// Le grand graphique selon la période choisie (24 h ou 7 j).
async function majGraphique(heures){
  if(!device) return;
  const from = heures>24 ? '-7d' : '-24h';
  const interval = heures>24 ? '6h' : '1h';
  const serie = await lireApi(`/devices/${device}/measurements?metric=soil_moisture&from=${from}&interval=${interval}`);
  const pts = serie.points||[];
  aire($('#chart'), pts, 150);
  if(pts.length){
    const fh=t=>new Date(t).toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'});
    const fd=t=>new Date(t).toLocaleDateString('fr-FR',{day:'2-digit',month:'2-digit'});
    $('#ax1').textContent = heures>24 ? fd(pts[0].t) : fh(pts[0].t);
    $('#ax2').textContent = 'maintenant';
  }
}

async function charger(){
  try{
    const tracker = await lireApi('/ar/trackers/'+MON_TRACKER);
    const plants = await lirePlants(tracker.plants);
    device = plants[0]?.device?.device_id;
    const dev = plants[0]?.device;

    const frais = fraicheur(plants);
    $('#zone').textContent = 'Zone '+tracker.name+' · '+frais;
    $('#zone2').textContent = tracker.name+' · '+frais;

    // humidité / température
    const h=moyenne(plants,'soil_moisture'), t=moyenne(plants,'soil_temperature');
    const ec=moyenne(plants,'soil_EC');
    $('#hum').innerHTML = fmt(h)+'<small> %</small>';
    $('#temp').textContent = fmt(t)+' °C';
    $('#s-hum').textContent = fmt(h)+' %';
    $('#s-temp').textContent = fmt(t)+' °C';
    $('#s-ec').textContent = fmt(ec)+' mS/cm';

    const etat = etatGlobal(plants);
    const labelSol = etat==='ok'?'Sol correct':etat==='dry'?'Sol sec':etat==='wet'?'Sol humide':'Sol inconnu';
    $('#hum-sub').textContent = "d'humidité du sol · "+labelSol;
    $('#sol-pill').textContent = labelSol;

    // jauge : position du curseur selon l'humidité (0 à 30 %)
    if(h!=null){ let pos=Math.max(3,Math.min(97,(h/30)*100)); $('#gauge-mk').style.left=pos+'%'; }

    // conseil + mascotte
    if(etat==='dry'){
      const sec=plants.find(p=>(p.soil_status||{}).state==='dry');
      $('#conseil').innerHTML = `Le sol est à <b>${fmt(h)} %</b> : pense à arroser ta ${sec?sec.name:'plante'}.`;
      $('#bubble-t').textContent="J'ai un peu soif…"; $('#bubble-s').textContent="Un petit coup d'eau serait bienvenu.";
    } else if(etat==='wet'){
      $('#conseil').innerHTML = `Le sol est à <b>${fmt(h)} %</b> : laisse-le sécher un peu avant d'arroser.`;
      $('#bubble-t').textContent="Un peu trop d'eau…"; $('#bubble-s').textContent="On laisse respirer les racines.";
    } else {
      $('#conseil').innerHTML = `Le sol est à <b>${fmt(h)} %</b> : pas besoin d'arroser aujourd'hui.`;
      $('#bubble-t').textContent="Tout va bien !"; $('#bubble-s').textContent=plants.map(p=>p.name).join(' et ')+" ont assez d'eau.";
    }

    // mini graphique humidité
    if(device){ const s=await lireApi(`/devices/${device}/measurements?metric=soil_moisture&from=-24h&interval=1h`); aire($('#miniChart'), s.points||[], 70); }

    // plantes
    $('#nb-plantes').textContent = plants.length+' plante'+(plants.length>1?'s':'')+' suivie'+(plants.length>1?'s':'');
    $('#plantes').replaceChildren(...plants.map(lignePlante));

    // capteur
    if(dev){
      $('#cap-zone').textContent = tracker.name;
      $('#cap-sonde').textContent = dev.device_id;
      $('#cap-sync').textContent = frais;
    }

    // grand graphique (24 h par défaut)
    await majGraphique(24);
  }catch(e){
    $('#conseil').textContent = 'Erreur de chargement : '+e.message;
  }
}

// interactions (prototype)
document.querySelectorAll('.actions .a').forEach(a=>a.addEventListener('click',()=>{
  document.querySelectorAll('.actions .a').forEach(x=>x.classList.remove('on')); a.classList.add('on');
}));
document.querySelectorAll('.chk').forEach(c=>c.addEventListener('click',()=>c.classList.toggle('done')));
$('#toggle').addEventListener('click',ev=>{
  const b=ev.target.closest('b'); if(!b) return;
  $('#toggle').querySelectorAll('b').forEach(x=>x.classList.remove('on')); b.classList.add('on');
  majGraphique(+b.dataset.h);
});

charger();
setInterval(charger, 60*1000);
