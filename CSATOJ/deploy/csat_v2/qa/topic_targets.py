"""Only the D: synthetic preview. Leave published topics intact."""
from portal_login import ORIGIN,login
from playwright.sync_api import sync_playwright,expect
import sys
s=login('gia-su')
cid='20000000-0000-4000-8000-000000000030'
api=ORIGIN+'/api/tutor/publication'
url=ORIGIN+'/tutor/classes/'+cid+'/knowledge'
def read():
 r=s.post(api,headers={'Origin':ORIGIN},json=dict(classId=cid,studentId=None,version=0,action='read'),timeout=45)
 assert r.ok
 return r.json()
original=read()
assert original['changes']==[]
rec=original['suggestions']
assert rec['program']=='AB' and not rec['partial']
assert rec['topics']['A03']['count']>=3 and rec['topics']['A03']['target']==800
assert rec['topics']['A06']['count']==0 and rec['topics']['A06']['target']==1000
print('PASS live local linked contests and program fallback')
with sync_playwright() as w:
 b=w.chromium.launch(channel='msedge')
 p=b.new_page(viewport={'width':1360,'height':960})
 p.context.add_cookies([dict(name=c.name,value=c.value,url=ORIGIN) for c in s.cookies])
 p.set_default_timeout(35000)
 expect.set_options(timeout=25000)
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)[:130]))
 p.route('**/*',lambda r:r.continue_() if r.request.url.startswith('http://127.0.0.1:') else r.abort())
 def toggle(ref):return p.get_by_label('Đã học '+ref,exact=True)
 def level(ref):return p.get_by_label('Mức mục tiêu '+ref,exact=True)
 def button(name):return p.get_by_role('button',name=name,exact=True)
 def saved():expect(p.get_by_text('Đã lưu nháp',exact=True)).to_be_visible()
 def check(width):
  p.set_viewport_size({'width':width,'height':960})
  p.wait_for_timeout(280)
  assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
 def snap(name):
  p.evaluate('document.fonts.ready')
  p.evaluate("window.scrollTo({top:0,behavior:'instant'})")
  p.screenshot(path='outputs/gd4-'+name+'.png',animations='disabled')
 p.goto(url,wait_until='domcontentloaded')
 expect(toggle('A03')).to_be_checked()
 if p.get_by_text('Từ chối',exact=True).first.is_visible():
  p.get_by_text('Từ chối',exact=True).first.click()
  p.wait_for_timeout(1500)
 p.add_style_tag(content='nextjs-portal{display:none!important}')
 expect(level('A01')).to_have_count(0)
 expect(level('A03')).to_have_value('800')
 expect(p.locator('main input[type=number]')).to_have_count(0)
 snap('goi-y')
 p.get_by_label('Chỉ xem đã học').check()
 button('Bài mẫu A03').click()
 expect(p.get_by_text('Bài đã giao',exact=False).first).to_be_visible()
 snap('bai-mau')
 for width in [320,390,768,1360]:
  check(width)
  if width==390:snap('goi-y-mobile')
 button('Bài mẫu A03').click()
 p.get_by_label('Chỉ xem đã học').uncheck()
 print('PASS original published values, hidden fields, examples, 320/390/768/1360')
 if '--draft' in sys.argv:
  toggle('A06').check()
  expect(level('A06')).to_have_value('1000')
  button('Bài mẫu A06').click()
  expect(p.get_by_text('Bài minh họa',exact=False).first).to_be_visible()
  for value in ['800','1000','1500','1800','2000','1200']:
   level('A06').select_option(value)
   expect(level('A06')).to_have_value(value)
  toggle('A07').check()
  saved()
  p.reload()
  expect(level('A06')).to_have_value('1200')
  expect(level('A07')).to_have_value('1000')
  button('Áp dụng mức đề xuất cho cả lớp').click()
  expect(p.get_by_text('Không có đề xuất mới cần áp dụng',exact=True)).to_be_visible()
  button('Đóng').click()
  assert read()['entries']==original['entries']
  button('Bỏ bản nháp').click()
  p.get_by_role('dialog').last.get_by_role('button',name='Bỏ thay đổi',exact=True).click()
  expect(p.get_by_text('Đã bỏ thay đổi',exact=True)).to_be_visible()
  after=read()
  assert not after['changes'] and after['entries']==original['entries']
  print('PASS autosave, manual overrides, reload, bulk exclusions, discard')
 # Simulate new evidence on a separate in-browser draft. Never publish it.
 writes=[]
 def mock(route):
  payload=route.request.post_data_json
  if payload['action']=='read':
   sample={**original,'changes':[dict(kind='topic',ref='A06',revision=0,published=True,origin='manual',body=dict(taught=True,position=6,target=1500))]}
   for ref in ['A03','A04']:sample['suggestions']['topics'][ref]['target']=1200
   route.fulfill(json=sample)
  else:
   assert payload['action']=='draft'
   writes.append(payload['payload'])
   route.fulfill(json={'version':payload['version']+1})
 p.route(api,mock)
 p.reload()
 expect(level('A06')).to_have_value('1500')
 expect(level('A03')).to_have_value('800')
 button('Áp dụng mức đề xuất cho cả lớp').click()
 expect(button('Áp dụng vào bản nháp')).to_be_disabled()
 choices=p.locator('label').filter(has_text='→').locator('input')
 expect(choices).to_have_count(2)
 choices.first.check()
 button('Áp dụng vào bản nháp').click()
 saved()
 expect(level('A03')).to_have_value('1200')
 expect(level('A04')).to_have_value('800')
 expect(level('A06')).to_have_value('1500')
 assert len(writes)==1 and len(writes[0])==2
 assert not errors,errors
 print('PASS changed recommendations require opt-in, unselected published and manual targets stay unchanged')
 b.close()
