from portal_login import login, parent_page
"""Exercise the synthetic tutor controls and confirm isolation from the family view."""
import json
from pathlib import Path

import requests
from playwright.sync_api import expect, sync_playwright

from portal_login import ORIGIN as host
view = host + '/parents?student=20000000-0000-4000-8000-000000000010&preview=new'
s = requests.Session()
s.trust_env = False
assert s.get('http://127.0.0.1:3118/controls', timeout=8).status_code == 403
assert s.get(host + '/api/local/companion', timeout=20).status_code == 404
cfg = Path('.local/companion') / json.loads(Path('.local/csat-qa.json').read_text())['instance']
settings = json.loads((cfg / 'settings.json').read_text())
assert not settings['decisions'] and not settings['batches'][0]['exempt'], 'Run only against an untouched QA setup.'
with sync_playwright() as p:
    b = p.chromium.launch(channel='msedge')
    staff, parent = b.new_page(), b.new_page()
    parent_page(parent)
    for page in [staff, parent]:
        page.set_default_timeout(15000)
        page.route('**/*', lambda r: r.continue_() if r.request.url.startswith(('http://127.0.0.1:', 'file:')) else r.abort())
    staff.goto(Path('.local/gia-su-dong-hanh.html').resolve().as_uri())
    expect(staff.locator('main')).to_be_visible()
    expect(staff.locator('#tasks select')).to_have_count(3)
    expect(staff.locator('#card option')).to_have_count(67)
    assert staff.locator('#reason').evaluate('e=>!e.checkValidity()')
    def save(card, action='hide'):
        staff.locator('#card').select_option(str(card))
        staff.locator('#action').select_option(action)
        staff.locator('#reason').fill('Ghi chú thử riêng của gia sư')
        with staff.expect_response(lambda r: '/controls' in r.url and r.request.method == 'POST') as response:
            staff.locator('button').click()
        assert response.value.status == 200
        expect(staff.locator('#reason')).to_have_value('')
        expect(staff.locator('output')).to_contain_text('Đã lưu')
        parent.goto(view,wait_until='domcontentloaded')
        expect(parent.locator('#family-support')).to_be_visible()
        assert 'Ghi chú thử riêng' not in parent.content()
    save(3)
    panel = parent.locator('#family-support')
    expect(panel).not_to_contain_text('Ở bài 2, con còn vướng bước nào?')
    expect(parent.locator('#insights')).not_to_contain_text('Con đã nộp đủ bài, còn một bài cần sửa')
    print('PASS hide with reason, no private notes exposed')
    save(3,'clear')
    expect(panel).to_contain_text('Ở bài 2, con còn vướng bước nào?')
    save(13,'pin')
    expect(panel).to_contain_text('hai buổi ngắn')
    expect(parent.locator('#insights h3')).to_have_count(2)
    print('PASS pin, suppress duplicate habit')
    save(13,'clear')
    staff.locator('#tasks select').nth(1).select_option('exempt')
    save(0)
    expect(panel).to_contain_text('2/2')
    expect(panel).not_to_contain_text('Cần sửa')
    staff.locator('#tasks select').nth(1).select_option('required')
    save(0)
    expect(panel).to_contain_text('3/3')
    print('PASS task exemption and restore')
    staff.locator('#focus').select_option('A04')
    staff.locator('#next').fill(staff.locator('#due').input_value())
    save(7,'approve')
    expect(panel).to_contain_text('Để con theo kịp bài mới')
    expect(parent.locator('#insights')).to_contain_text('Gia sư xác nhận')
    expect(parent.locator('.parent-active-number')).to_have_text('1')
    panel.screenshot(caret='initial',path='outputs/family-tutor.png')
    staff.locator('#focus').select_option('A03')
    staff.locator('#next').fill('')
    save(7,'clear')
    expect(panel).to_contain_text('Ở bài 2, con còn vướng bước nào?')
    expect(panel).not_to_contain_text('Để con theo kịp bài mới')
    print('PASS tutor approval, scope and restore')
    b.close()
final = json.loads((cfg / 'settings.json').read_text())
assert {k:v for k,v in settings.items() if k!='version'} == {k:v for k,v in final.items() if k in settings and k!='version'}

