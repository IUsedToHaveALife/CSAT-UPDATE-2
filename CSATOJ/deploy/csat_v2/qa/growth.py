from portal_login import login, parent_page
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

base='http://127.0.0.1:3116'
staff='http://127.0.0.1:3118'
def profile(num):
    return base+'/parents?student=20000000-0000-4000-8000-'+str(num).zfill(12)

with sync_playwright() as pw:
    browser=pw.chromium.launch(channel='msedge')
    page=browser.new_page(viewport=dict(width=1440,height=1080))
    parent_page(page)
    page.route('**/*',lambda r:r.continue_() if r.request.url.startswith((base,staff,'file:')) else r.abort())
    page.set_default_timeout(30000)
    def capture(selector,name):
        page.evaluate('document.fonts.ready')
        page.locator(selector).screenshot(caret='initial',path='outputs/'+name+'.png',style='body *:not(:has(#parent-main)):not(#parent-main):not(#parent-main *) {visibility:hidden!important}')
    for child in [10,12]:
        page.goto(profile(child)+'#growth',wait_until='domcontentloaded')
        if child==10:
            page.get_by_role('button',name='Từ chối',exact=True).click()
        expect(page.locator('#growth')).to_be_visible(timeout=18000)
        expect(page.locator('#reviews article').first).to_be_visible()
        expect(page.locator('#reviews + section.parent-card > h2.text-lg')).to_have_count(0)
        expect(page.locator('#growth table')).to_be_hidden()
        progress=page.locator('#growth .parent-feedback-labels')
        attendance=page.locator('#attendance .parent-feedback-labels')
        expect(progress.locator('li')).to_have_count(2 if child==10 else 1)
        expect(attendance).to_have_text('Đi học đầy đủ' if child==10 else 'Đã đi học lại sau buổi vắng')
        expect(page.locator('.parent-feedback-labels :is(details,button,a,p)')).to_have_count(0)
        if child==10:
            expect(progress).to_contain_text('Điểm tăng liên tiếp')
            capture('#attendance','nhan-diem-danh')
        else:
            capture('#growth','nhan-tien-bo-duc-anh')
        expect(page.locator('.growth-alerts')).to_have_count(0)
        if child==10:capture('#growth','tien-bo-gon')
        page.locator('.growth-more summary').click()
        expect(page.locator('#growth table')).to_be_visible()
        expect(page.locator('#parent-navigation a[href="#growth"]')).to_have_count(1)
        print(page.locator('#growth').inner_text())
        if child==10:
            expect(page.locator('.growth-timing')).to_have_count(2)
            expect(page.locator('.growth-timing strong')).to_have_text(['Thi thử đạt 6/10','Thi thử đạt 11/20'])
            expect(page.locator('#growth tbody tr').last).to_contain_text('13/24')
            print(page.locator('.growth-timing').all_inner_texts())
            expect(page.locator('.eg-specialized [data-score]')).to_have_attribute('data-score','5.47')
            expect(page.locator('.eg-competition [data-score]')).to_have_attribute('data-score','10.49')
            expect(page.locator('.growth-trials a')).to_have_count(2)
            for removed in ['Làm tốt','Cần ôn','Kiến thức tính đến','Con có tự làm được bài','Chưa đủ bài']:
                expect(page.locator('#growth')).not_to_contain_text(removed)
            capture('#exam-goals','tien-do-thi')
        else:
            expect(page.locator('#growth')).to_contain_text('Chưa có dữ liệu luyện bài')
            expect(page.locator('#growth tbody tr').last).to_contain_text('1/2')
            expect(page.locator('.growth-timing,.growth-trials')).to_have_count(0)
        name='tien-bo-'+('minh-anh' if child==10 else 'duc-anh')
        capture('#growth',name)
        for width in (320,390):
            page.set_viewport_size(dict(width=width,height=1350))
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
            assert page.locator('#growth,.growth-timing,.parent-feedback-labels').evaluate_all('els=>els.every(el=>el.scrollWidth<=el.clientWidth+1)')
            if width==390:capture('#growth',name+'-mobile')
        page.set_viewport_size(dict(width=1440,height=1080))
    page.goto(profile(10)+'&month=2026-06#attendance')
    expect(page.locator('#attendance .parent-feedback-labels')).to_have_text('Vắng buổi gần nhất')
    page.goto(profile(10)+'&preview=legacy')
    expect(page.locator('#growth,.growth-timing')).to_have_count(0)
    page.goto(Path('.local/gia-su-dong-hanh.html').resolve().as_uri())
    expect(page.locator('#warnings')).to_contain_text('Chưa có cảnh báo cần duyệt')
    print('Edge OK')
    browser.close()
