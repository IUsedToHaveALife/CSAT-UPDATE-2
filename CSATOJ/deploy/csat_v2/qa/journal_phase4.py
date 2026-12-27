"""Run from CSATOJ against disposable P1. Every write goes to a fresh in-memory database."""
import json
import subprocess
from io import BytesIO
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from openpyxl import load_workbook
from playwright.sync_api import expect, sync_playwright
from portal_login import ORIGIN, login

admin = login("quan-tri")
assert admin.get(ORIGIN+"/qa-profile-check").json() == {"disposable": True}
api = ORIGIN + "/api/local/operations"
billing = ORIGIN + "/admin/billing?view=journal"
reports = ORIGIN + "/admin/reports?tab=finance"
out = Path(".local/finance-phase4")
out.mkdir(parents=True, exist_ok=True)
period = "Kỳ thử tháng 6"
month = dict(month="2026-07", compare="2026-06")
writes = []
lose_response = False


def call(op, **params):
    db.stdin.write(json.dumps(dict(op=op, **params))+"\n")
    db.stdin.flush()
    reply = json.loads(db.stdout.readline())
    assert "data" in reply, reply
    return reply["data"]


def ledger():
    return call("funds", action="read")


def bill():
    return next(x for x in ledger()["invoices"] if x["period"] == period)


def report():
    return call("journal", action="reports", **month)


def operations(route):
    payload = route.request.post_data_json
    assert payload["op"] == "journal"
    data = call(**payload)
    if payload["action"] == "apply":
        writes.append(payload)
        if lose_response:
            return route.abort()
    route.fulfill(json=data)


with subprocess.Popen(["node","database/tests/closing-browser-fixture.cjs","--journal"],
                      cwd="../CSAT-Learning-Portal", stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                      encoding="utf8") as db, sync_playwright() as pw:
    call("verify")
    args = dict(label=period, start="2026-06-01", end="2026-06-03", due="")
    audit = call("audit", **args)
    call("close", **args, confirm=True, accept=True, token=audit["token"])
    day = "2026-07-02"
    for ref, amount in (("RCT401",40000),("RCT602",60000)):
        a = bill()
        line = dict(ref=ref, day=day, method="bank", amount=amount, note="Thử thu từng phần",
                    allocations=[dict(id=a["id"],version=a["version"],amount=amount)])
        call("funds", action="collect", confirm=True, lines=[line])
    s = next(x for x in ledger()["salaries"] if x["period"] == period)
    pay = dict(ref="CHI301", day=day, method="cash", amount=30000, note="Chi thử",
               id=s["id"], version=s["version"])
    call("funds", action="pay", confirm=True, lines=[pay])
    r = report()
    assert r["metrics"]["cashIn"] == 100000 and r["metrics"]["cashOut"] == 30000
    assert r["prior"]["tuition"] == 100000 and r["prior"]["cashIn"] == 0
    orig = next(e for e in r["cash"] if e["ref"] == "RCT401")
    assert orig["day"] == day and orig["code"].startswith("HP")
    assert bill()["balance"] == 0
    print("PASS June tuition, July receipts and payout")
    browser = pw.chromium.launch(channel="msedge")
    def check_salary(paid):
        history = call("earnings",period=period)
        assert history["settlement"] == {"paid":paid, "offset":0}
        tutor = browser.new_page(viewport=dict(width=320,height=640))
        tutor.context.add_cookies([dict(name=c.name,value=c.value,url=ORIGIN) for c in login("gia-su").cookies])
        tutor.route_web_socket("**/_next/webpack-hmr*",lambda socket:None)
        tutor.add_init_script("localStorage.setItem('csat.cookie-preferences.v1',JSON.stringify({version:1,seen:true,optional:false}))")
        tutor.route("**/api/tutor/salary**", lambda route: route.fulfill(json=history))
        tutor.goto(ORIGIN+"/tutor/salary",wait_until="domcontentloaded")
        summary = tutor.locator("main dl")
        expect(summary).to_contain_text("Thù lao đã chốt")
        values = [70000, paid, 70000-paid]
        for label,amount in zip(["Thù lao đã chốt","Đã chi","Còn phải chi"],values):
            field = summary.locator("div").filter(has=tutor.get_by_text(label,exact=True))
            expect(field.locator("dd")).to_have_text(f"{amount:,}".replace(",",".")+" ₫")
        assert tutor.evaluate("document.documentElement.scrollWidth<=innerWidth")
        with tutor.expect_download() as download:
            tutor.get_by_role("button",name="Xuất Excel").click()
        sheet = load_workbook(BytesIO(download.value.path().read_bytes())).active
        assert [sheet.cell(i,4).value for i in (3,4,5)] == values
        tutor.close()
        print("PASS tutor totals and Excel after admin payout change",paid)

    check_salary(30000)
    p = browser.new_page(viewport=dict(width=1366,height=768))
    expect.set_options(timeout=25000)
    p.set_default_timeout(30000)
    p.context.add_cookies([dict(name=c.name,value=c.value,url=ORIGIN) for c in admin.cookies])
    p.add_init_script("localStorage.setItem('csat.cookie-preferences.v1',JSON.stringify({version:1,seen:true,optional:false}))")
    p.route_web_socket("**/_next/webpack-hmr*",lambda socket:None)
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))
    main = p.locator("main").last
    dlg = p.locator("dialog[open]")
    rows = main.locator("details")
    cash = main.locator('[data-cash="true"] tbody tr')

    def button(text):
        return p.get_by_role("button", name=text, exact=True).first

    def export():
        with p.expect_download() as file:
            if p.url.startswith(ORIGIN+"/admin/reports"):
                button("Xuất dữ liệu").click()
                p.get_by_role("dialog").get_by_role("button",name="Excel",exact=True).click()
                p.get_by_role("dialog").get_by_role("button",name="Tải Excel",exact=True).click()
            else:
                button("Xuất Excel").click()
        return load_workbook(BytesIO(file.value.path().read_bytes()))

    def check_json(receipts, flow):
        button("Xuất dữ liệu").click()
        scope = p.get_by_role("dialog").get_by_role("combobox", name="Phạm vi", exact=True)
        expect(scope).to_have_value("filtered")
        with p.expect_download() as file:
            button("Tải JSON").click()
        raw = file.value.path().read_text(encoding="utf-8")
        assert "RCT" not in raw and orig["id"] not in raw
        data = json.loads(raw)
        assert set(data["rows"]) == {"cash"}
        assert sorted(e["flow"] for e in data["rows"]["cash"]) == receipts
        assert data["summary"]["current"]["flow"] == flow
        assert data["summary"]["comparison"]["tuition"] == 100000
        expect(p.get_by_role("dialog")).to_have_count(0)

    def width(key):
        for w,h in ((1366,768),(390,844),(320,640)):
            p.set_viewport_size(dict(width=w,height=h))
            p.wait_for_timeout(180)
            assert p.evaluate("document.documentElement.scrollWidth<=innerWidth"), (key,w)
            if dlg.count():
                assert dlg.evaluate("e=>e.scrollWidth<=e.clientWidth+1")
            p.screenshot(path=out/f"{key}-{w}.png",animations="disabled")

    def open_entry(ref):
        cash.filter(has_text=ref).get_by_role("link").click()
        expect(rows).to_have_count(1)
        expect(rows.locator("summary")).to_be_visible()
        expect(rows).to_contain_text(ref)
        assert rows.get_attribute("open") is not None

    def reverse(reason):
        button("Đảo giao dịch").click()
        expect(button("Xem trước thay đổi")).to_be_disabled()
        dlg.locator("textarea").fill(reason)
        button("Xem trước thay đổi").click()
        expect(button("Xác nhận ghi sổ")).to_be_disabled()
        dlg.get_by_role("checkbox").check()
        expect(button("Xác nhận ghi sổ")).to_be_enabled()

    # Only read the disposable P1. The tutor receipt has no actual payment date.
    p.goto(billing,wait_until="domcontentloaded")
    expect(rows.first).to_be_visible()
    tutor = rows.filter(has_text="Tutor A · Gia sư")
    if tutor.count():
        tutor.first.locator("summary").click()
        expect(tutor.first).to_contain_text("Ngày thực hiện chưa xác định")
        p.get_by_role("combobox",name="Người ghi",exact=True).select_option(label="Tutor A · Gia sư")
        expect(rows).to_have_count(1)
        sheet = export().active
        assert sheet["B2"].value == "Chưa xác định" and sheet["M2"].value == "Tutor A · Gia sư"
        p.goto(reports)
        expect(cash.first).to_contain_text("(ngày ghi sổ)")
        assert "(ngày ghi sổ)" in export()["Thu chi thực tế"]["A2"].value
        print("PASS tutor attribution and missing date in both views and exports")

    p.route(api, operations)
    p.goto(reports)
    expect(button("Xuất dữ liệu")).to_be_enabled()
    p.get_by_label("Tháng báo cáo").fill(month["month"])
    expect(p.get_by_label("Tháng báo cáo")).to_have_value(month["month"])
    expect(cash).to_have_count(3)
    p.get_by_label("Tìm trong bảng").fill("RCT")
    expect(cash).to_have_count(2)
    sheet = export()["Thu chi thực tế"]
    assert sheet.max_row == 3 and sum(c.value for c in sheet["F"][1:]) == 100000
    assert orig["id"] in [c.value for c in sheet["H"]]
    check_json([40000, 60000], 70000)
    width("cash")
    open_entry("RCT401")
    assert parse_qs(urlsplit(p.url).query)["event"] == [orig["id"]]
    expect(rows).not_to_contain_text("RCT602")
    expect(rows).to_contain_text("Quản trị mẫu · Admin")
    width("exact")
    p.go_back()
    expect(cash).to_have_count(2)
    expect(p.get_by_label("Tháng báo cáo")).to_have_value(month["month"])
    expect(p.get_by_label("Tìm trong bảng")).to_have_value("RCT")
    open_entry("RCT401")
    main.get_by_text("Xem cả chứng từ",exact=True).click()
    expect(rows.filter(has_text="Thu học phí")).to_have_count(2)
    p.get_by_role("searchbox").fill(orig["code"])
    button("Bộ lọc").click()
    p.get_by_label("Loại giao dịch").select_option("receipt")
    expect(rows).to_have_count(2)
    p.get_by_label("Từ ngày ghi sổ").fill(orig["date"])
    p.get_by_label("Đến ngày").fill(orig["date"])
    p.get_by_role("searchbox").fill("RCT401")
    expect(rows).to_have_count(1)
    assert export().active["P2"].value == orig["id"]
    p.go_back()
    expect(rows).to_have_count(1)
    reverse("Đảo lần thu đầu")
    width("reverse")
    p.keyboard.press("Escape")
    expect(dlg).to_have_count(0)
    assert not writes
    reverse("Đảo lần thu đầu")
    button("Xác nhận ghi sổ").click()
    expect(main).to_contain_text("Đã đảo")
    expect(button("Đảo giao dịch")).to_have_count(0)
    main.get_by_text("Xem dòng đảo",exact=True).click()
    expect(rows).to_contain_text("Đảo lần thu đầu")
    main.get_by_text("Xem dòng gốc",exact=False).click()
    expect(rows).to_contain_text("RCT401")
    main.get_by_text("← Về báo cáo",exact=True).click()
    expect(cash).to_have_count(1)
    expect(cash).to_contain_text("RCT602")
    expect(p.get_by_label("Tháng so sánh")).to_have_value(month["compare"])
    assert bill()["balance"] == 40000 and report()["metrics"]["cashIn"] == 60000
    check_json([60000], 30000)
    print("PASS filtered JSON before and after reversal, center totals and comparison")
    print("PASS exact event, Back, filter, Excel, cancel, reversal, both links and balance")
    p.get_by_label("Tìm trong bảng").fill("")
    open_entry("CHI301")
    reverse("Đảo khoản chi")
    lose_response = True
    button("Xác nhận ghi sổ").click()
    expect(dlg).to_contain_text("Chưa rõ kết quả")
    expect(button("Xác nhận ghi sổ")).to_be_disabled()
    button("Đóng").click()
    expect(rows).to_contain_text("Đã đảo")
    assert len(writes) == 2 and report()["metrics"]["cashOut"] == 0
    check_salary(0)
    p.goto(billing+"&focus=wrong&event="+orig["id"])
    expect(main).to_contain_text("Không tìm thấy giao dịch")
    expect(rows).to_have_count(0)
    print("PASS lost response after payout reversal, no duplicate and no mismatched account")

    call("family")
    a = bill()
    b = next(x for x in ledger()["invoices"] if x["period"] == "Legacy" and x["balance"] > 0)
    splits = [dict(id=x["id"], version=x["version"], amount=n) for x,n in [(a,50000),(b,20000)]]
    line = dict(ref="GD4",day=day,method="bank",amount=70000,allowCredit=True,
                note="Thu hai con",allocations=splits)
    call("funds", action="collect", confirm=True, lines=[line])
    parts = [x for x in report()["cash"] if x["ref"] == "GD4"]
    assert len(parts) == 2 and bill()["balance"] == -10000
    first = next(x for x in parts if x["account"] == a["id"])
    second = next(x for x in parts if x["account"] == b["id"])
    p.goto(billing+"&focus="+a["id"]+"&event="+first["id"])
    expect(rows).to_contain_text("2 khoản phân bổ")
    rows.locator('a[href*="event='+second["id"]+'"]').click()
    expect(rows.locator("summary")).to_contain_text(second["name"])
    expect(rows).to_contain_text("70.000")
    width("split")
    main.get_by_text("Xem thu chi trong tháng").click()
    expect(cash.filter(has_text="GD4")).to_have_count(2)
    expect(p.get_by_label("Tháng báo cáo")).to_have_value(month["month"])
    p.goto(billing)
    p.get_by_label("Mục lịch sử").select_option("credits")
    expect(main).to_contain_text("Dư học phí · "+first["name"])
    p.get_by_label("Loại khoản dư").select_option("salary")
    expect(main).to_contain_text("Không có dữ liệu phù hợp.")
    p.get_by_label("Loại khoản dư").select_option("fees")
    expect(main.get_by_role("link",name="Hoàn tiền")).to_be_visible()
    button("Bù trừ").click()
    expect(dlg).to_contain_text("Chưa có kỳ khác còn nợ")
    p.keyboard.press("Escape")
    assert not errors,errors
    browser.close()
    print("PASS family allocations, return to cash month, credits and no cross-child offset")
