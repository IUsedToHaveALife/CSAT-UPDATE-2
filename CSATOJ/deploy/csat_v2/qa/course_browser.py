from pathlib import Path
from playwright.sync_api import sync_playwright, expect
w=sync_playwright().start()
b=w.chromium.launch(channel='msedge')
p=b.new_page(viewport={'width':1360,'height':1000})
p.route('**/*',lambda r:r.continue_() if r.request.url.startswith(('http://127.0.0.1:','file:')) else r.abort())
p.on('pageerror',lambda e:print('ERROR',str(e)[:120]))
from portal_login import ORIGIN as origin
p.goto(Path('.local/gia-su-oj.html').resolve().as_uri(),wait_until='domcontentloaded')
p.wait_for_url('**/tutor/dashboard?view=scheduled',timeout=35000)
p.wait_for_timeout(1400)
p.set_default_timeout(11000)
def txt():
 print(p.locator('body').inner_text()[:520])
def button(t):
 return p.get_by_role('button',name=t,exact=True)
if button('Từ chối').is_visible():button('Từ chối').evaluate('e=>e.click()')
def api(**args):
 return p.evaluate("""async data=>{const r=await fetch('/api/local/lesson-contests',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});return [r.status,await r.json()]}""",args)
def lesson(n):
 p.locator('a[href$="0000000000'+str(n)+'"]').first.click()
 button('Tạo từ mẫu').wait_for(timeout=24000)
def draft(code):
 button('Tạo từ mẫu').click()
 p.locator('[data-template="'+code+'"]').click()
 button('Tạo và giao').wait_for()
def overflow():
 for width in [1360,390,320,1360]:
  p.set_viewport_size({'width':width,'height':1020})
  p.wait_for_timeout(160)
  print(width,p.evaluate('document.documentElement.scrollWidth-innerWidth'))
import json
source=json.loads(Path('.local/lesson-sheets/curriculum.json').read_text('utf8'))
def uid(n):return '20000000-0000-4000-8000-%012d'%n
where=dict(classId=uid(31),session=uid(60))
for group in ('classwork','homework','other'):
 code,out=api(op='builder',category=group,**where)
 assert code==200 and len(out['templates'])==(0 if group=='other' else 198)
 bank=dict(out['bank'])
 for item in out['templates']:
  template=source[item['code']]
  assert item['category']==group and all(item[k]==template[k] for k in ('title','method','kind','course','required','minutes','lesson'))
  assert len(item['problems'])==len(template['problems'])
  for x,y in zip(item['problems'],template['problems']):
   assert x['code'] in bank and all(y[k]==v for k,v in x.items())
 print(group,'OK',len(out['templates']),len(bank))
lesson(60)
button('Tạo từ mẫu').click()
for c,count in [('A1',25),('A2',42),('B',60),('C',71)]:
 button(c+' · '+str(count)).click()
 expect(p.locator('[data-template]')).to_have_count(count)
button('Đóng kho mẫu').click()
p.get_by_role('button',name='Cuộc thi khác ·').first.click()
button('Tự tạo cuộc thi').click()
button('Tạo và giao').wait_for()
assert not p.locator('[data-problem]').count() and not p.locator('[data-template]').count()
assert not p.get_by_label('Tên cuộc thi').input_value()
assert button('Tạo và giao').is_disabled()
button('Hủy').click()
p.get_by_role('dialog').last.get_by_role('button',name='Bỏ bản nháp',exact=True).click()
p.get_by_role('button',name='Bài tập về nhà ·').first.click()
draft('A1-khoa-2026-02-L01-VN')
assert p.get_by_label('Phân loại').input_value()=='homework'
assert p.get_by_label('Tên cuộc thi').input_value()==source['A1-khoa-2026-02-L01-VN']['title']
def codes():return p.locator('[data-problem]').evaluate_all("els=>els.map(e=>e.dataset.problem)")
assert codes()==[r['code'] for r in source['A1-khoa-2026-02-L01-VN']['problems']]
p.get_by_label('Tên cuộc thi').fill('C++ nhập môn · Luyện tập sau buổi 1')
button('Đưa bài 2 lên').click()
button('Bỏ bài 4').click()
p.get_by_label('Thêm bài từ kho OJ').fill('xin_chao')
p.get_by_role('button',name='Xin chào! · xin_chao',exact=True).click()
p.locator('[data-problem] input').first.fill('75')
p.locator('[data-problem] input').nth(1).fill('4')
p.locator('details').filter(has_text='Cấu hình trên OJ').locator('summary').click()
p.get_by_label('Thể thức').select_option('ioi16')
p.get_by_label('Mô tả cuộc thi').fill('Bài tập về nhà cho lớp C++ nhập môn.')
p.get_by_label('Ẩn nhãn bài tập').check()
p.get_by_label('Vẫn tạo cho lớp').check()
assert button('Tạo và giao').is_enabled()
overflow()
print('selected',codes())
with p.expect_response(lambda r:r.url.endswith('/api/local/lesson-contests') and r.request.post_data_json.get('op')=='create') as resp:
 button('Tạo và giao').click()
print(resp.value.status,resp.value.text()[:190])
expect(p.get_by_text('Đã tạo “',exact=False)).to_be_visible(timeout=12000)
expect(p.get_by_text('C++ nhập môn · Luyện tập sau buổi 1',exact=True)).to_be_visible()
p.screenshot(path='outputs/tao-va-giao-local.png')
p.reload()
p.get_by_role('button',name='Bài tập về nhà ·').first.click()
expect(p.get_by_text('C++ nhập môn · Luyện tập sau buổi 1',exact=True)).to_be_visible()
print('PASS creation, assignment and reload')
b.close()
