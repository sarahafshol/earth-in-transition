import json, zipfile, re, hashlib, collections, math, pathlib, csv
import xml.etree.ElementTree as ET
from osgeo import ogr
from pyproj import Geod

import argparse
parser=argparse.ArgumentParser(description='Extract modeled fault traces from the GEM Indonesia v2017.1.0 archive')
parser.add_argument('archive',type=pathlib.Path)
parser.add_argument('--repository',type=pathlib.Path,default=pathlib.Path('.'))
args=parser.parse_args()
ROOT=args.repository
out=ROOT/'data/faults'
src=out/'source'
src.mkdir(parents=True,exist_ok=True)
z=zipfile.ZipFile(args.archive)
base='v2017.1.0/'
assert z.testzip() is None
files={'in/ssm/crust/Indonesia_Crustal_faults.xml':'Indonesia_Crustal_faults.xml','in/ssm/sub/Indonesia_Sub.xml':'Indonesia_Sub.xml','LICENSE.txt':'LICENSE.txt','README.md':'MODEL-README.md'}
for path,name in files.items(): (src/name).write_bytes(z.read(base+path))
ns={'n':'http://openquake.org/xmlns/nrml/0.5','g':'http://www.opengis.net/gml'}
geod=Geod(ellps='WGS84')
regions={'AD':'Andaman','J':'Java','KM':'Kalimantan','NT':'Nusa Tenggara & surrounding seas','PM':'Papua–Maluku & surrounding seas','SL':'Sulawesi & surrounding seas','SM':'Sumatra'}
types={0:'strike-slip',90:'reverse',-90:'normal'}
def coords(text,dim):
    nums=list(map(float,text.split()))
    assert len(nums)%dim==0
    vals=[nums[i:i+dim] for i in range(0,len(nums),dim)]
    assert len(vals)>=2 and all(math.isfinite(v) for p in vals for v in p) and all(-180<=p[0]<=180 and -90<=p[1]<=90 for p in vals)
    return vals
def feature(id,p,xy):
    f={'type':'Feature','id':id,'properties':p,'geometry':{'type':'LineString','coordinates':xy}}
    g=ogr.CreateGeometryFromJson(json.dumps(f['geometry']))
    assert g and g.IsValid() and g.IsSimple()
    assert len(set(map(tuple,xy)))>=2
    return f
def save_fc(name,features):
    (out/name).write_text(json.dumps({'type':'FeatureCollection','features':features},ensure_ascii=False,separators=(',',':'))+'\n')
crust=[]; sub=[]
for el in ET.parse(src/'Indonesia_Crustal_faults.xml').findall('.//n:simpleFaultSource',ns):
    id=el.attrib['id']; name=el.attrib['name']; code=name.split()[0]; prefix=re.match(r'[A-Z]+',code).group()
    assert prefix in regions
    display=re.sub(r' \(MidDip\) \(0\)$','',name).split(' ',1)[1]
    rake=float(el.findtext('n:rake',namespaces=ns)); dip=float(el.findtext('.//n:dip',namespaces=ns))
    upper=float(el.findtext('.//n:upperSeismoDepth',namespaces=ns)); lower=float(el.findtext('.//n:lowerSeismoDepth',namespaces=ns))
    xy=coords(el.findtext('.//g:posList',namespaces=ns),2)
    assert 0<dip<=90 and 0<=upper<lower and rake in types
    length=geod.line_length(*zip(*xy))
    assert length>0
    crust.append(feature(id,{'source_id':id,'code':code,'name':display,'original_name':name,'model_group':prefix,'group_label':regions[prefix],'mechanism':types[rake],'rake_deg':rake,'dip_deg':dip,'upper_seismogenic_depth_km':upper,'lower_seismogenic_depth_km':lower,'trace_length_km':round(length/1000,2),'version':'v2017.1.0'},xy))
for el in ET.parse(src/'Indonesia_Sub.xml').findall('.//n:complexFaultSource',ns):
    id=el.attrib['id']; name=el.attrib['name']
    top=coords(el.findtext('.//n:faultTopEdge/n:LineString/n:posList',namespaces=ns),3)
    bottom=coords(el.findtext('.//n:faultBottomEdge/n:LineString/n:posList',namespaces=ns),3)
    assert min(p[2] for p in top)>=0 and min(p[2] for p in bottom)>=min(p[2] for p in top)
    sub.append(feature(id,{'source_id':id,'name':name,'mechanism':'subduction-interface','rake_deg':float(el.findtext('n:rake',namespaces=ns)),'top_edge_depth_km_min':min(p[2] for p in top),'top_edge_depth_km_max':max(p[2] for p in top),'bottom_edge_depth_km_min':min(p[2] for p in bottom),'bottom_edge_depth_km_max':max(p[2] for p in bottom),'top_edge_vertex_depths_km':[p[2] for p in top],'version':'v2017.1.0'},[p[:2] for p in top]))
def canon(f):
    points=tuple(map(tuple,f['geometry']['coordinates']))
    return min(points,points[::-1])
all_f=crust+sub
assert len({f['id'] for f in all_f})==len(all_f)
assert len({canon(f) for f in crust})==len(crust)
assert len({canon(f) for f in sub})==len(sub)
assert len(crust)==251 and len(sub)==13
counts=collections.Counter(f['properties']['mechanism'] for f in crust)
assert sum(counts.values())==len(crust)
save_fc('crustal-faults.geojson',crust)
save_fc('subduction-top-edges.geojson',sub)
pts=[p for f in all_f for p in f['geometry']['coordinates']]
summary={'source_version':'v2017.1.0','model_release_copyright_year':2023,'crustal_source_count':len(crust),'subduction_source_count':len(sub),'mechanism_counts':dict(counts),'group_counts':{k:sum(f['properties']['model_group']==k for f in crust) for k in regions},'group_labels':regions,'extent_wgs84':[min(p[0] for p in pts),min(p[1] for p in pts),max(p[0] for p in pts),max(p[1] for p in pts)],'qc':{'archive_crc':'PASS','unique_source_ids':'PASS','exact_duplicate_crustal_traces':0,'exact_duplicate_subduction_top_edges':0,'valid_simple_line_geometry_count':len(all_f),'complete_crustal_rake_dip_depth_records':len(crust),'mechanism_count_reconciliation':'PASS','scope':'Structural checks only; no independent geological validation.'},'source_files':{name:hashlib.sha256((src/name).read_bytes()).hexdigest() for name in files.values()},'source_archive_sha256':hashlib.sha256(args.archive.read_bytes()).hexdigest(),'license':'CC BY-SA 4.0','data_changes':'Extracted model lines and properties, simplified display names by removing code and bracketed model suffix, mapped rake to class, calculated WGS84 geodesic line length, projected subduction upper edge to 2D while retaining depth metadata. No coordinate simplification, no spatial clipping, no deduplication beyond audit.'}
(out/'summary.json').write_text(json.dumps(summary,indent=2,ensure_ascii=False)+'\n')
with (out/'crustal-source-inventory.csv').open('w',newline='',encoding='utf-8') as f:
    writer=csv.DictWriter(f,fieldnames=list(crust[0]['properties']))
    writer.writeheader();writer.writerows(x['properties'] for x in crust)
print(json.dumps(summary,indent=2,ensure_ascii=False))
