(function(){
'use strict';
const $=id=>document.getElementById(id);
const E=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
const f=(x,n=2)=>Number(x).toLocaleString('en-US',{minimumFractionDigits:n,maximumFractionDigits:n});
const km=x=>f(x)+' km²';
const buttons=['st-annual-mode','st-transition-mode','st-reset','st-prev','st-next','st-year','st-chart-mode','st-chart-year'].map($);
let data,geo,map,overlay,idx=7,mode='condition',chartMode='condition',chartYear=2025,chartBounds;
const allNames=['Undisturbed','Degraded','Deforested','Regrowth','Water','Other'];
const colorOf=id=>data.classes[id-1].color;
const titleOf=id=>id===6?'Other land cover / no data':data.classes[id-1].name;
const bar=(name,area,pct,color,cls='st-bar')=>{const div=E('div',undefined,cls),label=E('div',undefined,'st-bar-label'),track=E('div',undefined,'st-track'),fill=E('span');label.append(E('span',name),E('strong',f(area,2)+' km²'));fill.style.width=Math.max(0,Math.min(100,pct))+'%';fill.style.background=color;track.append(fill);div.append(label,track);return div;};
const legend=(target,items)=>{$(target).replaceChildren(...items.map(x=>{const s=E('span'),i=E('i');i.style.background=x.color;s.append(i,document.createTextNode(x.name));return s;}));};
const getYear=y=>data.annual[y-1990];
const transitions=()=>data.matrix.filter(r=>r.from_id!==r.to_id).sort((a,b)=>b.area_km2-a.area_km2);
const pairLabel=r=>allNames[r.from_id-1]+' → '+allNames[r.to_id-1];
function fit(){if(map)map.fitBounds(data.bounds,{padding:[18,18]});}
function loadMap(){
 if(!window.L)return;
 try{
  $('st-map').hidden=false;
  map=L.map('st-map',{minZoom:5,maxZoom:13,scrollWheelZoom:false});
  if(window.addLocalBasemap)window.addLocalBasemap(map);
  map.attributionControl.addAttribution('Source: EC JRC / geoBoundaries (CC BY 4.0)');
  fit();
  overlay=L.imageOverlay('assets/sintang/tmf-2025.webp',data.bounds,{opacity:1,alt:'Sintang 2025 forest conditions'}).addTo(map);
  overlay.on('error',()=>{if(map){map.remove();map=null;overlay=null;}$('st-map').hidden=true;$('st-fallback').hidden=false;$('st-status').textContent='Interactive map image unavailable. Static map and data remain available.';});
  L.geoJSON(geo,{interactive:false,style:{color:'#29493a',weight:1.3,fillOpacity:0}}).addTo(map);
  L.control.scale({imperial:false}).addTo(map);$('st-fallback').hidden=true;
  requestAnimationFrame(()=>{if(map){map.invalidateSize();fit();}});
 }catch(e){if(map)map.remove();map=null;overlay=null;$('st-map').hidden=true;$('st-fallback').hidden=false;}
}
function renderMap(){
 const y=data.snapshots[idx],isTransition=mode==='transitions',url='assets/sintang/'+(isTransition?'transitions':('tmf-'+y))+'.webp';
 $('st-fallback-img').src=url;$('st-fallback-img').alt=isTransition?'Sintang 1990–2025 endpoint transition map':('Sintang tropical moist forest map for '+y);
 if(overlay){overlay.setUrl(url);}
 $('st-time-controls').hidden=isTransition;
 $('st-annual-mode').setAttribute('aria-pressed',String(!isTransition));$('st-transition-mode').setAttribute('aria-pressed',String(isTransition));
 $('st-year').value=String(idx);$('st-year').setAttribute('aria-valuetext',String(y));$('st-year-label').textContent=String(y);
 $('st-prev').disabled=idx===0;$('st-next').disabled=idx===7;
 $('st-side-bars').replaceChildren();
 const summary=$('st-side-summary');
 if(!isTransition){
  const row=getYear(y);$('st-side-kicker').textContent='Forest condition';$('st-side-title').textContent=String(y);
  summary.replaceChildren(E('strong',km(row.mapped_forest_km2)),E('p',f(row.mapped_forest_share_pct,1)+'% mapped forest · includes regrowth'));
  data.classes.forEach(c=>$('st-side-bars').append(bar(titleOf(c.id),row[c.key],row[c.key]/data.summary.common_area_km2*100,c.color)));
  legend('st-legend',data.classes.map(c=>({name:titleOf(c.id),color:c.color})));
  $('st-side-note').textContent='Exact 30 m class statistics; bars show each class’s share of the common domain.';
 }else{
  $('st-side-kicker').textContent='Endpoint comparison';$('st-side-title').textContent='1990 → 2025';
  summary.replaceChildren(E('strong',km(data.summary.changed_km2)),E('p',f(data.summary.changed_pct,1)+'% with different endpoint classes'));
  const other=data.summary.changed_km2-data.matrix.filter(x=>[12,13,14,34].includes(x.transition_code)).reduce((s,x)=>s+x.area_km2,0);
  const areas=[data.summary.same_km2,...[12,13,14,34].map(c=>data.matrix.find(x=>x.transition_code===c).area_km2),other];
  data.transitionLegend.forEach((c,i)=>$('st-side-bars').append(bar(c.name,areas[i],areas[i]/data.summary.common_area_km2*100,c.color)));
  legend('st-legend',data.transitionLegend);
  $('st-side-note').textContent='Other changed endpoints groups all differing pairs not explicitly highlighted. Matching endpoints do not imply uninterrupted persistence.';
 }
 $('st-status').textContent=(map?'Interactive map · ':'Static display · ')+(isTransition?'1990 and 2025 endpoint classes':(y+' · snapshot '+(idx+1)+' of 8'))+' · 90 m source display';
}
function updateYear(i){idx=Math.max(0,Math.min(7,Number(i)));renderMap();}
function renderChart(){
 const canvas=$('st-chart'),rect=canvas.getBoundingClientRect(),width=Math.max(260,rect.width),height=Math.max(240,rect.height),dpr=Math.min(2,window.devicePixelRatio||1);
 canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);const ctx=canvas.getContext('2d');if(!ctx)return;
 ctx.scale(dpr,dpr);ctx.clearRect(0,0,width,height);
 const left=width<420?51:65,right=14,top=22,bottom=32,w=width-left-right,h=height-top-bottom;
 const share=chartMode==='share',max=share?100:22500,series=share?[{key:'mapped_forest_share_pct',name:'Combined mapped forest share',color:'#174B35'}]:data.classes.slice(0,4).map((c,i)=>({...c,color:['#174B35','#798B39','#B24E34','#459A92'][i]}));
 const x=yr=>left+(yr-1990)/35*w,y=v=>top+h-(v/max)*h;
 chartBounds={left,w};
 ctx.font='11px Arial';ctx.fillStyle='#596b61';ctx.strokeStyle='#d7dace';ctx.lineWidth=1;ctx.textAlign='right';
 const ticks=share?[0,25,50,75,100]:[0,5000,10000,15000,20000];
 for(const v of ticks){const yy=y(v);ctx.beginPath();ctx.moveTo(left,yy);ctx.lineTo(width-right,yy);ctx.stroke();ctx.fillText(share?v+'%':f(v,0),left-7,yy+4);}
 ctx.textAlign='center';
 const tickYears=width<500?[1990,2000,2010,2025]:[1990,1995,2000,2005,2010,2015,2020,2025];for(const yr of tickYears)ctx.fillText(String(yr),x(yr),height-8);
 ctx.strokeStyle='#7b8c7c';ctx.setLineDash([4,4]);ctx.beginPath();ctx.moveTo(x(chartYear),top);ctx.lineTo(x(chartYear),top+h);ctx.stroke();ctx.setLineDash([]);
 for(const s of series){
  ctx.strokeStyle=s.color;ctx.lineWidth=2.6;ctx.beginPath();data.annual.forEach((r,i)=>{const xx=x(r.year),yy=y(r[s.key]);if(i===0)ctx.moveTo(xx,yy);else ctx.lineTo(xx,yy);});ctx.stroke();
  const row=getYear(chartYear);ctx.beginPath();ctx.arc(x(chartYear),y(row[s.key]),4,0,Math.PI*2);ctx.fillStyle=s.color;ctx.fill();ctx.strokeStyle='#faf8f0';ctx.lineWidth=1.4;ctx.stroke();
 }
 legend('st-chart-legend',series);
 const row=getYear(chartYear);$('st-chart-year').value=String(chartYear);
 $('st-year-detail').replaceChildren(...(share?[['Mapped forest',km(row.mapped_forest_km2)],['Share',f(row.mapped_forest_share_pct,2)+'%'],['Common area',km(data.summary.common_area_km2)]]:series.map(s=>[s.name,km(row[s.key])])).map(([label,val])=>{const div=E('div');div.append(E('span',label),E('strong',val));return div;}));
}
function makeTables(){
 for(const r of data.annual){const tr=E('tr');const th=E('th',String(r.year));th.scope='row';tr.append(th,...data.classes.map(c=>E('td',f(r[c.key]))),E('td',f(r.mapped_forest_share_pct,2)+'%'));$('st-annual-table').append(tr);}
 const top=transitions().slice(0,6),max=top[0].area_km2;
 top.forEach(r=>$('st-top-transitions').append(bar(pairLabel(r),r.area_km2,r.area_km2/max*100,colorOf(r.to_id),'st-bar st-rank')));
 const abbreviations=['U','D','F','R','W','O'],thead=E('thead'),tr=E('tr');tr.append(E('th','1990 / 2025'));
 abbreviations.forEach(n=>{const th=E('th',n);th.scope='col';tr.append(th);});thead.append(tr);const tbody=E('tbody');
 for(let i=1;i<=6;i++){const row=E('tr');let th=E('th',abbreviations[i-1]);th.scope='row';row.append(th);
 for(let j=1;j<=6;j++){const a=data.matrix.find(r=>r.from_id===i&&r.to_id===j).area_km2,cell=E('td',a>0&&a<.01?'<0.01':f(a,2),'st-matrix-num');cell.title=titleOf(i)+' → '+titleOf(j);cell.style.background='rgba(68,110,84,'+Math.min(.36,.06+Math.sqrt(a/data.summary.common_area_km2)*.43)+')';row.append(cell);}tbody.append(row);}
 $('st-matrix').append(thead,tbody);
 legend('st-matrix-key',data.classes.map(c=>({name:abbreviations[c.id-1]+': '+titleOf(c.id),color:c.color})));
}
async function start(){
 try{
  const get=async p=>{const r=await fetch(p);if(!r.ok)throw Error('Missing study data');return r.json();};
  [data,geo]=await Promise.all([get('data/sintang/analysis.json'),get('data/sintang/source/Sintang_Boundary_V1.geojson')]);
  if(data.annual.length!==36||data.matrix.length!==36||data.snapshots.length!==8)throw Error('Study inventory check failed');
  $('st-chart-year').replaceChildren(...data.annual.map(r=>{const o=E('option',String(r.year));o.value=String(r.year);return o;}));
  buttons.forEach(n=>n.disabled=false);loadMap();makeTables();renderMap();renderChart();
  $('st-annual-mode').onclick=()=>{mode='condition';renderMap();};
  $('st-transition-mode').onclick=()=>{mode='transitions';renderMap();};
  $('st-reset').onclick=()=>{mode='condition';idx=7;renderMap();fit();};
  $('st-prev').onclick=()=>updateYear(idx-1);$('st-next').onclick=()=>updateYear(idx+1);$('st-year').oninput=()=>updateYear($('st-year').value);
  $('st-chart-mode').onchange=()=>{chartMode=$('st-chart-mode').value;renderChart();};
  $('st-chart-year').onchange=()=>{chartYear=Number($('st-chart-year').value);renderChart();};
  $('st-chart').addEventListener('click',e=>{if(!chartBounds)return;const r=$('st-chart').getBoundingClientRect();chartYear=Math.max(1990,Math.min(2025,Math.round(1990+(e.clientX-r.left-chartBounds.left)/chartBounds.w*35)));renderChart();});
  if(window.ResizeObserver){new ResizeObserver(renderChart).observe($('st-chart'));}else window.addEventListener('resize',renderChart);
 }catch(e){console.warn(e);$('st-status').textContent='The data explorer could not load. Static maps, key findings and source downloads remain available.';buttons.forEach(n=>n.disabled=true);$('st-map').hidden=true;$('st-fallback').hidden=false;}
}
start();
})();
