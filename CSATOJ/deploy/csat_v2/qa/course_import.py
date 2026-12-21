"""Read only the curriculum + linked public workbooks. Keep exports and tests in .local."""
from pathlib import Path
import collections, concurrent.futures, csv, hashlib, io, json, re, sys, tarfile, zipfile
import requests, openpyxl

root=Path('.local/lesson-sheets')
root.mkdir(parents=True,exist_ok=True)
import os
source=os.environ['CSAT_COURSE_SHEET_ID']
bank=Path(os.environ.get('CSAT_COURSE_BANK','.local/course-bank'))
audit=Path(os.environ.get('CSAT_COURSE_AUDIT','.local/course-audit'))

def book(key):
    assert re.fullmatch('[A-Za-z0-9_-]+',key)
    f=root/(key+'.xlsx')
    if not f.exists() or '--refresh' in sys.argv:
        r=requests.get('https://docs.google.com/spreadsheets/d/'+key+'/export?format=xlsx',timeout=50)
        r.raise_for_status()
        openpyxl.load_workbook(io.BytesIO(r.content),read_only=True).close()
        f.write_bytes(r.content)
    return openpyxl.load_workbook(f,data_only=True)

def templates():
    index=book(source)['03 Chương trình lớp']
    out={}
    for r in index.iter_rows(min_row=9):
        if not r[7].hyperlink:
            continue
        course=r[3].value
        key=r[7].hyperlink.target.split('/d/')[1].split('/')[0]
        w=book(key)
        rows=list(w['Bài tập'].values)[5:]
        groups=collections.defaultdict(list)
        for lesson,kind,code,pos,pid,name,required,role,minutes,topic,style,url in rows:
            if not code:continue
            assert required in ('Bắt buộc','Tự chọn') and pos==len(groups[code])+1
            assert re.fullmatch('[a-zA-Z0-9_]+',pid)
            groups[code].append(dict(code=pid,name=name,required=required,role=role,minutes=minutes,
                topic=topic,style=style,url=url,position=pos,lesson=lesson,kind=kind))
        pairs=set()
        for row in list(w['Tra cứu contest'].values)[5:]:
            lesson,kind,method,title,code,n,required,minutes,state,ordered,url=row[:11]
            if not code:continue
            assert code not in out and (lesson,kind) not in pairs
            items=groups.pop(code)
            assert [p['code'] for p in items]==ordered.splitlines() and len(set(ordered.splitlines()))==n==len(items)
            assert all((p['lesson'],p['kind'])==(lesson,kind) for p in items)
            must=[p for p in items if p['required']=='Bắt buộc']
            assert len(must)==required and sum(p['minutes'] for p in must)==minutes
            pairs.add((lesson,kind))
            out[code]=dict(course=course,lesson=int(lesson),category={'Trên lớp':'classwork','BTVN':'homework'}[kind],
                kind=kind,code=code,title=title,method=method,required=required,minutes=minutes,source=key,
                status=state,url=url,problems=items)
        assert not groups and pairs=={(i,k) for i in range(1,int(r[6].value)+1) for k in ('Trên lớp','BTVN')}
    return out

def dump(data):
    return json.dumps(data,ensure_ascii=False,allow_nan=False,separators=(',',':')).encode()

def package(code):
    f=audit/'after'/(code+'.json')
    if not f.exists():f=audit/'forms'/(code+'.json')
    form=json.loads(f.read_bytes())
    archive=(audit/'zip'/(code+'.zip')).read_bytes()
    if hashlib.sha256(archive).hexdigest()!=form['sha']:
        archive=(audit/'plan'/(code+'.zip')).read_bytes()
    assert form['code']==code and hashlib.sha256(archive).hexdigest()==form['sha'],code
    settings={k.removeprefix('problem-data-'):v for k,v in form['settings'].items()}
    checker=settings['checker']
    args=json.loads(settings['checker_args'] or '{}')
    cfg=dict(archive='tests.zip',checker=dict(name=checker,args=args) if args else checker,test_cases=[])
    if settings['output_limit']:cfg['output_limit']=int(settings['output_limit'])
    assert settings['grader']==settings['io_method']=='standard'
    with zipfile.ZipFile(io.BytesIO(archive)) as z:
        assert not z.testzip()
        names=set(z.namelist())
        batch=None
        for x in form['rows']:
            if x['type']=='S':
                batch=[]
                cfg['test_cases'].append(dict(batched=batch,points=int(x['points'])))
            elif x['type']=='E':
                assert batch
                batch=None
            else:
                inp,ans=x['input_file'],x['output_file']
                assert inp in names and ans in names,(code,inp,ans)
                case={'in':inp,'out':ans}
                if batch is None:
                    case['points']=int(x['points'])
                    cfg['test_cases'].append(case)
                else:batch.append(case)
        assert batch is None and cfg['test_cases']
        if checker=='bridged':
            assert args['files']=='checker.cpp'
            f=audit/'checker/live'/(code+'.cpp')
            if not f.exists():f=audit/'checker'/(code+'.cpp')
            content=f.read_bytes() if f.exists() else z.read('checker.cpp')
            assert b'#include' in content,code
            # The local worker exposes CPP17. Bundle the local testlib include.
            content=re.sub(rb'#include\s*[<"]testlib.h[>"]',lambda _: (audit/'checker/testlib.h').read_bytes(),content)
            args['lang']='CPP17'
            return code,archive,dump(cfg),str(cfg['checker']),content
    return code,archive,dump(cfg),str(cfg['checker']),None

def pack(items):
    needed={p['code'] for t in items.values() for p in t['problems']}
    problems={p['code']:p for f in bank.glob('problems-*.json') for p in json.loads(f.read_bytes())['problems'] if p['code'] in needed}
    assert set(problems)==needed
    assert all(p['statement'] and p['visibility']['is_public'] and not p['visibility']['is_organization_private'] for p in problems.values())
    checks=collections.Counter()
    mismatches=[(t['code'],p['code'],p['name'],problems[p['code']]['name']) for t in items.values() for p in t['problems'] if p['name']!=problems[p['code']]['name']]
    (root/'aliases.json').write_bytes(dump(mismatches))
    with tarfile.open(root/'lessons.tar','w') as tar:
        def add(name,content):
            info=tarfile.TarInfo(name)
            info.size=len(content)
            tar.addfile(info,io.BytesIO(content))
        add('curriculum.json',dump(items))
        add('bank.json',dump(list(problems.values())))
        with concurrent.futures.ThreadPoolExecutor(12) as pool:
            for code,archive,config,checker,custom in pool.map(package,sorted(needed)):
                add('problems/'+code+'/tests.zip',archive)
                add('problems/'+code+'/init.yml',config)
                if custom:add('problems/'+code+'/checker.cpp',custom)
                checks[checker]+=1
    print(len(needed),len(mismatches),checks)

if __name__=='__main__':
    data=templates()
    print(collections.Counter(t['course'] for t in data.values()),sum(len(t['problems']) for t in data.values()),flush=True)
    (root/'curriculum.json').write_bytes(dump(data))
    if '--pack' in sys.argv:pack(data)
