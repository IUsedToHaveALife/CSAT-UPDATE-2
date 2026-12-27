"""Read-only Edge checks on the two synthetic local classes. Repair UI uses intercepted responses."""
from pathlib import Path
import requests
import re
import json
from playwright.sync_api import sync_playwright,expect
from portal_login import ORIGIN as base
access=base+'/admin/oj/access'
cid='20000000-0000-4000-8000-000000000030'
api=base+'/api/local/oj-access'
for filename,endpoint in [('gia-su','qa-teacher'),('phu-huynh','qa-parent')]:
 session=requests.Session()
 ticket=re.search('name="ticket" value="([^"]+)',Path('.local/'+filename+'.html').read_text(encoding='utf8')).group(1)
 assert session.post(base+'/'+endpoint,data={'ticket':ticket},allow_redirects=False).status_code==303
 for op in ['read','inspect','repair','sync']:
  assert session.post(api,headers={'Origin':base},json={'op':op}).status_code==403
print('PASS teacher and parent denial')
with sync_playwright() as w:
 b=w.chromium.launch(channel='msedge')
 page=b.new_page(viewport={'width':1360,'height':900})
 errors=[]
 page.on('pageerror',lambda e: errors.append(str(e)[:120]))
 page.on('response',lambda r: errors.append(str(r.status)+' '+r.url.split('?')[0]) if r.status>=400 and '127.0.0.1' in r.url else None)
 page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(('http://127.0.0.1:','file:')) else r.abort())
 page.set_default_timeout(30000)
 page.goto(Path('.local/quan-tri-oj.html').resolve().as_uri(),wait_until='domcontentloaded')
 page.wait_for_url('**/admin/oj/access')
 page.get_by_text('Quyền theo lớp',exact=True).wait_for()
 reject=page.get_by_role('button',name='Từ chối',exact=True)
 if reject.count(): reject.first.click()
 assert page.request.post(api,headers={'Origin':'http://other.test'},data={'op':'read'}).status==403
 def check(key,text):
  page.get_by_text(text,exact=False).first.wait_for()
  page.wait_for_timeout(250)
  print(key,page.evaluate('[innerWidth,document.documentElement.scrollWidth]'),flush=True)
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
  page.screenshot(path='.local/phase15-'+key+'.png')
 check('home','Quyền theo lớp')
 page.get_by_text('Đối soát quyền',exact=True).last.click()
 check('audit','Đọc lúc')
 print(page.locator('main').last.inner_text()[:470],flush=True)
 page.get_by_text('Nhật ký',exact=True).last.click()
 check('history','kết quả trong')
 for key,tab,token in [('class','overview','Buổi tiếp theo'),('students','students','Thêm học sinh vào lớp'),('calendar','schedule','Lịch và điểm danh'),('log','history','Nhật ký CSATOJ'),('org','oj','Mở tổ chức OJ')]:
  page.goto(base+'/admin/classes/'+cid+'?tab='+tab)
  if tab=='students':page.locator('summary').filter(has_text=token).click()
  check(key,token)
 page.set_viewport_size({'width':390,'height':844})
 check('small','Mở tổ chức OJ')
 page.get_by_text('Kiểm tra sai lệch',exact=True).click()
 check('small-audit','Đọc lúc')
 assert page.get_by_label('Lọc theo lớp').input_value()==cid
 expect(page.get_by_label('Lọc theo lớp')).to_be_disabled()
 expect(page.get_by_role('dialog').get_by_text('Đồng bộ tất cả lớp',exact=True)).to_have_count(0)
 page.goto(access)
 check('small-home','Quyền theo lớp')
 page.set_viewport_size({'width':320,'height':800})
 page.goto(access+'?kind=student')
 check('links-320','Liên kết hàng loạt')
 page.goto(access+'?view=history')
 check('history-320','kết quả trong')
 page.get_by_label('Tìm trong nhật ký').fill('khong-co-123')
 page.get_by_text('0 kết quả trong',exact=False).wait_for()
 # Simulate two drifted people for the review dialog only, with no OJ write.
 version=page.request.post(api,headers={'Origin':base},data={'op':'read'}).json()['version']
 applied=[]
 def fixture(route):
  body=route.request.post_data_json
  if body['op']=='inspect':
   return route.fulfill(json=dict(changes=[['+',1,1,'members'],['-',2,2,'admins']] if not applied else [],
     actual=[],issues={},manual=[[2,7,'members']],time=1000000000,token='test',version=version))
  if body['op']=='repair':
   assert body['selected']==['1-1'] and body['reason']=='Kiểm tra quyền'
   applied.append(body['selected'])
   return route.fulfill(json=dict(applied=[['+',1,1,'members']]))
  return route.continue_()
 page.route(api,fixture)
 page.goto(access+'?view=audit')
 page.get_by_text('Chọn tất cả (2)').wait_for()
 page.get_by_role('checkbox').nth(1).check()
 page.get_by_text('Xem trước 1 thay đổi').click()
 assert page.get_by_text('Xác nhận áp dụng').is_disabled()
 page.get_by_label('Lý do điều chỉnh').fill('Kiểm tra quyền')
 page.get_by_text('Xác nhận áp dụng').click()
 page.get_by_text('OJ đã xác nhận 1 thay đổi.').wait_for()
 assert len(applied)==1 and not errors,errors
 print('PASS selected repair preview (simulated)')
 b.close()