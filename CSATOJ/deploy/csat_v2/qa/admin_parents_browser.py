"""Exercise the sample parent directory in Edge. Intercept mutations before they reach Portal."""
import re
from playwright.sync_api import sync_playwright, expect
from portal_login import ORIGIN, login

with sync_playwright() as pw:
    browser = pw.chromium.launch(channel='msedge')
    page = browser.new_page(viewport={'width': 1366, 'height': 768})
    page.set_default_timeout(30000)
    expect.set_options(timeout=15000)
    page.context.add_cookies([dict(name=c.name, value=c.value, url=ORIGIN,
                                  httpOnly=c.name=='qaSession', sameSite='Lax')
                              for c in login('quan-tri').cookies])
    writes, errors = [], []
    page.on('pageerror', lambda e: errors.append(str(e)[:150]))

    def intercept(route):
        if route.request.method == 'GET':
            return route.continue_()
        writes.append(route.request.post_data_json)
        route.fulfill(status=409, json={'error':'Hồ sơ đã thay đổi.', 'conflict':'revision'})

    def btn(label):
        return page.get_by_role('button', name=label, exact=True)

    def check_width(scope):
        if scope.get_attribute('role') == 'dialog':
            assert scope.evaluate("""e => {
                const r = e.getBoundingClientRect()
                return Math.abs(r.left + r.right - innerWidth) < 2 &&
                       Math.abs(r.top + r.bottom - innerHeight) < 2 && r.top >= 12 && r.left >= 12
            }""")
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        assert scope.evaluate('e => e.scrollWidth <= e.clientWidth + 1')

    page.route(ORIGIN+'/api/admin/parents**', intercept)
    page.goto(ORIGIN+'/admin/parents', wait_until='domcontentloaded')
    btn('Từ chối').click()
    search = page.locator('#account-search')
    with page.expect_response(lambda r: '/api/admin/parents?' in r.url and 'q=%2B84+912+345+678' in r.url) as result:
        search.fill('+84 912 345 678')
    assert result.value.ok
    row = page.get_by_role('button', name=re.compile('Chi tiết .*0912345678'))
    expect(row).to_have_count(1)
    for width in (1366, 390, 320):
        page.set_viewport_size(dict(width=width, height=768))
        check_width(row)
        row.click()
        panel = page.get_by_role('dialog')
        expect(btn('Thêm con')).to_be_visible()
        check_width(panel)
        assert btn('Đóng').evaluate('e => {const r=e.getBoundingClientRect();return e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}')
        btn('Thêm con').click()
        expect(page.locator('#student-search')).to_be_visible()
        check_width(panel)
        btn('Tạo học sinh mới').click()
        expect(page.get_by_label('Ngày sinh')).to_be_visible()
        check_width(panel)
        page.keyboard.press('Escape')
        # The local student editor returns to the parent's existing child search.
        expect(page.locator('#student-search')).to_be_visible()
        page.keyboard.press('Escape')
        expect(row).to_be_focused()
        assert search.input_value()=='+84 912 345 678'
    btn('Thêm phụ huynh').click()
    btn('Kiểm tra số').click()
    expect(btn('Thêm con')).to_be_visible()
    btn('Sửa thông tin và quyền xem').click()
    page.locator('#parent-phone').fill('0381234568')
    expect(btn('Lưu thay đổi')).to_be_disabled()
    page.get_by_label('Lý do và căn cứ xác minh').fill('Kiểm tra xung đột')
    btn('Lưu thay đổi').dblclick()
    expect(btn('Tải lại hồ sơ')).to_be_visible()
    assert len(writes)==1 and writes[0]['phone']=='0381234568' and writes[0]['action']=='update'
    assert page.locator('#parent-phone').input_value()=='0381234568'
    page.keyboard.press('Escape')
    btn('Bỏ thay đổi').click()
    expect(row).to_be_visible()
    assert not errors, errors
    browser.close()
    print('PASS parent directory, keyboard, mobile, phone match, conflict and duplicate submit')
