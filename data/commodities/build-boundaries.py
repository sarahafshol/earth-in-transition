import json,csv,hashlib,os,sys,collections,math
from pathlib import Path
from osgeo import ogr
from pyproj import Geod
import argparse
parser=argparse.ArgumentParser()
parser.add_argument('boundary',type=Path)
parser.add_argument('statistics',type=Path)
parser.add_argument('--output',type=Path,default=Path('data/commodities'))
args=parser.parse_args()
source=args.boundary
out=args.output
out.mkdir(parents=True,exist_ok=True)
stats=json.load(args.statistics.open())
geo=json.load(source.open())
aliases={'Daerah Istimewa Yogyakarta':'D.I. Yogyakarta','Daerah Khusus Jakarta':'DKI Jakarta','Kepulauan Bangka Belitung':'Bangka Belitung'}
provs={x['province'] for x in stats['records']}
assert len(provs)==38
geod=Geod(ellps='WGS84')
def geod_area(g):
 if g.GetGeometryName()=='POLYGON':
  a=0
  for i in range(g.GetGeometryCount()):
   ring=g.GetGeometryRef(i)
   pts=ring.GetPoints()
   ar,_=geod.polygon_area_perimeter([pt[0] for pt in pts],[pt[1] for pt in pts])
   a+=abs(ar)*(1 if i==0 else -1)
  return a
 return sum(geod_area(g.GetGeometryRef(i)) for i in range(g.GetGeometryCount()))
def round_coords(c):
 if isinstance(c[0],(int,float)): return [round(x,6) for x in c]
 return [round_coords(x) for x in c]
def nvertices(c):
 if isinstance(c[0],(int,float)):return 1
 return sum(nvertices(x) for x in c)
out_features=[];report=[];seen=set();codes=set();invalid=[]
for f in geo['features']:
 name=f['properties']['province']; code=f['properties']['code']; bps=aliases.get(name,name)
 assert bps in provs and bps not in seen and code not in codes
 seen.add(bps);codes.add(code)
 g=ogr.CreateGeometryFromJson(json.dumps(f['geometry']))
 assert g is not None and not g.IsEmpty()
 valid=bool(g.IsValid())
 if not valid:invalid.append(name);g=g.MakeValid()
 assert g.GetGeometryName() in ('POLYGON','MULTIPOLYGON') and g.IsValid()
 old_area=geod_area(g)
 # topology preserving per feature; shared boundaries not treated as analytical geometry
 gg=g.SimplifyPreserveTopology(0.003)
 assert gg.IsValid() and not gg.IsEmpty()
 newg=json.loads(gg.ExportToJson())
 newg['coordinates']=round_coords(newg['coordinates'])
 gg2=ogr.CreateGeometryFromJson(json.dumps(newg))
 if not gg2.IsValid():
  newg=json.loads(gg.ExportToJson());gg2=gg
 assert gg2.IsValid()
 new_area=geod_area(gg2)
 delta=100*(new_area-old_area)/old_area
 assert abs(delta)<2.0,(name,delta)
 report.append({'province':bps,'source_name':name,'code':code,'source_valid':valid,'display_valid':True,'original_vertices':nvertices(f['geometry']['coordinates']),'display_vertices':nvertices(newg['coordinates']),'geodesic_area_change_pct':delta})
 out_features.append({'type':'Feature','id':code,'properties':{'province':bps,'source_name':name,'code':code},'geometry':newg})
assert seen==provs and len(out_features)==38
by_prov=collections.defaultdict(dict)
for rec in stats['records']:
 by_prov[rec['province']][rec['commodity']]={k:rec[k] for k in ['area_ha','area_ha_raw','production_t','production_t_raw','mature_ha','mature_ha_raw','productivity_kg_ha','productivity_kg_ha_raw']}
assert all(len(v)==12 for v in by_prov.values())
results={'metadata':stats['metadata'],'provinces':by_prov,'quality':{'province_count':38,'commodity_count':12,'records':456,'joins_matched':456,'source_geometry_invalid':invalid,'display_geometry_valid':38,'max_abs_display_area_change_pct':max(abs(r['geodesic_area_change_pct']) for r in report),'source_vertices':sum(r['original_vertices'] for r in report),'display_vertices':sum(r['display_vertices'] for r in report),'simplify_tolerance_degrees':0.003,'max_abs_production_reconciliation_t':max(abs(q['production_difference_t']) for q in stats['qc']),'max_abs_area_reconciliation_ha':max(abs(q['area_difference_ha']) for q in stats['qc']),'source_geometry_sha256':hashlib.sha256(source.read_bytes()).hexdigest()},'statistical_qc':stats['qc']}
(out/'provinces.geojson').write_text(json.dumps({'type':'FeatureCollection','features':out_features},separators=(',',':'),ensure_ascii=False))
(out/'statistics.json').write_text(json.dumps(results,separators=(',',':'),ensure_ascii=False))
with (out/'geometry-qc.csv').open('w') as f:
 w=csv.DictWriter(f,fieldnames=list(report[0]));w.writeheader();w.writerows(report)
print(json.dumps(results['quality'],indent=2))
