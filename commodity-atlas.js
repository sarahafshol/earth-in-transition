(() => {
'use strict';
const $ = id => document.getElementById(id);
const colors = ['#e1e4bd','#c5d4a4','#86ad7c','#4d8061','#23513e'];
const missing = '#d3d3cb', trace='#dbc3a5';
const fields={production:{value:'production_t',raw:'production_t_raw',unit:'t',name:'production'},area:{value:'area_ha',raw:'area_ha_raw',unit:'ha',name:'plantation area'}};
let data=null,geometry=null,map=null,layer=null,crop='coffee',metric='production',selected='',list=[];
const paths=new Map();
const nf=new Intl.NumberFormat('en-US',{maximumFractionDigits:0});
const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e};
const getJSON=async (url)=>{const r=await fetch(url);if(!r.ok)throw new Error(url+' '+r.status);return r.json()};
const info=()=>data.metadata[crop];
const m=()=>fields[metric];
const record=p=>data.provinces[p][crop];
const total=()=>info().national[m().value];
const share=(v)=>v===null||total()<=0?null:v/total()*100;
const displayRaw=(v,raw,unit='')=>v===null?(raw==='~0'?'<1 '+unit:raw==='NA'?'NA':'—'):nf.format(v)+(unit?' '+unit:'');
const fmt=(v,unit='')=>nf.format(v)+(unit?' '+unit:'');
const pct=v=>v===null?'—':v>0&&v<.1?'<0.1%':v.toFixed(1)+'%';
const labelFor=p=>record(p)[m().value];
const rawFor=p=>record(p)[m().raw];
const styleFor=p=>{
 const n=labelFor(p),s=share(n);
 const fillColor=n===null?(rawFor(p)==='~0'?trace:missing):colors[s<1?0:s<5?1:s<10?2:s<20?3:4];
 const active=p===selected;
 return {fillColor,fillOpacity:1,color:active?'#9d542a':'#f8f6ed',weight:active?2.6:.75,opacity:1};
};
function addDetailField(dl,label,value){const d=node('div');d.append(node('dt',label),node('dd',value));dl.append(d)}
function detail(){
 const box=$('province-detail');box.replaceChildren(node('p','Province profile','kicker'));
 if(!selected){box.append(node('h3','Select a province'),node('p','Click a province, use the dropdown or choose one in the ranking.'));return}
 const r=record(selected),n=r[m().value];
 box.append(node('h3',selected),node('p',info().name+' · '+pct(share(n))+' of national reported '+m().name.toLowerCase()));
 const dl=node('dl');
 addDetailField(dl,'Production',displayRaw(r.production_t,r.production_t_raw,'t'));
 addDetailField(dl,'Plantation area',displayRaw(r.area_ha,r.area_ha_raw,'ha'));
 addDetailField(dl,'Mature area',displayRaw(r.mature_ha,r.mature_ha_raw,'ha'));
 addDetailField(dl,'BPS productivity',displayRaw(r.productivity_kg_ha,r.productivity_kg_ha_raw,'kg/ha'));
 box.append(dl);
 if(n===null)box.append(node('p',r[m().raw]==='~0'?'Reported below one unit. Not assigned a numeric share.':'No numeric entry for the selected measure in the source table.'));
 else box.append(node('p','Production form: '+info().production_form+'.'));
 if(map&&paths.has(selected)){
  const z=node('button','Zoom to province','commodity-reset');z.type='button';z.addEventListener('click',()=>map.fitBounds(paths.get(selected).getBounds(),{padding:[20,20],maxZoom:8,animate:false}));box.append(z)
 }
}
function renderLegend(){
 const root=$('commodity-legend');root.querySelector('p').textContent='Share of national reported '+m().name;
 const items=root.querySelector('.legend-items');items.replaceChildren();
 for(const [text,color] of [['<1%',colors[0]],['1–<5%',colors[1]],['5–<10%',colors[2]],['10–<20%',colors[3]],['≥20%',colors[4]],['Below 1 unit (~0)',trace],['No numeric value',missing]]){
  const el=node('span'),sw=node('i');sw.style.backgroundColor=color;el.append(sw,node('span',text));items.append(el);
 }
}
function mapUpdate(){
 if(!map||!layer)return;
 for(const [p,path] of paths){
  path.setStyle(styleFor(p));
  const tooltip=node('div');
  tooltip.append(node('strong',p),node('div',info().name+' · '+displayRaw(labelFor(p),rawFor(p),m().unit)),node('div','National share: '+pct(share(labelFor(p)))));
  if(path.getTooltip())path.setTooltipContent(tooltip);else path.bindTooltip(tooltip,{sticky:true,direction:'top'});
  const svg=path.getElement();if(svg){svg.setAttribute('aria-label',p+', '+displayRaw(labelFor(p),rawFor(p),m().unit));svg.setAttribute('role','button');svg.setAttribute('tabindex','0')}
 }
 if(selected&&paths.has(selected))paths.get(selected).bringToFront()
}
function renderSelection(){
 $('province-select').value=selected;
 detail();mapUpdate();
 for(const b of $('commodity-ranking').querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.province===selected));
 for(const tr of $('commodity-table').querySelectorAll('tr')){const active=tr.dataset.province===selected;tr.classList.toggle('selected',active);tr.querySelector('button').setAttribute('aria-pressed',String(active))}
}
function choose(p){selected=p;renderSelection()}
function render(){
 if(!data)return;
 const sorted=[...list].sort((a,b)=>{const x=labelFor(a),y=labelFor(b);return (y??-1)-(x??-1)||a.localeCompare(b)});
 const numeric=sorted.filter(p=>labelFor(p)!==null);
 const leader=numeric[0],top=numeric.slice(0,5);
 $('national-label').textContent='National '+m().name;
 $('national-value').replaceChildren(document.createTextNode(nf.format(total())+' '),node('small',m().unit));
 $('national-form').textContent=metric==='production'?info().production_form:'Total area (immature, mature and damaged)';
 $('leader-name').textContent=leader||'No numeric value';
 $('leader-value').textContent=leader?fmt(labelFor(leader),m().unit)+' · '+pct(share(labelFor(leader))):'';
 $('coverage-value').textContent=numeric.length+' / 38';
 $('rank-title').textContent='Top '+top.length+' provinces · '+(metric==='production'?'production':'area');
 $('metric-production').setAttribute('aria-pressed',String(metric==='production'));
 $('metric-area').setAttribute('aria-pressed',String(metric==='area'));
 const rankings=$('commodity-ranking');rankings.replaceChildren();
 top.forEach((p,i)=>{
  const li=node('li'),b=node('button');b.type='button';b.dataset.province=p;b.setAttribute('aria-pressed','false');
  const bar=node('span',undefined,'rank-bar'),fill=node('i');fill.style.width=Math.max(0,Math.min(100,share(labelFor(p))))+'%';bar.append(fill);
  b.append(node('span',String(i+1).padStart(2,'0'),'rank-num'),node('span',p,'rank-name'),node('span',fmt(labelFor(p),m().unit),'rank-value'),bar);
  b.addEventListener('click',()=>choose(p));li.append(b);rankings.append(li);
 });
 const tbody=$('commodity-table');tbody.replaceChildren();
 const frag=document.createDocumentFragment();
 for(const p of sorted){
  const r=record(p),tr=node('tr');tr.dataset.province=p;
  const td=node('td'),b=node('button',p);b.type='button';b.addEventListener('click',()=>choose(p));td.append(b);tr.append(td,node('td',displayRaw(r.production_t,r.production_t_raw)),node('td',displayRaw(r.area_ha,r.area_ha_raw)),node('td',pct(share(labelFor(p)))));frag.append(tr);
 }
 tbody.append(frag);
 if(leader){
  const three=numeric.slice(0,3),portion=three.reduce((acc,p)=>acc+labelFor(p),0);
  $('insight-title').textContent=leader+' leads in reported '+(metric==='production'?'production.':'plantation area.');
  $('insight-body').textContent=three.length===3?three.join(', ')+' together account for '+pct(share(portion))+' of the published national '+m().name+' for '+info().name.toLowerCase()+'. These totals show where the commodity is concentrated in the statistics, rather than where farms are located inside each province.':leader+' accounts for '+pct(share(labelFor(leader)))+' of the national '+m().name+' for '+info().name.toLowerCase()+'. Fewer than three provinces have numeric records; missing entries are not numeric zeros.';
 }
 $('commodity-status').textContent=info().name+' · '+m().name+' · '+numeric.length+' / 38 provinces with numeric entries'+(map?'':' · Data explorer only; static coffee map shown.');
 renderLegend();renderSelection();
}
function setupMap(){
 if(!window.L||!geometry)return;
 try{
  $('commodity-map').hidden=false;
  map=L.map('commodity-map',{zoomControl:true,scrollWheelZoom:false,minZoom:3,maxZoom:10,maxBounds:[[-42,72],[34,165]],maxBoundsViscosity:.65,preferCanvas:false});
  map.setView([-2,118],4,{animate:false});
  if(window.addLocalBasemap)window.addLocalBasemap(map);
  map.attributionControl.addAttribution('© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a> · ODbL 2026');
  layer=L.geoJSON(geometry,{style:f=>styleFor(f.properties.province),onEachFeature(f,l){
   const p=f.properties.province;paths.set(p,l);l.on('click',()=>choose(p));
   l.on('add',()=>{const e=l.getElement();if(e)e.addEventListener('keydown',ev=>{if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();choose(p)}})})
  }}).addTo(map);
  $('commodity-fallback').hidden=true;fitMap();
  if(window.ResizeObserver)new ResizeObserver(()=>map.invalidateSize({pan:false})).observe($('commodity-map'));
 }catch(e){console.warn('Map unavailable',e);if(map)map.remove();map=null;layer=null;paths.clear();$('commodity-map').hidden=true;$('commodity-fallback').hidden=false}
}
function fitMap(){if(map&&layer)map.fitBounds(layer.getBounds(),{padding:[15,15],animate:false})}
function bind(){
 $('crop-select').addEventListener('change',e=>{crop=e.target.value;render()});
 $('metric-production').addEventListener('click',()=>{metric='production';render()});
 $('metric-area').addEventListener('click',()=>{metric='area';render()});
 $('province-select').addEventListener('change',e=>choose(e.target.value));
 $('commodity-reset').addEventListener('click',()=>{crop='coffee';metric='production';selected='';$('crop-select').value=crop;render();fitMap()});
}
async function init(){
 try{
  data=await getJSON('data/commodities/statistics.json');
  list=Object.keys(data.provinces).sort((a,b)=>a.localeCompare(b));
  if(list.length!==38||Object.keys(data.metadata).length!==12||list.some(p=>Object.keys(data.provinces[p]).length!==12))throw Error('Statistical inventory mismatch');
  const select=$('crop-select');select.replaceChildren();
  const order=['coffee','cocoa','oil_palm','rubber','coconut','pepper','tea','clove','cashew','sago','nutmeg','kemiri_sunan'];
  order.forEach(k=>{const o=node('option',data.metadata[k].name+(data.metadata[k].name!==data.metadata[k].name_id?' · '+data.metadata[k].name_id:''));o.value=k;select.append(o)});
  select.value=crop;
  for(const p of list){const o=node('option',p);o.value=p;$('province-select').append(o)}
  for(const id of ['crop-select','metric-production','metric-area','province-select','commodity-reset'])$(id).disabled=false;
  bind();render();
  try{
   geometry=await getJSON('data/commodities/provinces.geojson');
   const names=new Set(geometry.features.map(f=>f.properties.province));
   if(names.size!==38||geometry.features.length!==38||list.some(x=>!names.has(x)))throw Error('Spatial join mismatch');
   setupMap();render();
  }catch(e){console.warn('Boundary data unavailable',e);render()}
 }catch(e){console.error(e);$('commodity-status').textContent='Could not load the statistical data. The static coffee map and source downloads remain available.'}
}
init();
})();
