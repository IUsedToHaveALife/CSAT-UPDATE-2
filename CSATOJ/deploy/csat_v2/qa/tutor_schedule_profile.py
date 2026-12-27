"""Read-only checks for the merged tutor schedule and student profile on the local QA fixture."""
from playwright.sync_api import sync_playwright, expect
from portal_login import ORIGIN, login

room = '20000000-0000-4000-8000-000000000031'
student = room[:-3] + '012'
session = room[:-3] + '047'
base = '/tutor/classes/' + room
with sync_playwright() as playwright:
    browser = playwright.chromium.launch(channel='msedge')
    page = browser.new_page(viewport={'width':1366, 'height':900})
    page.set_default_timeout(30000)
    expect.set_options(timeout=20000)
    page.context.add_cookies([dict(name=c.name,value=c.value,url=ORIGIN,httpOnly=c.name=='qaSession',sameSite='Lax') for c in login('gia-su').cookies])
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)[:140]))

    def goto(path):
        page.goto(ORIGIN+path,wait_until='domcontentloaded')

    def widths(label):
        for width in [320,390,1366]:
            page.set_viewport_size({'width':width,'height':900})
            page.wait_for_timeout(300)
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1"), (label,width)
        print('PASS',label,flush=True)

    goto('/tutor/dashboard')
    try:
        page.get_by_text('Từ chối',exact=True).first.click(timeout=3500)
    except Exception:
        pass
    main = page.locator('main.tutor-content')
    expect(main).not_to_contain_text('Xin Dạy Bù')
    expect(main.get_by_role('button',name='Theo ngày')).to_have_attribute('aria-pressed','true')
    widths('calendar')
    goto('/tutor/oj')
    page.wait_for_url('**/tutor/dashboard?view=scheduled')
    page.get_by_label('Lớp',exact=True).select_option(room)
    slot = main.locator('a[href$="/session/'+session+'?section=attendance"]')
    expect(slot).to_have_count(1)
    response = page.request.post(ORIGIN+'/api/local/lesson-contests',headers={'Origin':ORIGIN},data={'op':'schedule'})
    assert response.ok
    lessons = response.json()['lessons']

    def check_cards(status, selected=room):
        visible = [s for s in lessons if (not selected or s['class_id']==selected) and s['status']==status]
        assert visible
        expect(main.locator('article')).to_have_count(len(visible))
        for s in visible:
            card = main.locator('article').filter(has=page.locator('a[href*="/session/'+s['session_id']+'?section=attendance"]'))
            expect(card.locator('a, button')).to_have_count(1)
            expect(card).not_to_contain_text('Giao bài')
            label = str(s['total'])+' cuộc thi' if s['total'] else 'Chưa giao bài'
            top = card.get_by_text('Trực tuyến',exact=True).bounding_box()
            line = card.get_by_text(label,exact=True).bounding_box()
            assert abs(top['x']-line['x'])<1 and line['y']>=top['y']+top['height']-1

    check_cards('scheduled')
    widths('assignments')
    main.get_by_role('button',name='Đã học',exact=True).click()
    check_cards('completed')
    page.get_by_label('Lớp',exact=True).select_option('')
    check_cards('completed', selected=None)
    page.get_by_label('Lớp',exact=True).select_option(room)
    main.get_by_role('button',name='Sắp tới',exact=True).click()
    main.get_by_role('link',name='Giao cuộc thi riêng cho lớp').click()
    dialog=page.get_by_role('dialog')
    expect(dialog.get_by_text('Tự tạo cuộc thi',exact=True)).to_be_visible()
    page.keyboard.press('Escape')
    expect(dialog).to_be_hidden()
    expect(page.get_by_label('Lớp',exact=True)).to_have_value(room)
    slot.click()
    expect(dialog.get_by_role('button',name='Điểm danh',exact=True)).to_have_attribute('aria-current','page')
    dialog.get_by_role('button',name='CSATOJ',exact=True).click()
    expect(dialog.get_by_role('button',name='CSATOJ',exact=True)).to_have_attribute('aria-current','page')
    expect(dialog.get_by_role('button',name='Bài tập về nhà',exact=False).first).to_be_visible()
    dialog.get_by_role('button',name='Điểm danh',exact=True).click()
    expect(dialog).to_contain_text('Danh sách học sinh')
    expect(dialog).not_to_contain_text('Hủy buổi học')
    note=dialog.locator('input[aria-label^="Ghi chú"]').first
    note.fill('Bản nháp mẫu')
    page.keyboard.press('Escape')
    expect(dialog).to_be_hidden()
    slot.click()
    expect(note).to_have_value('Bản nháp mẫu')
    page.keyboard.press('Escape')
    goto(base)
    expect(main.get_by_role('button',name='Tạo buổi lẻ',exact=True)).to_have_count(1)
    expect(main).not_to_contain_text('học bù')
    expect(main).to_contain_text('tính học phí theo quy định của lớp')
    day=next(s['day'] for s in lessons if s['session_id']==session and s['class_id']==room)
    trigger=main.get_by_role('button',name='Thao tác buổi học '+day,exact=True)
    expect(trigger).to_have_count(1)
    trigger.press('Enter')
    expect(page.get_by_role('menuitem',name='Hủy lẻ',exact=True)).to_be_enabled()
    page.keyboard.press('Escape')
    expect(trigger).to_be_focused()
    expect(main.get_by_role('link',name='Nhận xét tháng')).to_have_attribute('href',base+'?tab=reviews')
    expect(main.get_by_role('link',name='Thu học phí')).to_have_count(0)
    main.locator('a[href="/tutor/students/'+student+'?fromClass='+room+'"]').first.click()
    expect(main.locator('h1').first).to_contain_text('Hồ sơ học sinh')
    widths('profile')
    main.get_by_role('tab',name='Hồ sơ học tập').click()
    expect(main.get_by_role('button',name='Xem trước cho phụ huynh')).to_be_visible()
    widths('learning')
    main.get_by_role('tab',name='Thông tin chung').click()
    expect(main.get_by_role('tab',name='Học phí',exact=True)).to_have_count(0)
    goto(base+'/students/'+student+'/learning')
    page.wait_for_url('**/tutor/students/'+student+'?fromClass='+room+'&tab=learning')
    expect(main.get_by_role('tab',name='Hồ sơ học tập')).to_have_attribute('aria-selected','true')
    goto('/tutor/students/'+student)
    expect(main.locator('h1').first).to_contain_text('Hồ sơ học sinh')
    main.get_by_role('tab',name='Hồ sơ học tập').click()
    expect(main.get_by_role('button',name='Xem trước cho phụ huynh')).to_be_visible()
    assert not errors, errors
    browser.close()
    print('PASS navigation')
