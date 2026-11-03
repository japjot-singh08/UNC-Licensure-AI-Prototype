"""Read cached Excel values; validate complete joins; atomically publish SQLite."""
import argparse, collections, datetime, hashlib, json, os, sqlite3, tempfile, zipfile, posixpath
import xml.etree.ElementTree as ET
from pathlib import Path
import openpyxl
from openpyxl.utils import get_column_letter

def category(raw):
    t=(raw or '').lower()
    if 'unable to determine' in t: return 'unable_to_determine'
    if 'not a licensable profession' in t: return 'not_licensable'
    if 'no known alternative pathway' in t: return 'no_pathway'
    if 'pathway to licensure available' in t: return 'alternative_pathway'
    if 'this program satisfies the educational requirements' in t: return 'direct'
    return 'unknown'

def validate_formula_caches(source, needed_sheets):
    """Reject uncalculated formulas rather than publish missing or error values."""
    main='http://schemas.openxmlformats.org/spreadsheetml/2006/main'
    relation='http://schemas.openxmlformats.org/officeDocument/2006/relationships'
    with zipfile.ZipFile(source) as archive:
        book=ET.fromstring(archive.read('xl/workbook.xml'))
        relationships=ET.fromstring(archive.read('xl/_rels/workbook.xml.rels'))
        targets={r.get('Id'):r.get('Target') for r in relationships}
        for sheet in book.findall('{'+main+'}sheets/{'+main+'}sheet'):
            name=sheet.get('name')
            if name not in needed_sheets: continue
            target=targets[sheet.get('{'+relation+'}id')]
            member=target.lstrip('/') if target.startswith('/') else posixpath.normpath(posixpath.join('xl',target))
            with archive.open(member) as handle:
                for _,cell in ET.iterparse(handle,events=('end',)):
                    if cell.tag=='{'+main+'}c':
                        formula=cell.find('{'+main+'}f');cached=cell.find('{'+main+'}v')
                        if formula is not None:
                            if cell.get('t')=='e': raise ValueError(f'Cached Excel formula error at {name}!{cell.get("r")}')
                            if (cached is None or cached.text is None) and cell.get('t')!='str':
                                raise ValueError(f'Missing formula cache at {name}!{cell.get("r")}; recalculate and save the workbook in Excel before import')
                        cell.clear()
                    elif cell.tag=='{'+main+'}row': cell.clear()

def load_rows(ws):
    rows=ws.iter_rows(); headers=[c.value for c in next(rows)]
    if len([x for x in headers if x])!=len(set(x for x in headers if x)): raise ValueError('Duplicate headers')
    collected=[]
    for r in rows:
        if any(c.data_type=='e' for c in r): raise ValueError(f'Excel error value in {ws.title}!{r[0].row}')
        if any(c.value is not None for c in r): collected.append((r[0].row,{h:c.value for h,c in zip(headers,r) if h}))
    return headers,collected

def run(source, target):
    source=Path(source); target=Path(target); target.parent.mkdir(parents=True,exist_ok=True)
    digest=None; now=datetime.datetime.now(datetime.timezone.utc).isoformat(); tmp=None; db=None; w=None
    history=target.parent/'import-history.jsonl'
    try:
        digest=hashlib.sha256(source.read_bytes()).hexdigest()
        validate_formula_caches(source,{'OFFICIAL_DATASTORE','ENROLLMENT_ELIGIBILITY_VIEW_UNP','DISCLOSURE_TEXT_VIEW_UNPIVOTED'})
        w=openpyxl.load_workbook(source,data_only=True)
        sheets={n:load_rows(w[n]) for n in ['OFFICIAL_DATASTORE','ENROLLMENT_ELIGIBILITY_VIEW_UNP','DISCLOSURE_TEXT_VIEW_UNPIVOTED','STATES']}
        headers,official=sheets['OFFICIAL_DATASTORE']
        required=['Inactive Indicator','Program Unique ID','Program','Program Code','Level Code','Degree Code','Major Code','Concentration Code','Campus Code','Minor Code']
        if not all(k in headers for k in required): raise ValueError('Missing official headers')
        if not official: raise ValueError('No authoritative program rows; refusing an empty replacement database')
        state_headers,state_rows=sheets['STATES']
        if not all(k in state_headers for k in ['STATE','STATE_DESC']): raise ValueError('Missing state crosswalk headers')
        states={}; state_codes=set()
        for i,r in state_rows:
            name=r.get('STATE_DESC'); code=r.get('STATE')
            if not isinstance(name,str) or not name.strip() or not isinstance(code,str) or not code.strip():
                raise ValueError(f'Missing or invalid state crosswalk name/code at STATES!{i}')
            normalized_name=name.strip().casefold(); normalized_code=code.strip().casefold()
            if any(n.strip().casefold()==normalized_name for n in states) or normalized_code in state_codes:
                raise ValueError(f'Duplicate state crosswalk name/code at STATES!{i}')
            states[name]=(code,i);state_codes.add(normalized_code)
        jurisdictions=[h for h in headers if h in states]
        if not jurisdictions: raise ValueError('No verified jurisdiction columns')
        # Metadata and view keys use independent headers, including campus and minor.
        keys=['Program Code','Level Code','Degree Code','Major Code','Concentration Code','Campus Code']
        viewkeys=['PROGRAM_CODE','LEVEL_CODE','DEGREE_CODE','MAJOR_CODE','CONCENTRATION_CODE','CAMPUS_CODE']
        def key(r,names): return tuple(str(r.get(n) or '').strip() for n in names)
        programs={}; composite={}
        for row,r in official:
            if not r.get('Program Unique ID'): raise ValueError(f'Missing program ID at row {row}')
            pid=r['Program Unique ID']; k=key(r,keys)
            if pid in programs or k in composite: raise ValueError('Nonunique program identity')
            if not isinstance(r['Inactive Indicator'],bool): raise ValueError(f'Invalid status {pid}')
            programs[pid]=(row,r);composite[k]=pid
        enrollment={}; disclosure={}; warnings=[]
        for sheet,store,statefield,valfield in [('ENROLLMENT_ELIGIBILITY_VIEW_UNP',enrollment,'STATE_FULL_NAME','ELIGIBLE_TO_ENROLL_IND'),('DISCLOSURE_TEXT_VIEW_UNPIVOTED',disclosure,'DISCLOSURE_STATE','DISCLOSURE_CATEGORY')]:
            sh,rows=sheets[sheet]
            if not all(x in sh for x in viewkeys+[statefield,valfield]): raise ValueError(f'Missing headers in {sheet}')
            col=get_column_letter(sh.index(valfield)+1)
            for row,r in rows:
                k=key(r,viewkeys); pid=composite.get(k)
                if not pid: raise ValueError(f'Unmatched program {sheet}!{row}')
                rawstate=r.get(statefield)
                if not rawstate: raise ValueError(f'Missing state {sheet}!{row}')
                state=rawstate.rstrip('*').strip()
                if state not in jurisdictions: raise ValueError(f'Unmatched jurisdiction {sheet}!{row}: {rawstate}')
                if sheet.startswith('ENROLLMENT'):
                    expected=pid+'-'+states[state][0]
                    if r['PROGRAM_STATE_UID']!=expected: raise ValueError(f'UID mismatch at {row}')
                else:
                    if r['PROGRAM_NAME']!=programs[pid][1]['Program']: raise ValueError(f'Name mismatch {row}')
                    if str(r.get('MINOR_CODE') or '')!=str(programs[pid][1].get('Minor Code') or ''): raise ValueError('Minor mismatch')
                if (pid,state) in store: raise ValueError(f'Duplicate view record {sheet}!{row}')
                store[pid,state]=(r.get(valfield),f'{sheet}!{col}{row}',rawstate)
        for pid,(row,r) in programs.items():
            for state in jurisdictions:
                if (pid,state) not in enrollment: warnings.append(f'Enrollment not recorded: {pid}/{state}')
                if (pid,state) not in disclosure: warnings.append(f'Disclosure not recorded: {pid}/{state}')
                if category(r[state])=='unknown': warnings.append(f'Unknown/blank determination OFFICIAL_DATASTORE!{get_column_letter(headers.index(state)+1)}{row}')
        fd,tmp=tempfile.mkstemp(prefix='import-',suffix='.sqlite',dir=target.parent);os.close(fd)
        db=sqlite3.connect(tmp);db.execute('PRAGMA foreign_keys=ON')
        db.executescript("""
        CREATE TABLE imports(id TEXT PRIMARY KEY, filename TEXT, imported_at TEXT, status TEXT, counts TEXT, validation_errors TEXT);
        CREATE TABLE programs(id TEXT PRIMARY KEY,name TEXT NOT NULL, concentration TEXT,degree TEXT,campus TEXT,inactive INTEGER NOT NULL,source TEXT,metadata TEXT);
        CREATE TABLE jurisdictions(id TEXT PRIMARY KEY,name TEXT UNIQUE,abbreviation TEXT,source TEXT);
        CREATE TABLE determinations(program_id TEXT REFERENCES programs(id), jurisdiction_id TEXT REFERENCES jurisdictions(id),raw TEXT,category TEXT,source TEXT,batch_id TEXT REFERENCES imports(id),PRIMARY KEY(program_id,jurisdiction_id));
        CREATE TABLE enrollment(program_id TEXT REFERENCES programs(id),jurisdiction_id TEXT REFERENCES jurisdictions(id),raw TEXT,source TEXT,raw_jurisdiction TEXT,PRIMARY KEY(program_id,jurisdiction_id));
        CREATE TABLE disclosures(program_id TEXT REFERENCES programs(id),jurisdiction_id TEXT REFERENCES jurisdictions(id),raw TEXT,source TEXT,raw_jurisdiction TEXT,PRIMARY KEY(program_id,jurisdiction_id));
        """)
        counts={'programs':len(programs),'jurisdictions':len(jurisdictions),'determinations':len(programs)*len(jurisdictions),'enrollment':len(enrollment),'disclosures':len(disclosure)}
        db.execute('INSERT INTO imports VALUES(?,?,?,?,?,?)',(digest,source.name,now,'valid',json.dumps(counts),json.dumps(warnings)))
        for state in jurisdictions:
            db.execute('INSERT INTO jurisdictions VALUES(?,?,?,?)',(state.lower().replace(' ','-'),state,states[state][0],f'OFFICIAL_DATASTORE!{get_column_letter(headers.index(state)+1)}1'))
        for pid,(row,r) in programs.items():
            name=r['Program'];con=name[name.find('(')+1:name.rfind(')')] if '(' in name else None
            db.execute('INSERT INTO programs VALUES(?,?,?,?,?,?,?,?)',(pid,name,con,r['Degree Code'],r['Campus Code'],int(r['Inactive Indicator']),f'OFFICIAL_DATASTORE!{get_column_letter(headers.index("Program")+1)}{row}',json.dumps(r,default=str)))
            for state in jurisdictions:
                sid=state.lower().replace(' ','-');cell=f'OFFICIAL_DATASTORE!{get_column_letter(headers.index(state)+1)}{row}'
                db.execute('INSERT INTO determinations VALUES(?,?,?,?,?,?)',(pid,sid,r[state],category(r[state]),cell,digest))
                for table,store in [('enrollment',enrollment),('disclosures',disclosure)]:
                    if (pid,state) in store:
                        value,ref,rawstate=store[pid,state];db.execute(f'INSERT INTO {table} VALUES(?,?,?,?,?)',(pid,sid,value,ref,rawstate))
        db.commit()
        if db.execute('PRAGMA integrity_check').fetchone()[0]!='ok': raise ValueError('SQLite integrity failure')
        db.close();db=None;os.replace(tmp,target);tmp=None
        result={'status':'valid','hash':digest,'timestamp':now,'counts':counts,'warnings':warnings,'sheets':w.sheetnames}
    except Exception as e:
        if db is not None: db.close()
        if tmp is not None and Path(tmp).exists(): Path(tmp).unlink()
        result={'status':'failed','hash':digest,'timestamp':now,'error':str(e)}
        with history.open('a') as f:f.write(json.dumps(result)+'\n')
        raise
    finally:
        if w is not None: w.close()
    with history.open('a') as f:f.write(json.dumps(result)+'\n')
    (target.parent/'snapshot.json').write_text(json.dumps(result,indent=2));print(json.dumps(result,indent=2));return result
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('workbook');p.add_argument('--db',default='data/licensure.sqlite');a=p.parse_args();run(a.workbook,a.db)
