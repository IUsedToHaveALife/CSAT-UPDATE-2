# Check only the synthetic family fixture. Restore the test account and class program.
import portal_login as p
from playwright.sync_api import sync_playwright, expect
assert p.ORIGIN == 'http://127.0.0.1:3126'
def uid(n):
 return '20000000-0000-4000-8000-%012d'%n
def post(client,action,**kwargs):
 return client.post(p.ORIGIN+'/api/local/class-settings',headers={'Origin':p.ORIGIN},json=dict(action=action,**kwargs),timeout=40)
a=p.login('quan-tri')
t=p.login('gia-su')
par=p.login()
def tutor(action='account',n=10,cl=30,**kwargs):return post(t,action,class_id=uid(cl),student=uid(n),**kwargs)
assert post(par,'directions').status_code==403
assert post(t,'direction',code='B',revision=0,description='test').status_code==403
assert tutor(n=610,cl=601).status_code==403
assert tutor(n=12).status_code==403
assert tutor('set_program',cl=601,code='B',revision=1,reason='QA thay đổi').status_code==403
assert tutor('set_program',code='C',revision=0,reason='QA thay đổi').status_code==403
print('PASS role, scope and revision checks',flush=True)
def account():
 r=tutor(n=11)
 assert r.ok,r.text
 return r.json()
initial=account()
assert not initial['label']
assert tutor('preview',n=11,label='hocvien_v2',version=initial['version']).status_code==409
try:
 for label in ['hocvien_b','hocvien_c']:
  v=account()['version']
  r=tutor('preview',11,label=label,version=v)
  assert r.ok,r.text
  resp=tutor('bind',11,version=v,**r.json())
  assert resp.ok,resp.text
  assert account()['label']==label
  assert tutor('unlink',11,version=v).status_code==409
  print('PASS',label,resp.text,flush=True)
finally:
 if account()['label'] in ('hocvien_b','hocvien_c'):
  r=tutor('unlink',11,version=account()['version'])
  assert r.ok,r.text
assert not account()['label']
print('PASS unlink and restore',flush=True)


w=sync_playwright().start()
b=w.chromium.launch(channel='msedge')
def tab(client,url):
 page=b.new_page(viewport=dict(width=1360,height=950))
 page.set_default_timeout(12000)
 page.context.add_cookies([dict(name=c.name,value=c.value,url=p.ORIGIN,httpOnly=c.name=='qaSession',sameSite='Lax') for c in client.cookies])
 page.goto(p.ORIGIN+url,timeout=55000,wait_until='domcontentloaded')
 page.wait_for_timeout(800)
 btn=page.get_by_role('button',name='Từ chối',exact=True)
 try:btn.click(timeout=2000)
 except Exception:pass
 return page
parenturl='/parents?student='+uid(10)+'&month=2026-12'
tutorurl='/tutor/classes/'+uid(30)

# Preview only. The retired AB code cannot be re-selected once a class is converted.
def direction():
 return next(r for r in post(a,'directions').json()['items'] if r['code']=='AB')
def describe(text):
 r=post(a,'direction',code='AB',description=text,revision=direction()['revision'])
 assert r.ok,r.text
tpage=tab(t,tutorurl)
expect(tpage.get_by_text('AB · Cơ bản',exact=False).first).to_be_visible(timeout=30000)
tpage.get_by_role('button',name='Xác nhận chương trình').click()
box=tpage.locator('form').filter(has_text='Lý do thay đổi')
box.get_by_role('combobox',name='Chương trình học').select_option('BC')
expect(box).to_contain_text('131 buổi mẫu')
box.get_by_role('button',name='Hủy').click()
initial_description=direction()['description']
try:
 describe('Mục tiêu thử nghiệm cho chương trình AB')
 pp=tab(par,parenturl)
 expect(pp.locator('#development')).to_contain_text('Mục tiêu thử nghiệm')
 describe('Định hướng cập nhật của chương trình AB')
 pp.close();pp=tab(par,parenturl)
 expect(pp.locator('#development')).to_contain_text('Định hướng cập nhật')
 describe('')
 pp.close();pp=tab(par,parenturl)
 expect(pp.locator('#development')).to_have_count(0)
 print('PASS course preview, edit and delete directions, parent view',flush=True)
finally:
 describe(initial_description)
pp.close();pp=tab(par,parenturl)
expect(pp.locator('#development')).to_contain_text('AB · Cơ bản')
expect(pp.locator('#reviews')).not_to_contain_text('Con đã làm được gì')
assert pp.locator('main').inner_text().count('Con còn bỏ sót trường hợp hai số bằng nhau.')==1

print('PASS restored AB, single review')
def peer(action='read',version=0,payload=None):
 r=t.post(p.ORIGIN+'/api/tutor/publication',headers={'Origin':p.ORIGIN},json=dict(action=action,classId=uid(30),studentId=uid(10),version=version,payload=payload),timeout=45)
 assert r.ok,(r.status_code,r.text[:160])
 return r.json()
row=peer()['peerProfile']
print(row,flush=True)
assert row['grade']==9
assert peer('profile',row['version'],dict(action='save',grade=1,started=row['started']))['grade']==9
r=a.post(p.ORIGIN+'/api/local/students',headers={'Origin':p.ORIGIN},json={'op':'read'},timeout=35)
assert r.ok,r.text[:180]
assert next(s for s in r.json()['list'] if s['id']==uid(10))['extra']['grade']=='Khối 9'
teach=tab(t,tutorurl+'/students/'+uid(10)+'/learning')
expect(teach.get_by_text('Khối 9 · Học lập trình từ',exact=False).first).to_be_visible(timeout=20000)
expect(teach.get_by_label('Khối lớp',exact=True)).to_have_count(0)
print('PASS admin and tutor grade, manual override ignored')
b.close()
w.stop()
