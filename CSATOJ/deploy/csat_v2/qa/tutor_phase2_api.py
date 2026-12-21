"""Writes to the in-memory local Portal only. Restart the fixture afterwards."""
from portal_login import ORIGIN,login
from uuid import uuid4
from datetime import date,timedelta

def uid(n):
    return '20000000-0000-4000-8000-%012d'%n
s=login('gia-su')
def post(path,data,status,client=s,origin=ORIGIN):
    r=client.post(ORIGIN+'/api/'+path,json=data,headers={'Origin':origin},timeout=40)
    assert r.status_code==status,(path,status,r.status_code,r.text[:180])
    return r.json()
def workspace(n):
    r=s.get(ORIGIN+'/api/learning',params={'class_id':uid(n),'month':date.today().strftime('%Y-%m')},timeout=30)
    assert r.ok,r.text[:120]
    return r.json()
body=dict(goal='',focus_tags=[],next_step='',stage_index=None,title='Bài học mẫu',content='Nội dung',
          continuation='',program=None,format=None,template_id=None)
payload=dict(kind='session',class_id=uid(30),student_id=None,session_id=uid(49),expected_revision=0,publish=False,body=body)
for role in ['phu-huynh','quan-tri']:
    post('learning',payload,403,login(role))
post('learning',payload,403,origin='http://outside.test')
post('learning',dict(payload,kind='class',session_id=None),403)
post('learning',dict(payload,kind='student',student_id=uid(10),session_id=None),403)
post('learning',dict(payload,body=dict(body,program='basic')),403)
post('learning',dict(payload,body=dict(body,focus_tags=['x'])),403)
post('learning',dict(payload,class_id=uid(31)),403)
post('learning',dict(payload,publish=True,body=dict(body,title='')),422)
post('tutor/classes',dict(action='set_program',class_id=uid(30),code='A',revision=1,requestId=str(uuid4()),reason='Kiểm thử'),422)
for n in [30,31]:
    data=workspace(n)
    assert 'templates' not in data and 'defaults' not in data
    assert all(r['kind']=='session' for r in data['records'])
    assert all(r['class_id']==uid(n) for r in data['queue'])
print('PASS class isolation, role, origin, retired writes and invalid title')
saved=post('learning',payload,200)
assert saved['revision']==1 and saved['published'] is None
post('learning',payload,409)
sent=post('learning',dict(payload,expected_revision=1,publish=True),200)
assert sent['revision']==2 and sent['published']['title']==body['title']
draft=post('learning',dict(payload,expected_revision=2,body=dict(body,title='Nội bộ')),200)
assert draft['published']==sent['published'] and draft['draft']['title']=='Nội bộ'
parent=login('phu-huynh')
for n in [10,12]:
    r=parent.get(ORIGIN+'/parents?student='+uid(n),timeout=50)
    assert r.ok
    html=r.content.decode()
    assert ('Bài học mẫu' in html)==(n==10) and 'Nội bộ' not in html
print('PASS draft, stale revision, publish and draft privacy across parent profiles')
path='tutor/classes'
session=dict(date=(date.today()+timedelta(days=12)).isoformat(),start_time='11:00',end_time='12:00')
req=dict(class_id=uid(30),requestId=str(uuid4()),action='add_sessions',sessions=[session])
post(path,req,200)
post(path,req,200)
items=[r for r in workspace(30)['sessions'] if r['date']==session['date'] and r['start_time'].startswith('11:00')]
assert len(items)==1,items
sid=items[0]['session_id']
post(path,dict(class_id=uid(30),requestId=str(uuid4()),action='cancel_sessions',session_ids=[sid],reason='Kiểm thử'),200)
post('learning',dict(payload,session_id=sid),403)
print('PASS schedule, idempotency, cancellation and blocked edits')
