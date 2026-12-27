"""P1 UI with isolated PGlite for closing. Run from CSATOJ, never post a close to P1."""
import json
import subprocess
from io import BytesIO
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from openpyxl import load_workbook
from playwright.sync_api import expect, sync_playwright
from portal_login import ORIGIN, login

admin = login("quan-tri")
assert admin.get(ORIGIN+"/qa-profile-check").json()=={"disposable":True}
url = ORIGIN+"/admin/billing"
api = ORIGIN+"/api/local/operations"
out = Path(".local/finance-phase3")
out.mkdir(exist_ok=True, parents=True)
label = "Tháng 6 / QA & Đối chiếu"
attempts = []
phase = "stale"


def call(op, **params):
    db.stdin.write(json.dumps(dict(op=op, **params))+"\n")
    db.stdin.flush()
    return json.loads(db.stdout.readline())


def operations(route):
    global phase
    payload = route.request.post_data_json
    assert payload["op"] in ("audit", "close", "funds")
    if payload["op"] == "close":
        attempts.append(payload)
        if phase == "lost":
            return route.abort()
    response = call(**payload)
    if "error" in response:
        return route.fulfill(status=409, json=response)
    if payload["op"] == "audit" and response["data"]["preview"]:
        response["data"]["prior"] = dict(label="Tháng trước", tuition=80000, net=50000, csat=30000)
    return route.fulfill(json=response["data"])


def stats(route):
    period = parse_qs(urlsplit(route.request.url).query)["billingPeriod"][0]
    assert period == label
    route.fulfill(json=call("stats",label=period)["data"])


with subprocess.Popen(["node","database/tests/closing-browser-fixture.cjs"],
                      cwd="../CSAT-Learning-Portal", stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                      encoding="utf8") as db, sync_playwright() as pw:
    browser = pw.chromium.launch(channel="msedge")
    context = browser.new_context(viewport=dict(width=1366,height=768))
    p = context.new_page()
    expect.set_options(timeout=25000)
    p.set_default_timeout(40000)
    p.context.add_cookies([dict(name=c.name,value=c.value,url=ORIGIN) for c in admin.cookies])
    p.add_init_script("localStorage.setItem('csat.cookie-preferences.v1',JSON.stringify({version:1,seen:true,optional:false}))")
    p.route_web_socket("**/_next/webpack-hmr*",lambda socket:None)
    p.route(api,operations)
    p.route("**/api/admin/billing/stats?*",stats)
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))
    main = p.locator("main").last

    def button(name):
        return main.get_by_role("button",name=name,exact=True).first

    def width(key):
        for w,h in ((1366,768),(390,844),(320,640)):
            p.set_viewport_size(dict(width=w,height=h))
            p.wait_for_timeout(250)
            assert p.evaluate("document.documentElement.scrollWidth<=innerWidth"), (key,w)
            p.screenshot(path=out/f"{key}-{w}.png",animations="disabled")

    def preview():
        expect(button("Xem trước")).to_be_disabled()
        main.get_by_role("checkbox").first.check()
        button("Xem trước").click()
        expect(main).to_contain_text("Tháng trước")

    def confirm():
        button("Tiếp tục chốt sổ").click()
        expect(button("Xác nhận chốt sổ")).to_be_disabled()
        main.get_by_role("checkbox").first.check()

    def book():
        with p.expect_download() as dl:
            button("Xuất Excel").click()
        return load_workbook(BytesIO(dl.value.path().read_bytes()))

    p.goto(url+"?month=2026-06",wait_until="domcontentloaded")
    name = p.get_by_label("Tên kỳ",exact=True)
    expect(button("Kiểm tra dữ liệu")).to_be_enabled()
    expect(name).to_have_value("Tháng 06/2026")
    button("Tháng trước").click()
    button("Tháng này").click()
    name.fill(label)
    p.get_by_label("Từ ngày").fill("2026-06-01")
    p.get_by_label("Đến ngày").fill("2026-06-03")
    due = p.get_by_label("Hạn đóng học phí (tùy chọn)")
    due.fill("2000-01-01")
    button("Kiểm tra dữ liệu").click()
    assert not due.evaluate("e=>e.validity.valid")
    due.fill("2099-01-01")
    button("Kiểm tra dữ liệu").click()
    expect(main).to_contain_text("Cần xử lý trước khi chốt")
    expect(button("Xem trước")).to_be_disabled()
    width("blocked")
    button("Đối soát điểm danh").click()
    expect(p.get_by_role("button",name="Lưu xác minh danh sách")).to_be_visible()
    p.keyboard.press("Escape")
    assert call("verify")["data"]
    button("Kiểm tra lại").click()
    expect(main).to_contain_text("Đã đủ dữ liệu")
    preview()
    expect(main).to_contain_text("+20.000")
    for tab in ["Gia sư","Lớp học","Học sinh"]:
        button(tab).click()
        main.locator("details summary").first.click()
    main.get_by_label("Tìm chi tiết").fill("student a")
    width("preview")
    confirm()
    button("Quay lại").click()
    expect(main.get_by_label("Tìm chi tiết")).to_have_value("student a")
    confirm()
    assert call("price",amount=0)["data"]
    button("Xác nhận chốt sổ").click()
    expect(main.get_by_role("alert")).to_contain_text("Dữ liệu đã thay đổi")
    expect(main).to_contain_text("Thay đổi từ lần xem trước")
    preview()
    expect(main).to_contain_text("đơn giá 0 đ")
    expect(main).to_contain_text("0 hóa đơn")
    assert call("price",amount=10000)["data"]
    button("Kiểm tra lại").click()
    expect(main).to_contain_text("0 đ → 10.000 đ")
    preview()
    expect(main).to_contain_text("Lương âm")
    print("PASS dates, reconciliation, exceptions, preview, comparison, back, stale token, zero fee and negative salary")

    assert call("price",amount=100000)["data"]
    button("Kiểm tra lại").click()
    expect(main).to_contain_text("10.000 đ → 100.000 đ")
    preview()
    phase = "lost"
    confirm()
    button("Xác nhận chốt sổ").click()
    expect(main.get_by_role("alert")).to_contain_text("Chưa rõ kết quả")
    expect(name).to_have_value(label)
    assert len(attempts)==2
    phase = "ok"
    button("Kiểm tra dữ liệu").click()
    preview()
    confirm()
    width("confirm")
    button("Xác nhận chốt sổ").evaluate("b=>{b.click(); b.click()}")
    expect(main).to_contain_text("Đã chốt "+label)
    expect(main).to_contain_text("2 buổi · 1 hóa đơn")
    assert len(attempts)==3 and attempts[-1]["due"]=="2099-01-01"
    assert "error" in call(**attempts[-1])
    width("success")
    for title,view in [("Học phí và công nợ","fees"),("Lương gia sư","salary"),("Kỳ hóa đơn & Excel","history")]:
        href=main.get_by_role("status").get_by_role("link",name=title,exact=True).get_attribute("href")
        assert parse_qs(urlsplit(href).query)==dict(view=[view],period=[label])
        if view!="history":
            page=p.context.new_page()
            page.route(api,operations)
            page.goto(ORIGIN+href,wait_until="domcontentloaded")
            expect(page.locator("main article")).to_have_count(1)
            expect(page.locator("main article")).to_contain_text("100.000" if view=="fees" else "70.000")
            page.close()
    main.get_by_role("link",name="Kỳ hóa đơn & Excel",exact=True).click()
    expect(main.locator("tbody tr")).to_have_count(1)
    expect(main.locator("tbody tr")).to_contain_text("100.000")
    fees=book().active
    assert fees.max_row==2 and fees["D2"].value==100000 and fees["F2"].value==100000 and fees["I2"].value==label
    button("Lương (1)").click()
    pay=book()
    assert len(pay.sheetnames)==2 and pay.active["E2"].value==70000
    assert list(pay.worksheets[1].values)[-1][2:]==(100000,30000,70000)
    print("PASS one close, duplicate guard, receipt links, exact period, invoice, tutor and Excel totals")
    p.goto(url+"?month=2026-06",wait_until="domcontentloaded")
    expect(button("Kiểm tra dữ liệu")).to_be_enabled()
    name.fill("Kỳ tiếp theo")
    p.get_by_label("Đến ngày").fill("2026-06-03")
    button("Kiểm tra dữ liệu").click()
    expect(main).to_contain_text("Không còn buổi đủ điều kiện")
    expect(button("Xem trước")).to_be_disabled()
    assert not errors,errors
    print("PASS excludes closed sessions")
    browser.close()
