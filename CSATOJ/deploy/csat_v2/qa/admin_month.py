"""Real writes on the disposable family fixture. Restart it after this test."""
from pathlib import Path
from uuid import uuid4
from playwright.sync_api import sync_playwright, expect
from portal_login import login, ORIGIN

out = Path(".local/month-qa")
out.mkdir(exist_ok=True)
admin, tutor, parent = [login(role) for role in ("quan-tri", "gia-su", "phu-huynh")]
assert __debug__ and admin.get(ORIGIN + "/qa-profile-check").json()["disposable"]
headers = {"Origin": ORIGIN}
api = ORIGIN + "/api/admin/learning/reviews"
local = ORIGIN + "/api/local/students"
room = "20000000-0000-4000-8000-000000000030"
student = room[:-2] + "10"
base = ORIGIN + "/admin/learning"
month = "2026-12"
params = dict(class_id=room,month=month,student_id=student,review_id=room[:-3]+"710")
for client in (tutor,parent):
    assert client.get(api,params=params).status_code == 403
    assert client.post(local,headers=headers,json=dict(op="review-info")).status_code == 403
    assert client.post(api,headers=headers,json={}).status_code == 403
for wrong in (dict(month="2026-06"),dict(student_id=room[:-2]+"11"),dict(class_id=room[:-2]+"31")):
    assert admin.get(api,params={**params,**wrong}).status_code == 404
assert admin.get(api,params=params).ok
print("PASS roles, class, student and month")
token = str(uuid4())[:6]
edited = "Con đã tự kiểm tra được trường hợp đặc biệt. Mẫu " + token
addition = "Bổ sung thông tin từ trung tâm " + token
draft = "Bản nháp riêng của gia sư " + token
expect.set_options(timeout=14000)
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="msedge",args=["--disable-gpu"])
    errors = []
    def make(client):
        p = browser.new_page(viewport=dict(width=1366,height=768),locale="vi-VN")
        p.context.add_cookies([dict(name=c.name,value=c.value,url=ORIGIN) for c in client.cookies])
        p.set_default_timeout(35000)
        p.route_web_socket("**/_next/webpack-hmr*",lambda socket:None)
        p.on("pageerror", lambda error: errors.append(str(error)[:180]))
        return p
    p = make(admin)
    def btn(name):
        return p.get_by_role("button",name=name,exact=True).last
    def shot(name):
        p.screenshot(path=out/(name+".png"))
    def visit(url):
        p.goto(url,wait_until="domcontentloaded",timeout=55000)
        p.add_style_tag(content="nextjs-portal{display:none!important}")
        if btn("Từ chối").is_visible():
            btn("Từ chối").click()
    def layout():
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
        for pane in p.locator('[role=dialog]:visible').all():
            assert pane.evaluate("e=>e.scrollWidth<=e.clientWidth+1 && e.clientHeight<=innerHeight")
    def close():
        p.keyboard.press("Escape")
        expect(p.get_by_role("dialog")).to_have_count(0)
    visit(base)
    rows = p.locator("#monthly [data-row]")
    active = rows.filter(has_text="Minh Anh").get_by_role("button")
    active.wait_for()
    if btn("Từ chối").is_visible():
        btn("Từ chối").click()
    dlg = p.get_by_role("dialog").last
    for w,h in [(1366,768),(390,844),(320,720)]:
        p.set_viewport_size(dict(width=w,height=h))
        p.wait_for_timeout(300)
        layout()
        box = rows.first.get_by_role("button").bounding_box()
        assert box["y"]+box["height"]<h,box
        shot(f"after-{w}")
        btn("Xem phân công").first.click()
        expect(dlg).to_contain_text("Chưa có nhận xét tháng")
        layout()
        close()
        active.click()
        btn("Sửa nhận xét").wait_for()
        layout()
        shot(f"view-{w}")
        btn("Sửa nhận xét").click()
        field = dlg.locator("textarea")
        field.fill(edited)
        btn("Xem trước").click()
        expect(dlg).to_contain_text(edited)
        layout()
        btn("Xem lại").click()
        expect(field).to_have_value(edited)
        p.keyboard.press("Escape")
        btn("Tiếp tục soạn").click()
        expect(field).to_have_value(edited)
        btn("Hủy").click()
        btn("Bỏ thay đổi").click()
        close()
        expect(active).to_be_focused()
    print("PASS 1366/390/320, preview, back, cancel, dirty Escape, focus")
    btn("Bộ lọc").click()
    p.get_by_label("Lớp",exact=True).select_option(room)
    p.get_by_label("Gia sư",exact=True).select_option(index=1)
    p.get_by_label("Tìm học sinh").fill("minh anh")
    btn("Đã gửi 1").click()
    expect(rows).to_have_count(1)
    p.get_by_role("link",name="Mở lớp",exact=True).click()
    expect(p.locator('main input[name=month]')).to_have_value(month)
    btn("Xem nhận xét").click()
    btn("Sửa nhận xét").wait_for()
    close()
    p.get_by_role("link",name="Nhận xét các lớp").click()
    expect(p.get_by_label("Tìm học sinh")).to_have_value("minh anh")
    expect(btn("Đã gửi 1")).to_have_attribute("aria-pressed","true")
    p.reload()
    expect(rows).to_have_count(1)
    assert "minh" not in p.url.lower()
    btn("Bộ lọc (2)").click()
    btn("Đặt lại").click()
    p.get_by_label("Cần kiểm tra").check()
    expect(rows).to_have_count(0)
    btn("Xóa bộ lọc").click()
    p.set_viewport_size(dict(width=1366,height=768))
    print("PASS filters, class, return, reload")
    active.click()
    btn("Sửa nhận xét").click()
    field.fill(edited+" local")
    current=admin.get(api,params=params).json()
    def save(text):
        return admin.post(local,headers=headers,json=dict(op="review",id=params["review_id"],student=student,
            version=current["updated_at"],text=[text,"","","","",""]))
    assert save(edited+" concurrent").ok
    btn("Xem trước").click()
    btn("Lưu nhận xét").click()
    expect(dlg.get_by_role("alert")).to_contain_text("đã thay đổi")
    expect(field).to_have_value(edited+" local")
    p.keyboard.press("Escape")
    btn("Bỏ thay đổi").click()
    active.click()
    btn("Sửa nhận xét").click()
    field.fill(edited)
    btn("Xem trước").click()
    p.route("**/api/admin/learning/reviews?*",lambda route:route.fulfill(status=500,json={"error":"Lỗi tải thử"}),times=1)
    btn("Lưu nhận xét").click()
    expect(dlg).to_contain_text("Đã lưu nhận xét.")
    btn("Tải lại").click()
    expect(dlg).to_contain_text(edited)
    dlg.locator("summary").filter(has_text="Lịch sử chỉnh sửa").click()
    expect(dlg).to_contain_text(edited+" concurrent")
    btn("Thêm đính chính").click()
    field.fill(addition)
    btn("Xem trước").click()
    btn("Công bố đính chính").click()
    expect(dlg).to_contain_text("Đã công bố đính chính.")
    expect(dlg).to_contain_text(addition)
    close()
    updated=admin.get(api,params=params).json()
    assert updated["general_assessment"]==edited and updated["review_status"]=="published"
    assert updated["tutor_id"]==current["tutor_id"]
    assert sum(c["message"]==addition for c in updated["corrections"])==1
    print("PASS concurrent writes, retry read, correction, history")
    family=make(parent)
    family.goto(ORIGIN+"/parents?student="+student+"&month="+month+"&room="+room+"#reviews",timeout=55000)
    expect(family.locator("body")).to_contain_text(addition)
    expect(family.locator("body")).to_contain_text(edited)
    assert "concurrent" not in family.locator("body").inner_text()
    visit(ORIGIN+"/admin/students/"+student+"?tab=reviews")
    p.locator("article").filter(has_text=edited).get_by_role("button",name="Xem nhận xét").first.click()
    expect(dlg).to_contain_text(addition)
    close()
    print("PASS parent visibility and student profile")
    june="2026-06"
    item=dict(class_id=room,student_id=student,review_period="month",period_start=None,session_id=None,tags=[],
       review_id=str(uuid4()),month_year=june,review_status="draft",expected_updated_at=None,
       general_assessment=draft,review_context="",learning_attitude="",logical_thinking="",summary_done="",summary_blocker="",summary_next="")
    existing=admin.get(api,params=dict(class_id=room,month=june)).json()
    old=next((r for r in existing if r["student_id"]==student and r["review_period"]=="month"),None)
    if old:
        assert old["review_status"]=="draft"
        item.update(review_id=old["review_id"],expected_updated_at=old["updated_at"])
    result=tutor.post(ORIGIN+"/api/tutor/reviews",headers=headers,json=item)
    assert result.ok,result.text[:200]
    visit(base+"?month="+june)
    active.click()
    btn("Sửa nhận xét").click()
    field.fill(draft+" đã sửa")
    btn("Xem trước").click()
    btn("Lưu nhận xét").click()
    expect(dlg).to_contain_text("Đã lưu nhận xét.")
    expect(dlg).to_contain_text(draft+" đã sửa")
    expect(dlg).to_contain_text("Phụ huynh chưa thấy")
    close()
    family.goto(ORIGIN+"/parents?student="+student+"&month="+june+"&room="+room+"#reviews")
    expect(family.locator("body")).not_to_contain_text(draft)
    assert draft not in family.content()
    visit(ORIGIN+"/admin/classes/"+room+"?tab=schedule&session="+room[:-2]+"41")
    p.locator("summary").filter(has_text="Nhận xét học sinh").click()
    btn("Xem nháp").click()
    expect(dlg).to_contain_text(draft+" đã sửa")
    p.keyboard.press("Escape")
    expect(p.get_by_role("dialog")).to_have_count(1)
    assert not errors,errors
    print("PASS tutor draft, admin edit, parent isolation, embedded lesson")
    # Keep OJ assignments intact. The SQL transfer is exercised in month-admin.test.cjs.
    sample = admin.get(ORIGIN+"/api/learning",params={"month":june}).json()
    row = next(r for r in sample if r["student_id"]==student and r["class_id"]==room)
    data = [dict(row,actionable=False,student_name="Đỗ An"),
            dict(row,student_name="Đỗ An",student_id=room[:-2]+"11",status="missing",review_id=None),
            dict(row,student_name="Đỗ An",class_id=room[:-2]+"31",class_name="Lớp thứ hai",status="published",review_id=str(uuid4()))]
    # Development mode can issue more than one initial request before retry.
    listing = "**/api/learning?month=2026-06"
    p.route(listing,lambda route:route.fulfill(json=data))
    def unavailable(route):
        route.fulfill(status=500,json={"error":"Lỗi tải danh sách"})
    p.route(listing,unavailable)
    visit(base+"?month="+june)
    expect(btn("Tải lại")).to_be_visible()
    p.unroute(listing,unavailable)
    btn("Tải lại").click()
    p.get_by_label("Tìm học sinh").fill("do an")
    expect(rows).to_have_count(3)
    expect(btn("Bản nháp 1")).to_be_visible()
    expect(btn("Đã gửi 1")).to_be_visible()
    expect(btn("Chưa viết 1")).to_be_visible()
    p.get_by_label("Cần kiểm tra").check()
    expect(rows).to_have_count(1)
    def reassign(route):
        response=route.fetch()
        route.fulfill(response=response,json=dict(response.json(),transferable=True,current_name="Gia sư mới"))
    p.route("**/api/local/students",reassign,times=1)
    transfers=[]
    def simulate(route):
        assert route.request.method=="POST"
        body=route.request.post_data_json
        assert body["action"]=="reassign_draft" and body["review_id"]==item["review_id"]
        transfers.append(body)
        data[0]["actionable"]=True
        route.fulfill(json={})
    btn("Xem nháp").click()
    btn("Chuyển nháp").click()
    expect(dlg).to_contain_text("Gia sư mới")
    btn("Xác nhận chuyển").click()
    btn("Xem lại").click()
    assert not transfers
    p.route("**/api/admin/learning/reviews",simulate)
    btn("Xác nhận chuyển").click()
    btn("Chuyển nháp").click()
    expect(dlg).to_contain_text("Đã chuyển bản nháp.")
    btn("Sửa nhận xét").wait_for()
    close()
    expect(rows).to_have_count(0)
    assert len(transfers)==1
    btn("Xóa bộ lọc").click()
    btn("Tháng trước").click()
    expect(p.get_by_label("Tháng nhận xét")).to_have_value("2026-05")
    btn("Tháng sau").click()
    expect(btn("Tất cả 3")).to_be_visible()
    expect(rows).to_have_count(2)
    completed=p.get_by_role("button",name="Lớp thứ hai",exact=False)
    expect(completed).to_have_attribute("aria-expanded","false")
    completed.click()
    expect(rows).to_have_count(3)
    assert not errors,errors
    print("PASS simulated transfer UI, retry, disambiguation, accent search, filters and month")
    browser.close()
