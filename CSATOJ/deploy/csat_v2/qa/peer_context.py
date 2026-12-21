"""Only synthetic profiles on loopback. Restore baseline after any grade changes."""
from portal_login import ORIGIN,login,parent_page
from playwright.sync_api import sync_playwright,expect
cid='20000000-0000-4000-8000-000000000030'
student=cid[:-2]+'10'
s=login('gia-su')
def call(session,action='read',version=0,payload=None,room=cid):
 return session.post(ORIGIN+'/api/tutor/publication',headers={'Origin':ORIGIN},json=dict(action=action,classId=room,studentId=student,version=version,payload=payload),timeout=45)
original=call(s).json()['peerProfile']
assert original['grade']==9
payload=dict(action='save',grade=9,started=original['started'])
assert call(login(),'profile',original['version'],payload).status_code==403
assert call(s,'profile',original['version'],payload,cid[:-2]+'31').status_code==403
assert call(s,'profile',original['version']-1,payload).status_code==409
assert call(s,'profile',original['version'],dict(payload,started='2999-01')).status_code==422
print('PASS parent denied, wrong class, stale version, future start')
url=ORIGIN+'/api/admin/path-benchmarks'
admin=login('quan-tri')
for client in [s,login()]:
 assert client.get(url,timeout=60).status_code in [401,403]
def update(table):
 return admin.post(url,headers={'Origin':ORIGIN},json=table,timeout=45)
initial=admin.get(url,timeout=60)
assert initial.ok,(initial.status_code,initial.text[:200])
table=initial.json()
assert table['levels'][2][3]==1200
print('PASS admin only, benchmark read')
with sync_playwright() as w:
 b=w.chromium.launch(channel='msedge')
 p=b.new_page(viewport={'width':1360,'height':1020})
 h=b.new_page(viewport={'width':1360,'height':1020})
 for page in (h,p):
  page.set_default_timeout(45000)
  page.route('**/*',lambda r:r.continue_() if r.request.url.startswith('http://127.0.0.1:') else r.abort())
 expect.set_options(timeout=35000)
 p.context.add_cookies([dict(name=c.name,value=c.value,url=ORIGIN) for c in s.cookies])
 parent_page(h)
 def visit(page,url):
  page.goto(url,wait_until='domcontentloaded')
  page.add_style_tag(content='nextjs-portal{display:none!important}')
  expect(page.locator('#insights') if page==h else page.get_by_text('Khối 9 · Học lập trình từ',exact=False).first).to_be_visible()
  page.wait_for_timeout(1600)
  if page.get_by_text('Từ chối',exact=True).first.is_visible():
   page.get_by_text('Từ chối',exact=True).first.click()
   page.wait_for_timeout(1600)
 def parent(n='10'):
  visit(h,ORIGIN+'/parents?student='+student[:-2]+n)
  expect(h.locator('#insights')).to_be_visible()
  return h.locator('[data-peer]')
 def scores():
  return [m.get_attribute('data-score') for m in h.locator('[data-score]').all()]
 def snap(page,name,width=1360):
  page.set_viewport_size({'width':width,'height':1020})
  if page==h:
   expect(h.locator('[data-peer]')).to_be_visible()
   expect(h.locator('.parent-profile')).not_to_contain_text('Đang tải')
   h.wait_for_timeout(850)
   expect(h.locator('[data-peer]')).to_be_visible()
   h.locator('[data-peer]').evaluate('e=>e.open=true')
   h.evaluate("window.scrollTo({top:innerWidth>=1000?0:document.getElementById('insights').getBoundingClientRect().top+scrollY-95,behavior:'instant'})")
  page.add_style_tag(content='nextjs-portal{display:none!important}')
  page.evaluate('document.fonts.ready')
  page.wait_for_timeout(400)
  if page==h:expect(h.locator('[data-peer] p').first).to_be_in_viewport()
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
  page.screenshot(path='outputs/bon-tang-'+name+'.png',animations='disabled')
 def save(grade):
  if not p.get_by_label('Khối lớp',exact=True).is_visible():
   p.get_by_text('· Học lập trình từ',exact=False).first.click()
  p.get_by_label('Khối lớp',exact=True).select_option(str(grade))
  with p.expect_response(lambda r:r.url.endswith('/api/tutor/publication') and r.request.post_data_json.get('action')=='profile') as result:
   p.get_by_role('button',name='Lưu thông tin',exact=True).click()
  print('save grade',grade,result.value.status)
  assert result.value.ok,(result.value.status,result.value.text()[:140])
  assert call(s).json()['peerProfile']['grade']==grade
 try:
  peer=parent()
  expect(peer).to_have_attribute('data-tier','1')
  expect(peer).to_contain_text('Cùng khối 9')
  assert peer.locator('[data-note]').count()<=2
  expect(peer.locator('.show-detail')).to_be_visible()
  expect(peer.locator('.hide-detail')).not_to_be_visible()
  expect(peer).to_contain_text('8 tháng')
  baseline=scores()
  assert len(baseline)==2 and all(baseline),baseline
  quick=h.locator('#insights h3').all_inner_texts()
  assert 'Hồ sơ mô phỏng' not in h.content()
  peer.locator('summary').click()
  h.evaluate("window.scrollTo({top:0,behavior:'instant'})")
  snap(h,'phu-huynh')
  text=peer.locator('[data-note]').all_inner_texts()
  for width in (320,390,768):
   h.set_viewport_size({'width':width,'height':1020})
   h.locator('#insights').evaluate('e=>window.scrollTo({top:e.getBoundingClientRect().top+scrollY-100,behavior:"instant"})')
   snap(h,str(width),width)
  h.set_viewport_size({'width':1360,'height':1020})
  print('PASS comparison, no peer identities and responsive layout, forecasts',baseline)
  expect(parent('12')).to_have_count(0)
  visit(p,ORIGIN+'/tutor/classes/'+cid+'/students/'+student+'/learning')
  p.get_by_text('Khối 9 · Học lập trình từ',exact=False).first.click()
  expect(p.get_by_label('Khối lớp',exact=True)).to_have_value('9')
  snap(p,'gia-su')
  save(8)
  expect(parent()).to_have_attribute('data-tier','2')
  snap(h,'mo-rong')
  assert scores()==baseline and h.locator('#insights h3').all_inner_texts()==quick
  save(7)
  expect(parent()).to_have_attribute('data-tier','3')
  snap(h,'lo-trinh')
  assert scores()==baseline and h.locator('#insights h3').all_inner_texts()==quick
  save(9)
  expect(parent()).to_have_attribute('data-tier','1')
  assert scores()==baseline and h.locator('#insights h3').all_inner_texts()==quick
  p.get_by_role('button',name='Xem trước cho phụ huynh',exact=True).click()
  expect(p.locator('main [data-preview] [data-peer]')).to_be_visible()
  preview=p.locator('main [data-preview] [data-peer]')
  assert preview.locator('[data-note]').all_inner_texts()==text
  assert preview.locator('p').all_text_contents()==peer.locator('p').all_text_contents()
  print('PASS tutor preview and parent details match')
  current=call(s).json()['peerProfile']
  assert call(s,'profile',current['version'],dict(payload,grade=3)).ok
  expect(parent()).to_have_attribute('data-tier','4')
  snap(h,'ca-nhan')
  assert scores()==baseline
  current=call(s).json()['peerProfile']
  assert call(s,'profile',current['version'],payload).ok
  print('PASS personal baseline without peers or benchmark')
  table['levels'][2][3]=1000
  response=update(table)
  assert response.ok,(response.status_code,response.text[:200])
  try:
   assert update(table).status_code==409
   expect(parent()).to_contain_text('Mốc tham khảo của lộ trình CSAT là Vận dụng')
   assert scores()==baseline
  finally:
   restored=response.json()
   restored['levels'][2][3]=1200
   assert update(restored).ok
  expect(parent()).to_contain_text('Mốc tham khảo của lộ trình CSAT là Nâng cao')
  expect(h.locator('[data-peer]')).to_have_attribute('data-tier','1')
  h.evaluate("window.scrollTo({top:0,behavior:'instant'})")
  h.wait_for_timeout(500)
  h.screenshot(path='outputs/bon-tang-ho-so.png',animations='disabled')
  print('PASS admin change, stale revision and restore')
  print('PASS sibling isolation, 9 to 8 to 7 and back, v2 quick labels & exam scores unchanged, tutor preview matches')
 finally:
  current=call(s).json()['peerProfile']
  if current['grade']!=9 or current['started']!=original['started']:
   assert call(s,'profile',current['version'],payload).ok
 b.close()
