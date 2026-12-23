#!/usr/bin/env python3
"""Validate original GEE exports and build nearest-neighbour cartographic displays.
Requires Python 3, GDAL, numpy, pyproj and Pillow.
Run: /usr/bin/python3 data/gajahmungkur/build.py
"""
from pathlib import Path
import csv,json,hashlib,math
from osgeo import gdal,ogr
import numpy as np
from pyproj import Transformer,Proj
from PIL import Image,ImageDraw,ImageFont,ImageColor
gdal.UseExceptions()
data=Path(__file__).resolve().parent
root=data.parents[1];src=data/'source';assets=root/'assets/gajahmungkur'
assets.mkdir(exist_ok=True,parents=True)
def rows(fname,strings=()):
    with (src/fname).open() as f:return [{k:(v if k in strings else float(v)) for k,v in r.items()} for r in csv.DictReader(f)]
annual=sorted(rows('GajahMungkur_Annual_2000_2024.csv'),key=lambda r:r['year'])
monthly=sorted(rows('GajahMungkur_Monthly_2022_2024.csv',('month_id','status')),key=lambda r:r['month_id'])
for r in annual:r['year']=int(r['year'])
for r in monthly:r['year']=int(r['year']);r['month']=int(r['month'])
assert [r['year'] for r in annual]==list(range(2000,2025))
assert [r['month_id'] for r in monthly]==[f'{y}-{m:02d}' for y in range(2022,2025) for m in range(1,13)]
common=annual[0]['common_domain_km2'];potential=monthly[0]['domain_km2']
assert all(math.isfinite(v) for r in annual+monthly for v in r.values() if not isinstance(v,str))
ae=max(max(abs(r['common_domain_km2']-common),abs(r['water_km2']+r['nonwater_km2']-common),abs(r['water_km2']-r['seasonal_km2']-r['permanent_km2']),abs(r['water_share_pct']-100*r['water_km2']/common)) for r in annual)
me=max(max(abs(r['domain_km2']-potential),abs(r['observed_km2']+r['unknown_km2']-potential),abs(r['lower_water_bound_km2']-r['observed_water_km2']),abs(r['upper_water_bound_km2']-min(potential,r['observed_water_km2']+r['unknown_km2'])),abs(r['coverage_pct']-100*r['observed_km2']/potential)) for r in monthly)
assert max(ae,me)<1e-5
assert all(0<=r['observed_water_km2']<=r['observed_km2']+1e-7 and r['status']==('PASS' if r['coverage_pct']>=90 else 'REVIEW') for r in monthly)
adequate=[r for r in monthly if r['status']=='PASS'];assert len(adequate)==29
geo=json.load((src/'GajahMungkur_Reference_Boundary.geojson').open())
assert len(geo['features'])==1 and geo['features'][0]['properties']['Hylak_id']==16090
geom=ogr.CreateGeometryFromJson(json.dumps(geo['features'][0]['geometry']));assert geom.IsValid()
ds=gdal.Open(str(src/'GajahMungkur_Water_Dynamics_30m.tif'));a=ds.ReadAsArray();gt=ds.GetGeoTransform()
bands=[ds.GetRasterBand(i+1).GetDescription() for i in range(ds.RasterCount)]
assert bands==['potential_domain','common_domain','valid_years','water_class_2000','water_class_2024','transition','annual_water_presence_pct']
assert all(ds.GetRasterBand(i+1).GetNoDataValue()==-9999 for i in range(ds.RasterCount))
assert gt[1]==30 and gt[5]==-30 and '32749' in ds.GetProjection()
p=a[0]==1;c=a[1]==1
# Export contains both zero and -9999 outside domain. Use explicit flags,
# never infer validity from transition code 0.
assert np.all(~c|p);assert np.array_equal(c,p&(a[2]==25))
assert set(np.unique(a[3,c]))<= {1,2,3} and set(np.unique(a[4,c]))<={1,2,3}
assert np.array_equal((a[3,c]>=2)*2+(a[4,c]>=2),a[5,c])
assert set(np.unique(a[6,c]))<=set(range(0,101,4))
assert np.all(a[5,c][a[6,c]==100]==3) and np.all(a[5,c][a[6,c]==0]==0)
# Approximate geodesic area at cell centres from UTM areal scale factors.
rr,cc=np.indices(p.shape);x=gt[0]+(cc[p]+.5)*gt[1];y=gt[3]+(rr[p]+.5)*gt[5]
to_ll=Transformer.from_crs(32749,4326,always_xy=True)
lon,lat=to_ll.transform(x,y);f=Proj('EPSG:32749').get_factors(lon,lat)
weights=np.zeros(p.shape);weights[p]=900/np.asarray(f.areal_scale)/1e6
raster_p=float(weights[p].sum());raster_c=float(weights[c].sum())
assert abs(raster_p-potential)<.02 and abs(raster_c-common)<.02
class_diffs=[]
for band,row in [(3,annual[0]),(4,annual[-1])]:
 for k,key in [(1,'nonwater_km2'),(2,'seasonal_km2'),(3,'permanent_km2')]:
  class_diffs.append(abs(float(weights[c&(a[band]==k)].sum())-row[key]))
assert max(class_diffs)<.02
crit=['Non-water at both endpoints','Mapped water gain','Mapped water loss','Water at both endpoints']
tr=[]
for code,name in enumerate(crit):
 mask=c&(a[5]==code)
 tr.append(dict(code=code,name=name,pixels=int(mask.sum()),area_km2=float(weights[mask].sum())))
assert abs(tr[1]['area_km2']-tr[2]['area_km2']-(annual[-1]['water_km2']-annual[0]['water_km2']))<.02
# Display codes: 0 transparent; 1..N thematic values; final code gray excluded.
class_colors=['#DBD9CC','#78B9B8','#164B72','#B6B9B8']
trans_colors=['#EAE5D8','#4FB6A5','#D68B54','#164B72','#B6B9B8']
freq_colors=['#EAE5D8','#B7DCD5','#83BDB7','#459C9A','#164B72','#B6B9B8']
valid_colors=['#D6B799','#D5C19B','#A4C8C1','#164B72']
def themed(band,kind):
 out=np.zeros(p.shape,np.uint8)
 if kind=='class':out[c]=a[band,c];out[p&~c]=4
 if kind=='transition':out[c]=a[band,c]+1;out[p&~c]=5
 if kind=='frequency':out[c]=np.digitize(a[band,c],[28,52,80,100])+1;out[p&~c]=6
 if kind=='valid':out[p]=np.digitize(a[band,p],[16,21,25])+1
 return out
layers=[
 ('water-2000','Water regime · 2000',themed(3,'class'),class_colors,['Non-water','Seasonal water','Permanent water','Excluded from annual domain']),
 ('water-2024','Water regime · 2024',themed(4,'class'),class_colors,['Non-water','Seasonal water','Permanent water','Excluded from annual domain']),
 ('transitions','Endpoint transitions',themed(5,'transition'),trans_colors,crit+['Excluded from annual domain']),
 ('frequency','Annual presence frequency',themed(6,'frequency'),freq_colors,['0–6 of 25 years','7–12 of 25 years','13–19 of 25 years','20–24 of 25 years','25 of 25 years','Excluded from annual domain']),
 ('observations','Valid annual classifications',themed(2,'valid'),valid_colors,['0–15 years','16–20 years','21–24 years','25 years'])
]
def rgba(arr,colors):
 lut=np.zeros((len(colors)+1,4),np.uint8)
 for i,col in enumerate(colors,1):lut[i]=(*ImageColor.getrgb(col),255)
 return Image.fromarray(lut[arr],'RGBA')
manifest=[]
for key,title,values,palette,labels in layers:
 mem=gdal.GetDriverByName('MEM').Create('',ds.RasterXSize,ds.RasterYSize,1,gdal.GDT_Byte)
 mem.SetGeoTransform(gt);mem.SetProjection(ds.GetProjection());mem.GetRasterBand(1).WriteArray(values);mem.GetRasterBand(1).SetNoDataValue(0)
 w=gdal.Warp('',mem,format='MEM',dstSRS='EPSG:3857',resampleAlg='near',srcNodata=0,dstNodata=0)
 wa=w.ReadAsArray();rgba(wa,palette).save(assets/(key+'.webp'),lossless=True)
 g=w.GetGeoTransform();west,north=g[0],g[3];east=west+g[1]*w.RasterXSize;south=north+g[5]*w.RasterYSize
 t=Transformer.from_crs(3857,4326,always_xy=True);westlon,southlat=t.transform(west,south);eastlon,northlat=t.transform(east,north)
 manifest.append(dict(id=key,title=title,image=f'assets/gajahmungkur/{key}.webp',bounds=[[southlat,westlon],[northlat,eastlon]],legend=[dict(label=l,color=v) for l,v in zip(labels,palette)]))
# Designed two-panel cover from source raster, UTM grid. No invented imagery.
W,H=1200,850
im=Image.new('RGB',(W,H),'#F5F2E9');dr=ImageDraw.Draw(im)
fonts=root/'assets/vendor/fonts'
def font(name,size):
 return ImageFont.truetype(str(fonts/name),size)
mono=lambda s:font('dm-mono/DMMono_400Regular.ttf',s)
serif=lambda s:font('playfair-display/PlayfairDisplay_400Regular.ttf',s)
sans=lambda s:font('manrope/Manrope_400Regular.ttf',s)
ink='#21382E';mut='#536862'
dr.text((44,29),'WONOGIRI  /  CENTRAL JAVA, INDONESIA',font=mono(19),fill=mut)
dr.text((43,59),'The Changing Waters',font=serif(56),fill=ink)
dr.text((46,132),'Surface water regime  •  common annual domain',font=sans(21),fill=mut)
dr.line((44,172,1156,172),fill='#9AA99E',width=2)
# Fit 2 matched maps, with north arrow and map scales from 30m analytical grid.
panel=(530,510);fit=min(panel[0]/p.shape[1],panel[1]/p.shape[0]);sz=(round(p.shape[1]*fit),round(p.shape[0]*fit))
for i,year in enumerate([2000,2024]):
 x0=44+i*563;y0=205
 dr.rectangle((x0,y0,x0+549,y0+518),fill='#E9ECE3')
 dr.text((x0+18,y0+12),str(year),font=mono(23),fill=ink)
 pic=rgba(layers[i][2],class_colors).resize(sz,Image.Resampling.NEAREST)
 x=x0+(549-sz[0])//2+16;y=y0+4
 im.paste(pic,(x,y),pic)
 # Scale for 2 km (nominal UTM grid distance).
 length=round(2000/30*fit);sx=x0+20;sy=y0+482
 dr.text((sx,sy-27),'2 km',font=mono(13),fill=ink)
 dr.line((sx,sy,sx+length,sy),fill=ink,width=3)
 dr.line((sx,sy-4,sx,sy+4),fill=ink,width=2);dr.line((sx+length,sy-4,sx+length,sy+4),fill=ink,width=2)
 dr.text((x0+513,y0+8),'N',font=mono(15),fill=ink)
 dr.line((x0+521,y0+28,x0+521,y0+49),fill=ink,width=2);dr.polygon([(x0+521,y0+25),(x0+516,y0+35),(x0+526,y0+35)],fill=ink)
 text=f"{annual[0 if i==0 else -1]['water_km2']:.2f} km² mapped water"
 dr.text((x0+1,739),text,font=sans(23),fill=ink)
for x,col,label in [(44,class_colors[2],'Permanent'),(260,class_colors[1],'Seasonal'),(476,class_colors[0],'Non-water'),(690,class_colors[3],'Excluded')]:
 dr.rectangle((x,781,x+20,800),fill=col,outline='#859086');dr.text((x+30,777),label,font=sans(17),fill=ink)
dr.text((44,818),'Source: EC JRC/Google · HydroLAKES reference · Sarah Afsholnissa',font=mono(13),fill=mut)
im.save(assets/'cover.webp',quality=90,method=6)
qc=dict(status='PASS',annual_records=len(annual),monthly_records=len(monthly),adequate_months=len(adequate),
 common_km2=common,potential_km2=potential,common_coverage_pct=100*common/potential,
 annual_max_reconciliation_error=ae,monthly_max_reconciliation_error=me,
 raster_potential_pixels=int(p.sum()),raster_common_pixels=int(c.sum()),raster_estimated_potential_km2=raster_p,raster_estimated_common_km2=raster_c,
 max_raster_csv_class_difference_km2=max(class_diffs),raster_dimensions=[ds.RasterXSize,ds.RasterYSize],
 raster_bands=bands,source_crs='EPSG:32749',source_geotransform=list(gt),display_crs='EPSG:3857',
 source_sha256={f.name:hashlib.sha256(f.read_bytes()).hexdigest() for f in sorted(src.iterdir()) if f.is_file()},
 note='CSV analytical areas are authoritative. Raster cross-check areas estimated from UTM cell-centre areal scale. Explicit domain flags exclude zeros outside the domain; no claim of independent classification accuracy.')
analysis=dict(annual=annual,monthly=monthly,transitions=tr,transition_note='Approximate area from 30 m source raster, adjusted using UTM cell-centre areal scale. Annual CSV values are authoritative.',layers=manifest,qc=qc)
(data/'analysis.json').write_text(json.dumps(analysis,indent=2),encoding='utf-8')
(data/'qc.json').write_text(json.dumps(qc,indent=2),encoding='utf-8')
print(json.dumps(qc,indent=2)); print('transition approximate areas',tr)
