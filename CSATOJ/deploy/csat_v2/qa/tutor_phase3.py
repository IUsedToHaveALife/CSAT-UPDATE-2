"""Only run on the disposable local fixture. Restart parent.cjs after --write."""
from portal_login import ORIGIN,login,parent_page
from playwright.sync_api import sync_playwright,expect
from pathlib import Path
import sys
def uid(n):return '20000000-0000-4000-8000-%012d'%n
def url(c,n):return ORIGIN+'/api/learning/progress?class_id='+uid(c)+'&student_id='+uid(n)+'&family=1'
s=login('gia-su')
assert login().get(url(30,10)).status_code in [401,403]
assert s.get(url(30,12)).status_code==403
other=s.get(url(31,12)).json()
assert other['reviews'] and not other.get('items')
a=s.get(url(30,10)).json()
assert len(a['goals'])==2 and a['items'] and a['reviews']
print('PASS scope and offline student')
with sync_playwright() as w:
 b=w.chromium.launch(channel='msedge')
 p=b.new_page(viewport={'width':1360,'height':960})
 h=b.new_page()
 errors=[]
 for page in (p,h):
  page.set_default_timeout(40000)
  page.on('pageerror',lambda e:errors.append(str(e)[:120]))
  page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(('http://127.0.0.1:','file:')) else r.abort())
 expect.set_options(timeout=25000)
 parent_page(h)
 h.goto(ORIGIN+'/parents?student='+uid(10))
 p.goto(Path('.local/gia-su.html').resolve().as_uri())
 p.wait_for_url('**/tutor/dashboard')
 for page in (p,h):
  if page.get_by_text('Từ chối',exact=True).first.is_visible():page.get_by_text('Từ chối',exact=True).first.click()
 p.goto(ORIGIN+'/tutor/classes/'+uid(30))
 expect(p.locator('#students')).to_be_visible()
 p.get_by_role('link',name='Hồ sơ học tập · Minh Anh').click()
 p.get_by_role('button',name='Xem trước cho phụ huynh').click()
 view=p.locator('main [data-preview]')
 expect(view).to_contain_text('Mục tiêu thi')
 for item in a['items']:
  expect(view).to_contain_text(item['title'])
  expect(h.locator('#insights')).to_contain_text(item['title'])
 for g in a['goals']:
  expect(h.locator('#goal-'+g['ref']+' [data-score]')).to_have_attribute('data-score',str(g['score']))

 for field in ['summary_done','summary_blocker','summary_next']:
  expect(view).to_contain_text(a['reviews'][0][field])
  expect(h.locator('body')).to_contain_text(a['reviews'][0][field])
 for width in [320,390,1360]:
  p.set_viewport_size({'width':width,'height':950})
  assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
 view.screenshot(path='outputs/gia-su-dong-bo.png')
 print('PASS quick labels, review, both forecasts, mobile and desktop')
 if '--write' in sys.argv:
  p.get_by_role('button',name='Quay lại chỉnh sửa').click()
  def publish():
   p.get_by_role('button',name='Công bố cho phụ huynh').click()
   p.get_by_role('dialog').last.get_by_role('button',name='Công bố',exact=True).click()
   expect(p.get_by_text('Đã công bố.',exact=True)).to_be_visible()
   expect(p.get_by_role('button',name='Xem trước cho phụ huynh')).to_be_enabled()
  line=p.locator('details').filter(has=p.locator('summary').filter(has_text='Cấu trúc rẽ nhánh')).first
  line.locator('summary').first.click()
  line.locator('select').first.select_option('solid')
  reason='Minh chứng kiểm thử đồng bộ chủ đề.'
  line.locator('textarea').fill(reason)
  expect(p.get_by_text('Đã lưu nháp',exact=True)).to_be_visible()
  h.reload()
  expect(h.locator('body')).not_to_contain_text(reason)
  publish()
  h.reload()
  expect(h.locator('body')).to_contain_text(reason)
  line.locator('summary').first.click()
  line.get_by_text('Thu hồi đánh giá').click()
  publish()
  h.reload()
  expect(h.locator('body')).not_to_contain_text(reason)
  print('PASS assessment draft, publish, retract')
  for g,title in zip(a['goals'],['Thi vào lớp 10 chuyên Tin','Học sinh giỏi Tin học cấp tỉnh']):
   ref=g['ref']
   line=p.locator('details').filter(has=p.locator('summary').filter(has_text=title)).first
   line.locator('summary').first.click()
   note='Nhận xét thử riêng mục tiêu '+ref[-2:]
   line.locator('textarea').fill(note)
   publish()
   h.reload()
   expect(h.locator('#goal-'+ref)).to_contain_text(note)
   expect(h.locator('#exam-goals article[id^=goal-]')).to_have_count(2)
  print('PASS both goals edited independently')
 assert not errors,errors
 b.close()
