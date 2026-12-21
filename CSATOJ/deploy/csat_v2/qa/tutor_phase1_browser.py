"""Local QA only. Exercise tutor navigation without making any financial changes."""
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

expect.set_options(timeout=25000)
bar=p.locator('#nav-container')
links=bar.locator('#nav-list a')
account=p.get_by_role('button',name='Tài khoản của Gia sư mẫu')
menu=p.get_by_role('menu')
main=p.locator('main.tutor-content')
def navigate(label):
    links.get_by_text(label,exact=True).click()

def active(label):
    expect(links).to_have_text(['Trang chủ','Lớp giảng dạy','Tài chính'])
    expect(bar.locator('#nav-list a[aria-current]')).to_have_text(label)

def width(n):
    p.set_viewport_size({'width':n,'height':900})
    p.wait_for_timeout(300)
    assert p.evaluate("document.documentElement.scrollWidth<=innerWidth"),(n,p.url)
    for el in [*links.all(),account]:
        box=el.bounding_box()
        assert box and box['x']>=0 and box['x']+box['width']<=n,(n,box)

def capture(name,height):
    p.mouse.move(0,300)
    p.wait_for_timeout(300)
    p.screenshot(path='outputs/'+name+'.png',clip={'x':0,'y':0,'width':p.viewport_size['width'],'height':height})

def check_menu():
    account.click()
    expect(menu).to_be_visible()
    expect(menu.get_by_role('menuitem')).to_have_text(['Hồ sơ của tôi','Đăng xuất'])
    p.wait_for_timeout(250)
    rect=bar.bounding_box()
    assert menu.bounding_box()['y']>=rect['y']+rect['height']
    p.keyboard.press('Escape')
    expect(menu).not_to_be_visible()
    expect(account).to_be_focused()

active('Trang chủ')
check_menu()
navigate('Lớp giảng dạy')
enter=main.get_by_role('link',name='Vào lớp Luyện thi chuyên Tin')
expect(enter).to_be_visible()
active('Lớp giảng dạy')
width(1360)
capture('gia-su-dieu-huong',500)
for n in (930,761,760,414,391,390,320):
    width(n)
    box=enter.bounding_box()
    assert box['x']+box['width']<=n
capture('gia-su-lop-mobile',785)
check_menu()
account.click()
capture('gia-su-tai-khoan',330)
p.mouse.click(5,450)
expect(menu).not_to_be_visible()
enter.click()
main.locator('a[href$="?section=oj"]').first.click()
expect(main.get_by_text('Bài tập trên OJ',exact=True)).to_be_visible()
active('Lớp giảng dạy')
main.get_by_role('link',name='Về lớp học').click()
main.get_by_role('link',name='Nhận xét tháng').click()
expect(main.get_by_text('Minh Anh',exact=True).first).to_be_visible()
expect(main.get_by_text('Đức Anh',exact=True)).to_have_count(0)
active('Lớp giảng dạy')
print('PASS 3 links, avatar, keyboard, touch widths, classes, CSATOJ and monthly reviews')

navigate('Tài chính')
tabs=p.get_by_role('navigation',name='Tài chính')
expect(tabs.locator('[aria-current]')).to_have_text('Thu học phí')
expect(main.get_by_text('Chưa có chứng từ',exact=False)).to_be_visible()
active('Tài chính')
width(320)
tabs.get_by_text('Bảng lương').click()
expect(main.get_by_text('Thực nhận',exact=False).first).to_be_visible()
expect(tabs.locator('[aria-current]')).to_have_text('Bảng lương')
active('Tài chính')
width(320)
width(1360)
capture('gia-su-tai-chinh',615)
p.reload()
expect(tabs.locator('[aria-current]')).to_have_text('Bảng lương')
expect(main.get_by_text('Thực nhận',exact=False).first).to_be_visible()
tabs.get_by_text('Thu học phí').click()
p.wait_for_url('**/tutor/payments')
expect(main.get_by_text('Chưa có chứng từ',exact=False)).to_be_visible()
p.go_back()
p.wait_for_url('**/tutor/salary')
expect(main.get_by_text('Thực nhận',exact=False).first).to_be_visible()
print('PASS finance, mobile, salary data, back, reload')
account.click()
menu.get_by_text('Hồ sơ của tôi').click()
expect(p.locator('#tutor-introduction')).to_be_visible()
expect(menu).not_to_be_visible()
expect(bar.locator('#nav-list a[aria-current]')).to_have_count(0)
assert not errors,errors
account.click()
menu.get_by_text('Đăng xuất').click()
p.wait_for_url('**/login?role=tutor')
assert p.request.get(ORIGIN+'/api/tutor/profile').status==401
print('PASS profile and logout')
b.close()
w.stop()
