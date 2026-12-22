(function(){
'use strict';
const byId=id=>document.getElementById(id);
const periods=[...document.querySelectorAll('[data-period]')];
const controls=[...periods,...['vol-search','vol-region','vol-type','vol-reset','vol-heritage'].map(byId)];
const mapEl=byId('vol-map'), fallback=byId('vol-fallback'),status=byId('vol-status'),results=byId('vol-list'),detail=byId('vol-detail');
let records=[],visible=[],selected=null,map=null,layer=null,markers=new Map();
const classes={Holocene:'holocene',Pleistocene:'pleistocene',Geoheritage:'geoheritage'};
const create=(tag,text,cls)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(cls)node.className=cls;return node;};
const sym=period=>create('i',undefined,'vol-key '+classes[period]);
const option=(value,label)=>{const o=create('option',label);o.value=value;return o;};
const typeOf=r=>r.landform||r.kind;
const fmt=v=>v===null||v===undefined||v===''?'Not reported':String(v);
const overview=()=>{if(map)map.fitBounds([[-11.2,94.5],[6.5,142]],{padding:[14,14]});};
function clearDetail(){
 detail.replaceChildren(create('p','Explore a place','kicker'),create('h3','Select a point'),create('p','Choose a marker or a name in the list. Source information will appear here.'));
}
function renderDetail(r){
 const fields=r.period==='Geoheritage'?[['Location',r.location],['Feature',r.kind],['Geological age',r.geologic_age]]:[['GVP number',r.number],['Volcanic arc',r.region],['Landform',r.landform],['Volcano type',r.volcano_type],['Elevation',r.elevation_m==null?null:r.elevation_m+' m'],['Rock type',r.rock_type],['Last eruption in catalogue',r.last_eruption],['Evidence',r.evidence],['Tectonic setting',r.tectonic_setting]];
 fields.push(['Coordinates',r.lat+', '+r.lon]);
 const dl=create('dl');for(const [k,v] of fields){const row=create('div');row.append(create('dt',k),create('dd',fmt(v)));dl.append(row);}
 const a=create('a',r.period==='Geoheritage'?'Badan Geologi source ↗':'Smithsonian GVP record ↗');a.href=r.source_url;a.target='_blank';a.rel='noopener';
 detail.replaceChildren(create('p',r.period==='Geoheritage'?'Selected volcanic geoheritage':r.period+' catalogue entry','kicker'),create('h3',r.name),dl);
 if(r.description)detail.append(create('p',r.description));
 const links=create('p');links.append(a);
 if(map){const b=create('button','Zoom to point');b.type='button';b.addEventListener('click',()=>map.setView([r.lat,r.lon],8,{animate:false}));links.append(b);}
 detail.append(links);
}
function setSelected(r,{zoom=false}={}){
 selected=r.id;
 renderDetail(r);
 for(const button of results.querySelectorAll('button'))button.setAttribute('aria-pressed',String(button.dataset.id===selected));
 for(const [id,marker] of markers){const el=marker.getElement();if(el)el.classList.toggle('selected',id===selected);}
 if(map&&zoom)map.setView([r.lat,r.lon],Math.max(map.getZoom(),7),{animate:false});
}
function render(){
 const query=byId('vol-search').value.trim().toLowerCase(),region=byId('vol-region').value,kind=byId('vol-type').value;
 const shown=new Set(periods.filter(n=>n.checked).map(n=>n.value));
 visible=records.filter(r=>shown.has(r.period)&&(!region||r.region===region)&&(!kind||typeOf(r)===kind)&&(!query||[r.name,r.number,r.location,r.region,r.province,r.kind].some(x=>String(x||'').toLowerCase().includes(query))));
 const counts={Holocene:0,Pleistocene:0,Geoheritage:0};visible.forEach(r=>counts[r.period]++);
 status.textContent=visible.length+' of '+records.length+' places · '+counts.Holocene+' Holocene · '+counts.Pleistocene+' Pleistocene · '+counts.Geoheritage+' heritage'+(map?'':' · static map; list remains interactive');
 byId('vol-count').textContent=String(visible.length);
 if(!visible.some(r=>r.id===selected)){selected=null;clearDetail();}
 results.replaceChildren();const fragment=document.createDocumentFragment();
 for(const r of visible){const b=create('button');b.type='button';b.dataset.id=r.id;b.setAttribute('aria-pressed',String(r.id===selected));
 b.append(sym(r.period),create('span',r.name),create('span',r.period+' · '+(r.region||r.location)));
 b.addEventListener('click',()=>setSelected(r,{zoom:true}));fragment.append(b);}
 if(!visible.length)fragment.append(create('p','No matching places. Try changing the search or filters.','empty'));
 results.append(fragment);
 if(map){layer.clearLayers();markers.clear();for(const r of visible){
 const icon=L.divIcon({className:'vol-marker',html:'<i aria-hidden="true" class="vol-key '+classes[r.period]+'"></i>',iconSize:[21,21],iconAnchor:[10,10]});
 const marker=L.marker([r.lat,r.lon],{icon,title:r.name+' — '+r.period,alt:r.name,keyboard:true}).addTo(layer);
 marker.on('click',()=>setSelected(r));const el=marker.getElement();if(el){el.setAttribute('aria-label',r.name+' — '+r.period);el.classList.toggle('selected',r.id===selected);}markers.set(r.id,marker);
 }}
}
function reset(){periods.forEach(p=>p.checked=true);byId('vol-search').value='';byId('vol-region').value='';byId('vol-type').value='';selected=null;clearDetail();render();overview();}
function initializeMap(){
 if(!window.L)return;
 try{mapEl.hidden=false;map=L.map(mapEl,{minZoom:3,maxZoom:12,worldCopyJump:true,scrollWheelZoom:false});layer=L.layerGroup().addTo(map);overview();fallback.hidden=true;map.attributionControl.addAttribution('Smithsonian GVP / Badan Geologi');if(window.addLocalBasemap)window.addLocalBasemap(map);requestAnimationFrame(()=>map.invalidateSize());}
 catch(error){if(map)map.remove();map=null;layer=null;mapEl.hidden=true;fallback.hidden=false;console.warn('Interactive map unavailable',error);}
}
async function start(){
 try{const response=await fetch('data/volcanoes/inventory.json');if(!response.ok)throw Error('Inventory unavailable');const data=await response.json();records=data.records.slice().sort((a,b)=>a.name.localeCompare(b.name)||a.id.localeCompare(b.id));if(records.length!==230||new Set(records.map(r=>r.id)).size!==230)throw Error('Inventory check failed');
 for(const v of [...new Set(records.map(r=>r.region).filter(Boolean))].sort())byId('vol-region').append(option(v,v));
 for(const v of [...new Set(records.map(typeOf).filter(Boolean))].sort())byId('vol-type').append(option(v,v));
 initializeMap();controls.forEach(n=>n.disabled=false);for(const n of [...periods,byId('vol-region'),byId('vol-type')])n.addEventListener('change',render);byId('vol-search').addEventListener('input',render);byId('vol-reset').addEventListener('click',reset);
 byId('vol-heritage').addEventListener('click',()=>{reset();byId('vol-search').value='Nglanggeran';render();if(visible.length)setSelected(visible[0],{zoom:true});byId('explore').scrollIntoView({behavior:'smooth'});});render();
 }catch(error){status.textContent='The interactive inventory could not be loaded. The static map and downloadable data are still available.';mapEl.hidden=true;fallback.hidden=false;controls.forEach(n=>n.disabled=true);console.warn(error);}
}
start();
})();
