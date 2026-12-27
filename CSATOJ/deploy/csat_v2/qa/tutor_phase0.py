"""Disposable local fixture only. Restart parent.cjs after --write to clear test reviews."""
from datetime import date, timedelta
import sys
from uuid import uuid4
import requests
from portal_login import login, ORIGIN

def uid(n):return '20000000-0000-4000-8000-%012d'%n
def student(n):return ORIGIN+'/api/tutor/students/'+uid(n)
api=ORIGIN+'/api/tutor/reviews'
current=date.today().replace(day=1)
month=current.strftime('%Y-%m')
prior=(current-timedelta(days=1)).strftime('%Y-%m')
def params(c,n,m=month):return dict(class_id=uid(c),student_id=uid(n),month=m,review_period='month')

s=login('gia-su')
family=login()
for c,n,name in [(30,10,'Minh Anh'),(30,11,'Student B'),(31,12,'Đức Anh')]:
    profile=s.get(student(n))
    assert profile.ok and 'no-store' in profile.headers['Cache-Control']
    data=profile.json()
    assert data['student']['name']==name and data['student']['student_id']==uid(n)
    assert all(isinstance(data[k],list) for k in ('reviews','attendance','payments','enrolledClasses'))
    assert data['payments']==[] and 'tuition_fee' not in profile.text and 'balance' not in profile.text
    assert any(row['class_id']==uid(c) for row in data['enrolledClasses'])
    r=s.get(api,params=params(c,n))
    assert r.ok and 'no-store' in r.headers['Cache-Control']
    report=r.json()
    assert report['student']['name']==name and report['class']['class_id']==uid(c)
    assert all(x['student_id']==uid(n) and x['class_id']==uid(c) for x in report['reviews'])
    if n!=11:
        assert report['reviews'][0]['review_status']=='published' and report['reviews'][0]['month_year']==month
print('PASS 3 student profiles and review histories in 2 classes')

for client,status in [(requests.Session(),401),(family,403),(login('quan-tri'),403)]:
    assert client.get(student(10)).status_code==status
    assert client.get(api,params=params(31,12)).status_code==status
    assert client.post(api,json={},headers={'Origin':ORIGIN}).status_code==403
for c,n in [(30,12),(31,10),(30,991),(992,12)]:
    assert s.get(api,params=params(c,n)).status_code==403
assert s.get(student(999)).status_code==403
assert s.get(ORIGIN+'/api/tutor/students/invalid').status_code==422
assert s.get(api,params=params(30,10,'2026-18')).status_code==400
assert s.post(api,json={},headers={'Origin':'http://other.test'}).status_code==403
print('PASS wrong role, missing login, wrong student/class, invalid ids, date, origin')
if '--write' not in sys.argv:sys.exit()

marker='QA '+uuid4().hex[:10]
draft=dict(class_id=uid(30),student_id=uid(10),month_year=prior,review_period='month',
           review_id=str(uuid4()),expected_updated_at=None,review_context='Thử nghiệm nhận xét',
           summary_done=marker,summary_blocker='',summary_next='',general_assessment='',
           learning_attitude='',logical_thinking='',tags=[],review_status='draft')
def save(body,status=200):
    r=s.post(api,json=body,headers={'Origin':ORIGIN})
    assert r.status_code==status,(r.status_code,r.text[:200])
    if r.ok:return r.json()['review']

def parent_view(n):
    response=family.get(ORIGIN+'/parents',params={'student':uid(n),'month':prior})
    assert response.ok
    return response.text

assert not any(x['month_year']==prior for x in s.get(api,params=params(30,10,prior)).json()['reviews'])
save(dict(draft,student_id=uid(12)),403)
save(dict(draft,review_status='published'),400)
saved=save(draft)
assert save(draft)['review_id']==saved['review_id']
assert marker not in parent_view(10)
reloaded=s.get(api,params=params(30,10,prior)).json()['reviews'][0]
assert reloaded['review_id']==draft['review_id'] and reloaded['updated_at']==saved['updated_at']
changed=dict(draft,expected_updated_at=reloaded['updated_at'],summary_blocker='Cần ôn thêm phép chia.',summary_next='Luyện phép chia lấy dư.')
new=save(changed)
save(dict(changed,summary_next='Sửa từ cửa sổ cũ'),409)
published=dict(changed,review_status='published',expected_updated_at=new['updated_at'])
assert save(published)['review_status']=='published'
save(dict(published,summary_next='Không được ghi đè'),409)
assert marker in parent_view(10) and marker not in parent_view(12)
assert any(x['review_id']==draft['review_id'] and x['review_status']=='published' for x in s.get(student(10)).json()['reviews'])
print('PASS draft, retry, stale update, publish, parent visibility and sibling isolation')
