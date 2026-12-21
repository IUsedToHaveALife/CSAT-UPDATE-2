"""Validate the paired offline run and build an entirely local blind review sheet."""
from pathlib import Path
from statistics import median
from math import ceil
import json,sys,hashlib
from collections import Counter
BASE=Path(__file__).resolve().parent
NAMES={'4b':'Qwen3-4B Instruct 2507','8b':'Qwen3-8B','14b':'Qwen3-14B'}
def load(folder,keys):
    manifest=json.loads((folder/'manifest.json').read_text(encoding='utf8'))
    # The recorded Windows run used CRLF. Git normalizes the distributed copy to LF.
    source=(BASE/'review_benchmark.cjs').read_bytes().replace(b'\r\n',b'\n')
    if manifest['suite'] not in {hashlib.sha256(v).hexdigest() for v in (source,source.replace(b'\n',b'\r\n'))}:
        raise ValueError('The benchmark script has changed')
    runs={}
    for key in keys:
        rows=[json.loads(line) for line in (folder/(key+'.jsonl')).read_text(encoding='utf8').splitlines()]
        cases={r['id']:r for r in rows}
        if len(cases)!=36 or len(rows)!=36:
            raise ValueError('Expected 32 main cases and 4 repeats for '+key)
        if any(r['key']!=key or r['modelHash']!=manifest['models'][key][1] for r in rows):
            raise ValueError('Model mismatch')
        runs[key]=cases
    reference=runs[keys[0]]
    for key,cases in runs.items():
        if cases.keys()!=reference.keys():raise ValueError('Case mismatch')
        for i,r in cases.items():
            expected=reference[i]
            for field in ('version','fixtureHash','seed','action','context','label','notes','calls','promptHash'):
                if r.get(field)!=expected.get(field):raise ValueError(f'Mismatch {key} {i} {field}')
            if not r['calls'] and (r.get('text'),r.get('code'))!=(expected.get('text'),expected.get('code')):
                raise ValueError('Rule-based output changed across runs')
    return runs
def metrics(rows):
    main=[r for r in rows.values() if '-' not in r['id']]
    active=[r for r in main if r['calls']]
    rank=[r for r in active if r['action']=='suggest']
    edit=[r for r in active if r['action']!='suggest']
    if (len(active),len(rank),len(edit))!=(17,8,9):raise ValueError('Unexpected model coverage')
    times=sorted(r['ms'] for r in active)
    same=0
    for i in ['S06','E01']:
        replies=[rows[j].get('text') for j in (i,i+'-2',i+'-3')]
        if replies[0] and len(set(replies))==1:same+=1
    return dict(calls=len(active),drafts=sum(bool(r.get('text')) for r in active),
        changed=sum(bool(r.get('text')) and r['text']!=r['notes'] for r in edit),
        unchanged=sum(r.get('text')==r['notes'] for r in edit),
        withheld=sum(not r.get('text') for r in edit),
        checked=sum(not r['flags'] for r in edit),
        ranked=sum(r.get('mode')=='ranked' for r in rank),
        multi=sum(r['options']>1 for r in rank),
        n20=sum(t<20000 for t in times),median=median(times),p95=times[ceil(len(times)*.95)-1],
        maximum=max(times),editMedian=median(r['ms'] for r in edit),rankMedian=median(r['ms'] for r in rank),
        load=active[0]['loadMs'],rss=max([r.get('rssMiB',0) for r in active]),stable=same,
        modes=dict(Counter(r.get('mode',r.get('code','error')) for r in main)))
def render(folder,keys):
    runs=load(folder,keys)
    stats={k:metrics(v) for k,v in runs.items()}
    notes_path=folder/'editorial.json'
    notes=json.loads(notes_path.read_text(encoding='utf8')) if notes_path.exists() else {}
    digest=hashlib.sha256(json.dumps(runs,sort_keys=True).encode()).hexdigest()[:16]
    data=dict(names={k:NAMES[k] for k in keys},runs=runs,stats=stats,notes=notes,run=digest)
    template=(BASE/'review_benchmark_template.html').read_text(encoding='utf8')
    html=template.replace('/*REPORT_DATA*/',json.dumps(data,ensure_ascii=False).replace('<',r'\u003c'))
    (folder/'index.html').write_text(html,encoding='utf8')
    (folder/'blind.html').write_text(html,encoding='utf8')
    (folder/'metrics.json').write_text(json.dumps(stats,indent=2,ensure_ascii=False),encoding='utf8')
    print(json.dumps(stats,ensure_ascii=False))
if __name__=='__main__':
    render(Path(sys.argv[1] if len(sys.argv)>1 else 'outputs/month-quality-9-final'),sys.argv[2:] or list(NAMES))
