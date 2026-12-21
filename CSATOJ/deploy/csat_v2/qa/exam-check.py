from portal_login import login, parent_page
"""Run after browser.py parent-correct on the synthetic loopback fixture."""
from pathlib import Path
import json

from playwright.sync_api import expect, sync_playwright
import requests

url = 'http://127.0.0.1:3116/parents?student=20000000-0000-4000-8000-000000000010&preview=new#exam-goals'
staff_url = 'http://127.0.0.1:3118'
assert requests.get(staff_url + '/exams', timeout=5).status_code == 403
cfg = Path('.local/companion') / json.loads(Path('.local/csat-qa.json').read_text())['instance']
initial = json.loads((cfg / 'exams.json').read_text())
assert all(g['visible'] and not g['note'] for g in initial['goals'])
with sync_playwright() as p:
    b = p.chromium.launch(channel='msedge')
    staff = b.new_page()
    parent = b.new_page(viewport=dict(width=1440, height=1320))
    parent_page(parent)
    for page in (staff, parent):
        page.set_default_timeout(18000)
        page.route('**/*', lambda r: r.continue_() if r.request.url.startswith(('http://127.0.0.1:', 'file:')) else r.abort())
    staff.goto(Path('.local/gia-su-muc-tieu.html').resolve().as_uri())
    expect(staff.locator('article')).to_have_count(2)
    expect(staff.locator('#catalog')).to_contain_text('1145')
    expect(staff.locator('.trial')).to_have_count(6)
    assert staff.evaluate("""async()=> (await fetch('/exams',{method:'POST',headers:{Authorization:'Bearer '+sessionStorage.coach},body:'{"version":0}'})).status""") == 409
    goals = parent.locator('#exam-goals')
    def load(n=2):
        if parent.url == url:
            parent.reload(wait_until='domcontentloaded')
        else:
            parent.goto(url, wait_until='domcontentloaded')
        expect(goals.locator('.eg-card')).to_have_count(n)
        expect(parent.locator('.parent-active-number')).to_have_text('1')
        assert 'Lý do chỉ dành cho gia sư' not in parent.content()
    def save(status=200):
        staff.locator('#reason').fill('Lý do chỉ dành cho gia sư')
        with staff.expect_response(lambda r: '/exams' in r.url and r.request.method == 'POST') as response:
            staff.locator('button[type=submit]').click()
        assert response.value.status == status
        if status == 200:
            expect(staff.locator('#reason')).to_have_value('')
    award = staff.locator('[data-id=a2]')
    award.fill('16')
    save(422)
    award.fill('11')
    visibility = staff.locator('[data-id=visible]').last
    other = staff.locator('[data-id=other]')
    note = staff.locator('[data-id=note]').first
    try:
        visibility.uncheck()
        other.fill('')
        note.fill('Tuần này con ôn vòng lặp.')
        save()
        load(1)
        expect(goals).to_contain_text('Chưa đủ dữ liệu')
        expect(goals).to_contain_text('Tuần này con ôn vòng lặp.')
        expect(goals).not_to_contain_text('HSG tỉnh')
        visibility.check()
        other.fill('25')
        staff.locator('[data-id=award]').select_option('3')
        save()
        load()
        expect(goals.locator('.eg-specialized .eg-target')).to_contain_text('Vượt')
        expect(goals.locator('.eg-competition .eg-target')).to_contain_text('Khuyến khích')
        print('PASS version, invalid thresholds, hidden goal, other subjects, note isolation, selected award')
    finally:
        visibility.check()
        other.fill(str(initial['goals'][0]['other']))
        note.fill('')
        staff.locator('[data-id=award]').select_option(str(initial['goals'][1]['award']))
        save()
    assert json.loads((cfg / 'exams.json').read_text())['goals'] == initial['goals']
    load()
    if Path('.local/exam-coach/model_quantized.onnx').exists():
        expect(goals.get_by_text('Gợi ý từ AI', exact=True)).to_have_count(2)
        print('PASS offline semantic ranking for both goals')
    expect(goals.locator('.eg-bench>div')).to_have_count(8)
    expect(goals.locator('.eg-level')).to_have_text(['Gần mục tiêu','Gần mục tiêu'])
    expect(parent.locator('a[href="#exam-goals"]')).to_be_visible()
    expect(goals).not_to_contain_text('Tuần này con ôn vòng lặp.')
    parent.evaluate('document.fonts.ready')
    goals.screenshot(caret='initial',path='outputs/preview-exams.png')
    for summary in goals.locator('summary').all():
        summary.click()
    expect(goals.locator('svg[role=img]')).to_have_count(2)
    goals.screenshot(caret='initial',path='outputs/preview-exams-detail.png')
    for summary in goals.locator('summary').all():
        summary.click()
    for width in (390, 320):
        parent.set_viewport_size(dict(width=width, height=1800))
        assert parent.evaluate('document.documentElement.scrollWidth <= innerWidth')
        if width == 390:
            goals.screenshot(caret='initial',path='outputs/preview-exams-mobile.png')
    print('PASS restore and preview, both cards, details, desktop, 390px, 320px')
    b.close()
