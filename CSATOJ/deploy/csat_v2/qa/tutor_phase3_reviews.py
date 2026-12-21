"""Exercise draft visibility on the synthetic linked family. Restart fixture after this test."""
from portal_login import login,ORIGIN
from datetime import datetime,timezone,timedelta
from uuid import uuid4
def uid(n):return '20000000-0000-4000-8000-%012d'%n
s=login('gia-su')
h=login()
today=datetime.now(timezone(timedelta(hours=7))).date().isoformat()
sample='Đã thử thành công hai trường hợp biên.'
payload=dict(review_id=str(uuid4()),student_id=uid(10),class_id=uid(30),review_period='day',period_start=today,session_id=None,
 expected_updated_at=None,month_year=today[:7],review_context='',general_assessment='',learning_attitude='',logical_thinking='',
 tags=[],summary_done=sample,summary_blocker='Còn nhầm khi hai số bằng nhau.',summary_next='Ôn lại phép so sánh.')
for status in ('draft','published'):
 payload['review_status']=status
 r=s.post(ORIGIN+'/api/tutor/reviews',json=payload,headers={'Origin':ORIGIN},timeout=30)
 assert r.ok,(r.status_code,r.text[:160])
 payload['expected_updated_at']=r.json()['review']['updated_at']
 a=s.get(ORIGIN+'/api/learning/progress?class_id='+uid(30)+'&student_id='+uid(10)+'&family=1',timeout=40)
 assert a.ok and ((sample in a.text)==(status=='published')),status
 for child in (10,12):
  r=h.get(ORIGIN+'/parents?student='+uid(child),timeout=45)
  assert r.ok and ((sample in r.text)==(status=='published' and child==10)),(status,child)
 print('PASS',status,'teacher and both children')
