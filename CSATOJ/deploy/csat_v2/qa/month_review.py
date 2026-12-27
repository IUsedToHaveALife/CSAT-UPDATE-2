"""Only use the loopback family fixture. Publishes in a previously empty test month."""
from portal_login import ORIGIN,login,parent_page
from playwright.sync_api import sync_playwright,expect
cid='20000000-0000-4000-8000-000000000030'
student=cid[:-2]+'10'
url=f'{ORIGIN}/tutor/classes/{cid}/students/{student}/review'
s=login('gia-su')
with sync_playwright() as w:
 b=w.chromium.launch(channel='msedge',args=['--disable-gpu'])
 p=b.new_page(viewport={'width':1360,'height':940})
 p.context.add_cookies([dict(name=c.name,value=c.value,url=ORIGIN) for c in s.cookies])
 p.set_default_timeout(80000)
 p.on('pageerror',lambda e:print('page error',e,flush=True))
 p.goto(url,timeout=90000)
 p.add_style_tag(content='nextjs-portal{display:none!important}')
 expect(p.get_by_role('heading',name='Đã gửi nhận xét')).to_be_visible(timeout=30000)
 if p.get_by_text('Từ chối',exact=True).is_visible():p.get_by_text('Từ chối',exact=True).click()
 print('PASS old published',flush=True)
 for month in ['2026-11','2026-10','2026-09','2026-08']:
  p.locator('input[type=month]').fill(month)
  p.wait_for_timeout(1200)
  p.locator('input[type=month]').wait_for()
  if p.locator('#monthly-review').count():break
 else:raise RuntimeError('Cần phiên thử mới, các tháng thử đã được công bố.')
 box=p.locator('#monthly-review')
 box.wait_for()
 assert p.locator('textarea:visible').count()==1
 p.add_style_tag(content='nextjs-portal{display:none!important}')
 p.screenshot(path='.local/month-qa/nhan-xet-thang.png')
 for width in [390,320]:
  p.set_viewport_size({'width':width,'height':880})
  assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
  if width==390:p.screenshot(path='.local/month-qa/nhan-xet-thang-mobile.png')
 p.get_by_text('Nhận xét theo tuần hoặc ngày').click()
 p.locator('select').filter(has=p.locator('option[value=week]')).select_option('week')
 p.get_by_text('Nhận xét bằng lời',exact=True).wait_for()
 print('PASS week',flush=True)
 p.wait_for_timeout(1000)
 p.goto(url+'?month='+month)
 notes='Trong tháng '+str(int(month[-2:]))+', con đã tự sửa lỗi trong chương trình nhưng đôi khi còn quên kiểm tra trường hợp hai số bằng nhau.'
 box.fill(notes)
 p.get_by_text('Đã lưu nháp',exact=True).wait_for()
 p.reload()
 expect(box).to_have_value(notes,timeout=25000)
 h=b.new_page()
 parent_page(h)
 parent=ORIGIN+'/parents?student='+student+'&month='+month
 h.goto(parent,timeout=90000)
 assert notes not in h.locator('body').inner_text()
 print('PASS private draft, reload, mobile',flush=True)
 p.get_by_role('button',name='Viết lại',exact=True).click()
 p.get_by_role('button',name='Hoàn tác').wait_for()
 print('AI',box.input_value(),flush=True)
 p.get_by_role('button',name='Hoàn tác').click()
 expect(box).to_have_value(notes)
 p.get_by_role('button',name='Gửi nhận xét',exact=True).click()
 p.get_by_role('heading',name='Đã gửi nhận xét').wait_for()
 h.reload()
 h.get_by_text(notes,exact=True).first.wait_for(timeout=30000)
 assert 'Đánh giá chung' not in h.locator('article').filter(has_text=notes).first.inner_text()
 print('PASS undo, publish, parent',flush=True)
 b.close()
