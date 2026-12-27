"""Read-only browser acceptance for three report views, with optional before/after Excel comparison."""
from portal_login import login, ORIGIN
from playwright.sync_api import sync_playwright, expect
from pathlib import Path
from io import BytesIO
from openpyxl import load_workbook
from urllib.parse import parse_qs,urlsplit
import sys
from copy import deepcopy

out=Path('.local/reports-phase2')
out.mkdir(exist_ok=True,parents=True)
before='--before' in sys.argv
stage='before' if before else 'after'
api=ORIGIN+'/api/local/operations'
url=ORIGIN+'/admin/reports'
with sync_playwright() as w:
    b=w.chromium.launch(channel='msedge')
    p=b.new_page(viewport=dict(width=1366,height=768))
    p.set_default_timeout(45000)
    p.context.add_cookies([dict(name=c.name,value=c.value,url=ORIGIN) for c in login('quan-tri').cookies])
    p.add_init_script("""localStorage.setItem('csat.cookie-preferences.v1',JSON.stringify({version:1,seen:true,optional:false}))""")
    p.route_web_socket('**/_next/webpack-hmr*',lambda socket:None)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    main=p.locator('main').last
    def button(name):
        return main.get_by_role('button',name=name,exact=True).first
    def tab(name):
        control=main.locator('nav').get_by_role('button',name=name,exact=True)
        control.click()
        if not before:
            expect(control).to_have_attribute('aria-pressed','true')
    def width(px,h):
        p.set_viewport_size(dict(width=px,height=h))
        p.wait_for_timeout(250)
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),px
    def excel():
        with p.expect_download() as download:
            button("Xuất dữ liệu").click()
            p.get_by_role("dialog").get_by_role("button",name="Excel",exact=True).click()
            p.get_by_role("dialog").get_by_role("button",name="Tải Excel",exact=True).click()
        return load_workbook(BytesIO(download.value.path().read_bytes()))
    with p.expect_response(lambda r:r.url==api and r.request.post_data_json.get('action')=='reports',timeout=60000) as response:
        p.goto(url+'?tab=tutors',timeout=60000)
    original=response.value.json()
    print('Loaded',len(original['teachers']),len(original['rooms']),len(original['cash']))
    for key,name in [] if '--quick' in sys.argv else [('tutors','Gia sư'),('classes','Lớp học'),('finance','Tài chính')]:
        tab(name)
        expect(button('Xuất dữ liệu')).to_be_enabled(timeout=45000)
        for px,h in [(1366,768),(390,844),(320,640)]:
            width(px,h)
            p.evaluate('scrollTo(0,0)')
            p.screenshot(path=out/f'{stage}-{key}-{px}.png',full_page=True)
        width(1366,768)
        book=excel()
        book.save(out/f'{stage}-{key}.xlsx')
        print(key,book.sheetnames)
        baseline=out/f'before-{key}.xlsx'
        if not before and baseline.exists():
            old=load_workbook(baseline)
            assert old.sheetnames==book.sheetnames
            for sheet in old:
                for i,row in enumerate(sheet.values,1):
                    assert row==tuple(None if cell.value=='' else cell.value for cell in book[sheet.title][i]),(key,sheet.title,i)
    assert not errors,errors
    print("PASS navigation, widths and workbooks")
    if before:
        b.close()
        sys.exit(0)

    tab("Tài chính")
    detail=main.locator('#report-details')
    table=detail.locator('table')
    records=table.locator('tbody tr')
    search=main.get_by_role('searchbox')
    scope=main.get_by_label('Lọc theo nhãn')
    period=main.get_by_label('Tháng báo cáo')
    m=period.input_value()
    compare=main.get_by_label('Tháng so sánh').input_value()
    chart=main.get_by_label('Chỉ số biểu đồ')
    expect(chart).to_have_value('cash')
    for mode in ('flow','money','training','cash'):
        chart.select_option(mode)
        expect(chart).to_have_value(mode)
    button('Xem thêm chỉ số').click()
    expect(main.get_by_text('Tỷ lệ thu theo kỳ',exact=True)).to_be_visible()
    button('Thu gọn').click()
    for name in ('Theo lớp','Theo gia sư','Diễn biến 6 tháng','Buổi chưa chốt','Thu chi thực tế'):
        detail.get_by_role('button',name=name,exact=True).click()
        expect(detail.get_by_role('button',name=name,exact=True)).to_have_attribute('aria-pressed','true')
    if original['cash']:
        event=original['cash'][0]
        search.fill(event['id'])
        expect(records).to_have_count(1)
        assert parse_qs(urlsplit(records.locator('a').first.get_attribute('href')).query)['event']==[event['id']]
        records.locator('a').first.click()
        link=main.get_by_text('← Về báo cáo',exact=True)
        link.wait_for(timeout=60000)
        print('journal link ready')
        link.click()
        expect(search).to_have_value(event['id'],timeout=15000)
        expect(records).to_have_count(1)
        expect(records.locator('a').first).to_be_focused()
        button('Xóa lọc').click()
    if original['receivables']:
        item=original['receivables'][0]
        debt=main.locator('a[href*="view=fees&period="]').first
        if not debt.is_visible():
            main.locator('summary').filter(has_text='Chọn kỳ').click()
        debt.click()
        p.wait_for_url('**/admin/billing?view=fees**')
        assert parse_qs(urlsplit(p.url).query)['period']==[item['period']]
        p.go_back()
        detail.wait_for()
    tab('Lớp học')
    button('Đồng bộ lớp hiện tại').click()
    expect(table).to_have_attribute('aria-label','Đồng bộ lớp hiện tại')
    assert original['rooms'][0]['id'] in records.first.locator('a').first.get_attribute('href')
    tab('Gia sư')
    records.first.locator('summary').click()
    assert original['teachers'][0]['id'] in records.first.get_by_text('Mở công việc →').get_attribute('href')
    print("PASS finance controls, receipt, journal return, period, sync and tutor links")

    # Mock only the read response in this page. Give two people and two classes the same name.
    sample=deepcopy(original)
    sample.update(teachers=[],rooms=[],cash=[],pupils=[],progressCount=7)
    sample['metrics'].update(busy=7,behind=7,inactive=0,unsynced=1)
    sample['receivables']=[dict(period='A & B',balance=12000),dict(period='C',balance=3000)]
    sample['metrics']['debt']=15000
    for i in range(12):
        tutor=deepcopy(original['teachers'][0])
        alerts=[dict(type='attendance' if i==0 else 'review',title='Cần kiểm tra',room='Lớp A',roomId='r0',
                     session='s'+str(j),detail='Thử nghiệm') for j in range(max(0,7-i))]
        tutor.update(id=f't{i}',name='Trùng tên' if i<2 else f'Gia sư {i}',sessions=i+1,alerts=alerts)
        sample['teachers'].append(tutor)
        room=deepcopy(original['rooms'][0])
        room.update(id=f'r{i}',name='Lớp A' if i<2 else f'Lớp {i}',sessions=i,due=7 if i<9 else None,
                    target=10 if i<9 else None,behind=i<7,sync='Cần kiểm tra' if i==0 else '')
        sample['rooms'].append(room)
        sample['cash'].append(dict(id=f'ev{i}',account=f'a{i}',day=m+'-01',date=m+'-02',name='Đối tượng',
                                   code=f'QA{i}',period='A & B',admin='Admin',salary=i==0,delta=-100 if i==1 else 100))
    sample['cash'][-1]['day']=None
    def replace_report(route):
        body=route.request.post_data_json
        if body.get('action')=='reportAccess':
            return route.continue_()
        assert body['op']=='journal' and body['action']=='reports'
        route.fulfill(json=sample)
    p.route('**/api/local/operations',replace_report)
    p.goto(url+'?tab=tutors&month='+m+'&compare='+compare)
    expect(records).to_have_count(10,timeout=30000)
    main.get_by_role('button',name='Trùng tên 6 việc').click()
    expect(records).to_have_count(1)
    expect(records.locator('a').first).to_have_attribute('href','/admin/tutors/t1')
    records.locator('summary').click()
    assert 'tutor=t1' in records.get_by_text('Mở công việc →').get_attribute('href')
    assert 'session=s0' in records.get_by_text('Mở buổi →').first.get_attribute('href')
    button('Xem tất cả (7) →').click()
    expect(records).to_have_count(7)
    scope.select_option('missing')
    expect(records).to_have_count(1)
    scope.select_option('review')
    expect(records).to_have_count(6)
    assert excel()['Theo gia sư'].max_row==7
    tab('Lớp học')
    search.fill('khong ton tai')
    tab('Tổng quan')
    main.get_by_role('button',name='7 Lớp chậm tiến độ').click()
    expect(scope).to_have_value('behind')
    expect(search).to_have_value('')
    expect(records).to_have_count(7)
    main.get_by_role('button',name='Lớp A Thiếu 6 buổi').click()
    expect(records).to_have_count(1)
    expect(records.locator('a').first).to_have_attribute('href','/admin/classes/r1')
    records.locator('summary').click()
    expect(records).to_contain_text('Mốc cần đạt 7')
    scope.select_option('noGoal')
    expect(records).to_have_count(3)
    tab('Gia sư')
    expect(scope).to_have_value('review')
    expect(search).to_have_value('')
    expect(records).to_have_count(6)
    print('PASS duplicate names, distinct IDs, pace targets, clear stale filters and per-tab state')
    tab('Tài chính')
    main.locator('summary').filter(has_text='Chọn kỳ').click()
    debts=main.locator('a[href*="view=fees&period="]')
    expect(debts).to_have_count(2)
    assert parse_qs(urlsplit(debts.first.get_attribute('href')).query)['period']==['A & B']
    width(320,640)
    picker=main.get_by_label('Bảng chi tiết')
    for index,name in [(1,'Theo lớp'),(2,'Theo gia sư'),(3,'Diễn biến 6 tháng'),(4,'Buổi chưa chốt'),(0,'Thu chi thực tế')]:
        picker.select_option(str(index))
        expect(table).to_have_attribute('aria-label',name)
    order=detail.get_by_label('Sắp xếp')
    order.select_option('0:1')
    expect(records.first).to_contain_text('ngày ghi sổ')
    order.select_option('')
    scope.select_option('refund')
    expect(records).to_have_count(1)
    expect(records).to_contain_text('QA1')
    assert excel()['Thu chi thực tế']['F2'].value==-100
    scope.select_option('payout')
    expect(records).to_have_count(1)
    expect(records).to_contain_text('QA0')
    button('Xóa lọc').click()
    button('Trang sau').click()
    expect(records).to_have_count(2)
    assert excel()['Thu chi thực tế'].max_row==13
    search.fill('khong ton tai')
    expect(records).to_have_count(0)
    assert excel()['Thu chi thực tế'].max_row==1
    button('Xóa lọc').click()
    button('Trang sau').click()
    for name in ('Tài chính','Gia sư','Lớp học'):
        tab(name)
        for px,h in [(320,640),(390,844),(1366,768)]:
            width(px,h)
            p.screenshot(path=out/f'mock-{name}-{px}.png',full_page=True)
    sample['metrics'].update(unsynced=None,behind=0,busy=0)
    sample.update(rooms=[],teachers=[],progressCount=0,oj=False)
    button('Tải lại').click()
    expect(main).to_contain_text('Chưa đủ dữ liệu để kiểm tra đồng bộ')
    tab('Gia sư')
    expect(main).to_contain_text('Không có gia sư còn việc')
    assert not errors,errors
    print("PASS multiple periods, refunds, payouts, pagination, mobile and missing data")
    b.close()
