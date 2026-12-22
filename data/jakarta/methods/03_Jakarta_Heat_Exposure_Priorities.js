// EARTH IN TRANSITION — PROJECT 04
// PHASE 03 — HEAT EXPOSURE & SPATIAL PRIORITIES

var root = 'projects/earth-in-transition/assets/';
var thermal = ee.Image(root + 'Jakarta_Thermal_Vegetation_Epochs_120m_V1');
var grid = thermal.select('lst_recent').projection().getInfo();

var cities = ee.FeatureCollection('FAO/GAUL/2015/level2')
  .filter(ee.Filter.eq('ADM0_NAME', 'Indonesia'))
  .filter(ee.Filter.stringContains('ADM1_NAME', 'Jakarta'))
  .filter(ee.Filter.stringContains('ADM2_NAME', 'Seribu').not());
var aoi = cities.geometry();

var lstEarly = thermal.select('lst_early');
var lstRecent = thermal.select('lst_recent');
var ndvi = thermal.select('ndvi_recent');
var domain = lstRecent.mask().unmask(0, false).gt(0);

function sumRegion(img, projection) {
  return img.reduceRegion({
    reducer: ee.Reducer.sum(),
    geometry: aoi, crs: projection.crs,
    crsTransform: projection.transform,
    maxPixels: 1e8, tileScale: 4
  });
}

function sumCities(img, collection, projection) {
  return img.reduceRegions({
    collection: collection,
    reducer: ee.Reducer.sum(),
    crs: projection.crs,
    crsTransform: projection.transform,
    tileScale: 4
  });
}

// Thresholds on the shared 120 m analytical domain.
var q = thermal.select(['lst_early','lst_recent','ndvi_recent'])
  .reduceRegion({
    reducer: ee.Reducer.percentile([25,75,90]),
    geometry: aoi, crs: grid.crs,
    crsTransform: grid.transform,
    maxPixels: 1e8, tileScale: 4
  });

var early75 = ee.Number(q.get('lst_early_p75'));
var recent75 = ee.Number(q.get('lst_recent_p75'));
var recent90 = ee.Number(q.get('lst_recent_p90'));
var ndvi25 = ee.Number(q.get('ndvi_recent_p25'));

var thresholds = ee.Dictionary({
  early_high_heat_c: early75,
  recent_high_heat_c: recent75,
  recent_extreme_relative_heat_c: recent90,
  recent_low_ndvi: ndvi25
});
print('01. Relative heat and vegetation thresholds:', thresholds);

// Classifications. Zero outside observed domain is used only for counting.
var high = lstRecent.gte(recent75).unmask(0, false).and(domain);
var extreme = lstRecent.gte(recent90).unmask(0, false).and(domain);
var lowGreen = ndvi.lte(ndvi25).unmask(0, false).and(domain);
var persistent = lstEarly.gte(early75).unmask(0, false).and(high);
var priority = high.and(lowGreen);

var km2 = ee.Image.pixelArea().divide(1e6);
var areaStack = ee.Image.cat([
  km2.multiply(domain).rename('observed_km2'),
  km2.multiply(high).rename('high_km2'),
  km2.multiply(extreme).rename('extreme_km2'),
  km2.multiply(persistent).rename('persistent_km2'),
  km2.multiply(priority).rename('priority_km2')
]);
var areaTotal = sumRegion(areaStack, grid);
print('02. Heat hotspot area (km2):', areaTotal);

// WorldPop R2025A: 2025 residential population per native cell.
// Do not reproject or resample population counts to the thermal grid.
var popCollection = ee.ImageCollection('WorldPop/GP/100m/R2025A/v1/pop')
  .filter(ee.Filter.eq('country', 'IDN'))
  .filter(ee.Filter.eq('year', 2025));
print('03. Population source image count:', popCollection.size());
var pop = ee.Image(popCollection.first()).select('population');
var popGrid = pop.projection().getInfo();

var popStack = ee.Image.cat([
  pop.rename('population_2025'),
  pop.multiply(domain).rename('observed_pop'),
  pop.multiply(high).rename('high_pop'),
  pop.multiply(extreme).rename('extreme_pop'),
  pop.multiply(persistent).rename('persistent_pop'),
  pop.multiply(priority).rename('priority_pop')
]);

// Categorical masks are sampled at native WorldPop cell centers.
var popTotal = sumRegion(popStack, popGrid);

function percentage(n, d) {
  return ee.Number(n).divide(ee.Number(d).max(1e-9)).multiply(100);
}

var overall = popTotal.combine(ee.Dictionary({
  population_reference_year: 2025,
  observed_pop_pct: percentage(popTotal.get('observed_pop'),
    popTotal.get('population_2025')),
  high_share_observed_pct: percentage(popTotal.get('high_pop'),
    popTotal.get('observed_pop')),
  extreme_share_observed_pct: percentage(popTotal.get('extreme_pop'),
    popTotal.get('observed_pop')),
  priority_share_observed_pct: percentage(popTotal.get('priority_pop'),
    popTotal.get('observed_pop'))
}));
print('04. Population co-location with heat:', overall);

// City-level summaries on each dataset's native analysis grid.
var cityArea = sumCities(areaStack, cities, grid);
var cityPop = sumCities(popStack, cityArea, popGrid);
var cityMetrics = thermal.select(
  ['lst_recent','ndvi_recent','delta_lst'],
  ['mean_lst_recent','mean_ndvi_recent','mean_delta_lst']
).reduceRegions({
  collection: cityPop,
  reducer: ee.Reducer.mean(),
  crs: grid.crs, crsTransform: grid.transform, tileScale: 4
});

var cityStats = cityMetrics.map(function(f) {
  return f.set({
    city: f.get('ADM2_NAME'),
    high_share_observed_pct: percentage(f.get('high_pop'), f.get('observed_pop')),
    priority_share_observed_pct: percentage(f.get('priority_pop'), f.get('observed_pop')),
    observed_pop_pct: percentage(f.get('observed_pop'), f.get('population_2025'))
  });
}).sort('priority_pop', false);

print('05. City ranking by population in greening-priority areas:',
  cityStats.toList(5).map(function(f) {
    return ee.Feature(f).toDictionary([
      'city','mean_lst_recent','mean_ndvi_recent','mean_delta_lst',
      'observed_km2','high_km2','extreme_km2','persistent_km2','priority_km2',
      'population_2025','observed_pop','high_pop','extreme_pop',
      'persistent_pop','priority_pop','observed_pop_pct',
      'high_share_observed_pct','priority_share_observed_pct'
    ]);
  })
);

// Reconciliation across the five administrative cities.
function maxError(total, fields, denominator) {
  var errors = fields.map(function(key) {
    return percentage(
      ee.Number(cityStats.aggregate_sum(key)).subtract(total.get(key)).abs(),
      denominator
    );
  });
  return ee.Number(ee.List(errors).reduce(ee.Reducer.max()));
}
var areaErr = maxError(areaTotal,
  ['observed_km2','high_km2','extreme_km2','persistent_km2','priority_km2'],
  areaTotal.get('observed_km2'));
var popErr = maxError(popTotal,
  ['population_2025','observed_pop','high_pop','extreme_pop','persistent_pop','priority_pop'],
  popTotal.get('population_2025'));

function nested(total, suffix) {
  var h = ee.Number(total.get('high_' + suffix));
  return h.lte(total.get('observed_' + suffix))
    .and(h.gte(total.get('extreme_' + suffix)))
    .and(h.gte(total.get('persistent_' + suffix)))
    .and(h.gte(total.get('priority_' + suffix)));
}
var nesting = nested(areaTotal, 'km2').and(nested(popTotal, 'pop'))
  .and(ee.Number(popTotal.get('observed_pop')).lte(popTotal.get('population_2025')));
var valid = areaErr.lte(0.5).and(popErr.lte(0.5))
  .and(cityStats.size().eq(5)).and(popCollection.size().eq(1))
  .and(nesting).and(ee.Number(overall.get('observed_pop_pct')).gte(90));

print('06. Exposure quality control:', ee.Dictionary({
  city_count: cityStats.size(),
  population_source_count: popCollection.size(),
  max_area_reconciliation_error_pct: areaErr,
  max_population_reconciliation_error_pct: popErr,
  nested_classes_ok: nesting,
  observed_pop_pct: overall.get('observed_pop_pct'),
  status: ee.Algorithms.If(valid, 'PASS', 'REVIEW')
}));

// Map layers.
Map.setOptions('SATELLITE');
Map.centerObject(aoi, 10);
Map.addLayer(lstRecent,
  {min:25,max:40,palette:['294b9b','f2e8a4','f09a42','a61936']},
  'LST 2024-2026', false);
Map.addLayer(high.selfMask().clip(aoi), {palette:['f69b35']},
  'High heat - top quartile', true);
Map.addLayer(extreme.selfMask().clip(aoi), {palette:['c51b31']},
  'Extreme relative heat - top decile', true);
Map.addLayer(persistent.selfMask().clip(aoi), {palette:['762a83']},
  'Persistent heat', false);
Map.addLayer(priority.selfMask().clip(aoi), {palette:['ff2f82']},
  'Greening priority', false);
Map.addLayer(pop.clip(aoi), {min:0,max:500,palette:['ffffff','96c2c3','174f53']},
  'WorldPop 2025', false);
Map.addLayer(cities.style({color:'ffffff',fillColor:'00000000',width:1}),
  {}, 'Five administrative cities');

// Drive exports will be prepared after console QC is verified.
