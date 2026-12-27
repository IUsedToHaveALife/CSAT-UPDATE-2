from portal_login import login, parent_page
"""Synthetic family and local tutor. Run after the final AC."""
from pathlib import Path
import json
import requests
from playwright.sync_api import expect, sync_playwright

from portal_login import ORIGIN as host
endpoint=host+'/api/parents/oj?student=20000000-0000-4000-8000-000000000010&kind=contests'
s=login()
s.trust_env=False
assert s.get('http://127.0.0.1:3118/history').status_code==403
assert s.get(endpoint.replace('010&','011&')).status_code==403
assert s.get(endpoint+'&contest=v2history7').status_code==422
resp=s.get(endpoint,timeout=35)
assert resp.ok and 'không liên kết' not in resp.text and 'profile_id' not in resp.text and 'grant' not in resp.text
items=resp.json()['items']
assert len(items)==7 and not resp.json()['partial']
assert [i['category'] for i in items].count('classwork')==5
assert all(len(i['labels'])<=3 and not i.get('rank') and not i.get('average') for i in items)
assert [p['points'] for p in items[0]['trend']]==[0,33,33,67,100]
assert items[0]['ai'] or not Path('.local/exam-coach/model_quantized.onnx').exists()
assert all(not {11,12,15,16,17}.intersection(x['id'] for x in i['labels']) for i in items)
print('PASS linked only, roster, unknown timing, AI, progress, access')
with sync_playwright() as p:
    b=p.chromium.launch(channel='msedge')
    page=b.new_page(viewport=dict(width=1440,height=1650))
    parent_page(page)
    staff=b.new_page()
    for w in [page,staff]:
        w.set_default_timeout(25000)
        w.route('**/*',lambda r:r.continue_() if r.request.url.startswith(('http://127.0.0.1:', 'file:')) else r.abort())
    page.goto(host+'/parents?student=20000000-0000-4000-8000-000000000010&preview=new#attendance',wait_until='domcontentloaded',timeout=60000)
    panel=page.locator('#attendance')
    other=page.locator('#oj')
    expect(other.locator('.ch-other')).to_have_count(1)
    assert len([i for i in items if i['sessionId'] is None and i['category']=='other'])==1
    expect(other.locator('.ch-card')).to_have_count(1)
    cookie=page.get_by_role('button',name='Từ chối',exact=True)
    if cookie.is_visible():
        cookie.click()
    choose=panel.locator('.lesson-open:not([data-contests="0"])')
    expect(choose).to_have_count(2)
    dialog=page.locator('.lesson-dialog')
    choose.first.click(timeout=25000)
    cards=dialog.locator('.ch-card')
    expect(cards).to_have_count(3,timeout=25000)
    expect(page.locator('a[href="#oj"]')).to_have_text('Cuộc thi khác')
    assert 'Kết quả CSATOJ' not in page.inner_text('body') and 'Nhịp luyện tập' not in page.inner_text('body')
    expect(page.locator('.eg-card')).to_have_count(2)
    assert 'Gia đình có thể làm gì?' not in page.content()
    expect(dialog.locator('.ch-other')).to_have_count(0)
    expect(dialog.locator('.ch-homework')).to_have_count(1)
    for index, selected in [(1,'043'),(0,'044')]:
        page.keyboard.press('Escape')
        expect(dialog).to_have_count(0)
        choose.nth(index).click()
        expect(cards).to_have_count(3)
        assert all(c.get_attribute('data-item').split('_')[0].endswith(selected) for c in cards.all())
    expect(dialog.locator('.ch-homework')).to_have_count(1)
    expect(dialog.locator('details[open]')).to_have_count(0)
    expect(dialog.locator('.ch-rank')).to_have_count(3)
    expect(dialog.locator('.ch-rank-help')).to_contain_text('5 học sinh')
    labels=dialog.locator('.ch-tags span').all_text_contents()
    assert len(labels)==3 and len(set(labels))==3
    details=dialog.locator('.ch-body p > b').all_text_contents()
    assert len(set(details))>=7 and len(details)>4
    for row in cards.all():
        tags=row.locator('.ch-body p > b').all_text_contents()
        assert row.locator('.ch-tags span').all_text_contents()==tags[:1]
        assert 1<=len(tags)<=3 and len(tags)==len(set(tags))
    assert not any('concepts' in item for item in items)
    if cookie.is_visible():
        cookie.click()
    first=cards.first
    first.locator('summary').click()
    expect(first).to_contain_text('Đúng ngay lần nộp đầu')
    expect(panel).not_to_contain_text('Con được luyện gì?')
    first.screenshot(caret='initial',path='outputs/history-details.png')
    first.locator('summary').click()
    print('PASS menu, one session at a time, diverse tags, removed concepts')
    staff.goto(Path('.local/gia-su-cuoc-thi.html').resolve().as_uri())
    expect(staff.locator('#contest option')).to_have_count(7)
    staff.select_option('#contest',items[0]['key'])
    shown=first.locator('.ch-tags span').all_text_contents()
    def refresh():
        page.keyboard.press('Escape')
        expect(dialog).to_have_count(0)
        with page.expect_response(lambda r:'kind=contests' in r.url) as response:
            other.locator('button[aria-label="Cập nhật lịch sử"]').click()
        assert response.value.ok and 'Lý do riêng tư' not in response.value.text()
        expect(other.locator('button[aria-label="Cập nhật lịch sử"]')).to_be_enabled()
        choose.first.click()
    def save():
        staff.fill('#reason','Lý do riêng tư')
        with staff.expect_response(lambda r:r.url.endswith('/history') and r.request.method=='POST') as response:
            staff.click('button[type=submit]')
        assert response.value.ok
        expect(staff.locator('#reason')).to_have_value('')
        refresh()
    assert not staff.input_value('#note') and not staff.input_value('#approved')
    try:
        staff.locator('#choices input[value="21"]').check()
        staff.select_option('#approved','25')
        staff.fill('#wording','Con thường làm đúng ngay lần đầu')
        staff.fill('#note','Con kiểm tra rất kỹ từng trường hợp.')
        staff.fill('#goal','80')
        save()
        expect(first.locator('.ch-tags span').first).to_contain_text('Con thường làm đúng ngay lần đầu')
        expect(first).not_to_contain_text('Hoàn thành xuất sắc')
        first.locator('summary').click()
        expect(first).to_contain_text('Con kiểm tra rất kỹ')
        first.locator('summary').click()
    finally:
        staff.locator('#choices input[value="21"]').uncheck()
        staff.select_option('#approved','')
        staff.fill('#note','')
        staff.fill('#goal','')
        save()
    expect(first.locator('.ch-tags span')).to_have_text(shown)
    page.evaluate('document.fonts.ready')
    print('PASS tutor approval, hide, note, threshold, restore')
    page.keyboard.press('Escape')
    expect(dialog).to_have_count(0)
    def capture(path):
        panel.evaluate("e=>e.scrollIntoView({block:'start',behavior:'instant'})")
        page.wait_for_timeout(350)
        panel.screenshot(caret='initial',path=path)
    capture('outputs/history-preview.png')
    other.screenshot(path='outputs/history-other.png')
    for width in (390,320):
        page.set_viewport_size({'width':width,'height':2300})
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        assert panel.locator('table').evaluate('e=>e.scrollWidth<=e.parentElement.clientWidth+1')
        if width==390:capture('outputs/history-mobile.png')
    print('PASS desktop, mobile 390 and 320')
    month=panel.locator('select[name="month"]')
    month.select_option(index=1)
    panel.get_by_role('button',name='Xem buổi học',exact=True).click()
    expect(panel.locator('h2')).to_contain_text('Tháng 6/')
    expect(other.locator('.ch-other')).to_have_count(1,timeout=20000)
    expect(dialog.locator('.ch-card')).to_have_count(0)
    print('PASS other contest stays separate when changing months')
    b.close()
