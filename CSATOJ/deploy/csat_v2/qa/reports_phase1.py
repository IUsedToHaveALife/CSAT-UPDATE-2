"""Read-only reporting QA with local logins and isolated synthetic responses."""
from copy import deepcopy
import requests
from portal_login import login, ORIGIN
from playwright.sync_api import sync_playwright, expect
from pathlib import Path
from io import BytesIO
from openpyxl import load_workbook

api=ORIGIN+'/api/local/operations'
for client in (requests.Session(),login("gia-su"),login("phu-huynh")):
    assert client.post(api,headers={"Origin":ORIGIN},json={"op":"journal","action":"reports"},timeout=20).status_code==403
out=Path('.local/reports-phase1')
out.mkdir(exist_ok=True,parents=True)
with sync_playwright() as w:
    b=w.chromium.launch(channel='msedge')
    p=b.new_page(viewport={"width":1366,"height":768})
    p.set_default_timeout(45000)
    p.context.add_cookies([dict(name=c.name,value=c.value,url=ORIGIN) for c in login('quan-tri').cookies])
    p.add_init_script("""localStorage.setItem('csat.cookie-preferences.v1',JSON.stringify({version:1,seen:true,optional:false}))""")
    p.route_web_socket('**/_next/webpack-hmr*',lambda socket:None)
    errors=[]
    p.on("pageerror",lambda e:errors.append(str(e)))
    url=ORIGIN+'/admin/reports'
    main=p.locator('main').last
    def button(name):
        return main.get_by_role('button',name=name,exact=True).first
    def tab(name):
        main.locator("nav").get_by_role('button',name=name,exact=True).click()
    def width(px,h):
        p.set_viewport_size(dict(width=px,height=h))
        p.wait_for_timeout(250)
        assert p.evaluate('document.documentElement.scrollWidth<=window.innerWidth'),px
    with p.expect_response(lambda r:r.url==api and r.request.post_data_json.get("action")=="reports",timeout=60000) as response:
        p.goto(url,timeout=60000)
    original=response.value.json()
    assert "progressCount" in original and "alerts" in original["pupils"][0]
    detail=p.locator('#report-details')
    detail.wait_for(timeout=45000)
    for key,name in [('overview','Tổng quan'),('students','Học viên')]:
        tab(name)
        for px,h in [(1366,768),(390,844),(320,640)]:
            p.evaluate('scrollTo(0,0)')
            width(px,h)
            p.screenshot(path=out/f'after-{key}-{px}.png',full_page=True)
        toggle=main.get_by_role("button",name="Tháng "+main.get_by_label("Tháng báo cáo").input_value()[5:]+"/")
        toggle.click()
        expect(main.get_by_label("Tháng báo cáo")).to_be_visible()
        toggle.click()
        expect(main.get_by_label("Tháng báo cáo")).to_be_hidden()
        width(1366,768)
    print('PASS 6 screenshots',errors)

    def workbook():
        with p.expect_download() as dl:
            button("Xuất dữ liệu").click()
            p.get_by_role("dialog").get_by_role("button",name="Excel",exact=True).click()
            p.get_by_role("dialog").get_by_role("button",name="Tải Excel",exact=True).click()
        return load_workbook(BytesIO(dl.value.path().read_bytes()))
    def rows(n):
        expect(detail.locator("tbody tr")).to_have_count(n,timeout=18000)
    scope=main.get_by_label("Lọc theo nhãn")
    search=main.get_by_role("searchbox")
    def table(name):
        return detail.get_by_role("button",name=name,exact=True).first
    tab("Tổng quan")
    month=main.get_by_label("Tháng báo cáo")
    compare=main.get_by_label("Tháng so sánh")
    m=month.input_value()
    prior=compare.input_value()
    chart=main.get_by_label("Chỉ số biểu đồ")
    for k in ['money','training','tuition','salary','center','flow','sessions','students']:
        chart.select_option(k)
        if k not in ['money','training']:
            point=main.locator('button[aria-label^="'+m[5:]+'/'+m[:4]+' · "]')
            point.focus()
            p.keyboard.press('Enter')
            expect(point).to_have_attribute('aria-pressed','true')
    button('Xem thêm chỉ số').click()
    expect(main.get_by_text('Gia sư thực dạy',exact=True)).to_be_visible()
    button('Thu gọn').click()
    if original['open']:
        main.get_by_role('button',name='Buổi chưa chốt').first.click()
        rows(len(original['open']))
        assert original['open'][0]['id'] in detail.locator('a').first.get_attribute('href')
        if original['cash']:
            tab('Tài chính')
            cash=main.locator('[data-cash=true] tbody tr')
            expect(cash.first).to_be_visible()
            cash.first.get_by_role("link").click()
            expect(main.get_by_text('← Về báo cáo',exact=True)).to_be_visible(timeout=45000)
            main.get_by_text('← Về báo cáo',exact=True).click()
            expect(cash.first).to_be_visible(timeout=30000)
            expect(month).to_have_value(m)
            expect(compare).to_have_value(prior)
            tab('Tổng quan')
        table('Diễn biến 6 tháng').click()
    rows(6)
    book=workbook()
    assert book.sheetnames==['So sánh','Diễn biến 6 tháng','Buổi đã học chưa chốt']
    assert book.active['B2'].value==original['metrics']['students']
    assert book['Diễn biến 6 tháng']['I7'].value==original['metrics']['flow']
    button('Tháng trước').click()
    expect(month).to_have_value(prior)
    rows(6)
    button('Tháng này').click()
    expect(month).to_have_value(m)
    compare.fill(original['trend'][1]['month'])
    rows(6)
    tab('Học viên')
    button('Xem thêm chỉ số').click()
    expect(main.get_by_text('Lượt nộp',exact=True)).to_be_visible()
    button('Thu gọn').click()
    search.fill('minh anh')
    rows(1)
    expect(detail.locator('tbody')).to_contain_text('Minh Anh')
    detail.locator('summary').first.click()
    expect(detail.locator('tbody')).to_contain_text('Nợ theo kỳ')
    table('Hoạt động CSATOJ').click()
    rows(1)
    detail.locator('summary').first.click()
    expect(detail.locator('tbody')).to_contain_text('Nộp gần nhất')
    tab('Tổng quan')
    tab('Học viên')
    expect(search).to_have_value('minh anh')
    expect(table('Hoạt động CSATOJ')).to_have_attribute('aria-pressed','true')
    search.fill('luyen thi')
    rows(2)
    search.fill('minh anh')
    rows(1)
    detail.locator('tbody a').first.click()
    p.wait_for_url('**/admin/students/**')
    p.go_back()
    rows(1)
    expect(search).to_have_value('minh anh')
    expect(compare).to_have_value(original['trend'][1]['month'])
    button('Xóa lọc').click()
    scope.select_option('inactive')
    expect(detail).to_contain_text('Không có dòng phù hợp')
    button('Xóa lọc').click()
    print('PASS chart, periods, pending links, Excel, filters, profile and return')

    # Expand the read response in this page only. Never submit these records.
    sample=deepcopy(original)
    sample['pupils']=[]
    for i in range(23):
        pupil=deepcopy(original['pupils'][0])
        pupil.update(attendance=50 if i<7 else 100,classes='Lớp 01, Lớp 02' if i==0 else 'Lớp 01',id='demo-'+str(i),name=f'Học viên {i:02}',state='Đang học',verified=i!=22,month=False if i<2 else None if i==22 else True,alerts=[],tasks='')
        if i<7:
            pupil['tasks']='Chuyên cần thấp'
            for room in (['01','02'] if i==0 else ['01']):
                pupil['alerts'].append(dict(type='low',name='Lớp '+room,title='Chuyên cần thấp',room=room,
                        threshold=dict(attendance=70,minimum=4),detail='3/6 buổi',sessions=[dict(id=room+'-session',day=m+'-01')]))
        sample['pupils'].append(pupil)
    sample['metrics'].update(students=23,held=0,left=0,completed=0,attention=7,coverage=22,inactive=2)
    sample['trend'][-1]['flow']=-3000000
    sample['open']=[]
    sample['progressCount']=0
    fail=False
    def intercept(route):
        if route.request.post_data_json.get('action')!='reports':
            route.continue_()
        elif fail:
            route.fulfill(status=503,json={'error':'Không thể tải báo cáo thử'})
        else:
            route.fulfill(json=sample)
    p.route('**/api/local/operations',intercept)
    p.goto(url+'?tab=students&month='+m+'&compare='+prior)
    rows(10)
    search.fill('khong ton tai')
    rows(0)
    tab('Tổng quan')
    chart.select_option('flow')
    expect(main.locator('[aria-live=polite]').first).to_contain_text('-3.000.000')
    main.get_by_role('button',name='7 Chuyên cần thấp').click()
    rows(7)
    expect(search).to_have_value('')
    expect(scope).to_have_value('low')
    expect(compare).to_have_value(prior)
    detail.locator('summary').first.focus()
    p.keyboard.press('Enter')
    expect(detail.locator('tbody')).to_contain_text('Ngưỡng chuyên cần 70%')
    for room in ['01','02']:
        assert detail.locator(f'details[open] a[href*="classes/{room}?tab=schedule&session={room}-session"]').count()==1
    for px,h in [(390,844),(320,640),(1366,768)]:
        width(px,h)
        detail.locator('details[open]').first.evaluate("e=>e.scrollIntoView({block:'center'})")
        p.wait_for_timeout(300)
        p.screenshot(path=out/f'evidence-{px}.png')
    assert workbook()['Hồ sơ học sinh'].max_row==8
    p.go_back()
    expect(chart).to_have_value('flow')
    p.go_forward()
    rows(7)
    button('Xóa lọc').click()
    rows(10)
    table('Học viên').click()
    table('Học viên').click()
    expect(detail.locator('tbody tr').first).to_contain_text('Học viên 22')
    button('Trang sau').click()
    button('Trang sau').click()
    rows(3)
    book=workbook()
    assert book['Hoạt động CSATOJ'].max_row==24 and book['Hồ sơ học sinh'].max_row==24
    assert book['Hồ sơ học sinh']['A2'].value=='Học viên 22'
    width(320,640)
    main.get_by_label('Sắp xếp').select_option('0:0')
    expect(detail.locator('tbody tr').first).to_contain_text('Học viên 00')
    main.get_by_role('button',name='Đang học 23').click()
    expect(scope).to_have_value('students')
    scope.select_option('inactive')
    rows(2)
    scope.select_option('unknown')
    rows(1)
    expect(detail.locator('tbody')).to_contain_text('Học viên 22')
    fail=True
    button('Tải lại').click()
    expect(main.get_by_role('alert')).to_be_visible()
    expect(button('Xuất dữ liệu')).to_be_disabled()
    fail=False
    sample['oj']=False
    sample['metrics'].update(coverage=None,inactive=None,homework=None)
    for pupil in sample['pupils']:
        pupil.update(verified=False,month=None)
    button('Tải lại').click()
    expect(scope).to_have_value('unknown')
    scope.select_option('inactive')
    expect(detail).to_contain_text('Chưa đủ dữ liệu OJ')
    p.goto(url+'?tab=oj')
    expect(table('Hoạt động CSATOJ')).to_have_attribute('aria-pressed','true')
    p.goto(url+'?tab=overview&month=invalid&compare=2099-12')
    expect(month).to_have_value(m)
    expect(compare).to_have_value(prior)
    assert not errors,errors
    print('PASS roles, 7 unique pupils, 2 classes, 23-row pagination, Excel, mobile sort, unavailable OJ, error retry and legacy link')
    b.close()
