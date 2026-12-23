(() => {
'use strict';
const $=id=>document.getElementById(id);
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};
const fmt=(n,d=2)=>Number(n).toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});
const signed=n=>(n>=0?'+':'−')+fmt(Math.abs(n));
const colors=['#276C95','#588044','#C5AE87'],names=['Open water','Vegetation-like cover','Mixed / uncertain'],keys=['water','vegetation','mixed'];
const titles=['2019–2021','2024–2026','Open-water transitions','NDVI change','Early RGB','Recent RGB'];
const descriptions=[
'Surface classes from the early seasonal composite, limited to the shared observed reference domain.',
'Surface classes from the recent seasonal composite, on exactly the same reference grid.',
'The five groups distinguish mapped open-water gains, losses and the areas not changing into or out of open water.',
'Recent minus early period median NDVI. These visual intervals show spectral difference; they are not vegetation-loss severity thresholds.',
'Same seasonal window and reflectance stretch as the recent image. This is a median composite, not a single photograph.',
'Same seasonal window and reflectance stretch as the early image. Colour varies with surface reflectance, not species.'
];
let study,map,overlay,active=2;
async function fetchJson(path){const r=await fetch(path);if(!r.ok)throw Error('Could not load '+path);return r.json()}
function summary(node,items){node.replaceChildren(...items.map(([label,value])=>{const d=el('div');d.append(el('span',label),el('strong',value));return d}))}
function barRow(label,value,denom,color){const row=el('div',undefined,'gm-map-row'),labels=el('div'),track=el('div',undefined,'gm-track'),bar=el('span');labels.append(el('span',label),el('strong',fmt(value)+' km²'));bar.style.width=Math.max(0,Math.min(100,100*value/denom))+'%';bar.style.background=color;track.append(bar);row.append(labels,track);return row}
function fallback(message){if(map){map.remove();map=null;overlay=null}$('gm-map').hidden=true;$('rp-fallback').hidden=false;$('rp-status').textContent=message}
function layer(i,fit=false){
 active=i;const l=study.layers[i],r=study.scenarios[0];$('rp-layer-title').textContent=l.title;$('rp-layer-desc').textContent=descriptions[i];$('rp-map-image').src=l.image;$('rp-map-image').alt=l.title+' at Rawa Pening';$('rp-open').href=l.image;
 [...$('rp-tabs').children].forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)));
 $('rp-legend').replaceChildren(...l.legend.map(v=>{const s=el('span'),sw=el('i');sw.style.background=v.color;s.append(sw,document.createTextNode(v.label));return s}));
 const d=$('rp-layer-detail');d.replaceChildren();
 if(i<2){const t=i===0?'early':'recent';keys.forEach((k,j)=>d.append(barRow(names[j],r[k+'_'+t+'_km2'],r.common_km2,colors[j])))}
 else if(i===2){const a=code=>study.transitions.find(t=>t.code===code).area_km2;[a(11),a(21),a(31),a(12)+a(13),a(22)+a(23)+a(32)+a(33)].forEach((v,j)=>d.append(barRow(l.legend[j].label,v,r.common_km2,l.legend[j].color)))}
 else if(i===3)d.append(el('p','ΔNDVI is the difference between the two period medians, matched by cell. It does not identify the cause of change.','gm-note'));
 else d.append(el('p','RGB reflectance stretch: 0.015–0.25 with a shared gamma transform.','gm-note'));
 if(map){if(!overlay){overlay=L.imageOverlay(l.image,l.bounds,{opacity:1,alt:l.title}).addTo(map);overlay.on('error',()=>fallback('Map overlay could not load. Static map images remain available.'))}else{overlay.setBounds(l.bounds);overlay.setUrl(l.image)}if(fit)map.fitBounds(l.bounds,{padding:[26,26]})}
}
function setupMap(geo){if(!window.L)return fallback('Interactive map unavailable. Static map layers remain available.');try{$('gm-map').hidden=false;$('rp-fallback').hidden=true;map=L.map('gm-map',{minZoom:8,maxZoom:16,scrollWheelZoom:false});window.addLocalBasemap?.(map);map.attributionControl.addAttribution('Copernicus Sentinel-2 · Cloud Score+ · HydroLAKES');const outline=L.geoJSON(geo,{interactive:false,style:{color:'#314842',weight:1.2,fillOpacity:0,dashArray:'4 3'}}).addTo(map);L.control.scale({imperial:false}).addTo(map);layer(active,true);outline.bringToFront()}catch(e){console.warn(e);fallback('Interactive map unavailable. Static map layers remain available.')}}
function fillTable(id,rows){const frag=document.createDocumentFragment();for(const r of rows){const tr=el('tr');for(const s of r)tr.append(el('td',String(s)));frag.append(tr)}$(id).replaceChildren(frag)}
function composition(){const r=study.scenarios[0];const out=$('rp-composition');for(const [label,period] of [['2019–2021','early'],['2024–2026','recent']]){const row=el('div'),header=el('div',undefined,'rp-chart-label'),bar=el('div',undefined,'rp-stacked');header.append(el('span',label),el('span','12.58 km²'));for(let i=0;i<3;i++){const value=r[keys[i]+'_'+period+'_km2'],p=100*value/r.common_km2,b=el('span',fmt(p,1)+'%');b.style.width=p+'%';b.style.background=colors[i];b.title=names[i]+' · '+fmt(value)+' km²';bar.append(b)}row.append(header,bar);out.append(row)}
fillTable('rp-class-table',keys.map((k,i)=>[names[i],fmt(r[k+'_early_km2']),fmt(r[k+'_recent_km2']),signed(r[k+'_recent_km2']-r[k+'_early_km2'])]));
const frag=document.createDocumentFragment(),max=Math.max(...study.transitions.map(t=>t.area_km2));for(let i=1;i<=3;i++){const tr=el('tr');tr.append(el('td',names[i-1]));for(let j=1;j<=3;j++){const t=study.transitions.find(t=>t.code===i*10+j),td=el('td',fmt(t.area_km2));td.style.background='rgba(39,108,149,'+(0.06+0.84*t.area_km2/max)+')';td.style.color=t.area_km2/max>.60?'#fff':'#21382e';td.title=fmt(t.share_pct)+'% of common domain';tr.append(td)}frag.append(tr)}$('rp-matrix').replaceChildren(frag)}
function scenario(i){const s=study.scenarios[i];summary($('rp-scenario-detail'),[['Common domain',fmt(s.common_km2)+' km²'],['Open water change',signed(s.water_change_km2)+' km²'],['Vegetation-like change',signed(s.vegetation_change_km2)+' km²'],['Coverage',fmt(s.common_coverage_pct,0)+'%']])}
function sensitivity(){const rows=study.scenarios;const out=$('rp-sensitivity');const max=Math.max(...rows.flatMap(s=>[Math.abs(s.water_change_km2),Math.abs(s.vegetation_change_km2)]));for(const s of rows){const row=el('div',undefined,'rp-sens-row'),bar=el('div',undefined,'rp-diverge'),neg=el('span',signed(s.vegetation_change_km2),'rp-negative'),pos=el('span',signed(s.water_change_km2),'rp-positive');neg.style.width=(Math.abs(s.vegetation_change_km2)/max*49)+'%';pos.style.width=(s.water_change_km2/max*49)+'%';neg.title='Vegetation-like change (km²)';pos.title='Open water change (km²)';bar.append(neg,pos);row.append(el('span',s.scenario),bar);out.append(row)}
fillTable('rp-sensitivity-table',rows.map(s=>[s.scenario,fmt(s.common_km2),signed(s.water_change_km2),signed(s.vegetation_change_km2),fmt(s.common_coverage_pct,0)+'%']));
const select=$('rp-scenario');select.replaceChildren(...rows.map(s=>el('option',s.scenario)));select.selectedIndex=0;select.disabled=false;select.onchange=()=>scenario(select.selectedIndex);scenario(0)}
async function init(){try{const [d,geo]=await Promise.all([fetchJson('data/rawapening/analysis.json'),fetchJson('data/rawapening/source/RawaPening_Reference_Boundary.geojson')]);study=d;if(d.layers.length!==6||d.scenarios.length!==4||d.transitions.length!==9||d.annual.length!==6)throw Error('Incomplete study');
$('rp-tabs').replaceChildren(...titles.map((t,i)=>{const b=el('button',t);b.type='button';b.onclick=()=>layer(i);return b}));
$('rp-reset').disabled=false;$('rp-reset').onclick=()=>layer(2,true);layer(2);$('rp-status').textContent='Maps and statistics loaded. All six years and four sensitivity scenarios available.';setupMap(geo);composition();sensitivity();fillTable('rp-annual',study.annual.map(r=>[r.year,fmt(r.valid_3_days_pct,0)+'%',fmt(r.valid_5_days_pct,0)+'%']));
}catch(e){console.error(e);$('rp-status').textContent='Study data could not load. The cover, notes and original download links remain available.'}}
init();
})();
