"""Validate exported demo CSV against a read-only authoritative local database."""
import argparse,csv,hashlib,json,sqlite3
from pathlib import Path
p=argparse.ArgumentParser();p.add_argument('catalog');p.add_argument('--db',default='data/licensure.sqlite');a=p.parse_args()
source=Path(a.catalog);target=Path(a.db).resolve()
conn=sqlite3.connect(target.as_uri()+'?mode=ro',uri=True);conn.row_factory=sqlite3.Row
programs={r['id']:dict(r) for r in conn.execute('select id,name from programs')}
jurisdictions={r['id']:r['name'] for r in conn.execute('select id,name from jurisdictions')}
determinations={(r['program_id'],r['jurisdiction_id']):dict(r) for r in conn.execute('select * from determinations')}
enroll={(r['program_id'],r['jurisdiction_id']):r['raw'] for r in conn.execute('select program_id,jurisdiction_id,raw from enrollment')}
disclose={(r['program_id'],r['jurisdiction_id']):r['raw'] for r in conn.execute('select program_id,jurisdiction_id,raw from disclosures')}
expected={}
for key,d in determinations.items():
 pid,jid=key;state=jurisdictions[jid]
 expected[(pid,state)]={'Prompt':f'{pid} in {state}','Program ID':pid,'Program name':programs[pid]['name'],'Jurisdiction':state,'Raw determination':d['raw'] or '', 'Category':d['category'],'Enrollment':enroll.get(key) or 'Not recorded','Disclosure':disclose.get(key) or 'Not recorded','Source cell':d['source']}
with source.open(newline='',encoding='utf-8') as handle:
 reader=csv.DictReader(handle);headers=reader.fieldnames;rows=list(reader)
assert headers==list(next(iter(expected.values()))),'Unexpected catalog columns'
seen=set();failures=[];matched=0
for n,row in enumerate(rows,2):
 key=(row['Program ID'],row['Jurisdiction']);answer=expected.get(key)
 if key in seen:failures.append({'row':n,'error':'Duplicate program/jurisdiction'})
 seen.add(key)
 if answer is None:failures.append({'row':n,'error':'Unknown program/jurisdiction'});continue
 for col,value in answer.items():
  if row.get(col)==value:matched+=1
  else:failures.append({'row':n,'column':col,'error':'Value differs from validated database'})
 if None in row:failures.append({'row':n,'error':'Extra unquoted CSV columns'})
if seen!=set(expected):failures.append({'error':'Catalog does not cover the exact determination key set'})
newline_ids={r['Program ID'] for r in rows if '\n' in r['Program ID']}
fixtures=[r for r in rows if r['Jurisdiction']=='California' and ('\n' in r['Program ID'] or r['Program ID']=='---FLED')]
result={'rows':len(rows),'expectedRows':len(expected),'columns':len(headers),'matchedValues':matched,'expectedValues':len(expected)*len(headers),'embeddedNewlineIdentifiers':len(newline_ids),'runtimeFixtures':len(fixtures),'failures':failures,'csvSha256':hashlib.sha256(source.read_bytes()).hexdigest(),'readOnlyDatabase':True}
out=Path('reports/overnight');out.mkdir(parents=True,exist_ok=True);(out/'catalog-audit.json').write_text(json.dumps(result,indent=2));(out/'catalog-roundtrip-fixtures.json').write_text(json.dumps(fixtures,indent=2))
print(json.dumps(result));conn.close()
if failures:raise SystemExit(1)
