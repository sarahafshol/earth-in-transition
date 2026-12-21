let localGeography;
window.addLocalBasemap=function(map){
 map.getContainer().style.background='#dce6e6';
 if(!map.getPane('referenceGeography')){map.createPane('referenceGeography').style.zIndex=200;map.getPane('referenceGeography').style.pointerEvents='none'}
 map.attributionControl.setPrefix('Leaflet');
 map.attributionControl.addAttribution('Natural Earth / QGIS · generalized geography');
 localGeography ||= fetch('data/atlas-land.geojson').then(r=>{if(!r.ok)throw Error();return r.json()});
 return localGeography.then(g=>{let l=L.geoJSON(g,{pane:'referenceGeography',interactive:false,style:{color:'#8b9e8d',weight:.8,fillColor:'#e7e9dc',fillOpacity:1}}).addTo(map);l.bringToBack();return l}).catch(()=>{map.attributionControl.addAttribution('Reference geography unavailable')});
};
