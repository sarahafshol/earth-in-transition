// PHASE 04 — FINAL EXPORT
// Append to the END of 03_Jakarta_Heat_Exposure_Priorities.
// Depends on variables and QC already computed in Phase 03.

var exportFolder = 'Earth_in_Transition_Jakarta';

var flags = ee.Image.cat([
  domain.rename('valid_domain'),
  high.rename('high_heat'),
  extreme.rename('extreme_relative_heat'),
  lowGreen.rename('low_vegetation'),
  persistent.rename('persistent_heat'),
  priority.rename('greening_priority')
]);

var finalRaster = thermal.addBands(flags)
  .updateMask(domain).toFloat()
  .unmask(-9999, false).clip(aoi);

var summary = thresholds
  .combine(areaTotal)
  .combine(overall)
  .combine(ee.Dictionary({
    project: 'Jakarta Urban Heat',
    early_period: '2016-2018',
    recent_period: '2024-2026',
    seasonal_window: 'May-October',
    thermal_grid_m: 120,
    population_reference_year: 2025,
    population_source: 'WorldPop R2025A v1',
    city_count: cityStats.size(),
    population_source_count: popCollection.size(),
    max_area_reconciliation_error_pct: areaErr,
    max_population_reconciliation_error_pct: popErr,
    nested_classes_ok: nesting,
    status: ee.Algorithms.If(valid, 'PASS', 'REVIEW')
  }));

var summaryTable = ee.FeatureCollection([
  ee.Feature(null, summary)
]);

valid.evaluate(function(pass, error) {

  if (error || !pass) {
    print('07. Final export readiness:', 'REVIEW - NO TASKS CREATED', error);
    return;
  }

  print('07. Final export readiness:', 'PASS - 4 TASKS READY');

  // 1. Thermal and priority maps; 120 m original asset grid.
  Export.image.toDrive({
    image: finalRaster,
    description: 'Jakarta_01_Thermal_Priority_120m',
    folder: exportFolder,
    fileNamePrefix: 'Jakarta_01_Thermal_Priority_120m',
    region: aoi,
    crs: grid.crs,
    crsTransform: grid.transform,
    maxPixels: 1e9,
    fileFormat: 'GeoTIFF',
    formatOptions: {noData: -9999}
  });

  // 2. Overall study statistics and QC.
  Export.table.toDrive({
    collection: summaryTable,
    description: 'Jakarta_02_Overall_Statistics',
    folder: exportFolder,
    fileNamePrefix: 'Jakarta_02_Overall_Statistics',
    fileFormat: 'CSV'
  });

  // 3. Five administrative cities.
  Export.table.toDrive({
    collection: cityStats,
    description: 'Jakarta_03_City_Statistics',
    folder: exportFolder,
    fileNamePrefix: 'Jakarta_03_City_Statistics',
    fileFormat: 'CSV',
    selectors: [
      'city','mean_lst_recent','mean_ndvi_recent','mean_delta_lst',
      'observed_km2','high_km2','extreme_km2','persistent_km2',
      'priority_km2','population_2025','observed_pop','high_pop',
      'extreme_pop','persistent_pop','priority_pop','observed_pop_pct',
      'high_share_observed_pct','priority_share_observed_pct'
    ]
  });

  // 4. Administrative boundaries for the website.
  Export.table.toDrive({
    collection: cities.select(['ADM2_NAME'], ['city']),
    description: 'Jakarta_04_Administrative_Boundaries',
    folder: exportFolder,
    fileNamePrefix: 'Jakarta_04_Administrative_Boundaries',
    fileFormat: 'GeoJSON'
  });

});
