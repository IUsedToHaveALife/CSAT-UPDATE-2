"""P1 -Tuition only. Use --collect to settle one disposable invoice."""
import sys
from io import BytesIO
from pathlib import Path
from openpyxl import load_workbook
from playwright.sync_api import sync_playwright, expect
from portal_login import ORIGIN, login

out = Path(".local/tutor-fees")
out.mkdir(parents=True, exist_ok=True)
admin, tutor, parent = [login(role) for role in ("quan-tri", "gia-su", "phu-huynh")]
if not __debug__:
    raise RuntimeError("Require enabled QA assertions")
assert admin.get(ORIGIN + "/qa-profile-check").json() == {"disposable": True}
api = ORIGIN + "/api/tutor/payments"
headers = {"Origin": ORIGIN}
for other in [admin, parent]:
    assert other.get(api).status_code == 403
    assert other.post(api, headers=headers, json={}).status_code == 403


def ledger(pid):
    data = admin.post(ORIGIN + "/api/local/operations", headers=headers, json={"op":"funds","action":"read"}).json()
    return next(row for row in data["invoices"] if row["id"] == pid)


with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="msedge")
    page = browser.new_page(viewport={"width":1366, "height":768}, permissions=["clipboard-read", "clipboard-write"])
    page.context.add_cookies([dict(name=c.name, value=c.value, url=ORIGIN) for c in tutor.cookies])
    page.route_web_socket("**/_next/webpack-hmr*", lambda socket: None)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    expect.set_options(timeout=25000)
    page.set_default_timeout(45000)
    main = page.locator("main.tutor-content")

    def button(name):
        return page.get_by_role("button", name=name, exact=True)

    def capture(label, width):
        page.wait_for_timeout(320)
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), (label,width)
        assert all(el.evaluate("e => e.scrollWidth <= e.clientWidth+1") for el in main.locator('[data-slot="table-container"]').all())
        page.screenshot(path=out / f"{label}-{width}.png",full_page=True)

    page.goto(ORIGIN + "/tutor/salary")
    expect(button("Kỳ mẫu")).to_be_visible()
    expect(button("Xuất Excel")).to_be_visible()
    if button("Từ chối").first.is_visible():
        button("Từ chối").first.click()
    for width, height in [(1366,768),(390,844),(320,640)]:
        page.set_viewport_size({"width":width,"height":height})
        capture("salary",width)
    with page.expect_download() as download:
        button("Xuất Excel").click()
    book = load_workbook(BytesIO(download.value.path().read_bytes()))
    assert list(book.active.values)[-1][0] == "TỔNG KỲ Kỳ mẫu"
    salary = admin.post(ORIGIN + "/api/local/operations",headers=headers,
                        json={"op":"funds","action":"read"}).json()["salaries"][0]
    def check_totals(sheet, totals):
        rows = list(sheet.values)
        assert [(r[0], r[3]) for r in rows[2:2+len(totals)]] == [(label+" (₫)",amount) for label,amount in totals]
        assert rows[-1][3] == totals[0][1]
        for label,amount in totals:
            field = main.locator("dl div").filter(has=page.get_by_text(label,exact=True))
            expected = f"{amount:,.2f}".rstrip("0").rstrip(".").translate(str.maketrans(",.",".,"))
            expect(field.locator("dd")).to_have_text(expected+" ₫")
    check_totals(book.active,[("Thù lao đã chốt",salary["amount"]),("Đã chi",salary["paid"]),
                              ("Còn phải chi",salary["balance"])])
    button("Kỳ mẫu").click()
    page.get_by_role("option",name="Legacy").click()
    expect(main.get_by_text("Chi tiết từng buổi · Legacy")).to_be_visible()
    expect(main.get_by_text("Chưa có dữ liệu chi trả cho kỳ này.")).to_be_visible()
    expect(main.get_by_text("Đã chi", exact=True)).to_have_count(0)
    with page.expect_download() as download:
        button("Xuất Excel").click()
    legacy = load_workbook(BytesIO(download.value.path().read_bytes())).active
    assert legacy["A4"].value == "Chưa có dữ liệu chi trả cho kỳ này."
    main.get_by_role("link",name="Thu học phí").click()
    page.wait_for_url("**/tutor/payments")
    expect(main.get_by_role("article")).to_have_count(2)
    data = tutor.get(api).json()["payments"]
    row = next(r for r in data if r["student_name"] == "Minh Anh")
    if row["balance"] == 0 and "--collect" not in sys.argv:
        row = next(r for r in data if r["student_name"] == "Đức Anh")
    name = row["student_name"]
    amount, query, other = (100000,"minh","Đức Anh") if name == "Minh Anh" else (90000,"duc","Minh Anh")
    formatted = f"{amount:,}".replace(",",".")
    assert row["period"] == "Kỳ mẫu" and row["balance"] == amount
    item = main.get_by_role("article").filter(has_text=name)
    mark = item.get_by_role("button",name="Đánh dấu đã thu")
    dialog = page.get_by_role("dialog")
    for width, height in [(1366,768),(390,844),(320,640)]:
        page.set_viewport_size({"width":width,"height":height})
        page.evaluate("window.scrollTo(0,0)")
        capture("fees",width)
        mark.click()
        expect(dialog).to_contain_text(formatted)
        expect(dialog).to_contain_text(name)
        expect(button("Xác nhận đã thu")).to_be_in_viewport(ratio=1)
        capture("confirm",width)
        page.keyboard.press("Escape")
        expect(dialog).not_to_be_visible()
    assert ledger(row["payment_id"])["balance"] == amount
    main.get_by_label("Lớp học",exact=True).select_option(row["class_id"])
    main.get_by_label("Kỳ học phí",exact=True).select_option(label=row["period"])
    search = main.get_by_role("searchbox")
    search.fill(other)
    expect(main.get_by_role("article")).to_have_count(0)
    search.fill(query)
    expect(main.get_by_role("article")).to_have_count(1)
    item.get_by_role("button",name="Sao chép lời nhắc").click()
    expect(item.get_by_text("Đã sao chép")).to_be_visible()
    note = page.evaluate("navigator.clipboard.readText()")
    assert all(v in note for v in [formatted,name,row["payment_id"][-12:].upper()]) and other not in note
    main.get_by_role("link",name="Bảng lương").click()
    expect(main.get_by_text("Chi tiết từng buổi · Legacy")).to_be_visible()
    main.get_by_role("link",name="Thu học phí").click()
    expect(search).to_have_value(query)
    expect(mark).to_be_visible()
    button("Chỉ hiện khoản còn thu").click()

    def stale(route):
        if route.request.method == "POST":
            route.fulfill(status=409, json={"error":"Công nợ đã thay đổi."})
        else:
            route.continue_()

    page.route(api, stale)
    mark.click()
    button("Xác nhận đã thu").click()
    expect(main.get_by_role("alert")).to_contain_text("Công nợ đã thay đổi")
    expect(search).to_have_value(query)
    page.unroute(api,stale)
    if "--collect" in sys.argv:
        mark.click()
        with page.expect_response(lambda r:r.url == api and r.request.method == "POST") as response:
            button("Xác nhận đã thu").click()
        assert response.value.status == 200, response.value.text()
        expect(main.get_by_text("Không còn khoản phải thu.")).to_be_visible()
        button("Chỉ hiện khoản còn thu").click()
        expect(item.get_by_text("Đã thu đủ")).to_be_visible()
        page.reload()
        expect(item.get_by_text("Đã thu đủ")).to_be_visible()
        expect(mark).to_have_count(0)
        bill = ledger(row["payment_id"])
        assert bill["balance"] == 0 and bill["paid"] == 100000 and len(bill["events"]) == 1
        assert bill["events"][0]["note"] == "Gia sư ghi nhận đã thu"
    else:
        button("Chỉ hiện khoản còn thu").click()
        page.route(api, lambda route: route.fulfill(status=503, json={}), times=1)
        button("Tải lại").click()
        expect(main.get_by_role("alert")).to_contain_text("Chưa tải được hóa đơn")
        expect(mark).to_have_count(0)
        for balance, label in [(12500.5,"Còn thu 12.500,5"), (-2000,"Cần hoàn 2.000"), (0,"Đã thu đủ")]:
            page.route(api, lambda route: route.fulfill(json={"payments":[dict(row,balance=balance)]}), times=1)
            button("Tải lại").click()
            expect(item).to_contain_text(label)
            expect(mark).to_have_count(int(balance > 0))
        button("Tải lại").click()
        expect(mark).to_be_visible()
        assert ledger(row["payment_id"])["balance"] == amount
    assert not errors, errors
    browser.close()
    print("PASS salary, Excel, class and period filters, copy, cancel, conflict and permissions", "with receipt" if "--collect" in sys.argv else "read only")
