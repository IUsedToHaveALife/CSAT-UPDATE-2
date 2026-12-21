"""Smoke-test a generated comparison without accessing the internet or persisting a real grade."""
import json,sys
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
folder=Path(sys.argv[1] if len(sys.argv)>1 else 'outputs/month-quality-9-final').resolve()
count=len(json.loads((folder/'metrics.json').read_text(encoding='utf8')))
with sync_playwright() as w:
    browser=w.chromium.launch(channel='msedge',args=['--disable-gpu'])
    page=browser.new_page(locale='vi-VN',viewport={'width':1360,'height':900})
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('request',lambda r:errors.append('unexpected network') if not r.url.startswith(('blob:','file:')) else None)
    page.goto((folder/'index.html').as_uri())
    expect(page.locator('#cards article')).to_have_count(count)
    page.locator('#toggle').click()
    assert 'Qwen' not in page.locator('body').inner_text()
    assert not page.locator('#summary').is_visible()
    for name,n in [('rank',8),('rules',15),('repeat',4),('edit',9),('all',36)]:
        page.locator('#filter').select_option(name)
        expect(page.locator('details')).to_have_count(n)
    page.locator('#expand').click()
    for width in (320,390,1360):
        page.set_viewport_size({'width':width,'height':900})
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
    page.locator('#filter').select_option('edit')
    page.locator('select.grade').first.select_option('ok')
    expect(page.locator('#progress')).to_contain_text('Đã chấm 1/')
    page.reload()
    expect(page.locator('#progress')).to_contain_text('Đã chấm 1/')
    with page.expect_download() as dl:
        page.locator('#download').click()
    assert list(json.loads(dl.value.path().read_text(encoding='utf8'))['grades'].values())==['ok']
    graded=page.locator('select.grade:has(option[value="ok"]:checked)')
    expect(graded).to_have_count(1)
    graded.select_option('')
    expect(page.locator('#progress')).to_contain_text('Đã chấm 0/')
    for width in (320,390,1360):
        page.set_viewport_size({'width':width,'height':900})
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
    page.evaluate('window.scrollTo(0,0)')
    page.screenshot(path=str(folder/'overview.png'))
    page.locator('#toggle').click()
    page.locator('#filter').select_option('edit')
    page.screenshot(path=str(folder/'blind.png'))
    page.goto((folder/'blind.html').as_uri())
    assert 'Qwen' not in page.locator('body').inner_text() and not page.locator('#summary').is_visible()
    assert not errors,errors
    browser.close()
print('PASS offline comparison, filters, blind review, save, export, 320/390/1360')
