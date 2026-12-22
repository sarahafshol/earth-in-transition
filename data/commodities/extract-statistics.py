from pathlib import Path
import fitz, re, csv, json, collections
import argparse
parser=argparse.ArgumentParser()
parser.add_argument('pdf',type=Path)
parser.add_argument('--output',type=Path,default=Path('commodity-extraction'))
args=parser.parse_args()
pdf=args.pdf
d=fitz.open(pdf)
if d.is_encrypted: assert d.authenticate('')
specs=[
('oil_palm','Oil palm','Kelapa sawit',61,'1.7','Crude palm oil (CPO)'),
('coffee','Coffee','Kopi',117,'2.6','Dried coffee beans'),
('cocoa','Cocoa','Kakao',149,'3.6','Dried cocoa beans'),
('rubber','Rubber','Karet',183,'4.6','Dried natural rubber'),
('tea','Tea','Teh',232,'5.6','Dried tea leaves'),
('clove','Clove','Cengkeh',283,'6.6','Dried clove flowers'),
('coconut','Coconut','Kelapa',307,'7.6','Copra'),
('cashew','Cashew','Jambu mete',341,'8.4','Dried cashew nuts'),
('sago','Sago','Sagu',359,'9.4','Dried sago'),
('nutmeg','Nutmeg','Pala',375,'10.4','Dried nutmeg'),
('pepper','Pepper','Lada',393,'11.4','Dried pepper beans'),
('kemiri_sunan','Kemiri sunan','Kemiri sunan',411,'12.4','Dried kemiri sunan beans')]
provs=['Aceh','Sumatera Utara','Sumatera Barat','Riau','Jambi','Sumatera Selatan','Bengkulu','Lampung','Bangka Belitung','Kepulauan Riau','DKI Jakarta','Jawa Barat','Jawa Tengah','D.I. Yogyakarta','Jawa Timur','Banten','Bali','Nusa Tenggara Barat','Nusa Tenggara Timur','Kalimantan Barat','Kalimantan Tengah','Kalimantan Selatan','Kalimantan Timur','Kalimantan Utara','Sulawesi Utara','Sulawesi Tengah','Sulawesi Selatan','Sulawesi Tenggara','Gorontalo','Sulawesi Barat','Maluku','Maluku Utara','Papua Barat','Papua Barat Daya','Papua','Papua Selatan','Papua Tengah','Papua Pegunungan']
fields=['immature_ha','mature_ha','damaged_ha','area_ha','production_t','productivity_kg_ha']
def rows(page):
 spans=[]
 for b in page.get_text('dict')['blocks']:
  for l in b.get('lines',[]):
   if abs(l['dir'][1])>0.001:continue
   for s in l['spans']:
    x,y=s['origin']; t=s['text'].strip()
    if t:spans.append((y,x,t))
 out=[]
 for y,x,t in sorted(spans):
  if not out or abs(y-out[-1][0])>0.6:out.append((y,[]))
  out[-1][1].append((x,t))
 return [(y,[t for x,t in sorted(r)]) for y,r in out]
def val(x):
 if x in ('–','-','NA','N/A','~0'):return None
 assert re.fullmatch(r'\d+(?:\.\d{3})*',x),x
 return int(x.replace('.',''))
def norm(x):return re.sub(r'[^a-z]','',x.lower())
records=[];qc=[];meta={}
for key,en,id,pn,table,form in specs:
 p=d[pn-1]; table_rows={}; national=None
 for y,parts in rows(p):
  if len(parts)>=8 and parts[0].isdigit() and 1<=int(parts[0])<=38:
   ix=int(parts[0]); name=' '.join(parts[1:-6]); vals=parts[-6:]
   assert norm(name)==norm(provs[ix-1]),(pn,ix,name,parts)
   assert ix not in table_rows
   table_rows[ix]=dict(zip(fields,vals))
  elif parts[0]=='INDONESIA':
   national=dict(zip(fields,parts[1:]))
 assert len(table_rows)==38,(pn,len(table_rows))
 assert national and len(national)==6,(pn,national)
 nat={f:val(x) for f,x in national.items()}
 for i,raw in table_rows.items():
  rec={'commodity':key,'province':provs[i-1],'province_order':i,'year':2025,'source_table':table,'source_pdf_page':pn,'source_printed_page':pn-50}
  for f,x in raw.items():
   rec[f]=val(x);rec[f+'_raw']=x
  records.append(rec)
 sums={f:sum(val(r[f]) or 0 for r in table_rows.values()) for f in fields[:-1]}
 dif={f:sums[f]-nat[f] for f in sums}
 assert max(abs(v) for v in dif.values())<=38, (key,dif)
 qc.append({'commodity':key,'province_rows':len(table_rows),'area_published_ha':nat['area_ha'],'area_province_sum_ha':sums['area_ha'],'area_difference_ha':dif['area_ha'],'production_published_t':nat['production_t'],'production_province_sum_t':sums['production_t'],'production_difference_t':dif['production_t'],'source_table':table,'source_page':pn-50,'status':'PASS_ROUNDING'})
 notes=[l for l in p.get_text().splitlines() if 'Bentuk Produksi' in l]
 print(key, 'national',nat['area_ha'],nat['production_t'],'diff',dif,'notes:',notes)
 meta[key]={'name':en,'name_id':id,'production_form':form,'table':table,'printed_page':pn-50,'national':nat}
out=args.output
out.mkdir(parents=True,exist_ok=True)
with (out/'commodity-2025.csv').open('w') as f:
 w=csv.DictWriter(f,fieldnames=list(records[0]));w.writeheader();w.writerows(records)
with (out/'quality-control.csv').open('w') as f:
 w=csv.DictWriter(f,fieldnames=list(qc[0]));w.writeheader();w.writerows(qc)
(out/'commodity-2025.json').write_text(json.dumps({'metadata':meta,'records':records,'qc':qc},ensure_ascii=False,indent=2))
