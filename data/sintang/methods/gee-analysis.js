/**
 * The Forests We Keep — Sintang
 * Consolidated reproducibility version of Phase 02/03 scripts.
 * Run in Google Earth Engine JavaScript Code Editor. Exports four Drive files.
 * Source: EC JRC TMF v2025 and geoBoundaries v6 (CC BY 4.0).
 * Common class-code domain (1–6) is not a valid-observation quality mask.
 */
var crs='EPSG:4326', analysisScale=30, displayScale=90;
var years=ee.List.sequence(1990,2025);
var bands=years.map(function(y){return ee.String('Dec').cat(ee.Number(y).format('%d'));});
var boundary=ee.FeatureCollection('WM/geoLab/geoBoundaries/600/ADM2')
  .filter(ee.Filter.eq('shapeGroup','IDN')).filter(ee.Filter.eq('shapeName','Sintang'));
var aoi=boundary.geometry();
var collection=ee.ImageCollection('projects/JRC/TMF/v1_2025/AnnualChanges').filterBounds(aoi);
var annual=collection.mosaic().select(bands);
var common=annual.gte(1).and(annual.lte(6)).unmask(0,false).reduce(ee.Reducer.min()).rename('common');
var pixelArea=ee.Image.pixelArea().divide(1e6).rename('area_km2');
var domain=pixelArea.rename('grid_km2').addBands(pixelArea.multiply(common).rename('common_km2'))
  .reduceRegion({reducer:ee.Reducer.sum(),geometry:aoi,scale:analysisScale,crs:crs,maxPixels:1e9,tileScale:8});
print('Boundary count',boundary.size());print('Class-coded coverage',domain);
function groupAreas(image,groupName){
  var grouped=pixelArea.addBands(image).updateMask(common).reduceRegion({
    reducer:ee.Reducer.sum().group({groupField:1,groupName:groupName}),
    geometry:aoi,scale:analysisScale,crs:crs,maxPixels:1e9,tileScale:8});
  var groups=ee.List(grouped.get('groups',ee.List([])));
  return ee.Dictionary.fromLists(groups.map(function(item){
    return ee.Number(ee.Dictionary(item).get(groupName)).format('%d');
  }),groups.map(function(item){return ee.Dictionary(item).get('sum');}));
}
function annualStatistics(year){
  year=ee.Number(year);
  var classification=annual.select(ee.String('Dec').cat(year.format('%d'))).rename('class_id').toInt();
  var a=groupAreas(classification,'class_id');
  var u=ee.Number(a.get('1',0)),d=ee.Number(a.get('2',0)),f=ee.Number(a.get('3',0));
  var r=ee.Number(a.get('4',0)),w=ee.Number(a.get('5',0)),o=ee.Number(a.get('6',0));
  var forest=u.add(d).add(r),total=forest.add(f).add(w).add(o);
  return ee.Feature(null,{year:year,undisturbed_km2:u,degraded_km2:d,deforested_km2:f,regrowth_km2:r,water_km2:w,other_km2:o,
    mapped_forest_km2:forest,mapped_forest_share_pct:forest.divide(total).multiply(100),total_class_area_km2:total});
}
var statistics=ee.FeatureCollection(years.map(annualStatistics));
var forest1990=annual.select('Dec1990').updateMask(common);
var forest2025=annual.select('Dec2025').updateMask(common);
var transition=forest1990.multiply(10).add(forest2025).rename('transition_code').toByte();
var lookup=groupAreas(transition,'transition_code');
var classes=ee.List.sequence(1,6),names=ee.List(['Undisturbed forest','Degraded forest','Deforested land','Forest regrowth','Water','Other land cover']);
var matrix=ee.FeatureCollection(classes.map(function(fromId){
  fromId=ee.Number(fromId);
  return classes.map(function(toId){
    toId=ee.Number(toId);var code=fromId.multiply(10).add(toId);
    return ee.Feature(null,{from_id:fromId,from_class:names.get(fromId.subtract(1)),to_id:toId,to_class:names.get(toId.subtract(1)),transition_code:code,area_km2:ee.Number(lookup.get(code.format('%d'),0))});
  });
}).flatten());
var totals=ee.Number(matrix.aggregate_sum('area_km2'));
print('Matrix records',matrix.size());print('Matrix area',totals);
print('Matrix minus common area',totals.subtract(ee.Number(domain.get('common_km2'))));
Export.table.toDrive({collection:statistics,description:'Sintang_TMF_Annual_1990_2025_V1',folder:'Earth_in_Transition',fileFormat:'CSV',
  selectors:['year','undisturbed_km2','degraded_km2','deforested_km2','regrowth_km2','water_km2','other_km2','mapped_forest_km2','mapped_forest_share_pct','total_class_area_km2']});
Export.table.toDrive({collection:matrix,description:'Sintang_TMF_Transition_1990_2025_V1',folder:'Earth_in_Transition',fileFormat:'CSV',
  selectors:['from_id','from_class','to_id','to_class','transition_code','area_km2']});
var snapshots=['Dec1990','Dec1995','Dec2000','Dec2005','Dec2010','Dec2015','Dec2020','Dec2025'];
var display=annual.select(snapshots).addBands(transition).updateMask(common).clip(aoi).toByte()
  .reproject({crs:crs,scale:analysisScale}).unmask(0,false);
Export.image.toDrive({image:display,description:'Sintang_TMF_Display_90m_V1',folder:'Earth_in_Transition',region:aoi.bounds(1),
  scale:displayScale,crs:crs,maxPixels:1e9,fileFormat:'GeoTIFF',formatOptions:{cloudOptimized:true,noData:0}});
Export.table.toDrive({collection:boundary,description:'Sintang_Boundary_V1',folder:'Earth_in_Transition',fileFormat:'GeoJSON'});
var vis={min:1,max:6,palette:['174B35','91A65C','CD6943','D1E6A2','609DB5','DDD9CB']};
Map.centerObject(boundary,9);Map.addLayer(forest1990.clip(aoi),vis,'1990',false);Map.addLayer(forest2025.clip(aoi),vis,'2025');
