from portal_login import ORIGIN
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
import requests

with sync_playwright() as p:
    b = p.chromium.launch(channel='msedge')
    page = b.new_page(viewport=dict(width=1440, height=1200))
    page.set_default_timeout(40000)
    page.on('pageerror', lambda e: print(str(e)[:120]))
    page.goto(ORIGIN + '/parents?preview=new#exam-goals',wait_until='domcontentloaded')
    goals = page.locator('#exam-goals')
    expect(goals.locator('.eg-card')).to_have_count(2,timeout=38000)
    print(goals.inner_text()[:900])
    expect(goals.locator('.eg-task')).to_have_count(6)
    for el in goals.locator('.eg-depth summary').all():
        el.click()
    page.evaluate('document.fonts.ready')
    # Crop the card without unrelated fixed page navigation and consent overlays.
    page.evaluate("""() => {for(const node of document.querySelectorAll('body *')){
        if (!node.closest('#exam-goals') && !node.querySelector('#exam-goals') &&
            ['fixed','sticky'].includes(getComputedStyle(node).position))node.style.visibility='hidden';
    }}""")
    goals.screenshot(path='outputs/minh-anh-subtasks.png')
    assert 'đã được sửa đúng' not in page.content()
    assert requests.get('http://127.0.0.1:3118/controls',timeout=4).status_code==403
    expect(goals.locator('.eg-specialized [data-score]')).to_have_attribute('data-score','5.47')
    expect(goals.locator('.eg-competition [data-score]')).to_have_attribute('data-score','10.49')
    for el in goals.locator('.eg-depth:nth-of-type(3) summary').all():
        el.click()
    goals.locator('.eg-specialized').screenshot(path='outputs/minh-anh-chuyen.png')
    print(goals.locator('.eg-specialized').inner_text()[:1800])
    for width in (390,320):
        page.set_viewport_size(dict(width=width,height=1000))
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    staff=b.new_page(viewport=dict(width=1200,height=1200))
    staff.goto(Path('.local/gia-su-muc-tieu.html').resolve().as_uri())
    panel=staff.locator('#depth')
    expect(panel.locator('.analysis')).to_have_count(2)
    panel.screenshot(path='outputs/minh-anh-gia-su.png')
    card=panel.locator('.analysis').first
    for index in [0,1,2,3,4]:
        card.locator('input').nth(index).check()
    expect(card.locator('.trialScore')).to_contain_text('Thiếu 0,6')
    card.locator('input').nth(6).check()
    expect(card.locator('.trialScore')).to_contain_text('Vượt 0,3')
    card.screenshot(path='outputs/minh-anh-thu-diem.png')
    card.locator('button').click()
    assert 'examqa2' in staff.locator('[data-id=note]').first.input_value()
    for a in card.locator('a').all():
        assert requests.get(a.get_attribute('href'),timeout=8).status_code==200
    print(panel.inner_text()[:700])
    staff.set_viewport_size(dict(width=320,height=900))
    assert staff.evaluate('document.documentElement.scrollWidth<=innerWidth')
    b.close()
