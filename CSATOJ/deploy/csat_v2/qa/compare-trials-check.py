from pathlib import Path
import json, subprocess
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as pw:
    browser=pw.chromium.launch(channel='msedge')
    page=browser.new_page(viewport={'width':1080,'height':1210})
    page.goto(Path('outputs/minh-anh-doi-chieu.html').resolve().as_uri())
    expect(page.locator('.hero')).to_contain_text('5,22')
    expect(page.locator('.item')).to_have_count(21)
    expect(page.locator('.pass')).to_have_count(6)
    page.screenshot(path='outputs/minh-anh-doi-chieu.png',full_page=True)
    page.locator('button').first.click()
    expect(page.locator('.hero')).to_contain_text('5,30')
    expect(page.locator('.lesson').first).to_contain_text('Xử lý xâu')
    for w in (320,390):
        page.set_viewport_size(dict(width=w,height=800))
        page.locator('#all summary').first.click()
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    page.set_viewport_size(dict(width=1170,height=1200))
    # GET from the real QA server. Redirect writes to the isolated copy.
    fake={}
    def handle(route):
        if route.request.method=='POST':
            payload=route.request.post_data_json
            result=subprocess.run(['node','deploy/csat_v2/qa/trial-form-test.cjs'],input=json.dumps(payload),encoding='utf8',capture_output=True)
            if result.returncode:
                print(result.stderr[:500])
                return route.abort()
            fake.update(json.loads(result.stdout))
            return route.fulfill(json=fake['settings'])
        if fake:
            return route.fulfill(json=fake)
        route.continue_()
    page.route('**/exams',handle)
    page.goto(Path('.local/gia-su-muc-tieu.html').resolve().as_uri())
    expect(page.locator('.pick option')).to_have_count(3)
    card=page.locator('article').first
    for i in range(2):
        card.locator('.pick').select_option(str(i))
        trial=card.locator('.trial').last
        trial.locator('input').first.fill(['2026-12-19','2026-12-20'][i])
        trial.locator('input').last.check()
        labels=card.locator('.paper-info').last.locator('label')
        for row in labels.all():
            if row.inner_text().startswith(('C1 S1','C2 S1','C3 S1')):
                row.locator('select').select_option('pass')
        assert float(trial.locator('input').nth(1).input_value())==[4,4.9][i]
    page.locator('#reason').fill('Kiểm tra trên bản sao cục bộ')
    page.locator('button[type=submit]').click()
    expect(page.locator('#teaching details')).to_have_count(2)
    expect(page.locator('#teaching details').first).to_contain_text('Đánh dấu giá trị')
    page.locator('#teaching').screenshot(path='outputs/minh-anh-de-xuat.png')
    page.set_viewport_size(dict(width=320,height=900))
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    print('PASS two score comparisons, 21 groups, private tutor recommendations after isolated save, mobile')
    browser.close()
