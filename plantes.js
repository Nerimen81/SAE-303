// ===================================================================
// plantes.js — page "Toutes les plantes".
// On reconstruit tout le jardin à partir des 3 sondes (chaque sonde
// porte la liste de ses plantes) et on les affiche groupées par zone.
// L'API ne fournit pas de photo (photo = null) : faute de vraies images
// pour les 43 cultivars, on montre une vignette botanique colorée par
// genre + les photos de ciste quand on les a. Honnête et lisible.
// ===================================================================

const $ = (s)=>document.querySelector(s);
const SONDES = ['capteur-jardin-sol1','capteur-jardin-sol2','capteur-jardin-sol3'];
const IDEAL_MIN = 5, IDEAL_MAX = 25;
function etatDe(h){ if(h==null)return'unknown'; if(h<IDEAL_MIN)return'dry'; if(h>IDEAL_MAX)return'wet'; return'ok'; }
const COUL = { ok:'#5fbf7f', dry:'#e6833f', wet:'#5a93c7', unknown:'#8a7680' };
const LABEL = { ok:'Correct', dry:'À arroser', wet:'Trop humide', unknown:'Inconnu' };
function fmt(x,d=1){ return x==null?'—':x.toLocaleString('fr-FR',{maximumFractionDigits:d}); }

// Genre de plante d'après le préfixe du code (couleur + nom).
const GENRE = {
  CIS:{c:'#d9472b',n:'Ciste'}, EUP:{c:'#5f8c6a',n:'Euphorbe'}, LOM:{c:'#7a2e46',n:'Lomandra'},
  ECH:{c:'#9a7bb0',n:'Échinops'}, JOU:{c:'#9a5b3f',n:'Joubarbe'}, ALO:{c:'#4f8a7b',n:'Aloé'},
  PHL:{c:'#c98a3a',n:'Phlomis'}, MEN:{c:'#5aa06a',n:'Menthe'}, SOF:{c:'#8a6470',n:'Soforma'},
  IRI:{c:'#6a6fb0',n:'Iris'}, SAL:{c:'#7c9a5a',n:'Sauge'},
};
function genreDe(code){ return GENRE[(code||'').split('-')[0]] || {c:'#8a6470',n:'Plante'}; }
const PHOTOS_CISTE = { 'CIS-08':'img/cistus_magenta.png', 'CIS-09':'img/cistus_pink.png' };
// ICONE_GOUTTE et ICONE_TEMP viennent de commun.js (déjà chargé).

// Silhouettes végétales (dessinées, pas des lettres) selon le type de plante.
const FEUILLES = {
  sprig: '<g fill="currentColor"><path d="M32 60C32 42 23 25 9 17c5 17 12 30 23 43z"/><path d="M32 60C32 42 41 25 55 17c-5 17-12 30-23 43z"/></g><path d="M32 60V22" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>',
  rosette: '<g fill="currentColor"><path d="M32 8c6 9 6 20 0 29-6-9-6-20 0-29z"/><path d="M32 56c6-9 6-20 0-29-6 9-6 20 0 29z"/><path d="M8 32c9-6 20-6 29 0-9 6-20 6-29 0z"/><path d="M56 32c-9-6-20-6-29 0 9 6 20 6 29 0z"/><path d="M15 15c8 3 14 9 17 17-8-3-14-9-17-17z"/><path d="M49 49c-8-3-14-9-17-17 8 3 14 9 17 17z"/><path d="M49 15c-3 8-9 14-17 17 3-8 9-14 17-17z"/><path d="M15 49c3-8 9-14 17-17-3 8-9 14-17 17z"/></g>',
  blades: '<g fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"><path d="M22 58C19 42 21 25 28 12"/><path d="M32 58V14"/><path d="M42 58c3-16 1-33-6-45"/></g>',
};
const GENRE_FORME = { ALO:'rosette', ECH:'rosette', JOU:'rosette', SOF:'rosette', LOM:'blades', IRI:'blades' };
function feuilleDe(code){ return FEUILLES[GENRE_FORME[(code||'').split('-')[0]] || 'sprig']; }

// Fabrique la carte d'une plante (style appli jardin).
function carte(p){
  const g = genreDe(p.code);
  const sp = p.species || {};
  const sci = sp.display_name || sp.scientific_name || sp.common_name || '';
  const hum = p.latest.find(m=>m.sensor==='soil_moisture');
  const temp = p.latest.find(m=>m.sensor==='soil_temperature');
  const etat = p.soil_status.state;
  // Visuel : la vraie photo Wikimedia fournie par l'API ; repli sur une
  // silhouette végétale si une espèce n'a pas (encore) de photo.
  const photo = sp.photo && sp.photo.thumbnails ? (sp.photo.thumbnails['320'] || sp.photo.file_url) : null;
  const visuel = photo
    ? `<img class="plant-photo" src="${photo}" alt="${(sp.photo.alt_text||p.name).replace(/"/g,'&quot;')}" title="${(sp.photo.attribution||'').replace(/"/g,'&quot;')}" loading="lazy">`
    : `<svg class="plant-leaf" viewBox="0 0 64 64" aria-hidden="true">${feuilleDe(p.code)}</svg>`;
  const fond = `background:radial-gradient(circle at 50% 30%, ${g.c}, ${g.c}cc 45%, #5a2238 120%);`;
  const iconEtat = etat==='ok' ? '<path d="M20 6 9 17l-5-5"/>'
    : etat==='dry' ? '<path d="M12 3c3 4 6 7 6 11a6 6 0 0 1-12 0c0-4 3-7 6-11z"/>'
    : '<path d="M12 3c3 4 6 7 6 11a6 6 0 0 1-12 0c0-4 3-7 6-11z"/><path d="M9 14a3 3 0 0 0 6 0"/>';
  const el = document.createElement('div');
  el.className = 'plant';
  el.dataset.etat = etat;
  el.innerHTML = `
    <div class="plant-visual" style="${fond}">
      <span class="plant-pill">${LABEL[etat]}</span>
      ${visuel}
    </div>
    <div class="plant-name">${p.name}</div>
    <div class="plant-sci">${sci}</div>
    <div class="plant-foot">
      <div class="plant-chips">
        <span class="chip">${ICONE_GOUTTE}${fmt(hum&&hum.v,0)} %</span>
        <span class="chip">${ICONE_TEMP}${fmt(temp&&temp.v,1)}°</span>
      </div>
      <span class="plant-badge" style="background:${COUL[etat]}" title="${LABEL[etat]}">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${iconEtat}</svg>
      </span>
    </div>`;
  return el;
}

async function charger(){
  try{
    const sondes = await Promise.all(SONDES.map(id=>lireApi('/devices/'+id)));
    let total = 0;
    const blocs = sondes.map((d,i)=>{
      const g = s => (d.latest||[]).find(m=>m.sensor===s) || {};
      const hum=g('soil_moisture'), temp=g('soil_temperature');
      const etat = etatDe(hum.v);
      const plants = (d.plants||[]).map(p=>Object.assign({},p,{
        latest:[hum,temp].filter(m=>m.sensor),
        soil_status:{state:etat},
      }));
      total += plants.length;
      return { nom:d.name||('Sonde '+(i+1)), etat, hum:hum.v, plants };
    });

    $('#p-count').textContent = total;
    const ss=$('#side-sync'); if(ss) ss.textContent = `${SONDES.length} sondes · en direct`;

    // Bandeau beige : total, santé, humidité moyenne.
    const tousOk = blocs.reduce((a,b)=>a + b.plants.filter(p=>p.soil_status.state==='ok').length, 0);
    const humMoy = (()=>{ const v=blocs.map(b=>b.hum).filter(x=>x!=null); return v.length? v.reduce((a,b)=>a+b)/v.length : null; })();
    if($('#pi-total')) $('#pi-total').textContent = total;
    if($('#pi-ok')) $('#pi-ok').textContent = total? Math.round(tousOk/total*100)+' %' : '—';
    if($('#pi-hum')) $('#pi-hum').textContent = fmt(humMoy,0)+' %';

    const hote = $('#zones-plantes');
    hote.innerHTML = '';
    blocs.forEach(b=>{
      const bloc = document.createElement('section');
      bloc.className = 'zone-block';
      bloc.innerHTML = `<div class="zone-head">
        <h2 class="serif">${b.nom}</h2>
        <span class="z-chip">${b.plants.length} plantes · ${fmt(b.hum,0)} %</span>
        <span class="badge ${b.etat}">${LABEL[b.etat]}</span>
      </div><div class="plants"></div>`;
      const grille = bloc.querySelector('.plants');
      b.plants.forEach(p=>grille.appendChild(carte(p)));
      hote.appendChild(bloc);
    });
    // Message d'état vide (affiché quand un filtre ne laisse aucune carte).
    const vide = document.createElement('p');
    vide.id = 'plantes-vide';
    vide.className = 'plantes-vide';
    vide.hidden = true;
    hote.appendChild(vide);
    // Crédit photos (licence Wikimedia Commons imposée par l'API).
    const credit = document.createElement('p');
    credit.className = 'plantes-credit';
    credit.textContent = 'Photos : Wikimedia Commons (CC BY-SA), fournies par l’API du jardin.';
    hote.appendChild(credit);
    appliquerFiltre();
  }catch(e){
    console.error('Cistea — plantes :', e);
    $('#zones-plantes').innerHTML = '<p style="color:var(--ink-soft)">Données indisponibles pour le moment.</p>';
  }
}

// Filtre Toutes / À arroser / Trop humides.
let filtre = 'all';
function appliquerFiltre(){
  document.querySelectorAll('.plant').forEach(el=>{
    el.style.display = (filtre==='all' || el.dataset.etat===filtre) ? '' : 'none';
  });
  // Cache une zone entière si elle n'a plus aucune carte visible.
  let totalVisible = 0;
  document.querySelectorAll('.zone-block').forEach(z=>{
    const visible = [...z.querySelectorAll('.plant')].some(el=>el.style.display!=='none');
    if(visible) totalVisible += z.querySelectorAll('.plant:not([style*="display: none"])').length;
    z.style.display = visible ? '' : 'none';
  });
  // Aucune plante ne correspond au filtre : on explique au lieu de laisser vide.
  const vide = document.getElementById('plantes-vide');
  if(vide){
    const msg = filtre==='dry' ? 'Aucune plante à arroser : tout le jardin est dans la plage idéale.'
      : filtre==='wet' ? 'Aucune plante trop humide : tout le jardin est dans la plage idéale.'
      : 'Aucune plante à afficher.';
    const aucune = [...document.querySelectorAll('.plant')].every(el=>el.style.display==='none');
    vide.textContent = msg;
    vide.hidden = !aucune;
  }
}
$('#pfilter').addEventListener('click', e=>{
  const b=e.target.closest('.pf'); if(!b) return;
  $('#pfilter').querySelectorAll('.pf').forEach(x=>x.classList.remove('on')); b.classList.add('on');
  filtre = b.dataset.f; appliquerFiltre();
});

charger();
setInterval(charger, 60*1000);
