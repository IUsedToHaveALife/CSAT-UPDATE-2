"""Portal QA only. Verify class links can be edited independently of lesson links."""
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

origin='http://127.0.0.1:3116'
child='20000000-0000-4000-8000-000000000010'
endpoint=origin+'/api/parents/oj?student='+child+'&kind=contests'
with sync_playwright() as p:
    browser=p.chromium.launch(channel='msedge')
    page=browser.new_page(viewport={'width':1440,'height':1600})
    page.set_default_timeout(18000)
    page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(('http://127.0.0.1:', 'file:')) else r.abort())
    api=page.request
    assert api.post(origin+'/api/oj/links',data={}).status==403
    page.goto(Path('.local/gia-su-oj.html').resolve().as_uri(),wait_until='domcontentloaded')
    page.wait_for_url(origin+'/tutor/oj',timeout=50000)
    page.locator('select[aria-label="Lớp"]').select_option(label='Lớp mẫu CSATOJ')
    extra=page.locator('section[aria-labelledby="oj-other-title"]')
    lesson=page.locator('section[aria-labelledby="oj-session-title"]')
    field=extra.locator('input')
    expect(field).to_be_visible()
    expect(lesson.locator('select')).to_have_value('')
    def update(value):
        if not field.is_visible():
            page.locator('select[aria-label="Lớp"]').select_option(label='Lớp mẫu CSATOJ')
        field.fill(value)
        with page.expect_response(lambda r:r.url.endswith('/api/oj/links') and r.request.method=='POST') as saved:
            extra.locator('button[type=submit]').click()
        assert saved.value.ok,(saved.value.status,saved.value.text()[:120])
        expect(field).to_be_enabled()
        expect(field).to_have_value(value)
    def report():
        response=api.get(endpoint)
        assert response.ok
        return response.json()['items']
    if not field.input_value():
        update('506')
    expect(field).to_have_value('506')
    prior=report()
    assert len(prior)==7
    lesson_keys=[c['key'] for c in prior if c['sessionId']]
    try:
        update('')
        assert [c['key'] for c in report()]==lesson_keys
    finally:
        update('506')
    again=report()
    assert len(again)==7 and [c['key'] for c in again if c['sessionId']]==lesson_keys
    assert len([c for c in again if c['sessionId'] is None and c['category']=='other'])==1
    print('PASS removal and re-link without lesson selection, isolated parent reports')
    lesson.locator('select').select_option(value=child[:-2]+'44')
    expect(lesson.locator('input')).to_have_count(2)
    assert set(lesson.locator('input').first.input_value().replace(' ','').split(','))=={'504','505'}
    expect(lesson.locator('input').last).to_have_value('500')
    with page.expect_response(lambda r:r.url.endswith('/api/oj/links') and r.request.method=='POST') as saved:
        lesson.locator('button[type=submit]').click()
    assert saved.value.ok
    expect(field).to_have_value('506')
    expect(lesson.locator('input').last).to_have_value('500')
    assert len(report())==7
    print('PASS lesson save preserves independent contest')
    page.wait_for_timeout(500)
    consent=page.get_by_role('button',name='Từ chối',exact=True)
    if consent.is_visible():
        consent.click()
    page.wait_for_timeout(350)
    extra.screenshot(path='outputs/tutor-other.png')
    lesson.screenshot(path='outputs/tutor-session.png')
    lesson.get_by_role('button',name='Xem bảng điểm').click()
    expect(lesson.locator('caption')).to_have_count(3, timeout=30000)
    assert all('Khác' not in s for s in lesson.locator('caption').all_text_contents())
    print('PASS scoreboard limited to classwork and homework')
    browser.close()
