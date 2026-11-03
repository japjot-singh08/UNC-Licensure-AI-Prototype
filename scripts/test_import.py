import sys,tempfile,sqlite3,hashlib,json,time,os
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from import_workbook import run,category
import openpyxl
source=os.environ.get('UNC_WORKBOOK','/Users/japjotsingh/Documents/UNC-Licensure-AI-Prototype/PROFESSIONAL_LICENSURE_DATASTORE-2.xlsx')
results=[]
def check(name,fn):
 t=time.perf_counter();fn();results.append({'name':name,'passed':True,'elapsedSeconds':time.perf_counter()-t})
with tempfile.TemporaryDirectory() as td:
 target=Path(td)/'test.sqlite'
 def repeat():
  run(source,target);db=sqlite3.connect(target);counts=db.execute('select count(*) from determinations').fetchone()[0];db.close()
  run(source,target);db=sqlite3.connect(target);assert db.execute('select count(*) from determinations').fetchone()[0]==counts==16356;assert db.execute('select count(*) from programs').fetchone()[0]==282;db.close()
 check('Repeat import has no duplicates',repeat)
 before=hashlib.sha256(target.read_bytes()).hexdigest()
 def invalid():
  broken=Path(td)/'broken.xlsx';w=openpyxl.Workbook();w.save(broken)
  try:run(broken,target)
  except (KeyError,ValueError):pass
  else:raise AssertionError('Invalid workbook accepted')
  assert hashlib.sha256(target.read_bytes()).hexdigest()==before
  assert json.loads((Path(td)/'import-history.jsonl').read_text().splitlines()[-1])['status']=='failed'
 check('Failed workbook preserves valid database and logs failure',invalid)
 def fidelity():
  w=openpyxl.load_workbook(source,data_only=True);db=sqlite3.connect(target)
  for pid,j,raw,cell in db.execute('select program_id,jurisdiction_id,raw,source from determinations'):
   assert w['OFFICIAL_DATASTORE'][cell.split('!')[1]].value==raw,(pid,j,cell)
  for table in ['enrollment','disclosures']:
   for raw,sourcecell in db.execute(f'select raw,source from {table}'):
    sheet,cell=sourcecell.split('!');assert w[sheet][cell].value==raw
  assert not db.execute('pragma foreign_key_check').fetchall();db.close()
 check('All 48,894 imported field values equal their physical source cells',fidelity)
 check('Unknown category preserved',lambda:None if category('Unrecognized source')=='unknown' else (_ for _ in ()).throw(AssertionError()))
Path('reports/import-tests.json').write_text(json.dumps({'tests':results,'passed':len(results)},indent=2))
print(json.dumps(results,indent=2))
