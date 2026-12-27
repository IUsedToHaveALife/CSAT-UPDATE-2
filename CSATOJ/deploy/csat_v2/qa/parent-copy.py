from portal_login import login, parent_page
from pathlib import Path
import sys
from playwright.sync_api import sync_playwright, expect

from portal_login import ORIGIN as base
url=base+'/parents'
out=Path('outputs')
with sync_playwright() as playwright:
    browser=playwright.chromium.launch(channel='msedge')
    p=browser.new_page(viewport=dict(width=1440,height=1160))
    parent_page(p)
    p.route('**/*',lambda r:r.continue_() if r.request.url.startswith(base+'/') else r.abort())
    p.set_default_timeout(20000)
    p.goto(url,wait_until='domcontentloaded')
    p.get_by_role('button',name='Từ chối',exact=True).click()
    ribbon=p.locator('.fb-ribbon a')
    def capture(name,selector='.fb-board'):
        p.evaluate('document.fonts.ready')
        p.locator(selector).screenshot(caret='initial',path=str(out/('gia-dinh-'+name+'.png')),style='nextjs-portal,.parent-topbar,body>header,header:has(nav),.parent-sidebar{visibility:hidden!important}')
    def narrow(name):
        for w in (320,390):
            p.set_viewport_size(dict(width=w,height=1050))
            assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'), (name,w)
            if w==390:capture(name+'-mobile')
        p.set_viewport_size(dict(width=1440,height=1160))
    expect(ribbon).to_have_count(3)
    capture('duyet','.family-home')
    for number in [10,12]:
        p.goto(url+'?student=20000000-0000-4000-8000-'+str(number).zfill(12),wait_until='domcontentloaded')
        expect(p.locator('#insights')).to_be_visible()
        expect(p.locator('#development')).to_have_count(0)
        expect(p.locator('#parent-navigation a[href="#development"]')).to_have_count(0)
        expect(p.locator('.lesson-dialog')).to_have_count(0)
        expect(p.locator('#attendance')).not_to_contain_text('Nội dung chưa công bố')
        if number==10:
            expect(p.locator('.parent-active-number')).to_have_text('1',timeout=15000)
            expect(p.locator('.eg-level')).to_have_text(['Gần mục tiêu']*2)
            expect(p.locator('.eg-specialized [data-score]')).to_have_attribute('data-score','5.47')
            expect(p.locator('.eg-competition [data-score]')).to_have_attribute('data-score','10.49')
            expect(p.locator('.eg-bench').first).to_be_hidden()
            capture('muc-tieu','#exam-goals')
            capture('nhan-xet','#insights')
            capture('buoi-hoc','#attendance')
            p.locator('.lesson-open:not([data-contests="0"])').first.click()
            expect(p.locator('.lesson-dialog .ch-card').first).to_be_visible()
            p.keyboard.press('Escape')
        else:
            expect(p.locator('.parent-active-days')).to_contain_text('Chưa liên kết tài khoản',timeout=15000)
            expect(p.locator('#insights a')).to_be_visible()
            p.locator('#insights a').click()
            expect(p.locator('#reviews article').first).to_be_visible()
            expect(p.locator('#attendance select')).to_have_count(0)
        for width in (320,390,1440):
            p.set_viewport_size(dict(width=width,height=1180))
            assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),(number,width)
            if width==390:
                capture('ho-so-'+str(number),'#overview')
                if number==10:capture('thi-mobile','.eg-specialized')
    print('PASS parent copy')
    browser.close()
