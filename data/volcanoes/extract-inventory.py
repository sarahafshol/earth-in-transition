#!/usr/bin/env python3
"""Rebuild the Indonesia GVP inventory from the original SpreadsheetML exports.
The source spreadsheets contain unescaped less-than characters within Data values.
Escape only these characters in memory, leaving the source files untouched.
"""
import argparse, csv, hashlib, json, math, re, xml.etree.ElementTree as ET
from pathlib import Path
from collections import Counter
NS={'s':'urn:schemas-microsoft-com:office:spreadsheet'}
PREFIX='{'+NS['s']+'}'
def read_sheet(p,period):
    text=p.read_text(encoding='utf-8')
    repair_count=0
    def repair(m):
        nonlocal repair_count
        repair_count+=m[2].count('<')
        return m[1]+m[2].replace('<','&lt;')+m[3]
    fixed=re.sub(r'(<Data\b[^>]*>)(.*?)(</Data>)',repair,text,flags=re.S)
    root=ET.fromstring(fixed)
    table=root.find('.//s:Table',NS)
    rows=table.findall('s:Row',NS)
    assert int(table.get(PREFIX+'ExpandedRowCount'))==len(rows)
    def row(r):
        parts=[]
        for cell in r.findall('s:Cell',NS):
            index=cell.get(PREFIX+'Index')
            if index:parts+=['']*(int(index)-1-len(parts))
            value=cell.find('s:Data',NS)
            parts.append((value.text or '') if value is not None else '')
        return parts
    title=row(rows[0]);headers=row(rows[1])
    assert len(headers)==14 and len(set(headers))==14
    values=[row(r) for r in rows[2:]]
    assert all(len(r)==14 for r in values), 'Unexpected cell count'
    raw=[dict(zip(headers,r)) for r in values]
    subset=[r for r in raw if r['Country']=='Indonesia']
    out=[]
    for r in subset:
        lat=float(r['Latitude']);lon=float(r['Longitude'])
        assert math.isfinite(lat) and math.isfinite(lon) and -15<=lat<=10 and 90<=lon<=145
        num=r['Volcano Number'];assert re.fullmatch(r'\d{6}',num)
        elev=int(r['Elevation (m)']) if r['Elevation (m)'] else None
        rec={'id':'GVP-'+num,'number':num,'name':r['Volcano Name'],'period':period,'country':r['Country'],'region_group':r['Volcanic Region Group'],'region':r['Volcanic Region'],'landform':r['Volcano Landform'],'volcano_type':r['Primary Volcano Type'],'evidence':r['Activity Evidence'] or None,'last_eruption':r['Last Known Eruption'] or None,'lat':lat,'lon':lon,'elevation_m':elev,'tectonic_setting':r['Tectonic Setting'] or None,'rock_type':r['Dominant Rock Type'] or None,'source_url':'https://volcano.si.edu/volcano.cfm?vn='+num}
        out.append(rec)
    return out,{'period':period,'filename':p.name,'source_title':title,'sha256':hashlib.sha256(p.read_bytes()).hexdigest(),'global_rows':len(raw),'indonesia_rows':len(out),'xml_less_than_escapes':repair_count,'missing_elevation':sum(x['elevation_m'] is None for x in out),'missing_last_eruption':sum(x['last_eruption'] is None for x in out),'missing_rock_type':sum(x['rock_type'] is None for x in out)}
def main():
    a=argparse.ArgumentParser();a.add_argument('holocene',type=Path);a.add_argument('pleistocene',type=Path);a.add_argument('--geoheritage',type=Path,default=Path(__file__).with_name('geoheritage.csv'));a.add_argument('--output',type=Path,default=Path(__file__).parent);args=a.parse_args()
    args.output.mkdir(parents=True,exist_ok=True)
    h,qh=read_sheet(args.holocene,'Holocene');p,qp=read_sheet(args.pleistocene,'Pleistocene')
    all_records=h+p
    assert len({x['id'] for x in all_records})==len(all_records)
    assert len({(x['lat'],x['lon']) for x in all_records})==len(all_records)
    heritage=[]
    for r in csv.DictReader(args.geoheritage.open(encoding='utf-8')):
        r['lat']=float(r['lat']);r['lon']=float(r['lon']);r['id']=r.pop('site_id');r['period']='Geoheritage'
        assert -15<=r['lat']<=10 and 90<=r['lon']<=145
        heritage.append(r)
    assert len(set(x['id'] for x in all_records+heritage))==len(all_records+heritage)
    qc={'gvp_version':'5.4.1','gvp_release':'2026-11-15','sources':[qh,qp],'counts':{'Holocene':len(h),'Pleistocene':len(p),'Geoheritage':len(heritage)},'unique_gvp_ids':len(all_records),'coordinates_present':len(all_records)+len(heritage),'duplicate_gvp_coordinates':0,'gvp_region_counts':dict(Counter(x['region'] for x in all_records)),'landform_counts':dict(Counter(x['landform'] for x in all_records)),'holocene_evidence_counts':dict(Counter(x['evidence'] for x in h)),'excluded_geoheritage':[{'name':'Endapan Gunungapi Danau Talang','reason':'Published source coordinate says north latitude although locality Solok is south of the equator; excluded pending coordinate verification.','source_url':'https://geologi.esdm.go.id/geoheritage/pages/site/endapan-gunungapi-danau-talang'}]}
    (args.output/'inventory.json').write_text(json.dumps({'records':all_records+heritage,'qc':qc},ensure_ascii=False,separators=(',',':')),encoding='utf-8')
    (args.output/'qc.json').write_text(json.dumps(qc,ensure_ascii=False,indent=2),encoding='utf-8')
    with (args.output/'gvp-indonesia.csv').open('w',encoding='utf-8',newline='') as f:
        w=csv.DictWriter(f,fieldnames=list(all_records[0]));w.writeheader();w.writerows(all_records)
    features=[{'type':'Feature','id':r['id'],'properties':{k:v for k,v in r.items() if k not in ('lat','lon')},'geometry':{'type':'Point','coordinates':[r['lon'],r['lat']]}} for r in all_records+heritage]
    (args.output/'volcanic-points.geojson').write_text(json.dumps({'type':'FeatureCollection','features':features},ensure_ascii=False,separators=(',',':')),encoding='utf-8')
    print(json.dumps(qc,indent=2,ensure_ascii=False))
if __name__=='__main__':main()
