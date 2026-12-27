"""Read-only checks on the local admin fixture, including attendance preview."""
from playwright.sync_api import sync_playwright, expect
from portal_login import ORIGIN, login

room = '20000000-0000-4000-8000-000000000031'
base = '/admin/classes/'+room
with sync_playwright() as w:
    b=w.chromium.launch(channel='msedge')
    page=b.new_page(viewport={'width':1366,'height':950})
    page.set_default_timeout(25000)
    expect.set_options(timeout=20000)
    page.context.add_cookies([dict(name=c.name,value=c.value,url=ORIGIN,httpOnly=c.name=='qaSession',sameSite='Lax') for c in login('quan-tri').cookies])
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)[:140]))
    main=page.locator('main').last
    def go(path):
        page.goto(ORIGIN+path,wait_until='domcontentloaded')
    def btn(label):
        return main.get_by_role('button',name=label,exact=True)
    def check(name,scope):
        for width in (1366,390,320):
            page.set_viewport_size({'width':width,'height':950})
            page.wait_for_timeout(250)
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'), (name,width,'page')
            assert scope.evaluate('e=>e.scrollWidth<=e.clientWidth+1'), (name,width,'panel')
            if width!=320:
                scope.screenshot(path=f'.local/admin-unified-{name}-{width}.png')
        print('PASS',name,flush=True)
    go('/admin/dashboard')
    try: page.get_by_role('button',name='Từ chối',exact=True).first.click(timeout=3500)
    except Exception: pass
    expect(main.locator('#today a[href="#calendar"]')).to_be_visible()
    expect(main.locator('#calendar').get_by_label('Đến ngày', exact=True)).to_be_visible()
    expect(page.locator('a[href="/admin/schedule"]')).to_have_count(0)
    go('/admin/classes?program=A2B')
    program_filter=main.get_by_role('combobox',name='Chương trình',exact=True)
    expect(program_filter).to_have_value('A2B')
    program_filter.select_option('A2')
    expect(program_filter).to_have_value('A2')
    page.go_back()
    expect(program_filter).to_have_value('A2B')
    btn('Đặt lại').click()
    expect(program_filter).to_have_value('')
    assert 'program=' not in page.url
    go(base)
    expect(btn('Gia hạn')).to_have_count(1)
    expect(main.locator('#tracking-'+room)).to_have_count(0)
    btn('Buổi học').click()
    panel=main.locator('section[aria-label="Lịch và điểm danh"]')
    expect(panel).to_be_visible()
    expect(btn('Điểm danh')).to_have_count(0)
    check('lessons',panel)
    for label in ['Sắp tới','Đã hủy','Thiếu điểm danh','Đã chốt','Đã qua']:
        choice=panel.get_by_role('button',name=label)
        choice.click()
        expect(choice).to_have_attribute('aria-pressed','true')
    # Session 042 stays open with and without the tuition fixture.
    go('/admin/classes/'+room[:-3]+'030?tab=attendance')
    past=panel.get_by_role('button',name='Đã qua')
    expect(past).to_have_attribute('aria-pressed','true')
    panel.locator('a[href$="042"]').first.click()
    detail_dialog=page.get_by_role('dialog',name='Chi tiết buổi học')
    detail_dialog.get_by_role('button',name='Điểm danh và đối soát',exact=True).click()
    dialog=page.get_by_role('dialog',name='Điểm danh và đối soát')
    expect(dialog.get_by_text('Minh Anh',exact=True)).to_be_visible()
    dialog.get_by_label('Ghi chú Minh Anh').fill('Thử xem trước')
    check('attendance',dialog)
    toggle=dialog.get_by_role('button',name='Xác minh danh sách và đơn giá')
    toggle.click()
    expect(dialog.get_by_label('Đơn giá Minh Anh')).to_be_visible()
    expect(dialog.get_by_role('button',name='Lưu xác minh danh sách')).to_be_disabled()
    check('verify',dialog)
    toggle.click()
    dialog.get_by_label('Điểm danh Minh Anh').select_option('absent')
    dialog.get_by_label('Lý do vắng của Minh Anh').select_option('excused')
    dialog.get_by_role('button',name='Xem trước').click()
    expect(dialog.get_by_text('Vắng có phép',exact=False).first).to_be_visible()
    expect(dialog.get_by_text('Thử xem trước',exact=True)).to_be_visible()
    dialog.get_by_role('button',name='Chỉnh lại').click()
    expect(dialog.get_by_label('Ghi chú Minh Anh')).to_have_value('Thử xem trước')
    page.keyboard.press('Escape')
    expect(dialog).to_be_hidden()
    detail_dialog.get_by_role('button',name='Đóng',exact=True).click()
    expect(past).to_have_attribute('aria-pressed','true')
    btn('Học tập').click()
    expect(btn('Chương trình học')).to_have_attribute('aria-pressed','true')
    progress=main.locator('#tracking-'+room)
    editor=main.locator('#program-editor')
    expect(main.get_by_text('Nội dung từng buổi',exact=False).first).to_be_visible()
    expect(editor.get_by_role('button',name='Đổi loại lớp')).to_be_visible()
    if editor.get_by_role('button',name='Xác nhận chương trình').count():
        expect(editor).to_contain_text('Xác nhận chương trình')
        check('unconfirmed-course',editor)
    else:
        expect(progress).to_be_visible()
        check('progress',progress)
    btn('Nhận xét').click()
    expect(progress).to_have_count(0)
    expect(main.get_by_text('Nhận xét học sinh',exact=True)).to_be_visible()
    # The current schedule exposes lesson edits through the row action menu.
    go(base+'?tab=schedule')
    main.get_by_role('button',name='Thao tác',exact=True).first.click()
    page.get_by_role('menuitem',name='Sửa lịch',exact=True).click()
    expect(page.get_by_role('dialog').get_by_label('Ngày mới')).to_be_visible()
    page.keyboard.press('Escape')
    expect(page.get_by_role('dialog').get_by_label('Ngày mới')).to_be_hidden()
    go(base+'?tab=finance')
    finance=main.get_by_role('link',name='Buổi đã chốt và điều chỉnh')
    expect(finance).to_have_attribute('href','/admin/billing?view=items&room='+room)
    locked_room=room[:-3]+'030'
    locked=room[:-3]+'040'
    detail='/admin/classes/'+locked_room+'?tab=schedule&session='+locked
    go(detail)
    adjust=page.get_by_role('link',name='Điều chỉnh buổi đã chốt')
    expect(adjust).to_have_attribute('href','/admin/billing?view=items&room='+locked_room+'&session='+locked)
    expect(detail_dialog.get_by_role('button',name='Sửa lịch')).to_have_count(0)
    expect(detail_dialog.get_by_role('button',name='Điểm danh và đối soát')).to_have_count(0)
    adjust.click()
    expect(page.get_by_role('link',name='Về lớp')).to_have_attribute('href',detail)
    print('PASS calendar and billing links',flush=True)
    assert not errors,errors
    b.close()
    print('PASS admin')
