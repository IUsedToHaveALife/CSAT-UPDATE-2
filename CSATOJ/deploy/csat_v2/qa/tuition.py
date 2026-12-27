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
    ribbon.nth(1).click()
    board=p.locator('#family-fees')
    expect(board.locator('.fb-account')).to_have_count(2,timeout=15000)
    expect(board.locator('.fb-money dd').nth(2)).to_contain_text('190.000')
    expect(board.locator('.fb-estimate strong')).to_contain_text('200.000')
    expect(board.locator('.tu-due')).to_contain_text('Sắp đến hạn')
    capture('hoc-phi-moi')
    narrow('hoc-phi-moi')
    board.locator('.fb-account > summary').last.click()
    board.locator('.tu-bill > summary').last.click()
    expect(board.locator('.tu-line:visible')).to_have_count(2)
    expect(board.locator('.tu-line:visible').first).to_contain_text('Vắng · không thu')
    expect(board.locator('.tu-line:visible').last).to_contain_text('90.000')
    capture('doi-soat')
    narrow('doi-soat')
    select=p.get_by_label('Kỳ học phí')
    select.select_option('2026-06')
    expect(board.locator('.fb-money dd').nth(2)).to_contain_text('0 ₫')
    expect(board.locator('.fb-estimate strong')).to_contain_text('100.000')
    select.select_option('')
    ribbon.last.click()
    notice=p.locator('[data-kind=tuition]')
    expect(notice).to_have_count(1)
    expect(notice).to_contain_text('190.000')
    expect(notice).to_contain_text('Minh Anh')
    expect(notice).to_contain_text('Đức Anh')
    capture('nhac-phi')
    notice.locator('a').click()
    expect(board).to_be_visible()
    for n,amount in [(10,'100.000'),(12,'90.000')]:
        p.goto(url+'?student=20000000-0000-4000-8000-'+str(n).zfill(12)+'#tuition',wait_until='domcontentloaded')
        bill=p.locator('#tuition')
        expect(bill.locator('.fb-money dd').nth(2)).to_contain_text(amount)
        bill.locator('.tu-bill > summary').first.click()
        expect(bill.locator('.tu-line').first).to_be_visible()
        capture('hoc-phi-'+str(n),'#tuition')
        for w in [320,390]:
            p.set_viewport_size(dict(width=w,height=1100))
            assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
        p.set_viewport_size(dict(width=1440,height=1160))
    print('PASS family totals, date filter, individual bills, merged reminder and mobile layout')
    browser.close()
