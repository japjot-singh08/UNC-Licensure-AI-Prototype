"""Synthetic import validation fixtures only. Never modifies the official workbook/database."""
from pathlib import Path
import tempfile,sqlite3,json,hashlib,shutil,contextlib,io,copy
import openpyxl
from openpyxl.utils import get_column_letter
from import_workbook import run
OUT=Path('reports/overnight/import-edgecases.json');OUT.parent.mkdir(parents=True,exist_ok=True)
pid='SYN-TEST--M-'
official={'Inactive Indicator':False,'Program Unique ID':pid,'College':'Synthetic','Program':'Synthetic validation fixture','Program Code':'SYN-TEST','Level Code':'GR','Degree Code':'MA','Major Code':'SYN','Concentration Code':None,'Campus Code':'M','Minor Code':None,'California':'Unable to determine'}
enroll={'PROGRAM_STATE_UID':pid+'-CA','INACTIVE_IND':False,'PROGRAM_CODE':'SYN-TEST','LEVEL_CODE':'GR','DEGREE_CODE':'MA','MAJOR_CODE':'SYN','CONCENTRATION_CODE':None,'CAMPUS_CODE':'M','STATE_FULL_NAME':'California','ELIGIBLE_TO_ENROLL_IND':'No'}
disclosure={'PROGRAM_NAME':'Synthetic validation fixture','PROGRAM_CODE':'SYN-TEST','LEVEL_CODE':'GR','DEGREE_CODE':'MA','MAJOR_CODE':'SYN','CONCENTRATION_CODE':None,'CAMPUS_CODE':'M','MINOR_CODE':None,'DISCLOSURE_CATEGORY':'Does Not Meet','DISCLOSURE_STATE':'California'}
def fixture(path,reversed_headers=False,mutate=None):
 w=openpyxl.Workbook();w.remove(w.active)
 for name,data in [('OFFICIAL_DATASTORE',official),('ENROLLMENT_ELIGIBILITY_VIEW_UNP',enroll),('DISCLOSURE_TEXT_VIEW_UNPIVOTED',disclosure),('STATES',{'STATE':'CA','STATE_DESC':'California'})]:
  s=w.create_sheet(name);headers=list(data)
  if reversed_headers:headers.reverse()
  s.append(headers);s.append([data[h] for h in headers])
 if mutate:mutate(w)
 w.save(path)
def execute(source,target):
 with contextlib.redirect_stdout(io.StringIO()):return run(source,target)
def cell(s,header,row=2):
 for c in s[1]:
  if c.value==header:return s.cell(row,c.column)
 raise AssertionError(header)
results=[]
with tempfile.TemporaryDirectory(prefix='unc-import-edge-') as td:
 td=Path(td);source=td/'synthetic.xlsx';target=td/'test.sqlite';backup=td/'baseline.sqlite';fixture(source);execute(source,target);shutil.copy2(target,backup)
 def record(name,fn):
  shutil.copy2(backup,target)
  try:fn();results.append({'name':name,'passed':True})
  except Exception as e:results.append({'name':name,'passed':False,'error':str(e)})
 def valid():
  execute(source,target);c=sqlite3.connect(target);assert c.execute('select raw from enrollment').fetchone()[0]=='No';assert c.execute('select raw from determinations').fetchone()[0]=='Unable to determine';c.close()
 record('valid synthetic joins and independent official fields',valid)
 def repeat():
  execute(source,target);execute(source,target);c=sqlite3.connect(target);assert c.execute('select count(*) from programs').fetchone()[0]==1;assert c.execute('select count(*) from determinations').fetchone()[0]==1;c.close()
 record('repeat imports do not duplicate records',repeat)
 def reordered():
  p=td/'reordered.xlsx';fixture(p,True);execute(p,target);w=openpyxl.load_workbook(p,data_only=True);c=sqlite3.connect(target)
  for table,sheet,header in [('programs','OFFICIAL_DATASTORE','Program'),('enrollment','ENROLLMENT_ELIGIBILITY_VIEW_UNP','ELIGIBLE_TO_ENROLL_IND'),('disclosures','DISCLOSURE_TEXT_VIEW_UNPIVOTED','DISCLOSURE_CATEGORY')]:
   expected=f'{sheet}!{cell(w[sheet],header).coordinate}';actual=c.execute(f'select source from {table}').fetchone()[0];assert actual==expected,f'{table} coordinate {actual} != {expected}'
  c.close()
 record('reordered headers retain exact physical program and view cells',reordered)
 def invalid(name,mutate):
  p=td/(name+'.xlsx');fixture(p,mutate=mutate);before=hashlib.sha256(target.read_bytes()).hexdigest()
  try:execute(p,target)
  except Exception:pass
  else:raise AssertionError('Invalid workbook was accepted')
  assert hashlib.sha256(target.read_bytes()).hexdigest()==before,'Previously valid database was replaced'
  assert json.loads((td/'import-history.jsonl').read_text().splitlines()[-1])['status']=='failed'
 def append_row(w,sheet):
  s=w[sheet];s.append([c.value for c in s[2]])
 for name,mutate in [
  ('duplicate program identity',lambda w:append_row(w,'OFFICIAL_DATASTORE')),
  ('duplicate enrollment record',lambda w:append_row(w,'ENROLLMENT_ELIGIBILITY_VIEW_UNP')),
  ('unmatched jurisdiction',lambda w:setattr(cell(w['ENROLLMENT_ELIGIBILITY_VIEW_UNP'],'STATE_FULL_NAME'),'value','Atlantis')),
  ('UID mismatch',lambda w:setattr(cell(w['ENROLLMENT_ELIGIBILITY_VIEW_UNP'],'PROGRAM_STATE_UID'),'value','wrong')),
  ('disclosure name mismatch',lambda w:setattr(cell(w['DISCLOSURE_TEXT_VIEW_UNPIVOTED'],'PROGRAM_NAME'),'value','not the same program')),
  ('missing formula cache',lambda w:setattr(cell(w['ENROLLMENT_ELIGIBILITY_VIEW_UNP'],'ELIGIBLE_TO_ENROLL_IND'),'value','=IF(TRUE,"Yes","No")')),
  ('Excel formula error',lambda w:setattr(cell(w['ENROLLMENT_ELIGIBILITY_VIEW_UNP'],'ELIGIBLE_TO_ENROLL_IND'),'value','#REF!')),
  ('duplicate header',lambda w:setattr(w['OFFICIAL_DATASTORE'].cell(1,2),'value','Inactive Indicator')),
 ]:
  record(name,lambda name=name,mutate=mutate:invalid(name,mutate))
 def empty_authority(w):
  for name in ['OFFICIAL_DATASTORE','ENROLLMENT_ELIGIBILITY_VIEW_UNP','DISCLOSURE_TEXT_VIEW_UNPIVOTED']:
   w[name].delete_rows(2,w[name].max_row)
 def duplicate_description(w):
  append_row(w,'STATES')
 def duplicate_abbreviation(w):
  append_row(w,'STATES');cell(w['STATES'],'STATE_DESC',3).value='Nevada'
 def blank_state_code(w):
  cell(w['STATES'],'STATE').value=None
  for name in ['ENROLLMENT_ELIGIBILITY_VIEW_UNP','DISCLOSURE_TEXT_VIEW_UNPIVOTED']:w[name].delete_rows(2,w[name].max_row)
 for name,mutate in [('empty authoritative dataset',empty_authority),('duplicate crosswalk description',duplicate_description),('duplicate crosswalk abbreviation',duplicate_abbreviation),('missing crosswalk abbreviation',blank_state_code)]:
  record(name,lambda name=name,mutate=mutate:invalid(name,mutate))
 def late_failure():
  for p in td.glob('import-*.sqlite'):p.unlink()
  invalid('missing program name',lambda w:setattr(cell(w['OFFICIAL_DATASTORE'],'Program'),'value',None))
  assert not list(td.glob('import-*.sqlite')),'Temporary failed database left behind'
 record('failed import cleans temporary database files',late_failure)
 def integrity_failure():
  import import_workbook as importer
  real=importer.sqlite3.connect
  class CorruptResult:
   def fetchone(self): return ('simulated integrity failure',)
  class Connection:
   def __init__(self,path):self.connection=real(path)
   def execute(self,query,*args):
    if query=='PRAGMA integrity_check':return CorruptResult()
    return self.connection.execute(query,*args)
   def executescript(self,*args):return self.connection.executescript(*args)
   def commit(self):return self.connection.commit()
   def close(self):return self.connection.close()
  before=hashlib.sha256(target.read_bytes()).hexdigest()
  importer.sqlite3.connect=Connection
  try:
   try:execute(source,target)
   except ValueError:pass
   else:raise AssertionError('Simulated corrupt database published')
  finally:importer.sqlite3.connect=real
  assert hashlib.sha256(target.read_bytes()).hexdigest()==before
  assert not list(td.glob('import-*.sqlite')),'Failed temporary database not cleaned'
 record('integrity failure preserves the valid database and removes temporary files',integrity_failure)
 def inactive():
  p=td/'inactive.xlsx'
  def change(w):
   cell(w['OFFICIAL_DATASTORE'],'Inactive Indicator').value=True;cell(w['ENROLLMENT_ELIGIBILITY_VIEW_UNP'],'ELIGIBLE_TO_ENROLL_IND').value=None;w['DISCLOSURE_TEXT_VIEW_UNPIVOTED'].delete_rows(2)
  fixture(p,mutate=change);execute(p,target);c=sqlite3.connect(target);assert c.execute('select raw from enrollment').fetchone()[0] is None;assert c.execute('select count(*) from disclosures').fetchone()[0]==0;c.close()
 record('legitimate missing inactive fields remain missing',inactive)
 def unknown():
  p=td/'unknown.xlsx';fixture(p,mutate=lambda w:setattr(cell(w['OFFICIAL_DATASTORE'],'California'),'value','Unrecognized synthetic value'));execute(p,target);c=sqlite3.connect(target);assert c.execute('select raw,category from determinations').fetchone()==('Unrecognized synthetic value','unknown');c.close()
 record('unrecognized raw determination remains unknown',unknown)
OUT.write_text(json.dumps({'syntheticValidationFixturesOnly':True,'attempts':len(results),'passed':sum(x['passed'] for x in results),'results':results},indent=2))
print(OUT.read_text())
if any(not x['passed'] for x in results):raise SystemExit(1)
