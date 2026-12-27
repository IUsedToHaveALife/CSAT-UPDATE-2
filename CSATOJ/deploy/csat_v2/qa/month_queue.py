"""Loopback only. Exercise real draft writes. Simulate publication in the browser to leave both drafts reviewable."""
from portal_login import login, ORIGIN
from playwright.sync_api import sync_playwright, expect
cid='20000000-0000-4000-8000-000000000030'
url=f'{ORIGIN}/tutor/classes/{cid}?tab=reviews&month=2026-06'
s=login('gia-su')
sent=set()
fail_once=True
def reviews(route):
    global fail_once
    request=route.request
    if request.method!='POST':
        return route.continue_()
    body=request.post_data_json
    assert body['month_year']=='2026-06' and body['class_id']==cid
    if body['review_status']=='draft':
        assert body['expected_updated_at'] is None
        return route.continue_()
    assert body['review_status']=='published' and body['expected_updated_at']
    if fail_once:
        fail_once=False
        return route.fulfill(status=409,json={'error':'Bản nháp đã thay đổi.'})
    sent.add(body['student_id'])
    route.fulfill(json={'review':dict(body,updated_at='2026-12-21T11:11:11Z',review_tags=[])})
def learning(route):
    if not sent:return route.continue_()
    response=route.fetch()
    data=response.json()
    for r in data['queue']:
        if r['student_id'] in sent:r['status']='published'
    route.fulfill(response=response,json=data)
with sync_playwright() as w:
    browser=w.chromium.launch(channel='msedge',args=['--disable-gpu'])
    page=browser.new_page(viewport={'width':1360,'height':1100},locale='vi-VN')
    page.context.add_cookies([dict(name=c.name,value=c.value,url=ORIGIN) for c in s.cookies])
    page.set_default_timeout(60000)
    page.route('**/api/tutor/reviews',reviews)
    page.route('**/api/learning?*',learning)
    page.on('pageerror',lambda e:print('error',e,flush=True))
    page.goto(url)
    page.add_style_tag(content='nextjs-portal{display:none!important}')
    page.get_by_text('0/2 đã gửi',exact=True).wait_for()
    if page.get_by_text('Từ chối',exact=True).is_visible():page.get_by_text('Từ chối',exact=True).click()
    create=page.get_by_role('button',name='Tạo nháp AI')
    if create.count():
        # Fresh June fixture has attendance only. Verify that no automatic draft is created.
        initial=page.get_by_role('link',name='Duyệt bản nháp').count()
        create.click()
        page.get_by_text('Đã tạo ',exact=False).first.wait_for(timeout=160000)
        print(page.locator('body').inner_text()[-620:],flush=True)
        expect(page.get_by_role('link',name='Duyệt bản nháp')).to_have_count(initial)
        assert not sent and 'Hiện chỉ có thông tin buổi học.' in page.locator('body').inner_text()
        print('PASS abstain on attendance-only queue',flush=True)
        browser.close()
        raise SystemExit(0)
    assert len(sent)==0
    expect(page.get_by_role('link',name='Duyệt bản nháp')).to_have_count(2,timeout=10000)
    assert not create.count()
    page.get_by_role('button',name='Kiểm tra trùng lặp').click()
    page.get_by_role('button',name='Kiểm tra trùng lặp').wait_for()
    print(page.locator('body').inner_text()[-500:],flush=True)
    print('PASS draft queue',flush=True)
    page.screenshot(path='.local/month-qa/nhan-xet-ca-lop.png',full_page=True)
    for width in [390,320]:
        page.set_viewport_size({'width':width,'height':860})
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        if width==390:page.screenshot(path='.local/month-qa/nhan-xet-ca-lop-mobile.png',full_page=True)
    page.get_by_role('link',name='Duyệt bản nháp').first.click()
    next_button=page.get_by_role('button',name='Gửi và chuyển tiếp')
    next_button.wait_for()
    assert page.locator('#monthly-review').input_value()
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    next_button.click()
    page.get_by_text('Bản nháp đã thay đổi.',exact=True).wait_for()
    assert len(sent)==0
    next_button.click()
    last=page.get_by_role('button',name='Gửi và về danh sách')
    last.wait_for()
    assert len(sent)==1 and cid[:-2]+'11' in page.url
    last.click()
    page.get_by_text('2/2 đã gửi',exact=True).wait_for()
    assert len(sent)==2 and 'month=2026-06' in page.url
    print('PASS mobile, failed send stays, next, end, month retained (simulated publication)',flush=True)
    browser.close()
