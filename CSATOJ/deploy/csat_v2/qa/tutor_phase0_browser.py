"""Run on local synthetic data. --write uses the unreviewed Student B in class 30."""
import sys
from datetime import date
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
from portal_login import ORIGIN
def uid(n):return '20000000-0000-4000-8000-%012d'%n
w=sync_playwright().start()
b=w.chromium.launch(channel='msedge')
p=b.new_page(viewport={'width':1440,'height':950})
p.route('**/*',lambda r:r.continue_() if r.request.url.startswith(('http://127.0.0.1:','file:')) else r.abort())
p.set_default_timeout(30000)
errors=[]
p.on('pageerror',lambda e:errors.append(str(e)[:160]))
p.on('response',lambda r:errors.append((r.status,r.url.split('?')[0])) if r.status>=400 else None)
p.goto(Path('.local/gia-su.html').resolve().as_uri(),wait_until='domcontentloaded')
p.wait_for_url('**/tutor/dashboard')
p.wait_for_timeout(1800)
if p.get_by_text('Từ chối',exact=True).first.is_visible():p.get_by_text('Từ chối',exact=True).first.click()
def goto(path):p.goto(ORIGIN+path,wait_until='domcontentloaded')

expect.set_options(timeout=20000)
month=date.today().strftime('%Y-%m')
def label(text):return p.get_by_role('button',name=text,exact=True)
def review(c,n):
    goto('/tutor/reviews')
    p.locator('a[href*="/students/'+uid(n)+'/review?month='+month+'"]').first.click()
    p.wait_for_url('**/classes/'+uid(c)+'/students/'+uid(n)+'/review?month='+month)
    expect(p.locator('#summary_done')).to_be_visible()

def check_profile(n,name):
    expect(p.locator('h1').filter(has_text='Hồ sơ học sinh')).to_contain_text(name)
    expect(p.get_by_role('tab',name='Học phí',exact=True)).to_have_count(0)
    for tab in ['Lớp học','Nhận xét','Điểm danh']:
        control=p.get_by_role('tab',name=tab,exact=True)
        control.click()
        expect(control).to_have_attribute('aria-selected','true')
        expect(p.get_by_role('tabpanel')).to_be_visible()
    assert p.url.split('?')[0].endswith('/tutor/students/'+uid(n))

# Compile the dynamic routes before clicking links in the Next development server.
for path in ['/tutor/classes/'+uid(30),'/tutor/students/'+uid(10),
             '/tutor/classes/'+uid(31)+'/students/'+uid(12)+'/review?month='+month]:
    assert p.request.get(ORIGIN+path,timeout=45000,max_redirects=0).status==200
goto('/tutor/classes')
p.locator('a[href="/tutor/classes/'+uid(30)+'"]').first.click()
p.get_by_role('link',name='Học sinh',exact=True).click()
p.get_by_role('link',name='Minh Anh',exact=True).click()
check_profile(10,'Minh Anh')
p.reload()
expect(p.locator('h1').filter(has_text='Hồ sơ học sinh')).to_contain_text('Minh Anh')
print('PASS class list -> class -> Minh Anh, all 4 tabs, reload')
review(31,12)
expect(p.locator('#review-editor-heading')).to_contain_text('Đức Anh')
expect(p.locator('#summary_done')).to_have_value('Con đã tự nhập hai số và in được tổng bằng C++.')
expect(label('Đã gửi nhận xét')).to_be_disabled()
p.reload()
expect(p.locator('#summary_done')).to_be_disabled()
print('PASS monthly queue -> published review, reload, locked')
for width in (390,320,1360):
    p.set_viewport_size({'width':width,'height':980})
    p.wait_for_timeout(300)
    expect(p.locator('#summary_done')).to_be_visible()
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'), ('review',width)
goto('/tutor/students/'+uid(12))
check_profile(12,'Đức Anh')
for width in (390,320,1360):
    p.set_viewport_size({'width':width,'height':980})
    p.wait_for_timeout(300)
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'), ('profile',width)
review(30,11)
expect(p.locator('#review-editor-heading')).to_contain_text('Student B')
expect(p.locator('#summary_done')).to_be_editable()
if '--write' in sys.argv:
    expect(p.locator('#summary_done')).to_have_value('')
    expect(p.get_by_text('Bản nháp đang mở',exact=True)).to_have_count(0)
    def saving(r):
        return r.url.endswith('/api/tutor/reviews') and r.request.method=='POST'
    with p.expect_response(saving) as pending:
        p.locator('#summary_done').fill('Kiểm thử tự lưu trên bản mẫu.')
    assert pending.value.ok,pending.value.text()[:140]
    expect(p.get_by_text('Đã lưu bản nháp.',exact=False).first).to_be_visible()
    p.reload()
    expect(p.locator('#summary_done')).to_have_value('Kiểm thử tự lưu trên bản mẫu.')
    p.locator('#summary_blocker').fill('Cần ôn lại điều kiện.')
    p.locator('#summary_next').fill('Luyện thêm hai bài.')
    with p.expect_response(saving) as result:
        label('Gửi nhận xét').click()
    assert result.value.ok,result.value.text()[:140]
    expect(label('Đã gửi nhận xét')).to_be_disabled()
    p.reload()
    expect(label('Đã gửi nhận xét')).to_be_disabled()
    print('PASS autosave draft, reload, publish and reload')
assert not errors,errors
print('PASS no unexpected HTTP or browser errors')
b.close()
w.stop()
