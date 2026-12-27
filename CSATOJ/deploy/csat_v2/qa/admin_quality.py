"""Quality desk regression on disposable UPDATE 2. Restart the test adapter afterwards."""
from datetime import date, timedelta
from pathlib import Path
import re
from playwright.sync_api import sync_playwright, expect
from portal_login import login, ORIGIN

out = Path(".local/quality-qa")
out.mkdir(exist_ok=True)
base = ORIGIN + "/admin/quality"
api = ORIGIN + "/api/local/coordination"
headers = {"Origin": ORIGIN}
admin = login("quan-tri")
assert __debug__ and admin.get(ORIGIN + "/qa-profile-check").json()["disposable"]
month = "2026-12"


def read():
    r = admin.post(api, headers=headers, json=dict(op="read", month=month))
    assert r.ok
    return r.json()


data = read()
assert not data["cases"], "Use a fresh disposable fixture"
today = date.fromisoformat(data["day"])
assert today.isoformat()[:7] == month
for role in ("gia-su", "phu-huynh"):
    user = login(role)
    for op, kind in [("read", ""), ("confirm", "track"), ("confirm", "rules"), ("case-history", "")]:
        r = user.post(api, headers=headers, json=dict(op=op, month=month, input={"kind":kind}))
        assert r.status_code == (403 if role=="phu-huynh" else 409), (op, role, r.status_code)
        assert "cases" not in r.json()
expect.set_options(timeout=12000)
with sync_playwright() as pw:
    b = pw.chromium.launch(channel="msedge",args=["--disable-gpu"])
    errors = []

    def make():
        p = b.new_page(viewport=dict(width=1366,height=768),locale="vi-VN",permissions=["clipboard-read","clipboard-write"])
        p.context.add_cookies([dict(name=c.name,value=c.value,url=ORIGIN) for c in admin.cookies])
        p.route_web_socket("**/_next/webpack-hmr*",lambda socket:None)
        p.on("pageerror",lambda e:errors.append(str(e)[:240]))
        p.set_default_timeout(18000)
        return p

    p=make()
    dlg=p.get_by_role("dialog").last
    rows=p.locator("main article")
    nav=p.locator("main nav button")

    def button(name, page=p):
        return page.get_by_role("button", name=name, exact=True).first

    def click(name, page=p):
        button(name,page).click()

    def visit(query="?month="+month,page=p):
        page.goto(base+query,wait_until="domcontentloaded",timeout=60000)
        page.add_style_tag(content="nextjs-portal{display:none!important}")
        page.locator("main nav").wait_for()
        if button("Từ chối",page).is_visible():
            click("Từ chối",page)

    def esc():
        p.keyboard.press("Escape")
        p.wait_for_timeout(350)

    def check(w,h,name):
        p.wait_for_timeout(300)
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
        if dlg.count():
            assert dlg.evaluate("""e=>e.scrollWidth<=e.clientWidth+1 && e.getBoundingClientRect().top>=0 &&
             e.getBoundingClientRect().bottom<=innerHeight+1 && [...e.querySelectorAll('[data-admin-actions] button')].every(x=>{
              const r=x.getBoundingClientRect();return r.y>=0&&r.bottom<=innerHeight&&x.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))})"""), (w,h,name)
        p.screenshot(path=out/f"after-{name}-{w}.png",animations="disabled")

    visit()
    assert sorted((a["type"], a["session"][-3:]) for a in data["alerts"]) == [
        ("attendance","043"), ("attendance","044"),
        ("homework","043"), ("homework","045"), ("homework","046"),
    ]
    expect(rows).to_have_count(5)
    def badge_colors():
        return p.locator("main [data-level]").evaluate_all("els=>[...new Set(els.map(e=>getComputedStyle(e).backgroundColor))]")
    colors=badge_colors()
    assert len(colors)==2 and "rgba(0, 0, 0, 0)" not in colors, colors
    for w,h in [(320,720),(390,844),(1366,768)]:
        p.set_viewport_size(dict(width=w,height=h))
        p.evaluate("window.scrollTo(0,0)")
        check(w,h,"main")
        box=button("Xử lý").bounding_box()
        assert box["y"]+box["height"] < h,box
        print("First action",w,round(box["y"]))
        click("Theo lớp")
        expect(p.locator("main tbody tr")).to_have_count(2)
        check(w,h,"matrix")
        p.locator("main tbody button").first.click()
        click("Trở về bộ lọc trước")
        click("Theo lớp")
        click("Tiêu chí cảnh báo")
        check(w,h,"rules")
        dlg.locator("[name=reason]").fill("Thử tiêu chí")
        dlg.locator("[name=absence]").fill("4")
        click("Xem trước")
        expect(dlg).to_contain_text("3 → 4")
        check(w,h,"preview")
        click("Chỉnh lại")
        expect(dlg.locator("[name=absence]")).to_have_value("4")
        esc()
        click("Tiếp tục sửa")
        expect(dlg.locator("[name=reason]")).to_have_value("Thử tiêu chí")
        click("Đóng")
        click("Bỏ thay đổi")
        expect(dlg).not_to_be_visible()
        click("Xử lý")
        check(w,h,"track")
        dlg.locator("[name=reason]").fill("Nháp thử")
        dlg.get_by_text("Soạn lời nhắc gia sư").click()
        dlg.locator("textarea").last.fill("Lời nhắc riêng")
        click("Sao chép")
        expect(button("Đã sao chép")).to_be_visible()
        assert p.evaluate("navigator.clipboard.readText()") == "Lời nhắc riêng"
        dlg.get_by_role("link",name="Mở buổi").click()
        expect(dlg).to_contain_text("Chi tiết buổi học")
        check(w,h,"lesson")
        esc()
        expect(dlg.locator("[name=reason]")).to_have_value("Nháp thử")
        esc()
        click("Bỏ thay đổi")
        expect(dlg).not_to_be_visible()
    print("PASS layouts, keyboard, reminders and drafts")
    p.get_by_label("Lớp",exact=True).select_option(index=1)
    expect(nav.first).to_contain_text("2")
    expect(rows).to_have_count(2)
    click("Theo lớp")
    p.reload()
    expect(p.locator("main tbody tr")).to_have_count(1)
    expect(rows).to_have_count(2)
    click("Đặt lại")
    search=p.get_by_role("searchbox")
    search.fill("luyen thi chuyen tin")
    expect(rows).to_have_count(3)
    assert "luyen" not in p.url
    click("Đặt lại")
    visit("?group=teacher&type=attendance&month="+month)
    expect(rows).to_have_count(2)
    expect(p.locator("main h2").first).to_contain_text("2/5")
    visit("?group=student&month="+month)
    expect(rows).to_have_count(0)
    p.go_back()
    expect(rows).to_have_count(2)
    p.go_forward()
    expect(nav.nth(1)).to_have_attribute("aria-pressed","true")
    visit()
    p.route(api,lambda r:r.fulfill(status=409,json={"error":"Lỗi thử tháng khác"}))
    p.get_by_label("Tháng",exact=True).fill("2026-11")
    expect(p.locator("main")).to_contain_text("Lỗi thử tháng khác")
    expect(rows).to_have_count(0)
    p.unroute(api)
    click("Tải lại")
    expect(p.get_by_label("Tháng",exact=True)).to_have_value("2026-11")
    visit("?group=teacher&month="+month)
    expect(rows).to_have_count(5)
    rows.filter(has_text="Chưa giao BTVN").first.get_by_role("link").click()
    expect(dlg).to_contain_text("Giao bài cho buổi học")
    click("Giao theo lộ trình và thiết lập nâng cao")
    expect(dlg.locator("iframe")).to_be_visible()
    dlg.locator("[data-slot=dialog-close]").click()
    expect(dlg).not_to_be_visible()
    expect(button("Xử lý")).to_be_enabled()
    print("PASS filters, history, assignment, month load failure")

    # Exercise every source, including a multi-class pupil and an older archived decision.
    attendance=next(a for a in data["alerts"] if a["type"]=="attendance")
    student=attendance["room"][:-3]+"010"
    review=next(r for r in data["reviews"] if r["student"]==student)
    evidence=[s["id"] for s in data["sessions"] if s["room"]==attendance["room"] and s["day"].startswith(month) and s["status"]=="completed"]
    def alert(kind, **args):
        return {**attendance,"session":None,"student":student,"group":"student","type":kind,"key":kind,
                "title":kind,"evidence":evidence,"reviewIds":[review["id"]],**args}
    sample=[alert(k) for k in ("support","low","absence","hold","ending","noWork","decline")]
    old=alert("old",day="2026-11-03",type="hold")
    retired=dict(alert=old,status="watch",owner="gone",due=(today-timedelta(days=1)).isoformat(),reason="Hẹn cũ",revision=2)
    def mock(alerts,**extra):
        p.unroute(api)
        p.route(api,lambda r:r.fulfill(json={**data,"alerts":alerts,**extra}))

    mock(sample,cases={"old":retired})
    visit("?month="+month+"&tutor="+attendance["tutor"])
    expect(nav.nth(1)).to_have_attribute("aria-pressed","true")
    expect(p.locator("main h2").first).to_contain_text("7 việc · 1 học sinh")
    for a in sample:
        p.locator("article#"+a["key"]).get_by_role("button").first.click()
        if a["type"]=="support":
            expect(dlg).to_contain_text("Đã gửi")
        elif a["type"] in ("hold","ending"):
            expect(dlg).to_contain_text("Ghi danh")
        else:
            expect(dlg.locator("a[href*='session=']")).to_have_count(len(evidence))
        esc()
    nav.last.click()
    expect(p.get_by_label("Tháng",exact=True)).to_have_count(0)
    expect(rows.first).to_contain_text("Quá hạn 1 ngày")
    expect(rows.first).to_contain_text("2026-11")
    click("Cập nhật")
    expect(button("Lưu theo dõi")).to_be_disabled()
    expect(dlg).to_contain_text("chọn lại")
    esc()
    teacher=[alert(k,group="teacher",student=None) for k in ("schedule","progress")]
    teacher.append(alert("review",group="teacher",student=student[:-3]+"011"))
    other_room=next(c["id"] for c in data["classes"] if c["id"]!=review["room"])
    # Same pupil has a published review in a different class. Do not offer it for the missing one.
    teacher[-1].update(student=student,room=other_room)
    mock(teacher)
    visit()
    for key,text in [("schedule","Mở lịch lớp"),("progress","Mở buổi"),("review","Chưa có nhận xét tháng")]:
        p.locator("article#"+key).get_by_role("button").first.click()
        expect(dlg).to_contain_text(text)
        esc()
    p.unroute(api)
    print("PASS scoped evidence, all alert kinds, cross-month tracking and retired owner")
    visit()
    other=make()
    visit(page=other)
    click("Xử lý",other)
    other.locator("textarea[name=reason]").fill("Nội dung cần giữ")
    click("Xử lý")
    dlg.locator("[name=reason]").fill("Đã trao đổi")
    dlg.locator("[name=due]").fill(today.isoformat())
    p.route(api,lambda r:r.fulfill(status=409,json={"error":"Lỗi ghi thử"}),times=1)
    click("Lưu theo dõi")
    expect(dlg).to_contain_text("Lỗi ghi thử")
    expect(dlg.locator("[name=reason]")).to_have_value("Đã trao đổi")
    def fail_reload(route):
        if route.request.post_data_json["op"]=="read":
            route.fulfill(status=409,json={"error":"Thử lỗi sau ghi"})
        else:
            route.continue_()
    p.route(api,fail_reload)
    button("Lưu theo dõi").evaluate("b=>{b.click();b.click()}")
    expect(p.locator("main")).to_contain_text("Đã lưu, chưa tải lại được danh sách")
    p.unroute(api)
    click("Tải lại")
    expect(button("Cập nhật")).to_be_enabled()
    expect(rows.first).to_contain_text("Hôm nay")
    assert read()["cases"][attendance["key"]]["revision"]==1
    click("Lưu theo dõi",other)
    expect(other.get_by_role("dialog")).to_contain_text("Người khác đã cập nhật")
    click("Tải lại dữ liệu",other)
    expect(other.get_by_role("dialog")).to_contain_text("Đã trao đổi")
    expect(other.locator("textarea[name=reason]")).to_have_value("Nội dung cần giữ")
    click("Đã đối chiếu, giữ nội dung đang sửa",other)
    other.locator("[name=due]").fill(today.isoformat())
    click("Lưu theo dõi",other)
    expect(other.get_by_role("dialog")).not_to_be_visible()
    other.close()
    click("Tải lại")
    expect(button("Cập nhật")).to_be_enabled()
    nav.last.click()
    p.get_by_label("Trạng thái",exact=True).select_option("due")
    expect(rows).to_have_count(1)
    click("Cập nhật")
    dlg.get_by_text("Lịch sử xử lý").click()
    expect(dlg.locator("article")).to_have_count(2)
    expect(dlg.locator("article").first).to_contain_text("Nội dung cần giữ")
    dlg.get_by_label("Trạng thái").select_option("done")
    expect(dlg.locator("[name=due]")).to_have_count(0)
    click("Đánh dấu đã xử lý")
    expect(rows).to_have_count(0)
    p.get_by_label("Trạng thái",exact=True).select_option("done")
    expect(rows).to_have_count(1)
    assert read()["cases"][attendance["key"]]["revision"]==3
    nav.first.click()
    expect(rows).to_have_count(4)
    print("PASS real case writes, failure, retry, duplicate submit, conflict, history, due and done")
    # Real rule writes at class, session, type and centre scopes, followed by restoration.
    hw=next(a for a in data["alerts"] if a["type"]=="homework")
    room=next(c for c in data["classes"] if c["id"]==hw["room"])
    def rules(key):
        click("Tiêu chí cảnh báo")
        dlg.get_by_label("Áp dụng cho").select_option(key)

    def apply(note):
        dlg.locator("[name=reason]").fill(note)
        click("Xem trước")
        expect(dlg).to_contain_text(note)
        click("Xác nhận")
        expect(dlg).not_to_be_visible()
        expect(button("Tiêu chí cảnh báo")).to_be_enabled()
        return read()

    rows.filter(has_text="Chưa giao BTVN").first.get_by_role("button",name="Xử lý").click()
    dlg.locator("[name=reason]").fill("Đối chiếu ngoại lệ")
    click("Lưu theo dõi")
    expect(button("Cập nhật")).to_be_enabled()
    assert hw["key"] in read()["cases"]
    rules(room["id"])
    dlg.get_by_label("Quy định từng buổi").select_option(hw["session"])
    dlg.locator("[name=require]").select_option("no")
    saved=apply("Miễn buổi kiểm tra")
    assert saved["overrides"][hw["session"]] is False
    assert all(a["key"]!=hw["key"] for a in saved["alerts"])
    expect(rows).to_have_count(3)
    nav.last.click()
    expect(rows).to_have_count(1)
    click("Cập nhật")
    expect(dlg).to_contain_text("Cảnh báo gốc không còn")
    dlg.locator("[name=reason]").fill("Đã đối chiếu quy định riêng")
    click("Lưu theo dõi")
    expect(dlg).not_to_be_visible()
    expect(button("Cập nhật")).to_be_enabled()
    assert read()["cases"][hw["key"]]["revision"]==2
    nav.first.click()
    rules(room["id"])
    dlg.get_by_label("Quy định từng buổi").select_option(hw["session"])
    dlg.locator("[name=require]").select_option("auto")
    assert hw["session"] not in apply("Theo lớp")["overrides"]
    expect(rows).to_have_count(4)
    for key in ["type:"+room["classType"],room["id"]]:
        rules(key)
        dlg.locator("[name=minimum]").fill("6")
        dlg.get_by_label("Áp dụng cho").select_option("all")
        click("Tiếp tục sửa")
        expect(dlg.locator("[name=minimum]")).to_have_value("6")
        assert apply("Đổi ngưỡng")["rules"][key]["minimum"]==6
        rules(key)
        dlg.locator("[name=reset]").check()
        assert key not in apply("Bỏ quy định")["rules"]
    rules("all")
    dlg.locator("[name=due]").fill("28")
    assert apply("Đổi hạn")["rules"]["all"]["due"]==28
    rules("all")
    dlg.locator("[name=due]").fill("0")
    assert apply("Cuối tháng")["rules"]["all"]==data["rules"]["all"]
    assert not errors, errors
    print("PASS role boundaries, saved rules at four levels, inheritance and reset")
    b.close()
