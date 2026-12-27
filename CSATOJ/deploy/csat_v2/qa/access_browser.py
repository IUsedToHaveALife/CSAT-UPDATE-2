from pathlib import Path
from playwright.sync_api import sync_playwright
w=sync_playwright().start()
b=w.chromium.launch(channel='msedge')
p=b.new_page(viewport={'width':1360,'height':900})
p.route('**/*',lambda r:r.continue_() if r.request.url.startswith(('http://127.0.0.1:','file:')) else r.abort())
p.on('pageerror',lambda e:print(str(e)[:90]))
from portal_login import ORIGIN as origin
p.goto(Path('.local/quan-tri-oj.html').resolve().as_uri(),wait_until='domcontentloaded')
p.wait_for_url('**/admin/oj/access',timeout=50000)
p.wait_for_timeout(1200)
def api(op='read',**args):
 return p.evaluate("""async data=>{const r=await fetch('/api/local/oj-access',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});return [r.status,await r.json()]}""",dict(op=op,**args))
def state():
 code,s=api()
 assert code==200,(code,s.get('error'))
 return s
def row(name):
 s=state()
 return dict(version=s['version'],owner=next(r['owner'] for r in s['rows'] if r['name']==name))
def link(name,label,issue='',reject=False):
 args=dict(**row(name),label=label)
 code,x=api('preview',**args)
 if reject:
  assert code==409,(code,x)
  return
 a=x['account']
 assert a['issue']==issue,a
 code,y=api('bind',**args,reason='Kiểm thử phân quyền local',id=a['id'],issue=issue)
 if issue not in ('','group'):
  assert code==409,code
  return
 assert code==200 and not y['pending'],(code,y.get('error'),y.get('pending'))
 assert y['result'][args['owner']]['issue']==issue
 print('ok',name,label)
def rights():
 return [(x[0],x[1],x[2],x[3]) for x in state()['history'][0]['changes']]
def unlink(name):
 code,y=api('unlink',**row(name),reason='Kiểm thử thu hồi')
 assert code==200 and not y['pending']
def co(add):
 code,y=api('secondary',**row('C++ nhập môn'),tutor=row('Tutor B')['owner'],add=add,reason='Đồng phụ trách mẫu')
 assert code==200 and not y['pending']
assert b.new_page().request.post(origin+'/api/local/oj-access',data={'op':'read'},headers={'Origin':origin}).status==403
assert p.request.post(origin+'/api/local/oj-access',data={'op':'read'},headers={'Origin':'http://other.test'}).status==403
stale=row('Tutor A')
for n in ['C++ nhập môn','Luyện thi chuyên Tin','Tutor A','Tutor B','Student B','Đức Anh']:
 if next(r for r in state()['rows'] if r['name']==n)['id']: unlink(n)
p.goto(origin+'/admin/oj/access?kind=class')
p.get_by_label('Gồm cả hồ sơ ngừng hoạt động').click()
p.get_by_role('button',name='C++ nhập môn',exact=False).first.click()
p.get_by_role('button',name='Liên kết tổ chức có sẵn').click()
p.get_by_label('Mã tổ chức trên OJ').fill('qa-cpp')
p.get_by_role('button',name='Kiểm tra',exact=True).click()
p.get_by_label('Lý do thay đổi').fill('Thử liên kết tổ chức')
p.get_by_role('button',name='Xác nhận liên kết',exact=True).click()
p.get_by_text('Đã lưu. OJ đã xác nhận',exact=False).first.wait_for(timeout=12000)
assert api('unlink',**stale,reason='stale')[0]==409
link('Luyện thi chuyên Tin','qa-cpp',reject=True)
link('Luyện thi chuyên Tin','qa-luyen-thi')
link('Tutor A','giasu_cho','group')
link('Tutor A','giasu_a')
assert sum(1 for x in rights() if x[3]=='admins' and x[0]=='+')==2
link('Tutor B','giasu_a',reject=True)
link('Tutor B','giasu_b')
link('Student B','giasu_b',reject=True)
link('Student B','khong_ton_tai',reject=True)
link('Student B','bi_khoa','locked')
link('Student B','quan_tri','privileged')
link('Student B','hocvien_b')
co(True)
assert ('+',2,3,'admins') in rights()
co(False)
assert ('-',2,3,'admins') in rights()
unlink('Tutor A')
assert sum(x[3]=='admins' and x[0]=='-' for x in rights())==2
link('Tutor A','giasu_a')
link('Đức Anh','hocvien_c')
unlink('Đức Anh')
assert ('-',2,6,'members') in rights()
p.reload()
p.get_by_text('C++ nhập môn',exact=True).first.wait_for()
for width in [1360,390,320]:
 p.set_viewport_size({'width':width,'height':900})
 p.wait_for_timeout(250)
 assert p.evaluate('document.documentElement.scrollWidth-innerWidth')==0,width
assert not state()['pending']
assert sorted(state()['effective'])==[[1,1,'members'],[1,2,'admins'],[1,2,'members'],[1,5,'members'],[2,2,'admins'],[2,2,'members']]
print('OK')
