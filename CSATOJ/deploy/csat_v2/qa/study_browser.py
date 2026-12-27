# Read only, uses the local QA class with a confirmed course.
from playwright.sync_api import sync_playwright,expect
from portal_login import login,ORIGIN
import re

room='20000000-0000-4000-8000-000000000031'
with sync_playwright() as w:
    b=w.chromium.launch(channel='msedge')
    errors=[]
    def page(role,url):
        t=b.new_page(viewport={'width':1360,'height':950})
        t.set_default_timeout(45000)
        t.context.add_cookies([dict(name=c.name,value=c.value,url=ORIGIN,httpOnly=c.name=='qaSession',sameSite='Lax') for c in login(role).cookies])
        t.on('pageerror',lambda e:errors.append(str(e)[:160]))
        t.goto(ORIGIN+url,wait_until='domcontentloaded')
        try:t.get_by_role('button',name='Từ chối',exact=True).click(timeout=4000)
        except Exception:pass
        return t
    def widths(t,scope,name):
        for width in (1366,390,320):
            t.set_viewport_size({'width':width,'height':920})
            t.wait_for_timeout(350)
            print(name,width,t.evaluate('document.documentElement.scrollWidth-innerWidth'),flush=True)
            t.locator(scope).first.screenshot(path='.local/study-'+name+str(width)+'.png')
            assert t.evaluate('document.documentElement.scrollWidth-innerWidth')<=1
    t=page('gia-su','/tutor/classes')
    expect(t.locator('main')).to_contain_text('Danh sách lớp',timeout=30000)
    expect(t.locator('main')).not_to_contain_text('Lịch sử buổi học')
    expect(t.get_by_label('Ngày dạy',exact=True)).to_have_count(0)
    widths(t,'main','classes')
    t.close()
    t=page('gia-su','/tutor/classes/'+room)
    expect(t.locator('#students')).to_be_visible()
    t.get_by_text('Quản lý lớp và chương trình',exact=True).click()
    expect(t.get_by_role('button',name=re.compile('^(Sửa|Xác nhận) chương trình$'))).to_be_visible(timeout=18000)
    confirmed=t.get_by_role('button',name='Sửa chương trình',exact=True).is_visible()
    expect(t.locator('#students')).not_to_contain_text('Đang tải…',timeout=15000)
    widths(t,'#students','roster')
    schedule=t.request.post(ORIGIN+'/api/local/lesson-contests',headers={'Origin':ORIGIN},data={'op':'schedule'})
    assert schedule.ok
    day=next(s['day'] for s in schedule.json()['lessons'] if s['session_id']==room[:-3]+'046' and s['class_id']==room)
    row=t.locator('#sessions tr').filter(has=t.locator(f'time[datetime="{day}"]'))
    expect(row.locator('button button')).to_have_count(0)
    row.get_by_role('button',name='Thao tác buổi học '+day,exact=True).click()
    expect(t.get_by_role('menuitem',name='Hủy lẻ')).to_have_count(0)
    t.get_by_role('menuitem',name='Điểm danh',exact=True).click()
    t.wait_for_url('**/session/'+room[:-3]+'046?section=attendance')
    expect(t.get_by_role('group',name='Đức Anh').get_by_role('button',name='Có mặt')).to_have_attribute('aria-pressed','true',timeout=30000)
    expect(t.get_by_role('checkbox',name=re.compile('Mất tập trung')).first).to_be_visible(timeout=30000)
    expect(t.get_by_text('Theo dõi buổi học',exact=True)).to_have_count(0)
    expect(t.get_by_text('Học sinh cần chú ý và bài tập về nhà')).to_have_count(0)
    widths(t,'main','attendance')
    t.get_by_role('button',name='Điểm danh',exact=True).click()
    expect(t.get_by_text('Danh sách học sinh',exact=True)).to_be_visible()
    t.close()
    t=page('phu-huynh','/parents?student=20000000-0000-4000-8000-000000000012')
    expect(t.locator('#growth')).to_be_visible(timeout=60000)
    expect(t.locator('#roadmap h2')).to_have_text('Kiến thức của con')
    expect(t.locator('#reviews h2')).to_have_text('Nhận xét của gia sư')
    if confirmed:
        expect(t.locator('#development h2')).to_have_text('Định hướng của lớp')
        for label in ('Đã học','Đang học','Sắp học'):
            expect(t.locator('#development').get_by_text(label,exact=True)).to_have_count(0)
    expect(t.locator('#roadmap')).not_to_contain_text('Khóa học của con')
    expect(t.get_by_label('Chọn khóa học',exact=True)).to_have_count(0)
    if confirmed:expect(t.locator('#roadmap progress').first).to_be_visible()
    else:expect(t.locator('#roadmap')).to_contain_text('C++ nhập môn')
    t.wait_for_timeout(2000)
    print(t.locator('#insights').inner_text()[:200],t.locator('#growth').inner_text()[:220],flush=True)
    widths(t,'#development' if confirmed else '#roadmap','path')
    widths(t,'#growth','growth')
    assert not errors, errors
    b.close()
    print('PASS study')
