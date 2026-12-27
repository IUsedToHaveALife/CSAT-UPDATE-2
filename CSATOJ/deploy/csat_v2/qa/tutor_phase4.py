"""Only local synthetic data. --write needs fresh PGlite, restart parent.cjs afterwards."""
from portal_login import ORIGIN,login,parent_page
from playwright.sync_api import sync_playwright,expect
import sys

def uid(n):return '20000000-0000-4000-8000-%012d'%n
base=ORIGIN+'/tutor/classes/'+uid(30)
s=login('gia-su')
def read(n):
 r=s.post(ORIGIN+'/api/tutor/publication',headers={'Origin':ORIGIN},json=dict(classId=uid(30),studentId=uid(n) if n else None,version=0,action='read'))
 assert r.ok,r.text[:100]
 return r.json()
def course(n):return base+'/students/'+uid(n)+'/learning'
with sync_playwright() as w:
 b=w.chromium.launch(channel='msedge')
 p=b.new_page(viewport={'width':1360,'height':970})
 h=b.new_page(viewport={'width':1360,'height':970})
 errors=[]
 for page in (p,h):
  page.set_default_timeout(45000)
  page.on('pageerror',lambda e:errors.append(str(e)[:200]))
  page.route('**/*',lambda r:r.continue_() if r.request.url.startswith('http://127.0.0.1:') else r.abort())
 expect.set_options(timeout=30000)
 parent_page(h)
 p.context.add_cookies([dict(name=c.name,value=c.value,url=ORIGIN) for c in s.cookies])
 def goto(page,url):
  page.goto(url,wait_until='domcontentloaded')
  page.add_style_tag(content='nextjs-portal{display:none!important}')
 def parent(n=10):
  goto(h,ORIGIN+'/parents?student='+uid(n))
  expect(h.locator('#insights')).to_be_visible()
 def click(label):p.get_by_text(label,exact=True).first.click()
 def btn(label):return p.get_by_role('button',name=label,exact=True)
 def save():
  expect(p.get_by_text('Đã lưu nháp',exact=True)).to_be_visible()
 def publish(label='Công bố cho phụ huynh'):
  btn(label).click()
  p.get_by_role('dialog').last.get_by_role('button',name='Công bố',exact=True).click()
  expect(p.get_by_text('Đã công bố.',exact=True)).to_be_visible()
 def snap(name):
  for width in [320,390,1360]:
   p.set_viewport_size({'width':width,'height':970})
   p.wait_for_timeout(220)
   assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),(name,width)
   if '--capture' in sys.argv and width in [390,1360]:
    p.add_style_tag(content='nextjs-portal{display:none!important}')
    p.evaluate('document.fonts.ready')
    p.evaluate("window.scrollTo({top:0,behavior:'instant'})")
    p.screenshot(path='outputs/gd4-'+name+('-mobile' if width==390 else '')+'.png',full_page=name!='kien-thuc',animations='disabled')
 def ready():expect(btn('Xem trước cho phụ huynh')).to_be_enabled()
 goto(p,base)
 expect(p.locator('#students')).to_be_visible()
 if p.get_by_text('Từ chối',exact=True).first.is_visible():
  click('Từ chối')
  p.wait_for_timeout(1800)
 expect(p.locator('#single-session-date')).to_be_visible()
 expect(p.locator('#students details')).to_have_count(0)
 expect(p.get_by_text('CSATOJ · hocvien_v2')).to_be_visible()
 snap('lop')
 click('Kiến thức của lớp')
 expect(p.get_by_label('Đã học A03')).to_be_checked()
 snap('kien-thuc')
 print('PASS class layout and knowledge')
 if '--write' in sys.argv and '--resume' not in sys.argv:
  assert read(None)['changes']==[]
  p.get_by_label('Đã học A06').check()
  p.get_by_label('Đã học A07').check()
  p.get_by_label('Mức mục tiêu A06').select_option('1000')
  save()
  p.reload()
  expect(p.get_by_label('Đã học A06')).to_be_checked()
  for n in [10,11]:assert not any(x['ref']=='A06' for x in read(n)['entries'])
  publish('Công bố cho cả lớp')
  for n in [10,11]:
   topics={x['ref']:x for x in read(n)['entries'] if x['kind']=='topic'}
   assert topics['A06']['body']['target']==1000 and topics['A07']['published'] and topics['A03']['revision']==1
  print('PASS shared draft, reload, batch publish, sibling, unchanged revision')
 click('← Về lớp học')
 p.get_by_role('link',name='Hồ sơ học tập · Minh Anh').click()
 ready()
 assert 'công thức v2' not in p.locator('main').inner_text().lower() and 'kho phiên bản' not in p.locator('main').inner_text().lower()
 expect(p.get_by_text('Đánh giá nhanh',exact=True)).to_be_visible()
 expect(p.get_by_text('Thi vào lớp 10 chuyên Tin',exact=False).first).to_be_visible()
 snap('ho-so')
 parent()
 if h.get_by_text('Từ chối',exact=True).first.is_visible():
  h.get_by_text('Từ chối',exact=True).first.click()
  h.wait_for_timeout(1800)
 assert len(h.locator('#insights h3').all())>0
 if '--capture' in sys.argv:
  h.add_style_tag(content='nextjs-portal{display:none!important}')
  h.evaluate('document.fonts.ready')
  h.screenshot(path='outputs/gd4-phu-huynh.png',animations='disabled')
 for title in h.locator('#insights h3').all_inner_texts():expect(p.locator('main')).to_contain_text(title)
 p.wait_for_timeout(1500)
 ready()
 btn('Xem trước cho phụ huynh').click()
 preview=p.locator('main [data-preview]')
 expect(preview).to_be_visible()
 for g in [70,71]:
  mark=h.locator('#goal-'+uid(g)+' [data-score]').get_attribute('data-score')
  expect(preview.locator('#goal-'+uid(g)+' [data-score]')).to_have_attribute('data-score',mark)
 snap('xem-truoc')
 btn('Quay lại chỉnh sửa').click()
 print('PASS dedicated profile and parent preview, both forecasts and quick labels')
 click('Viết nhận xét')
 expect(p.locator('#review-editor-heading')).to_contain_text('Minh Anh')
 click('Về hồ sơ học tập')
 ready()
 if '--write' in sys.argv:
  reason='Con biết xét cả hai trường hợp bằng nhau.'
  line=p.locator('details').filter(has=p.locator('summary').filter(has_text='Cấu trúc rẽ nhánh')).first
  line.locator('summary').first.click()
  line.locator('select').first.select_option('solid')
  line.locator('textarea').fill(reason)
  save()
  goto(p,course(10))
  ready()
  expect(p.get_by_text('Có thay đổi chưa công bố',exact=True)).to_be_visible()
  btn('Xem trước cho phụ huynh').click()
  expect(preview).to_contain_text(reason)
  parent()
  expect(h.locator('body')).not_to_contain_text(reason)
  publish()
  ready()
  parent()
  expect(h.locator('body')).to_contain_text(reason)
  assert reason not in str(read(11))
  print('PASS personal draft autosave, preview isolation, publish, no leak')
  exam=p.locator('details').filter(has=p.locator('summary').filter(has_text='Thi vào lớp 10 chuyên Tin')).first
  exam.locator('summary').first.click()
  exam.locator('textarea').fill('Nhận xét thi riêng cho Minh Anh.')
  save()
  publish()
  ready()
  parent()
  expect(h.locator('#goal-'+uid(70))).to_contain_text('Nhận xét thi riêng cho Minh Anh.')
  expect(h.locator('#goal-'+uid(71))).not_to_contain_text('Nhận xét thi riêng cho Minh Anh.')
  exam.locator('summary').first.click()
  click('Sao chép mục tiêu')
  exam.get_by_label('Student B',exact=True).check()
  exam.get_by_role('button',name='Tạo nháp cho 1 học sinh').click()
  expect(p.get_by_text('Đã sao chép vào bản nháp.',exact=False)).to_be_visible()
  copied=read(11)
  assert len(copied['changes'])==1 and not any(x['kind']=='exam' for x in copied['entries'])
  draft=copied['changes'][0]
  assert draft['ref']!=uid(70) and not draft['body']['note'] and 'other' not in draft['body'] and 'credited' not in draft['body']
  goto(p,course(11))
  ready()
  expect(p.get_by_text('Chưa có đánh giá tự động.')).to_be_visible()
  p.get_by_label('Nhận xét và hướng luyện tiếp').fill('Mục tiêu riêng cho học sinh B.')
  save()
  publish()
  assert 'Mục tiêu riêng cho học sinh B.' not in str(read(10))
  assert 'Mục tiêu riêng cho học sinh B.' in str(read(11)['entries'])
  parent(12)
  expect(h.locator('body')).not_to_contain_text(reason)
  print('PASS editing both accounts, private copy, independent notes, unlinked and other child')
 assert not errors,errors
 b.close()
