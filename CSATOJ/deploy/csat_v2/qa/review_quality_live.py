"""Read synthetic profiles, call only the suggestion endpoint, check history is unchanged."""
from portal_login import ORIGIN,login
from pathlib import Path
import json,time,sys
client=login('gia-su')
folder=Path(sys.argv[1] if len(sys.argv)>1 else 'outputs/month-quality-v2')
folder.mkdir(parents=True,exist_ok=True)
file=folder/'live.jsonl'
prefix='20000000-0000-4000-8000-0000000000'
cases=[
 ('L01','Minh Anh · tháng 12, có OJ','30','10','2026-12',''),
 ('L02','Đức Anh · tháng 12, học nhập môn','31','12','2026-12',''),
 ('L03','Student B · tháng 6, nghỉ buổi duy nhất','30','11','2026-06',''),
 ('L04','Minh Anh · tháng 12, ghi chú mâu thuẫn với OJ','30','10','2026-12','Con đã làm đúng tất cả bài tập về nhà trên OJ tháng này.'),
 ('L05','Minh Anh · tháng 11, thiếu dữ kiện','30','10','2026-11',''),
]
if '--repeat' in sys.argv:
 cases=[(row[0]+'-'+str(n),*row[1:]) for n in (2,3) for row in cases if row[0] in ('L02','L04')]
 file=folder/'repeat.jsonl'
def read(params):
 r=client.get(ORIGIN+'/api/tutor/reviews',params=params,timeout=60)
 r.raise_for_status()
 return r.json()['reviews']
done={json.loads(line)['id'] for line in file.read_text(encoding='utf8').splitlines()} if file.exists() else set()
for id,label,cl,student,month,notes in cases:
 if id in done:continue
 params=dict(class_id=prefix+cl,student_id=prefix+student,month=month,review_period='month')
 old=read(params)
 start=time.monotonic()
 result=client.post(ORIGIN+'/api/tutor/reviews/suggest',headers={'Origin':ORIGIN},json=dict(**params,period_start=None,session_id=None,tags=[],use_oj=True,use_gemini=False,action='suggest',notes=notes),timeout=100)
 elapsed=round(time.monotonic()-start,3)
 data=result.json()
 assert read(params)==old
 row=dict(id=id,label=label,action='suggest',facts=data.get('facts',[]),notes=notes,seconds=elapsed,status=result.status_code)
 for key in ('text','error','code','mode','quality','duplicate'):
  if key in data:row[key]=data[key]
 with file.open('a',encoding='utf8') as out:out.write(json.dumps(row,ensure_ascii=False)+'\n')
 print(id,result.status_code,flush=True)
