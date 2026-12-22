// EARTH IN TRANSITION — PROJECT 04
// PHASE 02 — URBAN THERMAL & VEGETATION DYNAMICS

var crs = 'EPSG:32748';
var scale = 120;
var runExport = false;

var cities = ee.FeatureCollection('FAO/GAUL/2015/level2')
  .filter(ee.Filter.eq('ADM0_NAME', 'Indonesia'))
  .filter(ee.Filter.stringContains('ADM1_NAME', 'Jakarta'))
  .filter(ee.Filter.stringContains('ADM2_NAME', 'Seribu').not());
var aoi = cities.geometry();

var landsat = ee.ImageCollection('LANDSAT/LC08/C02/T1_L2')
  .filterBounds(aoi)
  .filter(ee.Filter.eq('PROCESSING_LEVEL', 'L2SP'));

// Fixed historical water exclusion (not a contemporary coastline map).
var occurrence = ee.Image('JRC/GSW1_4/GlobalSurfaceWater')
  .select('occurrence');
var water = ee.Image.constant(0).toByte()
  .setDefaultProjection(crs, null, scale)
  .where(occurrence.gte(90), 1).clip(aoi);
var land = water.eq(0);

function prepare(img) {
  var st = img.select('ST_B10');
  var qaK = img.select('ST_QA').multiply(0.01).rename('qa_k');
  var red = img.select('SR_B4').multiply(0.0000275).subtract(0.2);
  var nir = img.select('SR_B5').multiply(0.0000275).subtract(0.2);
  var sum = nir.add(red);
  var valid = img.select('QA_PIXEL').bitwiseAnd(63).eq(0)
    .and(st.gt(0)).and(qaK.lte(5))
    .and(img.select('ST_CDIST').multiply(0.01).gte(1))
    .and(img.select('QA_RADSAT').eq(0))
    .and(red.gte(0)).and(nir.gte(0)).and(sum.gt(0.01));

  var lst = st.multiply(0.00341802).add(149)
    .subtract(273.15).rename('lst');
  var ndvi = nir.subtract(red).divide(sum).rename('ndvi');

  return ee.Image.cat([lst, ndvi, qaK]).toFloat()
    .updateMask(valid).set('day', img.date().format('YYYY-MM-dd'));
}

function annual(year) {
  var scenes = landsat.filterDate(
    ee.Date.fromYMD(year, 5, 1),
    ee.Date.fromYMD(year, 11, 1)
  ).map(prepare);
  var dates = scenes.aggregate_array('day').distinct().sort();
  var daily = ee.ImageCollection.fromImages(dates.map(function(day) {
    return scenes.filter(ee.Filter.eq('day', day)).mosaic();
  }));
  var days = daily.select('lst').count().unmask(0, false)
    .rename('days').clip(aoi);
  return daily.median().clip(aoi)
    .addBands(days)
    .addBands(days.gt(0).rename('years'));
}

function epoch(years, suffix) {
  var annuals = ee.ImageCollection.fromImages(years.map(annual));
  var med = annuals.select(['lst','ndvi','qa_k']).median()
    .rename(['lst_'+suffix, 'ndvi_'+suffix, 'qa_k_'+suffix]);
  var days = annuals.select('days').sum().rename('days_'+suffix);
  var nYears = annuals.select('years').sum().rename('years_'+suffix);
  return med.addBands(days).addBands(nYears);
}

var early = epoch([2016, 2017, 2018], 'early');
var recent = epoch([2024, 2025, 2026], 'recent');

var common3 = land
  .and(early.select('days_early').gte(3))
  .and(recent.select('days_recent').gte(3))
  .and(early.select('years_early').gte(2))
  .and(recent.select('years_recent').gte(2));
var common5 = common3
  .and(early.select('days_early').gte(5))
  .and(recent.select('days_recent').gte(5));

var dLST = recent.select('lst_recent')
  .subtract(early.select('lst_early')).rename('delta_lst');
var dNDVI = recent.select('ndvi_recent')
  .subtract(early.select('ndvi_early')).rename('delta_ndvi');

var output = ee.Image.cat([
  early, recent, dLST, dNDVI
]).updateMask(common3).toFloat()
  .setDefaultProjection(crs, null, scale).clip(aoi);

function reduce(img, reducer) {
  return img.reduceRegion({
    reducer: reducer, geometry: aoi, crs: crs, scale: scale,
    maxPixels: 1e8, tileScale: 4
  });
}

var area = ee.Image.pixelArea().divide(1e6);
var a = reduce(ee.Image.cat([
  area.rename('grid_km2'),
  area.multiply(land).rename('land_domain_km2'),
  area.multiply(water).rename('historical_water_km2'),
  area.multiply(common3).rename('common_3_km2'),
  area.multiply(common5).rename('common_5_km2')
]), ee.Reducer.sum());
var pct3 = ee.Number(a.get('common_3_km2'))
  .divide(a.get('land_domain_km2')).multiply(100);
var pct5 = ee.Number(a.get('common_5_km2'))
  .divide(a.get('land_domain_km2')).multiply(100);

print('01. Joint thermal-vegetation coverage QC:',
  a.combine(ee.Dictionary({
    common_3_pct: pct3, common_5_pct: pct5,
    status: ee.Algorithms.If(pct3.gte(80), 'PASS', 'REVIEW')
  })));

var metrics = output.select([
  'lst_early','lst_recent','delta_lst',
  'ndvi_early','ndvi_recent','delta_ndvi',
  'qa_k_early','qa_k_recent'
]);
var reducer = ee.Reducer.mean().combine({
  reducer2: ee.Reducer.percentile([10,50,90]), sharedInputs: true
});

print('02. Thermal and vegetation statistics:', reduce(metrics, reducer));
print('03. Sensitivity - minimum 5 days:',
  reduce(metrics.updateMask(common5), ee.Reducer.mean()));

print('04. Recent spatial LST-NDVI correlation:',
  reduce(output.select(['ndvi_recent','lst_recent']),
    ee.Reducer.pearsonsCorrelation()).get('correlation'));

Map.setOptions('SATELLITE');
Map.centerObject(aoi, 10);
var heat = {min: 25, max: 40, palette: ['294b9b','f2e8a4','f09a42','a61936']};
var delta = {min: -4, max: 4, palette: ['2166ac','f7f7f7','b2182b']};
var green = {min: 0, max: 0.8, palette: ['e3c7a0','b4c879','17643a']};
Map.addLayer(output.select('lst_early'), heat, 'LST 2016-2018', false);
Map.addLayer(output.select('lst_recent'), heat, 'LST 2024-2026', true);
Map.addLayer(output.select('delta_lst'), delta, 'Delta LST', false);
Map.addLayer(output.select('ndvi_recent'), green, 'NDVI 2024-2026', false);
Map.addLayer(output.select('delta_ndvi'),
  {min: -0.3, max: 0.3, palette: ['b35806','f7f7f7','1b7837']},
  'Delta NDVI', false);
Map.addLayer(common3.selfMask(), {palette: ['39ff88']}, 'Common domain', false);
Map.addLayer(cities.style({color:'ffffff', fillColor:'00000000', width:1}),
  {}, 'Five cities');

if (runExport) {
  Export.image.toAsset({
    image: output,
    description: 'Jakarta_Thermal_Vegetation_Epochs_120m_V1',
    assetId: 'projects/earth-in-transition/assets/Jakarta_Thermal_Vegetation_Epochs_120m_V1',
    region: aoi, crs: crs, scale: scale, maxPixels: 1e9
  });
}
