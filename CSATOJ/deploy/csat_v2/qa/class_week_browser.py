"""Run with CSAT_PROFILE_TEST=disposable and the family fixture."""
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
import re
from portal_login import ORIGIN as base
room='20000000-0000-4000-8000-000000000030'
with sync_playwright() as w:
    b=w.chromium.launch(channel="msedge")
    def new(role,route):
        p=b.new_page(viewport={'width':390,'height':860})
        ticket=re.search('name="ticket" value="([^"]+)',Path('.local/'+role+'.html').read_text(encoding='utf8')).group(1)
        assert p.request.post(base+'/qa-'+route,form={'ticket':ticket},max_redirects=0).status==303
        p.on('response',lambda r: print(r.status,r.url.split('?')[0]) if 'class-week' in r.url or r.status>=400 else None)
        p.add_locator_handler(p.get_by_role('button',name='Từ chối',exact=True),lambda loc:loc.click())
        return p
    a=new('quan-tri','admin')
    if not a.request.get(base+'/qa-profile-check').json().get('disposable'):
        raise RuntimeError('Requires disposable profile test mode')
    t=new('gia-su','teacher')
    f=new('phu-huynh','parent')
    def click(p,s): p.get_by_role('button',name=s,exact=True).first.click(timeout=8500)
    def check(p):
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),p.url
    try:
        t.goto(base+'/tutor/classes/'+room)
        t.get_by_role('button',name=re.compile('^(Thiết lập|Chỉnh sửa)$')).last.click(timeout=10000)
        t.get_by_label('Lớp không có lịch cố định').uncheck()
        t.locator('input[id^=config-start]').fill('17:15')
        click(t,'Lưu lịch')
        expect(t.get_by_text('Thứ 2 · 17:15–20:00',exact=True)).to_be_visible(timeout=12000)
        check(t)
        click(t,'Tạo buổi hàng loạt')
        assert t.locator('input[id^=config-start]').input_value()=='17:15'
        t.locator('input[id^=config-start]').fill('16:30')
        check(t)
        t.keyboard.press('Escape')
        click(t,'Tạo buổi hàng loạt')
        assert t.locator('input[id^=config-start]').input_value()=='17:15'
        t.keyboard.press('Escape')
        print('tutor OK')
        f.goto(base+'/parents?student=20000000-0000-4000-8000-000000000010&room='+room)
        expect(f.get_by_text(re.compile('Lịch cố định · Thứ 2 · 17:15'))).to_be_visible(timeout=12000)
        check(f)
        print('family OK')
        a.goto(base+'/admin/tutors/'+room[:-2]+'20?tab=schedule')
        expect(a.get_by_text('Thứ 2 · 17:15–20:00',exact=True).first).to_be_visible(timeout=12000)
        check(a)
        a.goto(base+'/admin/classes/'+room+'?tab=schedule')
        a.get_by_text('Xếp lịch học',exact=True).click()
        expect(a.get_by_text('Thứ 2 · 17:15–20:00',exact=True).first).to_be_visible(timeout=12000)
        a.get_by_role('button',name='Chỉnh sửa',exact=True).last.click()
        a.get_by_label('Lớp không có lịch cố định').check()
        click(a,'Lưu lịch')
        expect(a.locator('[data-slot=card-description]').filter(has_text='Lớp không có lịch cố định')).to_have_count(1,timeout=12000)
        check(a)
        t.reload()
        expect(t.get_by_text('Lớp không có lịch cố định',exact=True)).to_be_visible(timeout=12000)
        print('admin OK')
    finally:
        b.close()
