"""Run with a fresh synthetic family only. Restart the preview after --write."""
from portal_login import ORIGIN,login,parent_page
from playwright.sync_api import sync_playwright,expect
import sys
s=login('gia-su')
cid='20000000-0000-4000-8000-000000000030'
student=cid[:-2]+'10'
url=ORIGIN+'/tutor/classes/'+cid+'/knowledge'
def read():
 r=s.post(ORIGIN+'/api/tutor/publication',headers={'Origin':ORIGIN},json=dict(classId=cid,studentId=None,version=0,action='read'),timeout=50)
 assert r.ok
 return r.json()
with sync_playwright() as w:
 b=w.chromium.launch(channel='msedge')
 p=b.new_page(viewport={'width':1360,'height':965})
 h=b.new_page(viewport={'width':1360,'height':965})
 for page in (p,h):
  page.set_default_timeout(45000)
  page.route('**/*',lambda r:r.continue_() if r.request.url.startswith('http://127.0.0.1:') else r.abort())
 expect.set_options(timeout=35000)
 p.context.add_cookies([dict(name=c.name,value=c.value,url=ORIGIN) for c in s.cookies])
 parent_page(h)
 def openpage(page,address):
  page.goto(address,wait_until='domcontentloaded')
  page.add_style_tag(content='nextjs-portal{display:none!important}')
  if page==p:expect(level()).to_be_visible()
  else:expect(page.locator('#insights')).to_be_visible()
  page.wait_for_timeout(1200)
  if page.get_by_text('Từ chối',exact=True).first.is_visible():
   page.get_by_text('Từ chối',exact=True).first.click()
   page.wait_for_timeout(1700)
 def home():
  openpage(h,ORIGIN+'/parents?student='+student)
  expect(h.locator('#insights')).to_be_visible()
  return h.locator('.topic-item').filter(has_text='Cấu trúc rẽ nhánh').first
 def btn(name):return p.get_by_role('button',name=name,exact=True)
 def level():return p.get_by_label('Mức mục tiêu A03',exact=True)
 def publish():
  expect(p.get_by_text('Đã lưu nháp',exact=True)).to_be_visible()
  btn('Công bố cho cả lớp').click()
  p.get_by_role('dialog').last.get_by_role('button',name='Công bố',exact=True).click()
  expect(p.get_by_text('Đã công bố.',exact=True)).to_be_visible()
  expect(level()).to_be_visible()
 def snap(name,width=1360):
  p.set_viewport_size({'width':width,'height':965})
  p.wait_for_timeout(380)
  p.evaluate('document.fonts.ready')
  p.evaluate("window.scrollTo({top:0,behavior:'instant'})")
  assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
  p.screenshot(path='outputs/gd4-'+name+'.png',animations='disabled')
 openpage(p,url)
 expect(level()).to_be_visible()
 expect(p.get_by_text('Đã kiểm tra',exact=False).first).to_be_visible()
 expect(btn('Khóa mức A03')).to_be_visible()
 p.get_by_label('Chỉ xem đã học').check()
 snap('tuan')
 btn('Bài mẫu A03').click()
 snap('tuan-mobile',390)
 snap('tuan-small',320)
 p.set_viewport_size({'width':1360,'height':965})
 print('PASS real scheduled run, auto display, example and mobile')
 if '--parent' in sys.argv:
  item=home()
  expect(item).to_contain_text('Mục tiêu Vận dụng')
  item.evaluate('e=>{for(let x=e;x;x=x.parentElement)if(x.tagName==="DETAILS")x.open=true;e.scrollIntoView({block:"center",behavior:"instant"})}')
  h.wait_for_timeout(700)
  expect(h.locator('[data-score]')).to_have_count(2)
  marks=[round(float(m.get_attribute('data-score')),2) for m in h.locator('[data-score]').all()]
  assert sorted(marks)==[5.47,10.49],marks
  h.screenshot(path='outputs/gd4-tuan-phu-huynh.png',animations='disabled')
  print('PASS parent target view')
 if '--write' in sys.argv:
  assert read()['changes']==[] and read()['manual']==[]
  level().select_option('1000')
  expect(btn('Trả về tự động A03')).to_be_visible()
  expect(p.get_by_text('Đã lưu nháp',exact=True)).to_be_visible()
  expect(home()).to_contain_text('Mục tiêu Cơ bản')
  print('PASS draft hidden from parent')
  publish()
  openpage(p,url)
  expect(level()).to_have_value('1000')
  expect(btn('Trả về tự động A03')).to_be_visible()
  assert read()['manual']==['A03']
  expect(home()).to_contain_text('Mục tiêu Vận dụng')
  p.get_by_label('Chỉ xem đã học').check()
  snap('tuan-khoa')
  print('PASS manual target persists, parent sees published change')
  btn('Trả về tự động A03').click()
  publish()
  assert read()['manual']==[]
  expect(btn('Khóa mức A03')).to_be_visible()
  expect(home()).to_contain_text('Mục tiêu Vận dụng')
  print('PASS unlock keeps current standard')
 b.close()
