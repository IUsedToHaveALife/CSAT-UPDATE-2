"""Read-only acceptance checks on the local family fixture. Intercept all financial writes."""

import re
from datetime import date, timedelta
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

from portal_login import ORIGIN as base
with sync_playwright() as w:
    browser = w.chromium.launch(channel="msedge")
    page = browser.new_page(viewport={"width": 1366, "height": 900})
    page.set_default_timeout(30000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    url = base + "/api/local/operations"
    for user, endpoint in [
        ("phu-huynh", "qa-parent"),
        ("gia-su", "qa-teacher"),
        ("quan-tri", "qa-admin"),
    ]:
        ticket = re.search(
            'name="ticket" value="([^"]+)',
            Path(".local/" + user + ".html").read_text(encoding="utf8"),
        ).group(1)
        assert (
            page.request.post(
                base + "/" + endpoint, form={"ticket": ticket}, max_redirects=0
            ).status
            == 303
        )
        for op in ["funds"]:
            response = page.request.post(
                url, headers={"Origin": "http://other.test"}, data={"op": op}
            )
            assert response.status == 403
            if user != "quan-tri":
                assert (
                    page.request.post(
                        url, headers={"Origin": base}, data={"op": op}
                    ).status
                    == 403
                )

    def button(name):
        return page.get_by_role("button", name=name, exact=True).first

    def width():
        for w in (1366, 390, 320, 1366):
            page.set_viewport_size(dict(width=w, height=900))
            page.wait_for_timeout(180)
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"), (
                w,
                page.url,
                page.evaluate("document.documentElement.scrollWidth"),
            )

    from io import BytesIO
    from openpyxl import Workbook, load_workbook

    d = page.request.post(
        url, headers={"Origin": base}, data={"op": "funds", "action": "read"}
    ).json()
    bills = [x for x in d["invoices"] if x["period"] == "Kỳ mẫu"]
    assert len(bills) == 2, "Use disposable family fixture with CSAT_QA_TUITION=1"
    captured = []

    def fixture(route):
        body = route.request.post_data_json
        assert body["op"] == "funds"
        if body["action"] == "read":
            return route.fulfill(json=d)
        captured.append(body)
        return route.fulfill(json={"ok": True})

    page.route(url, fixture)
    page.goto(base + "/admin/billing?view=fees")
    button("Từ chối").click()
    expect(page.get_by_text("Thu theo gia đình (2)").first).to_be_visible()
    page.screenshot(path=".local/funds-fees.png")
    width()
    dlg = page.locator("dialog[open]")

    def check_width():
        width()
        for n in [390, 320, 1366]:
            page.set_viewport_size({"width": n, "height": 900})
            assert dlg.evaluate("d=>d.scrollWidth<=d.clientWidth+1"), (
                n,
                dlg.inner_text(),
            )

    def close():
        dlg.get_by_role("button", name="Đóng", exact=True).click()

    button("Thu theo gia đình (2)").click()
    check_width()
    dlg.get_by_label("Mã giao dịch hoặc số phiếu").fill("BANK1")
    dlg.get_by_label("Số tiền đã nhận").fill("110000")
    dlg.get_by_label("Phân bổ Minh Anh", exact=False).fill("20000")
    dlg.get_by_role("checkbox").last.check()
    button("Ghi nhận thu tiền").click()
    expect(dlg).to_have_count(0)
    assert captured[-1]["lines"][0]["amount"] == 110000
    assert sum(a["amount"] for a in captured[-1]["lines"][0]["allocations"]) == 110000
    button("Nhắc học phí").click()
    expect(dlg).to_contain_text("Khi chuyển khoản")
    dlg.get_by_label("Đã nhắc").check()
    button("Lưu lịch nhắc").click()
    expect(dlg).to_have_count(0)
    button("Nhập sao kê").click()
    headers = ["Ngày giao dịch", "Mã giao dịch", "Số tiền", "Nội dung"]
    good = [d["day"], "00001", str(bills[0]["balance"]), bills[0]["code"]]
    lines = [
        headers,
        good,
        [d["day"], "00002", "1000", "Khong ro"],
        [d["day"], "00003", "50000", bills[1]["name"]],
        [d["day"], "00004", "-3000", "Chi"],
        [d["day"], "00005", "90000", "A"],
        [d["day"], "00005", "90000", "A"],
    ]
    upload = dlg.get_by_label("Chọn sao kê")
    upload.set_input_files(
        {
            "name": "qa.csv",
            "mimeType": "text/csv",
            "buffer": ("\ufeff" + "\n".join(",".join(row) for row in lines)).encode(
                "utf-8"
            ),
        }
    )
    expect(dlg).to_contain_text("6 dòng · 1 khớp · 3 không thể ghi", timeout=15000)
    expect(dlg).to_contain_text("Chưa xác định")
    expect(dlg).to_contain_text("Khác số tiền")
    check_width()
    book = Workbook()
    book.active.append(headers)
    book.active.append(good)
    buffer = BytesIO()
    book.save(buffer)
    upload.set_input_files(
        {
            "name": "qa.xlsx",
            "mimeType": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            "buffer": buffer.getvalue(),
        }
    )
    expect(dlg).to_contain_text("1 dòng · 1 khớp")
    button("Chọn các dòng khớp").click()
    dlg.get_by_role("checkbox").last.check()
    button("Ghi nhận các dòng đã chọn").click()
    expect(dlg).to_have_count(0)
    assert captured[-1]["lines"][0]["ref"] == "00001"
    page.get_by_role("link", name="Lương gia sư", exact=True).click()
    expect(button("Ghi chi")).to_be_visible()
    button("Chi tiết").click()
    width()
    button("Ghi chi").click()
    expect(dlg).to_contain_text("Thiếu tài khoản")
    expect(button("Xuất danh sách chuyển khoản (1)")).to_be_disabled()
    close()
    button("Thêm tài khoản nhận").click()
    dlg.get_by_label("Ngân hàng", exact=True).fill("QA")
    dlg.get_by_label("Số tài khoản", exact=True).fill("00123456")
    dlg.get_by_label("Chủ tài khoản", exact=True).fill("QA TUTOR")
    dlg.get_by_role("checkbox").check()
    d["salaries"][0]["bank"] = {
        "holder": "QA TUTOR",
        "account": "00123456",
        "bank": "QA",
        "revision": "1",
        "changed": True,
        "stamp": "2026-12-05",
    }
    button("Lưu tài khoản").click()
    expect(dlg).to_have_count(0)
    assert captured[-1]["account"] == "00123456"
    button("Ghi chi").click()
    expect(dlg).to_contain_text("Đã đổi tài khoản")
    check_width()
    with page.expect_download() as download:
        button("Xuất danh sách chuyển khoản (1)").click()
    sheet = load_workbook(BytesIO(download.value.path().read_bytes())).active
    assert sheet["D2"].value == "00123456"
    dlg.get_by_label("Số tiền đã chi").fill("50000")
    dlg.get_by_label("Mã giao dịch hoặc số phiếu").fill("PAYOUT1")
    dlg.get_by_label("Đã chi thành công").check()
    dlg.get_by_role("checkbox").last.check()
    button("Ghi nhận thực chi").click()
    expect(dlg).to_have_count(0)
    assert captured[-1]["lines"][0]["amount"] == 50000
    assert [x["action"] for x in captured] == [
        "collect",
        "remind",
        "collect",
        "bank",
        "pay",
    ]
    assert not errors, errors
    print(
        "PASS fees, family split, reminders, CSV + XLSX, export, partial payout, role + origin, 1366/390/320"
    )
    browser.close()
