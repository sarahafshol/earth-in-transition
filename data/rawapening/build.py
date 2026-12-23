#!/usr/bin/env python3
"""Validate GEE exports, generate web maps and a publication cover.
Run with Python 3, GDAL, numpy, pyproj, Pillow.
"""
from pathlib import Path
import csv, json, hashlib, math
from osgeo import gdal, ogr, osr
import numpy as np
from pyproj import Transformer, Proj
from PIL import Image, ImageDraw, ImageFont, ImageColor
gdal.UseExceptions()
data=Path(__file__).resolve().parent
root=data.parents[1]; src=data/'source'; assets=root/'assets/rawapening'
assets.mkdir(parents=True,exist_ok=True)
def readcsv(name,strings=()):
    with (src/name).open() as f:
        return [{k:(v if k in strings else float(v)) for k,v in r.items() if k not in ('system:index','.geo')} for r in csv.DictReader(f)]
scenarios=readcsv('RawaPening_Surface_Statistics.csv',('scenario',))
trans=readcsv('RawaPening_Transition_Matrix.csv',('from_class','to_class'))
annual=readcsv('RawaPening_Annual_Coverage.csv'); main=scenarios[0]
for r in trans:r['code']=int(r['code'])
for r in annual:r['year']=int(r['year'])
assert [r['year'] for r in annual]==[2019,2020,2021,2024,2025,2026]
assert [r['code'] for r in trans]==[11,12,13,21,22,23,31,32,33]
assert len(scenarios)==4 and all(r['water_change_km2']>0 and r['vegetation_change_km2']<0 for r in scenarios)
assert all(math.isfinite(v) for r in scenarios+trans+annual for v in r.values() if not isinstance(v,str))
keys=['water','vegetation','mixed']
errors=[abs(sum(r['area_km2'] for r in trans)-main['common_km2'])]
for i,k in enumerate(keys,1):
 errors += [abs(sum(r['area_km2'] for r in trans if r['code']//10==i)-main[k+'_early_km2']),abs(sum(r['area_km2'] for r in trans if r['code']%10==i)-main[k+'_recent_km2'])]
for r in scenarios:
 errors += [abs(sum(r[k+'_early_km2'] for k in keys)-r['common_km2']),abs(sum(r[k+'_recent_km2'] for k in keys)-r['common_km2']),abs(r['changed_km2']+r['stable_km2']-r['common_km2'])]
assert max(errors)<1e-7
geo=json.loads((src/'RawaPening_Reference_Boundary.geojson').read_text())
assert len(geo['features'])==1 and geo['features'][0]['properties']['Hylak_id']==16073
ds=gdal.Open(str(src/'RawaPening_Analysis_20m.tif')); a=ds.ReadAsArray(); gt=ds.GetGeoTransform()
bands=[ds.GetRasterBand(i+1).GetDescription() for i in range(ds.RasterCount)]
assert bands==['class_early','class_recent','transition','ndvi_early','mndwi_early','red_early','green_early','blue_early','ndvi_recent','mndwi_recent','red_recent','green_recent','blue_recent','delta_ndvi','delta_mndwi','early_valid_years','recent_valid_years','common_3','common_5','strict_transition']
assert gt[1]==20 and gt[5]==-20 and '32749' in ds.GetProjection()
assert all(ds.GetRasterBand(i+1).GetNoDataValue()==-9999 for i in range(ds.RasterCount))
p=a[17]==1
assert np.array_equal(p,a[18]==1)
assert np.all(np.isfinite(a[:,p])) and np.all(a[:,p]!=-9999)
assert set(np.unique(a[0,p]))=={1,2,3} and set(np.unique(a[1,p]))=={1,2,3}
assert np.array_equal(a[0,p]*10+a[1,p],a[2,p])
assert np.all(a[15:17,p]==3)
assert np.max(np.abs((a[8,p]-a[3,p])-a[13,p]))<2e-7
assert np.max(np.abs((a[9,p]-a[4,p])-a[14,p]))<2e-7
def classify(ndvi,mndwi,strict=False):
 return np.where((mndwi>(.05 if strict else 0))&(ndvi<(.15 if strict else .20)),1,np.where((ndvi>=(.45 if strict else .40))&(mndwi<=(-.05 if strict else 0)),2,3))
# Floating precision near exact thresholds can differ by one cell; count any.
base_recheck=classify(a[3,p],a[4,p])*10+classify(a[8,p],a[9,p])
strict_recheck=classify(a[3,p],a[4,p],True)*10+classify(a[8,p],a[9,p],True)
threshold_recheck=int(np.count_nonzero(base_recheck!=a[2,p])+np.count_nonzero(strict_recheck!=a[19,p]))
assert threshold_recheck<=10
# GEE uses fractional boundary pixels in its weighted area reducers.
# Approximate boundary fractions with 32x supersampling, then apply geodesic
# cell-centre areal scale to reconcile independently with the source CSV.
s=osr.SpatialReference();s.ImportFromEPSG(32749);s.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER)
source=ogr.Open(str(src/'RawaPening_Reference_Boundary.geojson')); feature=source.GetLayer().GetNextFeature()
geom=feature.GetGeometryRef().Clone(); assert geom.IsValid();geom.TransformTo(s)
memgeo=ogr.GetDriverByName('Memory').CreateDataSource('');ly=memgeo.CreateLayer('lake',s,ogr.wkbUnknown)
f=ogr.Feature(ly.GetLayerDefn());f.SetGeometry(geom);ly.CreateFeature(f)
ny,nx=p.shape;n=32
m=gdal.GetDriverByName('MEM').Create('',nx*n,ny*n,1,gdal.GDT_Byte)
m.SetGeoTransform((gt[0],20/n,0,gt[3],0,-20/n));m.SetProjection(ds.GetProjection())
gdal.RasterizeLayer(m,[1],ly,burn_values=[1]); frac=m.ReadAsArray().reshape(ny,n,nx,n).mean((1,3))
rr,cc=np.indices(p.shape);lon,lat=Transformer.from_crs(32749,4326,always_xy=True).transform(gt[0]+(cc+.5)*20,gt[3]-(rr+.5)*20)
weights=frac*400/Proj('EPSG:32749').get_factors(lon,lat).areal_scale/1e6
raster_area=float(weights[p].sum());dif=[abs(raster_area-main['common_km2'])]
for i,k in enumerate(keys,1):
 for b,period in [(0,'early'),(1,'recent')]:
  dif.append(abs(float(weights[p&(a[b]==i)].sum())-main[k+'_'+period+'_km2']))
for r in trans:dif.append(abs(float(weights[p&(a[2]==r['code'])].sum())-r['area_km2']))
for i,k in enumerate(keys,1):
 for period,b in [('early',np.floor(a[19]/10)),('recent',a[19]%10)]:
  dif.append(abs(float(weights[p&(b==i)].sum())-scenarios[3][k+'_'+period+'_km2']))
assert max(dif)<.005
# Map displays use explicitly flagged, finite cells only; NaNs and nodata
# outside the common domain are transparent. Categorical display is nearest.
class_colors=['#276C95','#588044','#C5AE87']
class_labels=['Open water','Vegetation-like cover','Mixed / uncertain']
def categorical(v):
 out=np.zeros(p.shape,np.uint8);out[p]=v[p].astype(np.uint8);return out
early=categorical(a[0]);recent=categorical(a[1])
water=np.zeros(p.shape,np.uint8);water[p]=5
for code,val in [(11,1),(21,2),(31,3),(12,4),(13,4)]:water[p&(a[2]==code)]=val
water_colors=['#276C95','#087F77','#75B5C7','#BF733C','#D9D8CC']
water_labels=['Open water at both periods','Vegetation-like → open water','Mixed / uncertain → open water','Open water → other surface','Neither period open water']
delta=np.zeros(p.shape,np.uint8);delta[p]=np.digitize(a[13,p],[-.15,-.05,.05,.15])+1
delta_colors=['#A74E41','#D18F68','#E7E3D4','#A2C39A','#376E50']
delta_labels=['ΔNDVI < −0.15','−0.15 to < −0.05','−0.05 to < 0.05','0.05 to < 0.15','≥ 0.15']
layers=[
 ('early','Surface classes · 2019–2021',early,class_colors,class_labels),
 ('recent','Surface classes · 2024–2026',recent,class_colors,class_labels),
 ('water-change','Open-water transitions',water,water_colors,water_labels),
 ('ndvi-change','NDVI difference',delta,delta_colors,delta_labels)]
def rgba(values,colors):
 lut=np.zeros((len(colors)+1,4),np.uint8)
 for i,c in enumerate(colors,1):lut[i]=(*ImageColor.getrgb(c),255)
 return Image.fromarray(lut[values],'RGBA')
def warp(arr):
 srcmem=gdal.GetDriverByName('MEM').Create('',nx,ny,1,gdal.GDT_Byte)
 srcmem.SetGeoTransform(gt);srcmem.SetProjection(ds.GetProjection());srcmem.GetRasterBand(1).WriteArray(arr)
 w=gdal.Warp('',srcmem,format='MEM',dstSRS='EPSG:3857',resampleAlg='near',dstNodata=0)
 g=w.GetGeoTransform();t=Transformer.from_crs(3857,4326,always_xy=True)
 west,south=t.transform(g[0],g[3]+g[5]*w.RasterYSize);east,north=t.transform(g[0]+g[1]*w.RasterXSize,g[3])
 return w.ReadAsArray(),[[south,west],[north,east]]
manifest=[]
for key,title,values,palette,labels in layers:
 values_w,bounds=warp(values);rgba(values_w,palette).save(assets/(key+'.webp'),lossless=True)
 manifest.append(dict(id=key,title=title,image=f'assets/rawapening/{key}.webp',bounds=bounds,legend=[dict(label=l,color=c) for l,c in zip(labels,palette)]))
# RGB displays use the same reflectance stretch for both periods.
alpha,bounds=warp(p.astype(np.uint8)*255)
for key,title,b in [('rgb-early','Sentinel-2 RGB · 2019–2021',5),('rgb-recent','Sentinel-2 RGB · 2024–2026',10)]:
 channels=[]
 for k in range(3):
  ch=np.zeros(p.shape,np.uint8);ch[p]=np.round(np.clip((a[b+k,p]-.015)/.235,0,1)**.70*255).astype(np.uint8)
  channels.append(warp(ch)[0])
 Image.fromarray(np.stack(channels+[alpha],axis=2),'RGBA').save(assets/(key+'.webp'),lossless=True)
 manifest.append(dict(id=key,title=title,image=f'assets/rawapening/{key}.webp',bounds=bounds,legend=[]))
# Cover: matched north-up maps, common domain; use native raster for scale.
W,H=1200,850; im=Image.new('RGB',(W,H),'#F5F2E9');dr=ImageDraw.Draw(im)
fonts=root/'assets/vendor/fonts'
def font(name,size):return ImageFont.truetype(str(fonts/name),size)
mono=lambda s:font('dm-mono/DMMono_400Regular.ttf',s)
serif=lambda s:font('playfair-display/PlayfairDisplay_400Regular.ttf',s)
sans=lambda s:font('manrope/Manrope_400Regular.ttf',s)
ink='#21382E';mut='#536862'
dr.text((42,26),'RAWA PENING  /  CENTRAL JAVA, INDONESIA',font=mono(18),fill=mut)
dr.text((41,56),'A Lake in Transition',font=serif(54),fill=ink)
dr.text((44,128),'Mapped surface classes · June–September seasonal composites',font=sans(21),fill=mut)
dr.line((43,166,1158,166),fill='#93A398',width=2)
fit=min(485/nx,454/ny);sz=(round(nx*fit),round(ny*fit))
for i,(label,values) in enumerate([('2019–2021',early),('2024–2026',recent)]):
 x=43+i*563;y=187
 dr.rectangle((x,y,x+550,y+518),fill='#E9ECE3')
 dr.text((x+16,y+12),label,font=mono(22),fill=ink)
 pic=rgba(values,class_colors).resize(sz,Image.Resampling.NEAREST)
 im.paste(pic,(x+(550-sz[0])//2,y+42),pic)
 sx=x+17;sy=y+486;length=round(1000/20*fit)
 dr.text((sx,sy-24),'1 km',font=mono(13),fill=ink);dr.line((sx,sy,sx+length,sy),fill=ink,width=3)
 dr.line((sx,sy-4,sx,sy+4),fill=ink,width=2);dr.line((sx+length,sy-4,sx+length,sy+4),fill=ink,width=2)
 dr.text((x+512,y+10),'N',font=mono(15),fill=ink);dr.line((x+521,y+30,x+521,y+52),fill=ink,width=2);dr.polygon([(x+521,y+26),(x+516,y+37),(x+526,y+37)],fill=ink)
 v=main['water_'+('early' if i==0 else 'recent')+'_km2']
 dr.text((x+2,717),f'{v:.2f} km² mapped open water',font=sans(24),fill=ink)
for x,c,label in zip([44,303,701],class_colors,class_labels):
 dr.rectangle((x,768,x+20,788),fill=c,outline='#859086');dr.text((x+30,764),label,font=sans(18),fill=ink)
dr.text((44,815),'Sentinel-2 / Cloud Score+ · HydroLAKES reference · Sarah Afsholnissa',font=mono(13),fill=mut)
im.save(assets/'cover.webp',quality=91,method=6)
qc=dict(status='PASS',lake_id=16073,common_km2=main['common_km2'],common_coverage_pct=main['common_coverage_pct'],
 raster_dims=[nx,ny],crs='EPSG:32749',geotransform=list(gt),raster_bands=bands,transition_records=len(trans),annual_records=len(annual),
 valid_common_pixels=int(p.sum()),nan_cells_outside_common=int(np.isnan(a[0]).sum()),raster_approx_area_km2=raster_area,
 max_raster_csv_area_difference_km2=max(dif),max_csv_closure_error_km2=max(errors),threshold_recheck_disagreements=threshold_recheck,
 fractional_area_method='32x subpixel rasterization of HydroLAKES boundary with geodesic cell-centre area correction; CSV areas authoritative.',
 source_sha256={f.name:hashlib.sha256(f.read_bytes()).hexdigest() for f in sorted(src.iterdir()) if f.is_file()},
 note='QC is coverage and internal reconciliation, not independent classification accuracy. Both nodata and NaN outside common domain are excluded.')
(data/'qc.json').write_text(json.dumps(qc,indent=2))
(data/'analysis.json').write_text(json.dumps(dict(scenarios=scenarios,transitions=trans,annual=annual,layers=manifest,qc=qc),indent=2))
print(json.dumps(qc,indent=2))
