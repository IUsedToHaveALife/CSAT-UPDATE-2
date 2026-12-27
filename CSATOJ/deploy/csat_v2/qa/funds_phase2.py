"""Phase 2 on the disposable local family fixture. Browser writes are intercepted."""
from playwright.sync_api import sync_playwright, expect
from portal_login import ORIGIN, login

client = login("quan-tri")
assert client.get(ORIGIN + "/qa-profile-check").json() == {"disposable": True}
api = ORIGIN + "/api/local/operations"
base = ORIGIN + "/admin/billing?view="
headers = {"Origin": ORIGIN}
data = client.post(api, headers=headers, json={"op": "funds", "action": "read"}).json()
actual = [r for r in data["invoices"] if r["period"] == "Kỳ mẫu"]
a, b = [dict(r) for r in sorted(actual, key=lambda r: -r["amount"])]
assert a["family"] == b["family"]
a.update(balance=100000, amount=100000, paid=0, events=[])
b.update(balance=90000, amount=90000, paid=0, events=[], period="Kỳ trước")
other = dict(b, id="separate", family="other", name="Học viên khác", code="HP0000000000E1")
credit = dict(b, id="credit", family="refund", name="Học viên dư", code="HP0000000000E2", balance=-25000, paid=115000)
data["invoices"] = [a,b,other,credit]
salary = data["salaries"][0]
salary.update(bank=dict(bank="QA",account="0012345",holder="A",revision="1",changed=True,stamp=data["day"]))
data["salaries"].append(dict(salary,id="second",name="Gia sư B",bank=None,tutor="second"))
data["refs"] = ["OLD"]
writes = []
details = []
failure = ""


def intercept(route):
    global failure
    x = route.request.post_data_json
    assert x["op"] == "funds"
    if x["action"] == "details":
        details.append(x["id"])
        return route.continue_()
    if x["action"] == "read":
        if failure == "reload":
            failure = ""
            return route.fulfill(status=503,json={"error":"Mất kết nối"})
        return route.fulfill(json=data)
    if failure == "conflict":
        failure = ""
        return route.fulfill(status=409,json={"error":"Số dư đã thay đổi"})
    if failure == "unknown":
        failure = ""
        return route.abort()
    writes.append(x)
    return route.fulfill(json={"ok":True})


with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="msedge")
    expect.set_options(timeout=25000)
    parent = browser.new_page()
    parent.context.add_cookies([dict(name=c.name,value=c.value,url=ORIGIN) for c in login("phu-huynh").cookies])
    parent.route_web_socket("**/_next/webpack-hmr*",lambda socket:None)
    parent.goto(ORIGIN+"/parents?panel=fees", wait_until="domcontentloaded", timeout=45000)
    tutor = login("gia-su").get(ORIGIN+"/api/tutor/payments").json()["payments"]
    # The local development portal uses TuitionPanel. The built Portal uses FamilyDashboard.
    expect(parent.locator("#family-fees .fb-account").first).to_be_visible()
    invoice_selector = ".tu-bill" if parent.locator("#family-fees.tuition-panel").count() else ".fb-invoice"
    for bill in actual:
        payment = next(r for r in tutor if r["payment_id"] == bill["id"])
        assert payment["balance"] == bill["balance"] and payment["class_id"] == bill["roomId"]
        child = parent.locator("#family-fees .fb-account").filter(has_text=bill["name"])
        child.locator(":scope > summary").click()
        invoice = child.locator(invoice_selector).filter(has_text=bill["room"]+" · "+bill["period"])
        expect(invoice).to_be_visible()
        if invoice_selector == ".tu-bill":
            invoice.locator("summary").click()
        status = "Còn phải đóng "+format(bill["balance"],",").replace(",",".") if bill["balance"] else "Đã đóng đủ"
        expect(invoice).to_contain_text(status)
        expect(invoice).to_contain_text("Đã đóng "+format(bill["paid"],",").replace(",","."))
    print("PASS same balances for Admin, tutor and family", [r["balance"] for r in actual])
    parent.context.close()
    p = browser.new_page(viewport=dict(width=1366,height=768),permissions=["clipboard-read","clipboard-write"])
    p.context.add_cookies([dict(name=c.name, value=c.value, url=ORIGIN) for c in client.cookies])
    p.add_init_script("localStorage.setItem('csat.cookie-preferences.v1',JSON.stringify({version:1,seen:true,optional:false}))")
    p.route_web_socket("**/_next/webpack-hmr*",lambda socket:None)
    p.set_default_timeout(40000)
    errors = []
    p.on("pageerror",lambda e: errors.append(str(e)))
    p.route(api,intercept)
    dlg = p.locator("dialog[open]")
    rows = p.locator("main article")
    ref = dlg.get_by_label("Mã giao dịch hoặc số phiếu")
    amount = dlg.get_by_label("Số tiền đã nhận")

    def button(label):
        return p.get_by_role("button",name=label,exact=True).first

    def confirm(label):
        dlg.get_by_role("checkbox").last.check()
        button(label).click()

    def done(count=4):
        expect(dlg).to_have_count(0)
        expect(rows).to_have_count(count)

    p.goto(base+"fees",wait_until="domcontentloaded")
    expect(rows).to_have_count(4)
    button("Chi tiết").click()
    assert not details
    rows.first.locator("summary").first.click()
    expect(rows.first.locator("details")).to_contain_text("100.000")
    assert details == [a["id"]]
    button("Thu gọn").click()
    p.get_by_label("Tất cả kỳ").select_option("Kỳ mẫu")
    button("Thu theo gia đình (1)").click()
    expect(amount).to_have_value("100000")
    dlg.locator("summary").filter(has_text="Thêm khoản ngoài bộ lọc").click()
    expect(dlg).not_to_contain_text(other["name"])
    outside = dlg.get_by_role("checkbox", name="Kỳ trước")
    outside.check()
    expect(amount).to_have_value("190000")
    ref.fill("PART")
    dlg.get_by_label("Phân bổ "+b["name"]).fill("20000")
    expect(button("Ghi nhận thu tiền")).to_be_disabled()
    button("Dùng tổng đã phân bổ").click()
    expect(amount).to_have_value("120000")
    outside.uncheck()
    expect(amount).to_have_value("100000")
    expect(ref).to_have_value("PART")
    confirm("Ghi nhận thu tiền")
    done(1)
    assert [x["id"] for x in writes[-1]["lines"][0]["allocations"]] == [a["id"]]
    button("Đặt lại").click()
    print("PASS lazy item details, scoped family, add, split, remove and keep filter")

    button("Thu tiền").click()
    ref.fill(" o ld ")
    expect(dlg).to_contain_text("Mã giao dịch đã được ghi nhận")
    ref.fill("EXTRA")
    amount.fill("100000.50")
    expect(button("Ghi nhận thu tiền")).to_be_disabled()
    dlg.get_by_label("Xác nhận khoản thu dư").check()
    failure = "conflict"
    confirm("Ghi nhận thu tiền")
    expect(dlg.get_by_role("alert")).to_contain_text("Số dư đã thay đổi")
    expect(amount).to_have_value("100000.50")
    expect(ref).to_have_value("EXTRA")
    p.keyboard.press("Escape")
    button("Hoàn tiền").click()
    refund = dlg.get_by_label("Số tiền đã hoàn")
    ref.fill("REFUND")
    refund.fill("25001")
    expect(dlg).to_contain_text("Khoản hoàn vượt số dư")
    refund.fill("15000")
    expect(dlg).to_contain_text("Còn dư sau hoàn 10.000")
    failure = "reload"
    confirm("Ghi nhận hoàn tiền")
    expect(p.get_by_role("alert").filter(has_text="Đã lưu nhưng")).to_be_visible()
    expect(rows).to_have_count(0)
    button("Tải lại").click()
    done()
    assert len(writes)==2 and writes[-1]["lines"][0]["method"]=="refund"
    button("Thu tiền").click()
    ref.fill("UNKNOWN")
    failure = "unknown"
    confirm("Ghi nhận thu tiền")
    expect(dlg.get_by_role("alert")).to_contain_text("Chưa rõ kết quả")
    expect(button("Ghi nhận thu tiền")).to_be_disabled()
    p.keyboard.press("Escape")
    expect(rows).to_have_count(0)
    button("Tải lại").click()
    done()
    print("PASS overpayment, stale draft, refund limit, successful write with failed refresh, unknown outcome")

    for i in (0,1,2):
        rows.nth(i).get_by_role("checkbox").check()
    expect(button("Thu học phí")).to_be_disabled()
    button("Nhắc học phí").click()
    expect(dlg.get_by_label("Đã nhắc")).to_have_count(2)
    button("Sao chép lời nhắc").click()
    message=p.evaluate("navigator.clipboard.readText()")
    assert a["code"] in message and b["code"] in message and other["code"] not in message
    dlg.get_by_label("Đã nhắc").first.check()
    dlg.get_by_label("Hẹn kiểm tra lại").fill(data["day"])
    button("Lưu lịch nhắc").click()
    done()
    assert {x["id"] for x in writes[-1]["lines"]} == {a["id"],b["id"]}
    print("PASS independent reminders and contact selection")

    button("Nhập sao kê").click()
    csv = "\ufeffNgày giao dịch,Mã giao dịch,Số tiền,Nội dung\n"
    for code,n in [("A",100000),("B",20000),("OLD",1000)]:
        csv += f'{data["day"]},{code},{n},{a["code"]}\n'
    dlg.get_by_label("Chọn sao kê").set_input_files(dict(name="test.csv",mimeType="text/csv",buffer=csv.encode()))
    button("Khớp (1)").click()
    dlg.locator("summary").filter(has_text="Phân bổ trong gia đình").click()
    split = dlg.get_by_label("Phân bổ "+a["name"])
    split.fill("")
    expect(button("Cần ghép tay (2)")).to_have_attribute("aria-pressed", "true")
    expect(dlg.get_by_label("Phân bổ "+a["name"]).first).to_have_value("")
    dlg.get_by_label("Chọn sao kê").set_input_files(dict(name="again.csv",mimeType="text/csv",buffer=csv.encode()))
    button("Không thể ghi (1)").click()
    expect(dlg).to_contain_text("Trùng giao dịch")
    button("Cần ghép tay (1)").click()
    dlg.get_by_role("checkbox").first.check()
    button("Chọn các dòng khớp").click()
    expect(dlg).to_contain_text("Nhiều dòng cùng phân bổ vượt công nợ")
    expect(button("Ghi nhận các dòng đã chọn")).to_be_disabled()
    button("Đã chọn (2)").click()
    # Removing A also removes its checkbox from the selected-only view.
    dlg.get_by_role("checkbox",name="A ·").click()
    expect(button("Đã chọn (1)")).to_be_visible()
    confirm("Ghi nhận các dòng đã chọn")
    done()
    assert [x["ref"] for x in writes[-1]["lines"]] == ["B"]
    print("PASS statement categories, manual selection, overlap guard and valid rows only")

    p.goto(base+"salary",wait_until="domcontentloaded")
    expect(rows).to_have_count(2)
    p.get_by_label("Chọn tất cả còn phải chi",exact=False).check()
    button("Lập danh sách chi").click()
    expect(button("Xuất danh sách chuyển khoản (2)")).to_be_disabled()
    dlg.get_by_label("Hình thức").last.select_option("cash")
    salary["version"]="changed"
    button("Xuất danh sách chuyển khoản (1)").click()
    expect(dlg).to_contain_text("Số dư hoặc tài khoản đã thay đổi")
    p.keyboard.press("Escape")
    button("Lập danh sách chi").click()
    dlg.get_by_label("Hình thức").last.select_option("cash")
    dlg.get_by_label("Số tiền đã chi").last.fill("40000")
    ref.last.fill("CASH")
    dlg.get_by_label("Đã chi thành công").last.check()
    confirm("Ghi nhận thực chi")
    done(2)
    line, = writes[-1]["lines"]
    assert line["id"] == "second" and line["amount"] == 40000 and line["method"] == "cash"
    assert [x["action"] for x in writes]==["collect","collect","remind","collect","pay"]
    assert not errors, errors
    print("PASS changed bank, missing account, partial cash, only marked payouts")
    browser.close()
