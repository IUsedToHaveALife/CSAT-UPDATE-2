from pathlib import Path
from playwright.sync_api import sync_playwright, expect
w=sync_playwright().start()
b=w.chromium.launch(channel='msedge')
p=b.new_page(viewport={'width':1360,'height':1000})
p.route('**/*',lambda r:r.continue_() if r.request.url.startswith(('http://127.0.0.1:','file:')) else r.abort())
p.on('pageerror',lambda e:print('ERROR',str(e)[:120]))
from portal_login import ORIGIN as origin
p.goto(Path('.local/gia-su-oj.html').resolve().as_uri(),wait_until='domcontentloaded')
p.wait_for_url('**/tutor/dashboard?view=scheduled',timeout=35000)
p.wait_for_timeout(1400)
p.set_default_timeout(11000)
def txt():
 print(p.locator('body').inner_text()[:520])
def button(t):
 return p.get_by_role('button',name=t,exact=True)
if button('Từ chối').is_visible():button('Từ chối').evaluate('e=>e.click()')
def api(**args):
 return p.evaluate("""async data=>{const r=await fetch('/api/local/lesson-contests',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});return [r.status,await r.json()]}""",args)
def uid(n):return '20000000-0000-4000-8000-%012d'%n
scope=dict(classId=uid(30),session=uid(49),category='homework')
def get(scope):
 code,d=api(op='catalog',**scope)
 assert code==200,(code,d)
 return d
def choice(d,key):
 return [{k:i[k] for k in ['id','version']} for i in d['items'] if i['key']==key]
def update(where,op,key,expected=200,**options):
 d=get(where)
 picks=choice(d,key)
 assert picks,key
 code,y=api(op=op,version=d['version'],choices=picks,**where,**options)
 assert code==expected,(code,y)
 return d
assert p.request.post(origin+'/api/oj/links',data={},headers={'Origin':origin}).status==403
assert p.request.post(origin+'/api/local/lesson-contests',data={'op':'schedule'},headers={'Origin':'http://other.test'}).status==403
assert b.new_page().request.post(origin+'/api/local/lesson-contests',data={'op':'schedule'},headers={'Origin':origin}).status==403
assert api(op='catalog',**{**scope,'classId':uid(31)})[0]==403
assert api(op='catalog',**{**scope,'session':uid(999)})[0]==403
before=get(scope)
assert not before['current']['contest_ids'],'Use empty session 49 in the local fixture'
assert api(op='assign',version=before['version'],choices=[dict(id=111111,version='fake')],**scope)[0]==409
assert api(op='assign',version=before['version'],choices=[dict(id=123)]*21,**scope)[0]==422
print('PASS cookie, origin, old endpoint, mismatched class, server selection checks')
p.locator('a[href$="'+uid(49)+'"]').click()
p.get_by_role('button',name='Bài tập về nhà · 0').click()
button('Chọn cuộc thi có sẵn').click()
p.get_by_label('Tìm cuộc thi').fill('vong lap')
expect(p.locator('article')).to_have_count(1)
p.get_by_label('Tìm cuộc thi').fill('')
p.get_by_label('Nguồn cuộc thi').select_option('class')
p.get_by_label('Trạng thái').select_option('upcoming')
p.get_by_role('checkbox',name='Vòng lặp và biến đếm').check()
p.locator('article summary').first.click()
expect(p.locator('article li')).to_have_count(3)
for width in [390,320,1360]:
 p.set_viewport_size({'width':width,'height':1000})
 p.wait_for_timeout(250)
 assert p.evaluate('document.documentElement.scrollWidth-innerWidth')==0
p.get_by_label('Trạng thái').select_option('live')
p.get_by_role('checkbox',name='Rẽ nhánh và biểu thức logic').check()
if p.get_by_label('Xác nhận điều kiện').is_visible():
 assert button('Giao 2 cuộc thi').is_disabled()
 p.get_by_label('Xác nhận điều kiện').check()
button('Giao 2 cuộc thi').click()
expect(button('Bài tập về nhà · 2')).to_be_visible()
assert api(op='assign',version=before['version'],choices=choice(before,'qa_vonglap'),**scope)[0]==409
update(scope,'assign','qa_nhanh',409,confirmRepeat=True)
expect(button('Xem bảng điểm')).to_have_count(0)
expect(p.get_by_role('link',name='Mở trên OJ')).to_have_count(2)
for name in ('Đề bài','Kết quả','Tổng quan','Tổng quan buổi học'):
 expect(button(name)).to_have_count(0)
print('PASS search, filters, preview, multiple, stale, duplicate, OJ links and responsive layout')
other=dict(scope,category='other',session=None)
prior=get(other)['other']
if choice(get(other),'qa_vonglap')[0]['id'] not in prior:
 update(other,'assign','qa_vonglap',409,confirmMissing=True)
 update(other,'assign','qa_vonglap',confirmRepeat=True,confirmMissing=True)
 assert len(get(other)['other'])==len(prior)+1
 update(other,'remove','qa_vonglap')
assert get(other)['other']==prior
assert len(get(scope)['current']['contest_ids'])==2
button('Gỡ').first.click()
p.get_by_role('dialog').last.get_by_role('button',name='Gỡ liên kết').click()
if choice(get(other),'qa_vonglap')[0]['id'] not in prior:
 button('Tải lại').click()
 button('Gỡ').first.click()
 p.get_by_role('dialog').last.get_by_role('button',name='Gỡ liên kết').click()
expect(button('Bài tập về nhà · 1')).to_be_visible()
button('Gỡ').first.click()
p.get_by_role('dialog').last.get_by_role('button',name='Gỡ liên kết').click()
expect(button('Bài tập về nhà · 0')).to_be_visible()
assert not get(scope)['current']['contest_ids']
assert get(other)['other']==prior
no_student=dict(other,classId=uid(31))
if not get(no_student)['verified']:
 update(no_student,'assign','qa_cpp',409,confirmMissing=True)
print('PASS independent class assignment, removal, empty linked roster')
b.close()
