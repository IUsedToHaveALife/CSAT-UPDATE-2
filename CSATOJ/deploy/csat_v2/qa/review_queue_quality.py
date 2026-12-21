"""Exercise the local queue UI. Inject two synthetic drafts and refuse all review writes."""
from playwright.sync_api import sync_playwright,expect
from portal_login import login,ORIGIN

cid='20000000-0000-4000-8000-000000000030'
sid=cid[:-2]+'10'
other=cid[:-2]+'11'
url=f'{ORIGIN}/tutor/classes/{cid}?tab=reviews&month=2026-06'
s=login('gia-su')
opening='Trên OJ, con đã làm đúng 8/10 bài tập về nhà trong tháng này. '
shared='Con có thể chọn một dãy số nhỏ để tự kiểm tra cách tính tổng.'
notes={sid:opening+shared,other:opening+'Con dùng binary search để tìm một giá trị trong dãy đã sắp xếp.'}
writes=[]
def adapter(route):
    req=route.request
    if req.method!='GET':
        writes.append(req.method)
        route.abort()
        return
    response=route.fetch()
    data=response.json()
    if '/api/learning?' in req.url:
        for row in data.get('queue',[]):
            if row['class_id']==cid and row['student_id'] in notes:
                row['status']='draft'
                row['review_id']=cid[:-2]+('80' if row['student_id']==sid else '81')
    else:
        student=sid if sid in req.url else other
        data['reviews']=[dict(student_id=student,class_id=cid,review_period='month',month_year='2026-06',
                              general_assessment=notes[student],review_status='draft')]
    route.fulfill(response=response,json=data)
with sync_playwright() as w:
    b=w.chromium.launch(channel='msedge',args=['--disable-gpu'])
    page=b.new_page(viewport={'width':390,'height':890},locale='vi-VN')
    page.context.add_cookies([dict(name=c.name,value=c.value,url=ORIGIN) for c in s.cookies])
    page.route('**/api/learning?*',adapter)
    page.route('**/api/tutor/reviews**',adapter)
    page.goto(url)
    page.add_style_tag(content='nextjs-portal{display:none!important}')
    check=page.get_by_role('button',name='Kiểm tra trùng lặp')
    check.wait_for()
    if page.get_by_text('Từ chối',exact=True).is_visible():page.get_by_text('Từ chối',exact=True).click()
    check.click()
    page.get_by_text('Không phát hiện đoạn văn trùng',exact=False).wait_for()
    page.get_by_text('Diễn giải thuật ngữ',exact=False).wait_for()
    notes[other]='Con có mặt 1/2 buổi đã điểm danh. '+shared
    check.click()
    expect(page.get_by_text('Trùng phần lời với',exact=False)).to_have_count(2)
    assert not writes
    for width in (1360,390,320):
        page.set_viewport_size({'width':width,'height':890})
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        if width==390:page.screenshot(path='outputs/kiem-tra-78-trung.png',full_page=True)
    print('PASS queue style, pure stats ignored, prose match both directions, read only, 1360/390/320')
    b.close()
