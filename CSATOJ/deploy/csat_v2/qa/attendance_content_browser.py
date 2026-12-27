# Uses a confirmed QA course. --configure sets it up on the disposable fixture.
import re
import sys
from playwright.sync_api import sync_playwright,expect
from portal_login import login,ORIGIN

room='20000000-0000-4000-8000-000000000031'
with sync_playwright() as w:
    b=w.chromium.launch(channel='msedge')
    errors=[]
    def page(role,url):
        t=b.new_page(viewport={'width':1366,'height':950})
        t.set_default_timeout(45000)
        t.context.add_cookies([dict(name=c.name,value=c.value,url=ORIGIN,httpOnly=c.name=='qaSession',sameSite='Lax') for c in login(role).cookies])
        t.on('pageerror',lambda e:errors.append(str(e)[:160]))
        t.goto(ORIGIN+url,wait_until='domcontentloaded')
        t.locator('[data-cookie-notice]').get_by_role('button',name='Từ chối',exact=True).click()
        return t
    if '--configure' in sys.argv:
        gate=login('quan-tri').get(ORIGIN+'/qa-profile-check',timeout=10,allow_redirects=False)
        if gate.status_code!=200 or gate.json()!={'disposable':True}:
            raise RuntimeError('Cần phiên thử tạm -P1 để cấu hình chương trình.')
        admin=page('quan-tri','/admin/classes/'+room+'?tab=program')
        editor=admin.locator('#program-editor')
        editor.get_by_role('button',name='Xác nhận chương trình').click()
        editor.get_by_label('Loại lớp').select_option(label='Kèm riêng')
        editor.get_by_label('Chương trình học').select_option(value='A1')
        editor.get_by_label('Lý do thay đổi').fill('Kiểm tra kiến thức trên dữ liệu giả')
        editor.get_by_role('checkbox').check()
        editor.get_by_role('button',name='Lưu thay đổi',exact=True).click()
        expect(editor.get_by_role('button',name='Sửa chương trình')).to_be_visible(timeout=20000)
        admin.close()
    sid=room[:-3]+'046'
    t=page('gia-su','/tutor/classes/'+room+'/session/'+sid+'?section=attendance')
    send=t.get_by_role('button',name='Chốt điểm danh và nội dung')
    search=t.get_by_label('Tìm kiến thức',exact=True)
    expect(t.get_by_text('Buổi đã chốt sổ.',exact=False)).to_have_count(0)
    expect(search).to_be_visible(timeout=20000)
    expect(send).to_be_disabled()
    present=t.get_by_role('group',name='Đức Anh').get_by_role('button',name='Có mặt',exact=True)
    expect(present).to_have_attribute('aria-pressed','true')
    t.get_by_role('button',name='Chỉ ôn tập',exact=True).click()
    expect(send).to_be_enabled()
    t.get_by_role('button',name='Học kiến thức',exact=True).click()
    expect(send).to_be_disabled()
    if t.get_by_label('Thêm buổi mẫu',exact=True).count():
        t.get_by_label('Thêm buổi mẫu',exact=True).select_option(index=1)
    search.fill('A02')
    t.get_by_role('checkbox',name='A02',exact=False).first.check()
    expect(send).to_be_enabled()
    if t.get_by_role('combobox',name=re.compile('^Kết quả ')).count():
        t.get_by_role('combobox',name=re.compile('^Kết quả ')).first.select_option('done')
    for width in (320,390,1366):
        t.set_viewport_size({'width':width,'height':950})
        t.wait_for_timeout(300)
        assert t.evaluate('document.documentElement.scrollWidth-innerWidth')<=1
    # Inspect the joint payload locally, never post attendance to the running class.
    sent=[]
    def capture(route):
        sent.append(route.request.post_data_json)
        route.abort()
    t.route('**/api/attendance',capture)
    send.click()
    t.get_by_role('button',name='Chỉnh lại',exact=True).click()
    assert not sent
    send.click()
    t.get_by_role('button',name='Xác nhận',exact=True).click()
    t.wait_for_timeout(700)
    assert len(sent)==1 and sent[0]['attendanceData']
    c=sent[0]['content']
    assert c['topics']==['A02'] and (not c['items'] or list(c['items'].values())==['done'])
    print('PASS tutor attendance and content',flush=True)
    if not t.get_by_label('Thêm buổi mẫu',exact=True).count():
        raise RuntimeError('Cần lớp 031 đã xác nhận chương trình A1. Chạy --configure trên phiên -P1 mới.')
    # Simulate one approved mapping for the prefill case, without changing the live catalog.
    def approved(route):
        if route.request.method!='POST':
            return route.continue_()
        response=route.fetch()
        data=response.json()
        if not data.get('items'):
            return route.fulfill(response=response)
        data['items'][0].update(linked=True,goals=['A01','A02'])
        route.fulfill(response=response,json=data)
    t.route('**/lesson_content*',approved)
    t.reload(wait_until='domcontentloaded')
    expect(send).to_be_enabled(timeout=45000)
    check=t.get_by_role('checkbox',name='A02').first
    expect(check).to_be_checked()
    result=t.get_by_role('combobox',name=re.compile('^Kết quả ')).first if t.get_by_role('combobox',name=re.compile('^Kết quả ')).count() else None
    if result:
        expect(result).to_have_value('done')
        check.uncheck()
        expect(result).to_have_value('started')
    else:
        check.uncheck()
    print('PASS approved template prefill and partial teaching',flush=True)
    t.close()
    t=page('quan-tri','/admin/classes/'+room+'?tab=program')
    link=t.get_by_role('link',name='Kiến thức trên CSATOJ').first
    expect(link).to_be_visible(timeout=45000)
    assert 'tab=templates&lesson=' in link.get_attribute('href')
    expect(t.get_by_role('button',name='Đặt kiến thức mẫu')).to_have_count(0)
    print('PASS admin OJ link')
    assert not errors, errors
    b.close()
