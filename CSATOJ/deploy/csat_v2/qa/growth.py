from portal_login import login, parent_page
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

from portal_login import ORIGIN as base
staff='http://127.0.0.1:3118'
def profile(num):
    return base+'/parents?student=20000000-0000-4000-8000-'+str(num).zfill(12)

with sync_playwright() as pw:
    browser=pw.chromium.launch(channel='msedge')
    page=browser.new_page(viewport=dict(width=1366,height=1080))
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
        expect(page.locator('#growth table')).to_have_count(1)
        expect(page.locator('#growth table')).to_be_visible()
        expect(page.locator('#growth tr').filter(has_text='Buổi có mặt')).to_have_count(1)
        expect(page.locator('#growth')).to_contain_text('Chủ đề đã nắm vững')
        expect(page.locator('#growth figure,.growth-trials')).to_have_count(0)
        expect(page.get_by_text('Xem số liệu học tập tổng hợp và thi thử')).to_have_count(0)
        expect(page.locator('#parent-navigation a[href="#growth"]')).to_have_count(1)
        print(page.locator('#growth').inner_text())
        if child==10:
            expect(page.locator('.growth-timing')).to_have_count(2)
            expect(page.locator('.growth-timing strong')).to_have_text(['Thi thử đạt 6/10','Thi thử đạt 11/20'])
            expect(page.locator('#growth tr').filter(has_text='Bài đúng / bài đã làm')).to_contain_text('11/21',timeout=30000)
            print(page.locator('.growth-timing').all_inner_texts())
            expect(page.locator('.eg-specialized [data-score]')).to_have_attribute('data-score','5.47')
            expect(page.locator('.eg-competition [data-score]')).to_have_attribute('data-score','10.49')
            expect(page.locator('#exam-goals .eg-trials')).to_have_count(2)
            for card in page.locator('#exam-goals .eg-card').all():
                card.locator('.eg-trials summary').click()
                expect(card.locator('figcaption').filter(has_text='Điểm thi thử')).to_have_count(1)
                assert card.locator('figcaption').filter(has_text='Dự báo theo tuần').count()<=1
                expect(card.locator('details:not(.eg-trials) figure')).to_have_count(0)
            for removed in ['Làm tốt','Cần ôn','Kiến thức tính đến','Con có tự làm được bài','Chưa đủ bài']:
                expect(page.locator('#growth')).not_to_contain_text(removed)
            capture('#exam-goals','tien-do-thi')
        else:
            expect(page.locator('#growth tr').filter(has_text='Ngày có bài được chấm')).to_contain_text('—')
            expect(page.locator('#growth tr').filter(has_text='Chủ đề đã nắm vững')).to_contain_text('1/2')
            expect(page.locator('.growth-timing,.growth-trials')).to_have_count(0)
        name='tien-bo-'+('minh-anh' if child==10 else 'duc-anh')
        capture('#growth',name)
        for width in (320,390):
            page.set_viewport_size(dict(width=width,height=1350))
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
            assert page.locator('#growth,.growth-timing,.parent-feedback-labels').evaluate_all('els=>els.every(el=>el.scrollWidth<=el.clientWidth+1)')
            if width==390:capture('#growth',name+'-mobile')
        page.set_viewport_size(dict(width=1366,height=1080))
    page.goto(base+'/parents?demo=0')
    picker=page.get_by_label('Chọn lớp',exact=True)
    expect(picker).to_be_visible()
    expect(page.locator('#growth table')).to_have_count(1)
    expect(page.locator('#growth')).not_to_contain_text('Tất cả các lớp')
    row=page.locator('#growth tr').filter(has_text='Buổi có mặt')
    expect(row).to_contain_text('6/6')
    assert picker.bounding_box()['y']<page.locator('#insights').bounding_box()['y']
    first_path=page.locator('#roadmap h2').inner_text()
    picker.select_option(index=1)
    expect(row).to_contain_text('4/6')
    expect(page.locator('#insights')).to_contain_text('Nghỉ nhiều')
    expect(page.locator('#roadmap h2')).not_to_have_text(first_path)
    expect(page.locator('#development')).to_contain_text('Luyện thi chuyên Tin')
    picker.select_option(index=0)
    expect(row).to_contain_text('6/6')
    page.goto(base+'/parents?demo=1')
    expect(picker).to_have_count(0)
    page.goto(profile(10)+'&month=2026-06#attendance')
    expect(page.locator('#attendance')).to_be_visible()
    page.goto(profile(10)+'&preview=legacy')
    expect(page.locator('#growth')).to_be_visible(timeout=18000)
    page.goto(Path('.local/gia-su-dong-hanh.html').resolve().as_uri())
    expect(page.locator('#warnings')).to_contain_text('Chưa có cảnh báo cần duyệt')
    print('Edge OK')
    browser.close()
