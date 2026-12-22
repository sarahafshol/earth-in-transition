window.renderUrbanHeat=async function(p,d,layers){
  const root=document.querySelector('#study');
  const read=async path=>{const r=await fetch(path);if(!r.ok)throw Error('Missing Jakarta data: '+path);return r.json()};
  const [data,geo]=await Promise.all([read(d.analysis),read(d.geometry)]);
  const {summary:s,cities,phase2:t}=data, byId=Object.fromEntries(layers.map(l=>[l.id,l]));
  const f=(v,n=2)=>Number(v).toLocaleString('en-US',{minimumFractionDigits:n,maximumFractionDigits:n});
  const sign=(v,n=2)=>(v>0?'+':'')+f(v,n), km=v=>f(v)+' km²', people=v=>f(v,0), pct=v=>f(v)+'%';
  const short=n=>n.replace(/^Kota /,'');
  const esc=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const stat=(value,label,note)=>`<div><strong>${value}</strong><span>${label}</span><small>${note}</small></div>`;
  const head=(title,lead)=>`<div class="uh-heading"><h2>${title}</h2><p>${lead}</p></div>`;
  const legend=l=>`${l.gradient?`<div class="uh-gradient" style="background:linear-gradient(90deg,${l.gradient.colors.join(',')})"></div><div class="uh-gradient-label"><span>${l.gradient.min}</span><span>${l.gradient.max}</span></div><small>${l.gradient.label}</small>`:''}<div class="uh-key-list">${l.legend.map(x=>`<span><i style="background:${x.color}"></i>${esc(x.label)}</span>`).join('')}</div>`;
  const table=(headers,rows)=>`<div class="uh-tablewrap" tabindex="0" aria-label="Scrollable data table"><table><thead><tr>${headers.map(x=>`<th scope="col">${x}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map((x,i)=>i===0?`<th scope="row">${x}</th>`:`<td>${x}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  const metricRows=[
    ['High heat',s.high_km2,s.high_pop,s.high_share_observed_pct],
    ['Extreme relative heat',s.extreme_km2,s.extreme_pop,s.extreme_share_observed_pct],
    ['Persistent relative heat',s.persistent_km2,s.persistent_pop,s.persistent_pop/s.observed_pop*100],
    ['Potential greening priority',s.priority_km2,s.priority_pop,s.priority_share_observed_pct]
  ];
  const initial='greening-priority';
  root.classList.add('urban-heat');document.title=p.title+' — Earth in Transition';
  root.innerHTML=`
    <div class="uh-crumb"><a href="index.html#research">← All spatial studies</a><span>Jakarta · Urban climate</span></div>
    <section class="uh-hero">
      <div><p class="uh-kicker">Jakarta, Indonesia · 2016–2018 / 2024–2026</p><h1>The urban<br>heat crisis.</h1><p class="uh-deck">Where does heat gather in Jakarta, and which places have less vegetation to offer relief?</p><p>I started with a simple question: are the hottest places also the places with less greenery? The comparison turned out to be less about how much the city has warmed, and more about how unevenly surface heat is distributed.</p><p class="uh-byline">Sarah Afsholnissa · Independent geospatial study · December 2026</p></div>
      <figure class="uh-cover"><img src="assets/jakarta/cover.webp" alt="Maps of Jakarta showing recent surface temperature and potential greening priorities"><figcaption>Source-derived cartography. Five mainland administrative cities; Kepulauan Seribu excluded.</figcaption></figure>
    </section>
    <div class="uh-stats">
      ${stat(km(s.priority_km2),'Potential greening priorities','High relative surface temperature + low NDVI')}
      ${stat(f(s.priority_pop/1e6,2)+'m','Estimated residents in selected areas','WorldPop 2025 · modelled residential population')}
      ${stat(pct(t.common_3_pct),'Shared thermal–vegetation coverage','Of historical-water-excluded land domain')}
    </div>
    <nav class="uh-nav" aria-label="Study sections"><a href="#uh-change">Temperature & vegetation</a><a href="#uh-explore">Explore maps</a><a href="#uh-pop">Residential population</a><a href="#uh-cities">Five cities</a><a href="#uh-method">Methods & data</a></nav>
    <section id="uh-change">
      ${head('A city of contrasts','I compared the same seasonal window and the same satellite sensor across two three-year periods, so the maps can be read side by side.')}
      <div class="uh-compare">
        <div class="uh-comparison-panel">
          <div class="uh-switch" role="group" aria-label="Compare temperature or greenness"><button data-pair="lst" aria-pressed="true">Surface temperature</button><button data-pair="ndvi" aria-pressed="false">Vegetation (NDVI)</button></div>
          <div class="uh-swipe"><img id="uh-left" src="${byId['lst-early'].overlay}" alt="Surface temperature 2016–2018"><img id="uh-right" src="${byId['lst-recent'].overlay}" alt="Surface temperature 2024–2026"><span class="uh-year left">2016–2018</span><span class="uh-year right">2024–2026</span><div id="uh-handle"></div></div>
          <label class="uh-range" for="uh-slider"><span>Move to compare</span><input id="uh-slider" type="range" min="0" max="100" value="50" aria-label="Before and after comparison"><output id="uh-slide-value">50%</output></label>
          <div class="uh-legend" id="uh-compare-legend">${legend(byId['lst-recent'])}</div>
        </div>
        <div class="uh-copy">
          <h3>Little change in the mean; more variation on the ground.</h3>
          <div class="uh-reading"><span>2016–2018</span><strong>${f(t.lst_early_mean)}°C</strong><span>2024–2026</span><strong>${f(t.lst_recent_mean)}°C</strong></div>
          <p>The paired mean LST difference was ${sign(t.delta_lst_mean)} °C. With at least five valid days in each period, it was ${sign(t.sensitivity_delta_lst)} °C. These are small differences compared with the reported per-observation uncertainty; I do not interpret them as evidence of cooling or warming.</p>
          <p>Mean NDVI was ${f(t.ndvi_early_mean,3)} in the early period and ${f(t.ndvi_recent_mean,3)} in the recent one. NDVI describes spectral greenness, not tree canopy cover.</p>
          <div class="uh-accent"><strong>r = ${f(t.correlation,3)}</strong><p>Recent spatial correlation between LST and NDVI. Greener pixels tended to be cooler, but this association does not establish causation.</p></div>
          <p class="uh-note">Surface temperature here means daytime land surface temperature under quality-filtered conditions, not air temperature or nighttime heat.</p>
        </div>
      </div>
    </section>
    <section id="uh-explore">
      ${head('Explore the maps','Switch between the temperature, vegetation and priority layers. Click a city for its summary.')}
      <div class="uh-controls"><label for="uh-layer">Map layer</label><select id="uh-layer">${layers.map(l=>`<option value="${l.id}" ${l.id===initial?'selected':''}>${esc(l.title)}</option>`).join('')}</select><button id="uh-reset">Reset extent</button><label class="uh-check"><input id="uh-boundaries" type="checkbox" checked> City boundaries</label></div>
      <div class="uh-mapwrap"><div id="uh-map" aria-label="Interactive Jakarta thermal and vegetation map"></div><aside class="uh-aside"><h3 id="uh-layer-title">${byId[initial].title}</h3><div class="uh-legend" id="uh-layer-legend">${legend(byId[initial])}</div><p id="uh-layer-description">${byId[initial].description}</p><p class="uh-note" id="uh-layer-source">${byId[initial].source}</p><a id="uh-layer-download" href="${byId[initial].overlay}" download>Download map image ↓</a><p class="uh-note">Web basemap is generalized. Map layers are display-only reprojections of the source raster.</p></aside></div>
      <figure class="uh-fallback" hidden><img id="uh-fallback-map" src="${byId[initial].overlay}" alt="Selected Jakarta map"></figure>
      <div class="uh-thresholds"><div><span>Recent high heat (P75)</span><strong>${f(s.recent_high_heat_c)}°C</strong></div><div><span>Extreme relative heat (P90)</span><strong>${f(s.recent_extreme_relative_heat_c)}°C</strong></div><div><span>Low greenness (P25)</span><strong>NDVI ≤ ${f(s.recent_low_ndvi,3)}</strong></div></div>
      <p class="uh-note">Thresholds are percentiles of the shared Jakarta observation domain, not universal environmental or health thresholds. Persistent heat uses the P75 threshold of each period.</p>
    </section>
    <section id="uh-pop">
      ${head('Where people and surface heat overlap','The population overlay uses WorldPop’s 2025 residential estimates on the native population grid. It describes spatial co-location, not personal heat exposure.')}
      <div class="uh-pop-grid"><div class="uh-pop-lead"><strong>${f(s.observed_pop/1e6,2)}m</strong><span>Estimated residents with valid thermal observations</span><div class="uh-track"><i style="width:${s.observed_pop_pct}%"></i></div><small>${pct(s.observed_pop_pct)} of the modelled population inside the five-city boundary</small></div><div class="uh-copy"><h3>A place to start asking questions</h3><p>${km(s.priority_km2)} meets both the recent high-heat and low-greenness rules. Approximately ${f(s.priority_pop/1e6,2)} million estimated residents are in those cells — ${pct(s.priority_share_observed_pct)} of the observed population.</p><p>That does not mean every resident experiences the same heat or needs a tree planted at their home. Shade, building form, land ownership, access, time spent outdoors and local needs require further assessment.</p></div></div>
      <div class="uh-exposure-rows">${metricRows.map(([n,a,v,share])=>`<div class="uh-exposure-row"><div><strong>${n}</strong><small>${km(a)}</small></div><div class="uh-track"><i style="width:${share}%"></i></div><div><strong>${f(v/1e6,2)}m</strong><small>${pct(share)}</small></div></div>`).join('')}</div>
      <p class="uh-note">Shares use the observed population denominator (${people(s.observed_pop)} estimated residents). The categories overlap and must not be added together. All area and population totals come from the direct Earth Engine study-wide reduction.</p>
    </section>
    <section id="uh-cities">
      ${head('Five cities, different priorities','Jakarta Timur has the largest estimated population in the selected areas. Jakarta Utara has the highest selected share of its observed population. Both perspectives matter.')}
      <div class="uh-controls"><label for="uh-rank">Compare by</label><select id="uh-rank"><option value="priority_pop">Population in priority areas</option><option value="priority_share_observed_pct">Share of observed population (%)</option><option value="mean_lst_recent">Mean recent LST (°C)</option><option value="priority_km2">Priority area (km²)</option></select></div>
      <div id="uh-rank-chart" class="uh-rank-chart" aria-live="polite"></div>
      <div class="uh-insights"><div><strong>Jakarta Timur</strong><p>The highest recent mean surface temperature and largest priority population among the five cities.</p></div><div><strong>Jakarta Utara</strong><p>The lowest city-average LST, but the highest share of observed residents in priority areas.</p></div><div><strong>Jakarta Pusat</strong><p>The largest positive mean composite difference (+0.97 °C), which is not a validated warming trend.</p></div></div>
      <details class="uh-details"><summary>Full administrative statistics</summary>${table(['City','Recent LST','Δ LST','NDVI','Priority km²','Priority population','Priority share'],cities.map(r=>[esc(short(r.city)),f(r.mean_lst_recent)+' °C',sign(r.mean_delta_lst)+' °C',f(r.mean_ndvi_recent,3),f(r.priority_km2),people(r.priority_pop),pct(r.priority_share_observed_pct)]))}<p class="uh-note">Small reconciliation differences arise from separate city vs union reductions. Study-wide totals use direct aggregation; they need not equal the sum of city values exactly.</p></details>
    </section>
    <section id="uh-method">
      ${head('How I built the comparison','The goal was a transparent, repeatable screening of the mapped relationship between temperature, greenness and population.')}
      <div class="uh-methods">
        <div><h3>Observe</h3><p>Landsat 8 Collection 2 Level 2, May–October. I grouped overlapping scenes by acquisition date, then took annual medians and the median of annual composites for 2016–2018 and 2024–2026. I used a 120 m UTM grid (EPSG:32748), not the 30 m delivered optical pixel size as the thermal resolution.</p></div>
        <div><h3>Check coverage</h3><p>I excluded clouds, cirrus, shadows, snow, saturated optical observations, and pixels within 1 km of a cloud. The initial 3 K temperature-uncertainty filter returned only 7.84% common thermal coverage. A 5 K filter improved coverage to 96.73%; this relaxes a quality screen, not uncertainty itself.</p></div>
        <div><h3>Compare like with like</h3><p>After excluding historical mapped water (JRC occurrence ≥90%, 1984–2021) and requiring valid NDVI, the common land domain covers ${km(t.common_3_km2)}, with ≥3 valid dates and ≥2 valid years per period. At ≥5 valid dates it covers ${km(t.common_5_km2)} (${pct(t.common_5_pct)} of the historical-water-excluded domain).</p></div>
        <div><h3>Locate priorities</h3><p>I calculated recent P75 and P90 LST and P25 NDVI on the paired domain. Overlapping high heat and low NDVI defines a relative priority. Population totals retain the WorldPop native grid; thermal classes are assigned at population-cell centres. GAUL boundaries are from 2015.</p></div>
      </div>
      <h3>Quality checks</h3>
      ${table(['Check','Result','Status'],[
        ['Paired thermal–vegetation domain',pct(t.common_3_pct)+' coverage','PASS'],
        ['Observed population coverage',pct(s.observed_pop_pct),'PASS'],
        ['Maximum city / union area reconciliation',f(s.max_area_reconciliation_error_pct,3)+'% (tolerance 0.5%)','PASS'],
        ['Maximum city / union population reconciliation',f(s.max_population_reconciliation_error_pct,3)+'% (tolerance 0.5%)','PASS'],
        ['Class nesting and five-city inventory','Verified; 5 cities / 1 population image','PASS']
      ])}
      <p class="uh-note">PASS refers to internal reconciliation and coverage only. Temperature retrieval uncertainty summaries averaged ${f(t.qa_k_early_mean)} K and ${f(t.qa_k_recent_mean)} K across the early and recent composites; these are not confidence intervals on epoch means.</p>
      <h3>What this study cannot tell us</h3><ul class="uh-limits"><li>It is not an air-temperature record, heat-health risk assessment, urban-rural heat island intensity, or a climate trend. Weather and sampling differences can influence both periods.</li><li>WorldPop estimates are modelled residential counts for 2025, not measured daytime locations, individual exposure, or health outcomes.</li><li>The historical water mask is not a contemporary shoreline survey. Priority areas are relative screens, not validated planting sites, and do not assess ownership or feasibility.</li><li>Observation coverage and local raster QC do not independently validate the temperature product. Website layers are nearest-neighbour display reprojections, not analysis-ready rasters.</li></ul>
      <h3>Data and reproducibility</h3><p>I have kept the original exported files alongside the display maps. The tables use original GEE CSV results; paired statistics use the verified Phase 02 console records.</p>
      <div class="uh-files">
        ${data.sourceFiles.map(n=>`<a href="data/jakarta/source/${esc(n)}" download>${esc(n)} ↓</a>`).join('')}
        <a href="data/jakarta/analysis.json" download>Analysis and console statistics (JSON) ↓</a>
        <a href="data/jakarta/raster-manifest.json" download>Raster verification and provenance ↓</a>
        <a href="assets/jakarta/cover.webp" download>Cartographic cover ↓</a>
        <a href="data/jakarta/methods/02_Jakarta_Thermal_Vegetation.js" download>GEE phase 02 · composites (JS) ↓</a>
        <a href="data/jakarta/methods/03_Jakarta_Heat_Exposure_Priorities.js" download>GEE phase 03 · priorities (JS) ↓</a>
        <a href="data/jakarta/methods/04_Jakarta_Final_Export_Append.js" download>GEE phase 04 · export appendix (JS) ↓</a>
      </div>
      <h3>Source datasets</h3><div class="uh-files">
        <a href="https://developers.google.com/earth-engine/datasets/catalog/LANDSAT_LC08_C02_T1_L2" target="_blank" rel="noopener">USGS Landsat 8 Collection 2 Level 2 ↗︎</a>
        <a href="https://developers.google.com/earth-engine/datasets/catalog/JRC_GSW1_4_GlobalSurfaceWater" target="_blank" rel="noopener">JRC Global Surface Water v1.4 ↗︎</a>
        <a href="https://developers.google.com/earth-engine/datasets/catalog/FAO_GAUL_2015_level2" target="_blank" rel="noopener">FAO GAUL 2015 level 2 ↗︎</a>
        <a href="https://doi.org/10.5258/SOTON/WP00839" target="_blank" rel="noopener">WorldPop R2025A v1 · Bondarenko et al. (2025) ↗︎</a>
      </div><p class="uh-note">Analysis and cartography: Sarah Afsholnissa · 2026. Independent portfolio study; not a peer-reviewed or operational hazard assessment.</p>
    </section>`;
  const q=x=>root.querySelector(x);
  function swipe(){const val=q('#uh-slider').value;q('#uh-right').style.clipPath=`inset(0 0 0 ${val}%)`;q('#uh-handle').style.left=val+'%';q('#uh-slide-value').textContent=val+'%'}
  q('#uh-slider').addEventListener('input',swipe);swipe();
  q('.uh-switch').addEventListener('click',e=>{const button=e.target.closest('button[data-pair]');if(!button)return;const pair=button.dataset.pair;const a=byId[pair+'-early'],b=byId[pair+'-recent'];q('#uh-left').src=a.overlay;q('#uh-left').alt=a.title;q('#uh-right').src=b.overlay;q('#uh-right').alt=b.title;q('#uh-compare-legend').innerHTML=legend(b);q('.uh-switch').querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',String(x===button)))});
  let map,overlay,boundaryLayer;const cityLayers=new Map();
  if(window.L){
    map=L.map('uh-map',{scrollWheelZoom:false});window.addLocalBasemap(map);L.control.scale({imperial:false}).addTo(map);
    boundaryLayer=L.geoJSON(geo,{style:{color:'#344c40',weight:1.4,fillColor:'#ffffff',fillOpacity:0.001},onEachFeature:(feat,l)=>{const r=cities.find(x=>x.city===feat.properties.city);if(!r)return;cityLayers.set(r.city,l);l.bindPopup(`<strong>${esc(short(r.city))}</strong><br>Mean LST: ${f(r.mean_lst_recent)} °C<br>Priority area: ${km(r.priority_km2)}<br>Est. residents: ${people(r.priority_pop)}<br>Observed share: ${pct(r.priority_share_observed_pct)}`)}}).addTo(map);
    q('#uh-boundaries').addEventListener('change',e=>e.target.checked?boundaryLayer.addTo(map):map.removeLayer(boundaryLayer));
    q('#uh-reset').addEventListener('click',()=>map.fitBounds(byId[q('#uh-layer').value].bounds,{padding:[14,14]}));
  }else{q('#uh-map').hidden=true;q('.uh-fallback').hidden=false;q('#uh-reset').disabled=true;q('#uh-boundaries').disabled=true}
  function setLayer(fit=false){
    const l=byId[q('#uh-layer').value];q('#uh-layer-title').textContent=l.title;q('#uh-layer-description').textContent=l.description;q('#uh-layer-legend').innerHTML=legend(l);q('#uh-layer-source').textContent=l.source;q('#uh-layer-download').href=l.overlay;q('#uh-fallback-map').src=l.overlay;q('#uh-fallback-map').alt=l.title;
    if(map){if(overlay)map.removeLayer(overlay);overlay=L.imageOverlay(l.overlay,l.bounds,{alt:l.title,opacity:1}).addTo(map);overlay.bringToBack();if(map.hasLayer(boundaryLayer))boundaryLayer.bringToFront();if(fit)map.fitBounds(l.bounds,{padding:[14,14]})}
  }
  q('#uh-layer').addEventListener('change',()=>setLayer());setLayer(true);
  function rank(){
    const key=q('#uh-rank').value,order=cities.slice().sort((a,b)=>b[key]-a[key]);
    const max=key==='priority_share_observed_pct'?100:Math.max(...order.map(r=>r[key]));
    const fmt=key==='priority_pop'?people:key==='priority_share_observed_pct'?pct:key==='mean_lst_recent'?v=>f(v)+' °C':km;
    q('#uh-rank-chart').innerHTML=order.map((r,i)=>`<div class="uh-rank-row"><div><span class="uh-rank-no">${i+1}</span><button type="button" class="uh-city-link" data-city="${esc(r.city)}" ${map?'':'disabled'}>${esc(short(r.city))}</button></div><div class="uh-track"><i style="width:${100*r[key]/max}%"></i></div><strong>${fmt(r[key])}</strong></div>`).join('');
  }
  q('#uh-rank').addEventListener('change',rank);rank();
  q('#uh-rank-chart').addEventListener('click',e=>{const b=e.target.closest('[data-city]');if(!b||!map)return;const layer=cityLayers.get(b.dataset.city);if(!layer)return;q('#uh-boundaries').checked=true;if(!map.hasLayer(boundaryLayer))boundaryLayer.addTo(map);q('#uh-explore').scrollIntoView({behavior:'smooth'});map.fitBounds(layer.getBounds(),{padding:[35,35],maxZoom:12});layer.openPopup()});
};
