(() => {
'use strict';
const $=id=>document.getElementById(id);
const el=(tag,text,cls)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(cls)node.className=cls;return node};
const fmt=(n,d=2)=>Number(n).toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});
const km=n=>fmt(n)+' km²';
const titles=['2000','2024','Endpoint transitions','Water presence','Observation coverage'];
const descriptions=[
'Seasonal and permanent water in the first annual classification, shown only where a valid class is available in every year.',
'Seasonal and permanent water in the most recent annual classification, on exactly the same domain as 2000.',
'Four endpoint classes separate mapped water gains and losses from places mapped as water or non-water in both years. Being water at both endpoints does not imply uninterrupted inundation.',
'The number of years a cell was mapped as seasonal or permanent water, divided by 25. It does not measure how many days it held water.',
'The number of valid annual class codes at each cell in the potential domain. Only cells with 25 valid years enter annual comparisons.'
];
let study, map, overlay, bounds, active=3, yearIndex=24, monthIndex=34;
const fetchJson=async path=>{const r=await fetch(path);if(!r.ok)throw Error('Could not load '+path);return r.json()};
const summary=(node,items)=>{node.replaceChildren(...items.map(([label,value])=>{const d=el('div');d.append(el('span',label),el('strong',value));return d}))};
function barRow(label,value,denominator,color,text=km(value)){
 const row=el('div',undefined,'gm-map-row'),labels=el('div'),track=el('div',undefined,'gm-track'),bar=el('span');
 labels.append(el('span',label),el('strong',text));bar.style.width=Math.max(0,Math.min(100,100*value/denominator))+'%';bar.style.background=color;track.append(bar);row.append(labels,track);return row
}
function layer(index,fit=false){
 active=index;const l=study.layers[index];$('gm-layer-title').textContent=l.title;$('gm-layer-desc').textContent=descriptions[index];
 $('gm-map-image').src=l.image;$('gm-map-image').alt=l.title+' at Gajah Mungkur reservoir';$('gm-map-open').href=l.image;
 for (const [i,b] of [...$('gm-tabs').children].entries())b.setAttribute('aria-pressed',String(i===index));
 $('gm-map-legend').replaceChildren(...l.legend.map(v=>{const s=el('span'),sw=el('i');sw.style.background=v.color;s.append(sw,document.createTextNode(v.label));return s}));
 const detail=$('gm-layer-detail'),q=study.qc;detail.replaceChildren();
 if(index<2){const r=study.annual[index===0?0:24];detail.append(el('h3',km(r.water_km2)),el('p','Mapped annual water'));
 for(const [name,key,color] of [['Permanent water','permanent_km2','#164b72'],['Seasonal water','seasonal_km2','#78b9b8'],['Non-water','nonwater_km2','#dbd9cc']])detail.append(barRow(name,r[key],q.common_km2,color))}
 else if(index===2){study.transitions.forEach((r,i)=>detail.append(barRow(r.name,r.area_km2,q.common_km2,l.legend[i].color,'≈ '+km(r.area_km2))));detail.append(el('p',study.transition_note,'gm-note'))}
 else if(index===3){detail.append(el('h3','25 years'),el('p','Annual presence on '+km(q.common_km2)+' common domain.'))}
 else {detail.append(barRow('Complete annual classifications',q.common_km2,q.potential_km2,'#164b72'),barRow('Excluded from annual comparison',q.potential_km2-q.common_km2,q.potential_km2,'#d6b799'),el('p',fmt(q.common_coverage_pct)+'% has all 25 class codes.','gm-note'))}
 if(map){bounds=l.bounds;if(!overlay){overlay=L.imageOverlay(l.image,l.bounds,{opacity:1,alt:l.title}).addTo(map);overlay.on('error',()=>fallback('Map image unavailable. Showing static display where available.'))}else{overlay.setBounds(l.bounds);overlay.setUrl(l.image)}if(fit)map.fitBounds(l.bounds,{padding:[16,16]})}
}
function fallback(message){if(map){map.remove();map=null;overlay=null}$('gm-map').hidden=true;$('gm-fallback').hidden=false;$('gm-status').textContent=message}
function setupMap(geo){
 if(!window.L)return fallback('Interactive basemap unavailable; all map layers remain available as static images.');
 try{
 $('gm-map').hidden=false;$('gm-fallback').hidden=true;
 map=L.map('gm-map',{minZoom:8,maxZoom:15,scrollWheelZoom:false});
 window.addLocalBasemap?.(map);
 map.attributionControl.addAttribution('Source: EC JRC/Google · HydroLAKES');
 const outline=L.geoJSON(geo,{interactive:false,style:{color:'#314842',weight:1.35,fillOpacity:0,dashArray:'4 3'}}).addTo(map);
 L.control.scale({imperial:false}).addTo(map);layer(active,true);outline.bringToFront();
 }catch(e){console.warn(e);fallback('Interactive map could not initialize; static map layers remain available.')}
}
function chartFrame(canvas){
 const w=Math.max(260,canvas.clientWidth),h=Math.max(230,canvas.clientHeight),dpr=window.devicePixelRatio||1;
 canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);const ctx=canvas.getContext('2d');ctx.scale(dpr,dpr);
 const p={left:45,right:15,top:20,bottom:36,w,h};p.plotW=w-p.left-p.right;p.plotH=h-p.top-p.bottom;p.y=v=>p.top+p.plotH*(1-v/80);p.x=(i,n)=>p.left+(i+.5)*p.plotW/n;
 ctx.font='11px Manrope,Arial,sans-serif';ctx.textBaseline='middle';ctx.fillStyle='#536862';ctx.textAlign='right';ctx.strokeStyle='#d5dcd1';ctx.lineWidth=1;
 for(let v=0;v<=80;v+=20){const y=p.y(v);ctx.beginPath();ctx.moveTo(p.left,y);ctx.lineTo(w-p.right,y);ctx.stroke();ctx.fillText(String(v),p.left-8,y)}
 ctx.textAlign='left';ctx.fillText('km²',5,9);
 return {ctx,p};
}
function drawAnnual(){
 if(!study)return;const canvas=$('gm-annual-chart'),{ctx,p}=chartFrame(canvas),data=study.annual,n=data.length,step=p.plotW/n;
 data.forEach((r,i)=>{const x=p.x(i,n),bw=Math.max(2,step*.75);if(i===yearIndex){ctx.fillStyle='#dce6df';ctx.fillRect(x-step/2,p.top,step,p.plotH)}
 const y0=p.y(0),yp=p.y(r.permanent_km2),yw=p.y(r.water_km2);
 ctx.fillStyle='#164b72';ctx.fillRect(x-bw/2,yp,bw,y0-yp);ctx.fillStyle='#78b9b8';ctx.fillRect(x-bw/2,yw,bw,yp-yw);
 if(i===yearIndex){ctx.strokeStyle='#21382e';ctx.lineWidth=1.5;ctx.strokeRect(x-bw/2,yw,bw,y0-yw)}
 });
 [16,22].forEach(i=>{const x=p.left+i*step;ctx.save();ctx.strokeStyle='#7a8173';ctx.lineWidth=1;ctx.setLineDash([4,4]);ctx.beginPath();ctx.moveTo(x,p.top);ctx.lineTo(x,p.top+p.plotH);ctx.stroke();ctx.restore()});
 ctx.font='11px Manrope,Arial,sans-serif';ctx.fillStyle='#536862';ctx.textAlign='center';
 for(let i of (p.w<500?[0,8,16,24]:[0,5,10,15,20,24]))ctx.fillText(data[i].year,p.x(i,n),p.h-18);
 const r=data[yearIndex];summary($('gm-year-detail'),[[String(r.year)+' · total water',km(r.water_km2)],['Permanent',km(r.permanent_km2)],['Seasonal',km(r.seasonal_km2)],['Share of common domain',fmt(r.water_share_pct)+'%']]);
}
function drawMonthly(){
 if(!study)return;const canvas=$('gm-monthly-chart'),{ctx,p}=chartFrame(canvas),data=study.monthly,n=data.length,step=p.plotW/n;
 data.forEach((r,i)=>{const x=p.x(i,n),high=p.y(r.upper_water_bound_km2),low=p.y(r.lower_water_bound_km2),pass=r.status==='PASS';
 if(i===monthIndex){ctx.fillStyle='#e6e7db';ctx.fillRect(x-step/2,p.top,step,p.plotH)}
 ctx.strokeStyle=pass?'#78b9b8':'#ae895a';ctx.lineWidth=pass?Math.max(2,step*.44):Math.max(1.5,step*.25);ctx.save();if(!pass)ctx.setLineDash([3,3]);ctx.beginPath();ctx.moveTo(x,high);ctx.lineTo(x,Math.max(low,high+1));ctx.stroke();ctx.restore();
 if(r.observed_km2>0){ctx.fillStyle=pass?'#164b72':'#ae895a';ctx.beginPath();ctx.arc(x,low,pass?3.2:2.5,0,Math.PI*2);ctx.fill()}
 if(!pass&&r.observed_km2===0){ctx.strokeStyle='#ae895a';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(x-3,high);ctx.lineTo(x+3,high);ctx.stroke()}
 });
 [12,24].forEach(i=>{const x=p.left+i*step;ctx.strokeStyle='#a5b0a4';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(x,p.top);ctx.lineTo(x,p.top+p.plotH);ctx.stroke()});
 ctx.fillStyle='#536862';ctx.font='11px Manrope,Arial,sans-serif';ctx.textAlign='center';
 for(let i of (p.w<550?[0,12,24,35]:[0,6,12,18,24,30,35]))ctx.fillText(data[i].month_id,p.x(i,n),p.h-18);
 const r=data[monthIndex];summary($('gm-month-detail'),[[r.month_id+' · detected water',r.observed_km2>0?km(r.observed_water_km2):'No observations'],['Possible water range',fmt(r.lower_water_bound_km2)+'–'+fmt(r.upper_water_bound_km2)+' km²'],['Valid coverage',fmt(r.coverage_pct)+'%'],['Coverage QC',r.status==='PASS'?'Pass':'Review']]);
}
function pick(event,canvas,n){const r=canvas.getBoundingClientRect();return Math.max(0,Math.min(n-1,Math.floor((event.clientX-r.left-45)/(r.width-60)*n)))}
function fillTable(id,data,formatters,review=false){
 const frag=document.createDocumentFragment();for(const r of data){const tr=el('tr');for(const f of formatters){const text=f(r),td=el('td',String(text));if(review&&text==='REVIEW')td.className='gm-review';tr.append(td)}frag.append(tr)}$(id).replaceChildren(frag)
}
async function init(){
 try{
 const [data,geo]=await Promise.all([fetchJson('data/gajahmungkur/analysis.json'),fetchJson('data/gajahmungkur/source/GajahMungkur_Reference_Boundary.geojson')]);
 study=data;if(data.annual.length!==25||data.monthly.length!==36||data.layers.length!==5)throw Error('Incomplete data');
 $('gm-tabs').replaceChildren(...titles.map((t,i)=>{const b=el('button',t);b.type='button';b.onclick=()=>layer(i);return b}));
 $('gm-reset').disabled=false;$('gm-reset').onclick=()=>layer(3,true);layer(3);
 $('gm-status').textContent='Maps and statistics loaded. 25 annual records and 36 monthly records.';
 setupMap(geo);
 for(const [id,rows,key,index] of [['gm-year',study.annual,'year',yearIndex],['gm-month',study.monthly,'month_id',monthIndex]]){const s=$(id);s.replaceChildren(...rows.map(r=>{const o=el('option',String(r[key]));o.value=String(r[key]);return o}));s.selectedIndex=index;s.disabled=false}
 $('gm-year').onchange=()=>{yearIndex=$('gm-year').selectedIndex;drawAnnual()};
 $('gm-month').onchange=()=>{monthIndex=$('gm-month').selectedIndex;drawMonthly()};
 $('gm-annual-chart').addEventListener('click',e=>{yearIndex=pick(e,$('gm-annual-chart'),25);$('gm-year').selectedIndex=yearIndex;drawAnnual()});
 $('gm-monthly-chart').addEventListener('click',e=>{monthIndex=pick(e,$('gm-monthly-chart'),36);$('gm-month').selectedIndex=monthIndex;drawMonthly()});
 fillTable('gm-annual-table',study.annual,[r=>r.year,r=>fmt(r.permanent_km2),r=>fmt(r.seasonal_km2),r=>fmt(r.water_km2),r=>fmt(r.water_share_pct)+'%']);
 fillTable('gm-month-table',study.monthly,[r=>r.month_id,r=>fmt(r.coverage_pct)+'%',r=>fmt(r.lower_water_bound_km2),r=>fmt(r.upper_water_bound_km2),r=>r.status],true);
 drawAnnual();drawMonthly();let scheduled=false;
 const redraw=()=>{if(!scheduled){scheduled=true;requestAnimationFrame(()=>{scheduled=false;drawAnnual();drawMonthly()})}};
 window.addEventListener('resize',redraw);document.fonts?.ready.then(redraw);
 }catch(e){console.error(e);$('gm-status').textContent='Study data could not load. The cover, notes and source download links are still available.'}
}
init();
})();
