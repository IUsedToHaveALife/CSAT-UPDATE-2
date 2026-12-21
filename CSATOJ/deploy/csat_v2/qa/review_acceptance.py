"""UI acceptance against the local AI + a disposable in-memory SQL fixture. Never publish to the preview."""
import json, subprocess, sys, time
from pathlib import Path
from urllib.parse import parse_qs, urlsplit
from playwright.sync_api import sync_playwright,expect
from portal_login import login,ORIGIN

cid='20000000-0000-4000-8000-000000000030'
sid=cid[:-2]+'10'
month='2026-06'
url=f'{ORIGIN}/tutor/classes/{cid}/students/{sid}/review?month={month}'
client=login('gia-su')
def snapshot():
    result=[]
    for student in [sid,sid[:-2]+'11']:
        data=client.get(ORIGIN+'/api/tutor/reviews',params=dict(class_id=cid,student_id=student,review_period='month',month=month),timeout=60)
        data.raise_for_status()
        result.append(data.json()['reviews'])
    return result
before=snapshot()
db=subprocess.Popen(['node',str(Path(__file__).with_name('review_acceptance_db.cjs'))],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True,encoding='utf8')
def sql(op,body=None):
    db.stdin.write(json.dumps(dict(op=op,body=body))+'\n')
    db.stdin.flush()
    answer=json.loads(db.stdout.readline())
    if op!='save' and isinstance(answer,dict):assert 'error' not in answer,answer
    return answer
assert json.loads(db.stdout.readline())['ready']
performance=[]
posts=[]
errors=[]
mode='online'
delayed=[]
def adapter(route):
    global mode
    req=route.request
    u=urlsplit(req.url)
    if u.path=='/api/tutor/reviews/suggest':
        if mode=='pending':
            delayed.append(route)
            return
        if mode=='undo':return route.fulfill(json={'text':'Gợi ý thử cần duyệt.','facts':[]})
        if mode=='offline':return route.abort('failed')
        if mode=='slow':return route.fulfill(status=503,json={'error':'AI đang bận.'})
        return route.continue_()
    if u.path=='/api/tutor/reviews' and req.method=='POST':
        body=req.post_data_json
        posts.append(body)
        if mode=='failSave':
            mode='online'
            return route.abort('failed')
        data=sql('save',body)
        return route.fulfill(status=409 if data.get('code') else 200,json=data)
    if req.method=='GET' and u.path in ['/api/learning','/api/tutor/reviews']:
        response=route.fetch()
        data=response.json()
        if u.path=='/api/learning':
            data['queue']=sql('queue')
        else:
            sid2=parse_qs(u.query)['student_id'][0]
            data['reviews']=sql('list',sid2)+[r for r in data['reviews'] if r['month_year']!=month]
        return route.fulfill(response=response,json=data)
    if req.method not in ['GET','HEAD','OPTIONS'] and u.path.startswith('/api/tutor/reviews'):
        return route.abort()
    route.continue_()

def button(name):
    return page.get_by_role('button',name=name,exact=True)
def open_editor(width):
    page.set_viewport_size({'width':width,'height':900})
    started=time.monotonic()
    page.goto(url,wait_until='domcontentloaded')
    box.wait_for()
    page.add_style_tag(content='nextjs-portal{display:none!important}')
    if button('Từ chối').is_visible():button('Từ chối').click()
    assert page.locator('textarea:visible').count()==1
    check_width()
    return started
def check_width():
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),page.viewport_size
def sent():
    page.get_by_role('heading',name='Đã gửi nhận xét').wait_for()
    assert not box.count()
    assert len([entry for entry in posts if entry['review_status']=='published'])==1
    assert sql('parent')[0]['general_assessment']==posts[-1]['general_assessment']
    check_width()
def start():
    posts.clear()
    assert sql('start')['ok']
def finish():
    assert sql('rollback')['ok']
def run_ai(width):
    start()
    began=open_editor(width)
    assert not box.input_value() and button('Gửi nhận xét').is_disabled()
    box.fill('Con có mặt 2/3 buổi. Con tự tìm được lỗi vượt chỉ số mảng.')
    ready=time.monotonic()
    button('Gợi ý bằng AI').click()
    message=page.get_by_text('Hãy kiểm tra lại nội dung trước khi gửi.',exact=False)
    alert=page.locator('section:has(#monthly-review) [role=alert]')
    message.or_(alert).first.wait_for(timeout=85000)
    assert message.is_visible(),alert.first.inner_text()
    generated=time.monotonic()
    text=box.input_value()
    assert '2/3' in text and '\n' not in text,text
    check_width()
    page.get_by_text('Đã lưu nháp',exact=True).wait_for()
    assert sql('list',sid)[0]['general_assessment']==text
    assert not sql('parent') and not any(p['review_status']=='published' for p in posts)
    page.screenshot(path=f'outputs/kiem-tra-78-{width}.png',full_page=True)
    button('Gửi nhận xét').click()
    sent()
    done=time.monotonic()
    clicks=page.evaluate('window.testClicks')
    assert clicks==2,clicks
    record=dict(width=width,clicks=clicks,load=round(ready-began,2),ai=round(generated-ready,2),total=round(done-began,2))
    performance.append(record)
    print('PASS AI',record,flush=True)
    finish()

def run_style():
    start()
    open_editor(390)
    notes='Tháng này con đã tự tìm được lỗi trong chương trình và thường xuyên đặt câu hỏi cho gia sư. Đôi lúc con còn quên thử những trường hợp đặc biệt trước khi nộp bài.'
    box.fill(notes)
    button('Rút gọn').click()
    page.get_by_text('Đã rút gọn theo quy tắc',exact=False).wait_for()
    edited=box.input_value()
    assert len(edited)<=len(notes)*.8 and 'thường hỏi' in edited and 'đôi lúc' in edited
    page.get_by_text('Đã giảm',exact=False).first.click()
    page.get_by_text('Ưu tiên một đoạn',exact=False).wait_for()
    check_width()
    assert 'Chưa đối chiếu được với lớp' not in page.locator('body').inner_text()
    page.screenshot(path='outputs/kiem-tra-78-rut-gon.png',full_page=True)
    button('Hoàn tác').click()
    assert box.input_value()==notes
    tech='Con tự nghĩ được cách O(n log n) bằng binary search nhưng còn nhầm lower_bound và upper_bound khi mảng có phần tử trùng.'
    box.fill(tech)
    page.get_by_text('Diễn giải thuật ngữ',exact=False).wait_for()
    button('Viết lại').click()
    page.get_by_text('Đã diễn đạt lại theo văn phong CSAT.',exact=False).wait_for()
    assert '_bound' not in box.input_value() and 'chia đôi' in box.input_value()
    page.get_by_text('Đã lưu nháp',exact=True).wait_for()
    assert not sql('parent') and all(row['review_status']=='draft' for row in posts)
    if before[1] and (before[1][0].get('general_assessment') or '').startswith('Con có mặt 0/1 buổi đã điểm danh. Con có thể '):
        # Compare only the practice advice, not the other student's attendance.
        box.fill(before[1][0]['general_assessment'].split('. ',1)[1])
        button('Gợi ý bằng AI').click()
        page.get_by_text('Trùng phần lời với một nhận xét khác trong lớp.',exact=False).wait_for()
        assert '0/1' not in box.input_value()
        page.get_by_text('Đã lưu nháp',exact=True).wait_for()
        page.screenshot(path='outputs/kiem-tra-78-canh-bao.png',full_page=True)
        assert not sql('parent')
        print('PASS real local duplicate comparison',flush=True)
    print('PASS style, shorter, undo, terminology, no publication',flush=True)
    finish()

def run_verification():
    start()
    open_editor(390)
    button('Gợi ý bằng AI').click()
    page.get_by_text('Hiện chỉ có thông tin buổi học.',exact=False).wait_for()
    assert not box.input_value() and not posts
    note='Con đi học đầy đủ.'
    box.fill(note)
    button('Gợi ý bằng AI').click()
    page.get_by_text('Ghi chú chưa khớp',exact=False).wait_for()
    assert box.input_value()==note
    page.get_by_text('Dữ liệu đối chiếu của gia sư',exact=True).click()
    page.get_by_text('Có mặt 2/3 buổi đã điểm danh.',exact=True).wait_for()
    check_width()
    page.screenshot(path='outputs/kiem-tra-mau-thuan.png',full_page=True)
    assert not sql('parent') and all(row['review_status']=='draft' for row in posts)
    page.get_by_text('Đã lưu nháp',exact=True).wait_for()
    print('PASS missing observation and attendance conflict, source visible, original retained',flush=True)
    finish()

def run_edge_cases():
    global mode
    start()
    open_editor(320)
    mode='pending'
    button('Gợi ý bằng AI').click()
    page.get_by_text('AI đang soạn trên máy.',exact=False).wait_for()
    assert button('Gửi nhận xét').is_disabled()
    box.fill('Gia sư đang nhập.')
    assert len(delayed)==1
    delayed.pop().fulfill(json={'text':'Không được ghi đè.','facts':[]})
    page.wait_for_timeout(250)
    assert box.input_value()=='Gia sư đang nhập.'
    mode='undo'
    button('Viết lại').click()
    button('Hoàn tác').click()
    assert box.input_value()=='Gia sư đang nhập.'
    print('PASS abort late response, undo',flush=True)
    mode='offline'
    notes='Con đã tự tìm lỗi trong vòng lặp, cần thử thêm trường hợp rỗng.'
    box.fill(notes)
    button('Viết lại').click()
    page.get_by_text('Chưa kết nối được với AI.',exact=False).wait_for()
    assert box.input_value()==notes
    mode='failSave'
    button('Lưu lại').wait_for(timeout=12000)
    assert box.input_value()==notes
    button('Lưu lại').click()
    page.get_by_text('Đã lưu nháp',exact=True).wait_for()
    assert not sql('parent')
    open_editor(320)
    assert box.input_value()==notes
    mode='slow'
    button('Gợi ý bằng AI').click()
    page.get_by_text('AI đang bận.',exact=True).wait_for()
    assert box.input_value()==notes
    button('Gửi nhận xét').click()
    sent()
    page.reload()
    page.get_by_role('heading',name='Đã gửi nhận xét').wait_for()
    assert page.get_by_text(notes,exact=True).first.is_visible() and not box.count()
    print('PASS offline AI, failed autosave, retry, reload, private draft, manual publication',flush=True)
    mode='online'
    finish()
    start()
    open_editor(390)
    box.fill('Lời nhận xét đầu tiên.')
    page.get_by_text('Đã lưu nháp',exact=True).wait_for()
    first=sql('list',sid)[0]
    newer='Bản đã sửa ở phiên thứ hai.'
    latest=sql('save',dict(posts[-1],expected_updated_at=first['updated_at'],general_assessment=newer))
    assert latest['review']['updated_at']!=first['updated_at']
    mine='Nội dung đang viết cần giữ.'
    box.fill(mine)
    button('Gửi và chuyển tiếp →').click()
    page.get_by_text('Không lưu được nhận xét ở phiên này.',exact=True).wait_for()
    assert page.url==url and box.input_value()==mine
    assert sql('list',sid)[0]['general_assessment']==newer and not sql('parent')
    print('PASS stale draft rejected, current text retained, no advance',flush=True)
    finish()

try:
    with sync_playwright() as w:
        browser=w.chromium.launch(channel='msedge',args=['--disable-gpu'])
        page=browser.new_page(locale='vi-VN')
        page.context.add_cookies([dict(name=c.name,value=c.value,url=ORIGIN) for c in client.cookies])
        page.set_default_timeout(30000)
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.route('**/api/**',adapter)
        page.add_init_script("""window.testClicks=0; document.addEventListener('click',e=>{
          if(e.target.closest('button') && e.target.closest('section')?.querySelector('#monthly-review')) window.testClicks++;
        },true)""")
        expect.set_options(timeout=20000)
        box=page.locator('#monthly-review')
        if 'style' in sys.argv or len(sys.argv)==1:run_style()
        if 'verify' in sys.argv or len(sys.argv)==1:run_verification()
        if 'manual' in sys.argv or len(sys.argv)==1:run_edge_cases()
        if 'ai' in sys.argv or len(sys.argv)==1:
            for width in [1360,390,320]:run_ai(width)
            Path('outputs/month-review-78-timing.json').write_text(json.dumps(performance,indent=2),encoding='utf8')
        assert not errors,errors
        browser.close()
finally:
    db.stdin.close()
    db.wait(timeout=20)
    assert snapshot()==before,'The preview changed during QA'
    print('PASS preview unchanged',flush=True)
