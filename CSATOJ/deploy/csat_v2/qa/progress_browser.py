# Read only, uses the local QA class with a confirmed course.
from playwright.sync_api import sync_playwright,expect
from portal_login import login,ORIGIN

room='20000000-0000-4000-8000-000000000031'
with sync_playwright() as w:
    b=w.chromium.launch(channel='msedge')
    def page(role,url):
        t=b.new_page(viewport={'width':1360,'height':950})
        t.set_default_timeout(45000)
        t.context.add_cookies([dict(name=c.name,value=c.value,url=ORIGIN,httpOnly=c.name=='qaSession',sameSite='Lax') for c in login(role).cookies])
        t.on('pageerror',lambda e:print('ERROR',str(e)[:160]))
        t.goto(ORIGIN+url,wait_until='domcontentloaded')
        try:t.get_by_role('button',name='Từ chối',exact=True).click(timeout=4000)
        except Exception:pass
        return t
    for role,prefix in [('gia-su','/tutor/classes/'),('quan-tri','/admin/classes/')]:
        t=page(role,prefix+room+('?tab=program' if role=='quan-tri' else ''))
        panel=t.locator('#tracking-'+room)
        if role=='gia-su':
            panel.get_by_role('button',name='Theo dõi buổi mẫu').click()
        panel.get_by_label('Lọc giao bài').select_option('no')
        panel.get_by_label('Lọc tiến độ').select_option('new')
        panel.get_by_label('Tìm buổi mẫu').fill('A1-1')
        expect(panel).to_contain_text('C++ đầu tiên')
        panel.get_by_label('Buổi thực tế').select_option(index=1)
        print(role,panel.inner_text()[:280],flush=True)
        for width in (1360,390):
            t.set_viewport_size({'width':width,'height':950})
            t.wait_for_timeout(350)
            print(width,t.evaluate('document.documentElement.scrollWidth-innerWidth'),flush=True)
            assert panel.evaluate('e=>e.scrollWidth-e.clientWidth')<=1
        if role=='gia-su':
            sid=panel.get_by_label('Buổi thực tế').input_value()
            t.goto(ORIGIN+prefix+room+'/session/'+sid+'?section=oj',wait_until='domcontentloaded')
            t.get_by_role('button',name='Tạo từ mẫu').first.click()
            t.get_by_label('Giao buổi mẫu',exact=True).select_option('no')
            t.get_by_label('Tiến độ buổi mẫu',exact=True).select_option('new')
            expect(t.locator('[data-template]').first).to_be_visible(timeout=30000)
            print('OJ',t.locator('[data-template]').count(),flush=True)
        t.close()
    t=page('phu-huynh','/parents?student=20000000-0000-4000-8000-000000000012')
    p=t.locator('#roadmap progress[aria-label^="Tiến độ lớp"]')
    expect(p.first).to_be_visible(timeout=45000)
    text=p.first.locator('..').inner_text()
    assert 'buổi chuẩn' not in text and 'buổi mẫu' not in text
    print(text,flush=True)
    b.close()
