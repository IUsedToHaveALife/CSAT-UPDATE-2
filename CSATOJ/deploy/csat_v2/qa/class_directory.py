"""Check the Admin class directory on the local fixture. Confirmations stay in the browser."""
import re
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from portal_login import ORIGIN, login

out = Path('.local/class-directory')
out.mkdir(exist_ok=True)
base = ORIGIN + '/admin/classes'
room = '20000000-0000-4000-8000-000000000031'
slots = [dict(dayOfWeek=n, start_time='19:00', end_time='20:30') for n in (2, 4, 0)]
confirmed = []
errors = []


def simulate(route):
    body = route.request.post_data_json
    if body['op'] == 'read':
        data = route.fetch(timeout=45000).json()
        first = next(c for c in data['classes'] if c['id'] == room)
        first['fixedWeek'] = slots
        first['program'] = 'A2'
        first['classType'] = 'Thông thường'
        data['classes'].append(dict(first, id='inactive', name='Lớp đã đóng', fixedWeek=[], status='archived'))
        data['classes'].append(dict(first, id='planned', name='Lớp hẹn kết thúc', fixedWeek=slots[:1],
                                    stop=dict(day='2027-01-01', reason='Thử nghiệm', error='')))
        route.fulfill(json=data)
    elif body['op'] == 'confirm':
        confirmed.append(body['input'])
        if len(confirmed) == 1:
            route.fulfill(status=409, json={'error': 'Dữ liệu đã thay đổi'})
        else:
            route.fulfill(json={'ids': []})
    elif body['op'] == 'preview':
        route.continue_()
    else:
        route.abort()


def session(browser, role):
    page = browser.new_page(viewport=dict(width=1366, height=768))
    page.set_default_timeout(40000)
    page.route_web_socket('**/_next/webpack-hmr*', lambda socket: None)
    page.add_init_script("""localStorage.setItem('csat.cookie-preferences.v1',JSON.stringify({version:1,seen:true,optional:false}))""")
    page.context.add_cookies([dict(name=c.name, value=c.value, url=ORIGIN) for c in login(role).cookies])
    page.on('pageerror', lambda e: errors.append(str(e)[:200]))
    return page


with sync_playwright() as w:
    expect.set_options(timeout=45000)
    browser = w.chromium.launch(channel='msedge')
    p = session(browser, 'quan-tri')
    p.route('**/api/local/teaching', simulate)
    p.goto(base, wait_until='domcontentloaded')
    main = p.locator('main').last
    row = main.locator('#room-' + room)
    query = main.get_by_label('Tìm lớp', exact=True)

    def button(name):
        return p.get_by_role('button', name=name, exact=True)

    def action(label, name='C++ nhập môn'):
        button('Thao tác cho ' + name).click()
        p.get_by_role('menuitem', name=label, exact=True).click()

    expect(row).to_contain_text('Thứ 3 · 19:00–20:30')
    expect(row).not_to_contain_text('Chủ nhật')
    expect(main.locator('thead')).not_to_contain_text('Cần kiểm tra')
    expect(main.locator('#room-inactive')).to_contain_text('Lớp không có lịch cố định')
    for theme in ('light', 'dark'):
        p.evaluate("t=>{document.documentElement.classList.remove('light','dark');document.documentElement.classList.add(t)}", theme)
        for width, height in ((1366, 768), (390, 844), (320, 640)):
            p.set_viewport_size(dict(width=width, height=height))
            p.wait_for_timeout(350)
            assert p.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
            assert main.locator('table').evaluate("el=>el.scrollWidth<=el.clientWidth+1")
            assert row.bounding_box()['y'] + row.bounding_box()['height'] <= height
            if width == 1366:
                third = main.locator('tbody tr').nth(2).bounding_box()
                assert third['y'] + third['height'] <= height
            p.screenshot(path=out / f'{theme}-{width}.png', animations='disabled')
    print('PASS desktop and mobile')
    button('Xem thêm 1 khung giờ').click()
    expect(row).to_contain_text('Chủ nhật')
    button('Thu gọn').click()
    button('Bộ lọc').click()
    dialog = p.get_by_role('dialog')
    dialog.locator('select').nth(1).select_option('A2')
    button('Hủy').click()
    expect(main.locator('tbody tr')).to_have_count(4)
    button('Bộ lọc').click()
    dialog.locator('select').first.select_option(index=1)
    dialog.locator('select').nth(1).select_option('A2')
    dialog.locator('select').nth(3).select_option(index=1)
    button('Xem kết quả').click()
    expect(main.locator('tbody tr')).to_have_count(2)
    expect(p).to_have_url(base + '?program=A2')
    query.fill('nhap mon')
    expect(main.locator('tbody tr')).to_have_count(1)
    print('PASS combined filters')
    for mode in ('browser', 'link'):
        row.get_by_role('link', name='C++ nhập môn', exact=True).click()
        back = main.get_by_role('link', name='← Lớp học')
        expect(back).to_be_visible()
        if mode == 'browser':
            p.go_back(wait_until='domcontentloaded')
        else:
            button('Học sinh').click()
            back.click()
        expect(query).to_have_value('nhap mon')
        expect(p).to_have_url(base + '?program=A2')
        expect(main.locator('tbody tr')).to_have_count(1)
    print('PASS filters and return')
    button('Đặt lại').click()
    expect(main.locator('tbody tr')).to_have_count(4)
    button('Thao tác cho Lớp đã đóng').click()
    expect(p.get_by_role('menuitem')).to_have_count(3)
    p.keyboard.press('Escape')
    expect(p.get_by_role('menu')).to_have_count(0)
    expect(button('Thao tác cho Lớp đã đóng')).to_be_focused()
    button('Thao tác cho Lớp hẹn kết thúc').click()
    expect(p.get_by_role('menuitem', name='Hủy lịch kết thúc')).to_be_visible()
    p.keyboard.press('Escape')
    expect(p.get_by_role('menu')).to_have_count(0)
    expect(button('Thao tác cho Lớp hẹn kết thúc')).to_be_focused()
    for title in ['Đổi gia sư', 'Kết thúc lớp', 'Gia hạn']:
        print('Check', title)
        action(title)
        expect(dialog).to_contain_text('C++ nhập môn')
        if title == 'Đổi gia sư':
            dialog.locator('select[name=tutor]').select_option(value='20000000-0000-4000-8000-000000000021')
        reason = dialog.locator('textarea[name=reason]')
        reason.fill('Thử nghiệm')
        button('Xem trước').click()
        button('Chỉnh lại').click()
        expect(reason).to_have_value('Thử nghiệm')
        if title == 'Gia hạn':
            button('Xem trước').click()
            button('Xác nhận').click()
            expect(dialog).to_contain_text('Dữ liệu đã thay đổi')
            button('Chỉnh lại').click()
            expect(reason).to_have_value('Thử nghiệm')
            button('Xem trước').click()
            button('Xác nhận').click()
            expect(main.get_by_text('Đã lưu thay đổi.')).to_be_visible()
            assert len(confirmed) == 2 and all(x['room'] == room and x['kind'] == 'extend' for x in confirmed)
        else:
            button('Đóng').click()
        expect(dialog).to_have_count(0)
        expect(button('Thao tác cho C++ nhập môn')).to_be_focused()
    print('PASS menus, preview, confirmation mock, error and draft')
    p.set_viewport_size(dict(width=1366, height=768))
    query.fill('zzzzz')
    expect(main.get_by_text('0 lớp', exact=True)).to_be_visible()
    expect(p.get_by_role('button', name='Sắp kết thúc 0')).to_be_visible()
    button('Xóa bộ lọc').click()
    p.get_by_role('button', name=re.compile('^Thiếu điểm danh')).click()
    expect(main.locator('tbody tr')).to_have_count(1)
    action('Buổi học', 'Luyện thi chuyên Tin')
    expect(p).to_have_url(re.compile('000030[?]tab=schedule&status=missing$'))
    expect(p.get_by_role('group', name='Lọc trạng thái buổi học').get_by_role('button', name='Thiếu điểm danh')).to_have_attribute('aria-pressed', 'true')
    p.unroute_all(behavior='wait')
    p.close()
    for role, home in [('gia-su', '/tutor/dashboard'), ('phu-huynh', '/parents')]:
        other = session(browser, role)
        reply = other.request.get(base, max_redirects=0, timeout=60000)
        assert reply.status == 307 and reply.headers['location'].endswith(home)
        other.close()
    browser.close()
    assert not errors, errors
    print('PASS scoped links and roles')
