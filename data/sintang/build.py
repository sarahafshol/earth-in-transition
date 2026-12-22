#!/usr/bin/env python3
"""Validate GEE exports and make categorical, georeferenced web maps.
Requires GDAL/OGR, numpy, Pillow, matplotlib. Run from any working directory.
"""
from pathlib import Path
import csv,json,hashlib,math
import numpy as np
from osgeo import gdal,ogr
from PIL import Image
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.font_manager import FontProperties
from matplotlib.colors import ListedColormap, BoundaryNorm
gdal.UseExceptions()
data=Path(__file__).resolve().parent; root=data.parents[1]; src=data/'source'; assets=root/'assets/sintang'
assets.mkdir(parents=True,exist_ok=True)
years=list(range(1990,2026)); snapshots=list(range(1990,2026,5))
keys=['undisturbed_km2','degraded_km2','deforested_km2','regrowth_km2','water_km2','other_km2']
names=['Undisturbed forest','Degraded forest','Deforested land','Forest regrowth','Water','Other land cover']
colors=['#174B35','#91A65C','#CD6943','#D1E6A2','#609DB5','#DDD9CB']
tr_names=['Same endpoint class','Undisturbed → degraded','Undisturbed → deforested','Undisturbed → regrowth','Deforested → regrowth','Other changed endpoints']
tr_colors=['#C8CEBD','#B69A47','#B84C31','#599B78','#316F99','#9B8BA4']
def table(name):
 with (src/name).open() as f:return list(csv.DictReader(f))
annual=[]
for row in table('Sintang_TMF_Annual_1990_2025_V1.csv'):
 v={k:float(x) for k,x in row.items()};assert v['year'].is_integer();v['year']=int(v['year']);annual.append(v)
annual.sort(key=lambda x:x['year']);assert [r['year'] for r in annual]==years
common=22415.04994706991
grid=22418.272131359758
polygon=22518.956327475487
assert all(math.isfinite(x) and x>=0 for r in annual for x in r.values())
annual_err=max(abs(sum(r[k] for k in keys)-common) for r in annual)
forest_err=max(abs(sum(r[k] for k in (keys[0],keys[1],keys[3]))-r['mapped_forest_km2']) for r in annual)
share_err=max(abs(100*r['mapped_forest_km2']/r['total_class_area_km2']-r['mapped_forest_share_pct']) for r in annual)
assert annual_err<1e-5 and forest_err<1e-5 and share_err<1e-5
matrix=[]
for r in table('Sintang_TMF_Transition_1990_2025_V1.csv'):
 f,t,c=(int(float(r[k])) for k in ['from_id','to_id','transition_code'])
 assert c==10*f+t and r['from_class']==names[f-1] and r['to_class']==names[t-1]
 a=float(r['area_km2']);assert math.isfinite(a) and a>=0
 matrix.append(dict(from_id=f,to_id=t,transition_code=c,area_km2=a))
assert len(matrix)==36 and {r['transition_code'] for r in matrix}=={i*10+j for i in range(1,7) for j in range(1,7)}
matrix.sort(key=lambda x:x['transition_code'])
matrix_err=abs(sum(r['area_km2'] for r in matrix)-common)
row_err=max(abs(sum(r['area_km2'] for r in matrix if r['from_id']==i)-annual[0][keys[i-1]]) for i in range(1,7))
col_err=max(abs(sum(r['area_km2'] for r in matrix if r['to_id']==i)-annual[-1][keys[i-1]]) for i in range(1,7))
assert max(matrix_err,row_err,col_err)<1e-5
geo=json.load((src/'Sintang_Boundary_V1.geojson').open()); assert len(geo['features'])==1 and geo['features'][0]['properties']['shapeName']=='Sintang'
geom=ogr.CreateGeometryFromJson(json.dumps(geo['features'][0]['geometry']));assert geom.IsValid()
raster=src/'Sintang_TMF_Display_90m_V1.tif'
ds=gdal.Open(str(raster));arr=ds.ReadAsArray();valid=arr[0]!=0
assert ds.RasterCount==9
band_names=[ds.GetRasterBand(i+1).GetDescription() for i in range(9)]
assert band_names==['Dec'+str(y) for y in snapshots]+['transition_code']
assert all(ds.GetRasterBand(i+1).GetNoDataValue()==0 for i in range(9))
assert all(np.array_equal(valid,x!=0) for x in arr)
assert all(set(np.unique(a))<=set(range(7)) for a in arr[:8])
assert np.array_equal(arr[0]*10+arr[7],arr[8])
assert set(np.unique(arr[8]))<={0,*[r['transition_code'] for r in matrix]}
# Confirm display proportions approximate the analytical class shares. Do not calculate study statistics from display.
share_diffs=[]
for y,band in zip(snapshots,arr):
 row=annual[y-1990]
 shares=[np.count_nonzero(band==i)/valid.sum()*100 for i in range(1,7)]
 share_diffs.extend(abs(v-row[k]/common*100) for v,k in zip(shares,keys))
assert max(share_diffs)<0.1
# Web Mercator nearest-neighbour reprojection; no interpolation of class codes.
w=gdal.Warp('',ds,format='MEM',dstSRS='EPSG:3857',resampleAlg='near',srcNodata=0,dstNodata=0)
wa=w.ReadAsArray();gt=w.GetGeoTransform();H,W=wa.shape[1:]
assert np.array_equal(wa[0]*10+wa[7],wa[8])
assert all(np.array_equal(wa[0]!=0,x!=0) for x in wa)
def ll(x,y):
 return [math.degrees(math.atan(math.sinh(y/6378137))),math.degrees(x/6378137)]
west,north=gt[0],gt[3];east=west+W*gt[1];south=north+H*gt[5]
bounds=[ll(west,south),ll(east,north)]
def rgba(a,palette):
 lut=np.zeros((256,4),dtype=np.uint8)
 for i,c in enumerate(palette,1):lut[i]=[int(c[j:j+2],16) for j in (1,3,5)]+[255]
 return Image.fromarray(lut[a],mode='RGBA')
for y,a in zip(snapshots,wa[:8]):rgba(a,colors).save(assets/f'tmf-{y}.webp',lossless=True,method=6)
tr=wa[8];tr_class=np.where(tr>0,6,0).astype('uint8')
tr_class[(tr>0)&(tr//10==tr%10)]=1
for code,c in [(12,2),(13,3),(14,4),(34,5)]:tr_class[tr==code]=c
rgba(tr_class,tr_colors).save(assets/'transitions.webp',lossless=True,method=6)
# Publication cover, plotted from actual categorical raster.
fonts=root/'assets/vendor/fonts'
serif=FontProperties(fname=str(fonts/'playfair-display/PlayfairDisplay_400Regular.ttf'))
mono=FontProperties(fname=str(fonts/'dm-mono/DMMono_400Regular.ttf'))
paper='#f3f1e8';ink='#21382e'; muted='#586b60'
fig=plt.figure(figsize=(12,7),facecolor=paper,dpi=125)
fig.text(.055,.935,'SINTANG  /  WEST KALIMANTAN  /  1990–2025',fontproperties=mono,fontsize=11,color=muted)
fig.text(.055,.825,'The forests we keep.',fontproperties=serif,fontsize=39,color=ink)
for i,y in enumerate([1990,2025]):
 left=.045+i*.49
 fig.text(left+.012,.75,str(y),fontproperties=mono,fontsize=13,color=ink)
 ax=fig.add_axes([left,.225,.455,.49]); ax.imshow(rgba(wa[snapshots.index(y)],colors),interpolation='nearest');ax.set_axis_off()
 row=annual[y-1990]
 fig.text(left+.012,.195,f"{row['undisturbed_km2']/common*100:.1f}% undisturbed forest",fontproperties=serif,fontsize=21,color=ink)
for i,(c,lab) in enumerate(zip(colors,names[:5]+['Other / no data'])):
 x=.055+(i%3)*.32; y=.114-(i//3)*.04
 fig.add_artist(plt.Rectangle((x,y),.016,.020,transform=fig.transFigure,color=c))
 fig.text(x+.022,y+.002,lab,fontproperties=mono,fontsize=9,color=muted)
fig.text(.055,.02,'Source: EC JRC · TMF v2025 · Boundary: geoBoundaries v6 (CC BY 4.0)',fontproperties=mono,fontsize=8,color=muted)
fig.savefig(assets/'cover.webp',format='webp',dpi=125,facecolor=paper,pil_kwargs={'quality':90})
plt.close(fig)
# Store quantitative analysis and reproducibility metadata.
changed=sum(r['area_km2'] for r in matrix if r['from_id']!=r['to_id'])
data_out=dict(annual=annual,matrix=matrix,classes=[dict(id=i+1,name=n,color=c,key=k) for i,(n,c,k) in enumerate(zip(names,colors,keys))],transitionLegend=[dict(name=n,color=c) for n,c in zip(tr_names,tr_colors)],snapshots=snapshots,bounds=bounds,summary=dict(common_area_km2=common,grid_area_km2=grid,polygon_km2=polygon,common_coverage_pct=common/grid*100,changed_km2=changed,changed_pct=changed/common*100,same_km2=common-changed,minimum_forest_year=min(annual,key=lambda r:r['mapped_forest_km2'])['year']))
qc=dict(status='PASS',annual_records=len(annual),transition_records=len(matrix),common_area_km2=common,annual_max_area_error_km2=annual_err,annual_max_forest_error_km2=forest_err,annual_max_share_error_pp=share_err,matrix_area_error_km2=matrix_err,max_row_error_km2=row_err,max_column_error_km2=col_err,valid_boundary=True,raster_width=ds.RasterXSize,raster_height=ds.RasterYSize,raster_bands=band_names,valid_display_pixels=int(valid.sum()),shared_display_mask=True,transition_code_mismatches=0,max_display_class_share_difference_pp=float(max(share_diffs)),display_crs='EPSG:3857',display_bounds=bounds,source_sha256={p.name:hashlib.sha256(p.read_bytes()).hexdigest() for p in sorted(src.iterdir()) if p.is_file()})
(data/'analysis.json').write_text(json.dumps(data_out,ensure_ascii=False,separators=(',',':')))
(data/'qc.json').write_text(json.dumps(qc,indent=2))
print(json.dumps(qc,indent=2))
