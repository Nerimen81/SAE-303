// Branche le design "Cistea" sur l'API du jardin. Dépend de commun.js.
const $ = (s) => document.querySelector(s);
let device = null;

function moyenne(plants, sensor){
  const v = plants.map(p=>p.latest.find(m=>m.sensor===sensor)).filter(m=>m&&m.v!=null).map(m=>m.v);
  return v.length ? v.reduce((a,b)=>a+b,0)/v.length : null;
}
function fmt(x,d=1){ return x==null ? '—' : x.toLocaleString('fr-FR',{maximumFractionDigits:d}); }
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
function labelSol(etat){ return etat==='ok'?'Sol correct':etat==='dry'?'Sol sec':etat==='wet'?'Sol humide':'Sol inconnu'; }

// Calcule les tracés aire + ligne pour une liste de points {t,v}.
function traces(points, W, H, pad){
  const vals=points.map(p=>p.v).filter(v=>v!=null);
  if(!vals.length) return null;
  let min=Math.min(...vals), max=Math.max(...vals); if(min===max){min-=1;max+=1;}
  const n=points.length;
  const x=i=>pad+i*(W-2*pad)/(n-1);
  const y=v=>H-pad-(v-min)/(max-min)*(H-2*pad);
  const pts=points.map((p,i)=>x(i).toFixed(1)+' '+y(p.v==null?min:p.v).toFixed(1));
  return { line:'M'+pts.join(' L'), area:`M${x(0).toFixed(1)} ${H} L${pts.join(' L')} L${x(n-1).toFixed(1)} ${H}Z`, min, max };
}

function lignePlante(p){
  const sol=p.soil_status||{};
  const hum=p.latest.find(m=>m.sensor==='soil_moisture'), temp=p.latest.find(m=>m.sensor==='soil_temperature');
  const el=document.createElement('div'); el.className='plant';
  el.innerHTML=`<div class="av"><img src="${photoDe(p.code)}" alt="${p.name}" loading="lazy"></div>
    <div class="nm"><b>${p.name}</b><span>${p.code} · Sol ${sol.label??'?'}</span></div>
    <div class="mini"><span class="pill">${formateMesure(hum)}</span><span class="pill">${formateMesure(temp)}</span></div>`;
  return el;
}

// Le grand graphique d'évolution selon la période (24 h / 7 j / 30 j).
async function majEvolution(heures){
  if(!device) return;
  const from = heures>=720 ? '-30d' : heures>=168 ? '-7d' : '-24h';
  const interval = heures>=720 ? '1d' : heures>=168 ? '6h' : '1h';
  const [hum,temp,ec] = await Promise.all([
    lireApi(`/devices/${device}/measurements?metric=soil_moisture&from=${from}&interval=${interval}`),
    lireApi(`/devices/${device}/measurements?metric=soil_temperature&from=${from}&interval=${interval}`),
    lireApi(`/devices/${device}/measurements?metric=soil_EC&from=${from}&interval=${interval}`),
  ]);
  // tracé de l'humidité (aire + ligne) dans le grand graphique
  const t = traces(hum.points||[], 580, 200, 6);
  if(t){ $('#ev-area').setAttribute('d', t.area); $('#ev-line').setAttribute('d', t.line); }
  // min/max sous chaque stat
  const mm=(s,u,d=1)=>{ const v=s.points.map(p=>p.v).filter(x=>x!=null); return v.length?`min ${fmt(Math.min(...v),d)} · max ${fmt(Math.max(...v),d)} ${u}`:'—'; };
  $('#ev-hum-mm').textContent = mm(hum,'%');
  $('#ev-temp-mm').textContent = mm(temp,'°C');
  $('#ev-ec-mm').textContent = mm(ec,'mS/cm',2);
  // axe : première date + maintenant
  const pts=hum.points||[];
  if(pts.length){
    const d=new Date(pts[0].t);
    $('#ev-axis').firstElementChild.textContent = heures>=168 ? d.toLocaleDateString('fr-FR',{day:'2-digit',month:'2-digit'}) : d.toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'});
  }
}

async function charger(){
  try{
    const tracker = await lireApi('/ar/trackers/'+MON_TRACKER);
    const plants = await lirePlants(tracker.plants);
    device = plants[0]?.device?.device_id;
    const dev = plants[0]?.device;
    const frais = fraicheur(plants);

    // en-tête
    $('#sub').textContent = `Mes plantes · Zone ${tracker.name} · Données du capteur mises à jour ${frais}`;
    $('#now').textContent = new Date().toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'long'})+' · '+new Date().toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'});
    $('#hero-sub').textContent = `Zone ${tracker.name} · ${frais}`;

    // plantes
    $('#nb-plantes').textContent = plants.length+' plante'+(plants.length>1?'s':'')+' suivie'+(plants.length>1?'s':'');
    $('#plants').replaceChildren(...plants.map(lignePlante));

    // moyennes
    const h=moyenne(plants,'soil_moisture'), t=moyenne(plants,'soil_temperature'), ec=moyenne(plants,'soil_EC');
    const etat=etatGlobal(plants), lab=labelSol(etat);

    $('#mes-hum').innerHTML = `${fmt(h,0)}<i>%</i>`;
    $('#mes-temp').textContent = `${fmt(t)} °C`;

    $('#hum-val').innerHTML = `${fmt(h)}<i>%</i>`;
    $('#hum-temp').textContent = `${fmt(t)} °C`;
    $('#hum-cap').textContent = `d'humidité du sol · ${lab}`;

    $('#ev-hum').textContent = `${fmt(h)} %`;
    $('#ev-temp').textContent = `${fmt(t)} °C`;
    $('#ev-ec').textContent = `${fmt(ec,2)} mS/cm`;

    // capteur
    if(dev){ $('#cap-zone').textContent = tracker.name; $('#cap-sonde').textContent = dev.device_id; $('#cap-sync').textContent = frais; }
    $('#ev-sub').textContent = `Capteur ${tracker.name} · sonde ${dev?dev.device_id:''} · ${plants.map(p=>p.name).join(' & ')} · mesure toutes les heures`;

    // conseil + mascotte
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

    // état du sol : badge + position du curseur (5 % -> 16 %, 25 % -> 82 % de la piste)
    $('#sol-badge').textContent = lab;
    if(h!=null){ let pos=16+(h-5)/20*66; pos=Math.max(4,Math.min(96,pos)); $('#sol-cur').style.left=pos+'%'; }

    // mini-courbe humidité (carte Humidité)
    if(device){
      const s=await lireApi(`/devices/${device}/measurements?metric=soil_moisture&from=-24h&interval=1h`);
      const tr=traces(s.points||[], 300, 70, 2);
      if(tr) $('#hum-spark').innerHTML = `<defs><linearGradient id="sg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d9472b" stop-opacity=".8"/><stop offset="1" stop-color="#d9472b" stop-opacity=".15"/></linearGradient></defs><path d="${tr.area}" fill="url(#sg)"/><path d="${tr.line}" fill="none" stroke="#f0633c" stroke-width="2.5" vector-effect="non-scaling-stroke"/>`;
    }

    // grand graphique (24 h par défaut)
    await majEvolution(24);
  }catch(e){ $('#conseil').textContent = 'Erreur de chargement : '+e.message; }
}

// interactions (prototype)
$('#ev-periods').addEventListener('click', ev=>{
  const p=ev.target.closest('.p'); if(!p) return;
  $('#ev-periods').querySelectorAll('.p').forEach(x=>x.classList.remove('on')); p.classList.add('on');
  majEvolution(+p.dataset.h);
});
document.querySelectorAll('.todo').forEach(t=>t.addEventListener('click',()=>t.classList.toggle('done')));
document.querySelectorAll('.qbtn').forEach(b=>b.addEventListener('click',()=>{
  document.querySelectorAll('.qbtn').forEach(x=>x.classList.remove('on')); b.classList.add('on');
}));

charger();
setInterval(charger, 60*1000);
