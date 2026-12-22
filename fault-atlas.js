(() => {
'use strict';
const $ = id => document.getElementById(id);
const palette={'strike-slip':'#96522c','reverse':'#a82c47','normal':'#246c85','subduction-interface':'#595b78'};
const labels={'strike-slip':'Strike-slip','reverse':'Reverse / thrust','normal':'Normal','subduction-interface':'Subduction upper edge'};
let records=[],visible=[],map=null,layer=null,selected=null,basemap=null,loaded=false;
const byId=new Map(),mapById=new Map(),buttonsById=new Map();
const state=()=>({types:new Set([...document.querySelectorAll('#fault-types input:checked')].map(e=>e.value)),group:$('fault-group').value,search:$('fault-search').value.trim().toLowerCase(),sub:$('fault-subduction').checked});
function node(tag,text,cls){
 const e=document.createElement(tag);
 if(text!==undefined)e.textContent=text;
 if(cls)e.className=cls;
 return e;
}
const getJSON=async path=>{const r=await fetch(path);if(!r.ok)throw new Error(path+' '+r.status);return r.json()};
const filter=(f,s)=>{
 const p=f.properties;
 const sub=p.mechanism==='subduction-interface';
 return (sub?s.sub:s.types.has(p.mechanism)&&(s.group==='all'||p.model_group===s.group))&&(!s.search||[p.name,p.original_name,p.code,p.source_id,p.group_label].filter(Boolean).join(' ').toLowerCase().includes(s.search));
};
const style=f=>({color:palette[f.properties.mechanism],weight:3,opacity:.92,lineCap:'round',dashArray:f.properties.mechanism==='subduction-interface'?'8 6':null});
function setSelectedStyle(){
 for(const [id,l] of mapById){
  const f=byId.get(id);
  l.setStyle({...style(f),weight:id===selected?6:3,opacity:id===selected?1:.92});
  if(id===selected)l.bringToFront();
 }
 for(const [id,b] of buttonsById)b.setAttribute('aria-pressed',id===selected?'true':'false');
}
function fit(f){
 if(!map||!layer)return;
 const bounds=f?L.geoJSON(f).getBounds():layer.getBounds();
 if(bounds.isValid())map.fitBounds(bounds,{padding:[28,28],maxZoom:f?10:8,animate:false});
}
function detail(f){
 const root=$('fault-detail');
 root.replaceChildren();
 if(!f){
  root.append(node('p','Source explorer','kicker'),node('h3','Select a fault line'),node('p','Click a line on the map or select a name below to view model parameters.'));
  return;
 }
 const p=f.properties,sub=p.mechanism==='subduction-interface';
 root.append(node('p',(p.code?p.code+' · ':'')+labels[p.mechanism],'kicker'),node('h3',p.name));
 const dl=node('dl');
 const range=(a,b)=>a===b?a+' km':a+'–'+b+' km';
 const values=sub?[
 ['Source ID',p.source_id],['Model rake',p.rake_deg+'°'],['Upper-edge model depth',range(p.top_edge_depth_km_min,p.top_edge_depth_km_max)],['Lower-edge model depth',range(p.bottom_edge_depth_km_min,p.bottom_edge_depth_km_max)]
 ]:[
 ['Model group',p.group_label],['Model rake',p.rake_deg+'°'],['Model dip',p.dip_deg+'°'],['Seismogenic depth',range(p.upper_seismogenic_depth_km,p.lower_seismogenic_depth_km)],['Mapped trace length',p.trace_length_km.toFixed(1)+' km'],['Source ID',p.source_id]
 ];
 for(const [k,v] of values){const row=node('div');row.append(node('dt',k),node('dd',v));dl.append(row)}
 root.append(dl,node('p',sub?'Projected top edge only, not trench or rupture outline.':'Values belong to the model; trace length is not an earthquake rupture length.'));
 if(map){const zoom=node('button','Zoom to source','light-button');zoom.type='button';zoom.addEventListener('click',()=>fit(f));root.append(zoom)}
 root.scrollTop=0;
}
function choose(f,zoom=false){
 selected=f.id;detail(f);setSelectedStyle();
 if(zoom)fit(f);
 const b=buttonsById.get(f.id);
 if(!zoom&&b){
   const list=$('fault-list'),r=b.getBoundingClientRect(),c=list.getBoundingClientRect();
   if(r.top<c.top||r.bottom>c.bottom)list.scrollTop+=r.top-c.top;
 }
}
function render({fitVisible=false}={}){
 if(!loaded)return;
 const s=state();visible=records.filter(f=>filter(f,s));
 if(selected&&!visible.some(f=>f.id===selected)){selected=null;detail(null)}
 if(map){
  if(layer)layer.remove();
  mapById.clear();
  layer=L.geoJSON({type:'FeatureCollection',features:visible},{style,onEachFeature(f,l){mapById.set(f.id,l);l.on('click',()=>choose(f));l.bindTooltip(node('span',f.properties.name),{sticky:true,direction:'top'});}}).addTo(map);
 }
 const groups=visible.reduce((a,f)=>{a[f.properties.mechanism==='subduction-interface'?'sub':'crust']++;return a},{crust:0,sub:0});
 $('fault-status').textContent=groups.crust+' of 251 crustal sources visible'+(s.sub?' · '+groups.sub+' of 13 subduction upper edges visible':'')+(!map?' · Data explorer only; interactive map unavailable.':'');
 $('fault-list-count').textContent=String(visible.length);
 const list=$('fault-list');
 list.replaceChildren();buttonsById.clear();
 if(!visible.length){const msg=node('p','No sources match the current filters.','empty-list');msg.style.padding='0 16px';list.append(msg)}
 const frag=document.createDocumentFragment();
 const sorted=[...visible].sort((a,b)=>a.properties.name.localeCompare(b.properties.name)||a.id.localeCompare(b.id));
 for(const f of sorted){
  const p=f.properties,wrap=node('div');wrap.setAttribute('role','listitem');
  const b=node('button');b.type='button';b.setAttribute('aria-pressed','false');
  b.append(node('i',undefined,'fault-swatch '+(p.mechanism==='subduction-interface'?'subduction':p.mechanism)),node('span',p.name),node('small',(p.code?p.code+' · ':'')+labels[p.mechanism]));
  b.addEventListener('click',()=>choose(f,true));wrap.append(b);frag.append(wrap);buttonsById.set(f.id,b);
 }
 list.append(frag);setSelectedStyle();
 if(fitVisible)fit();
}
function setupMap(){
 if(!window.L)return;
 try {
  map=L.map('fault-map',{zoomControl:true,scrollWheelZoom:false,minZoom:2,maxZoom:12,maxBounds:[[-60,40],[65,180]],maxBoundsViscosity:.7});
  map.setView([-2,117],4,{animate:false});
  if(window.addLocalBasemap){basemap=window.addLocalBasemap(map)}
  map.attributionControl.addAttribution('PuSGeN / GEM v2017.1.0 · CC BY-SA 4.0');
  $('fault-fallback').hidden=true;
  if(window.ResizeObserver)new ResizeObserver(()=>map.invalidateSize({pan:false})).observe($('fault-map'));
 }catch(e){console.warn('Interactive map unavailable',e);map=null;}
}
function bind(){
 for(const el of document.querySelectorAll('#fault-types input,#fault-group,#fault-subduction'))el.addEventListener('change',()=>render());
 $('fault-search').addEventListener('input',()=>render());
 $('fault-fit').addEventListener('click',()=>fit());
 $('fault-reset').addEventListener('click',()=>{
  for(const el of document.querySelectorAll('#fault-types input'))el.checked=true;
  $('fault-group').value='all';$('fault-search').value='';$('fault-subduction').checked=false;selected=null;detail(null);render({fitVisible:true});
 });
}
async function init(){
 bind();
 try {
  const [crust,sub,summary]=await Promise.all([getJSON('data/faults/crustal-faults.geojson'),getJSON('data/faults/subduction-top-edges.geojson'),getJSON('data/faults/summary.json')]);
  if(crust.features.length!==summary.crustal_source_count||sub.features.length!==summary.subduction_source_count)throw new Error('Source count mismatch');
  records=[...crust.features,...sub.features];for(const f of records)byId.set(f.id,f);
  if(byId.size!==records.length)throw new Error('Duplicate source IDs');
  for(const [id,label] of Object.entries(summary.group_labels)){
   const option=node('option',label+' ('+summary.group_counts[id]+')');option.value=id;$('fault-group').append(option);
  }
  setupMap();loaded=true;render({fitVisible:true});
 } catch(e){console.error(e);$('fault-status').textContent='Could not load the model data. The static overview and download links remain available.';}
}
init();
})();
