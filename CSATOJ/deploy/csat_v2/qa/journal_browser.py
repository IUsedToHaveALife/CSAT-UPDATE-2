"""Read-only acceptance checks on the local family fixture. Intercept all financial writes."""

import json
import os
import re
import subprocess
import tempfile
from io import BytesIO
from openpyxl import load_workbook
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
        for op in ["journal"]:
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

    # Exercise the actual journal API. A fresh QA database has no closed periods.
    response = page.request.post(url, headers={"Origin": base}, data={"op":"journal","action":"read"})
    assert response.ok
    initial = response.json()
    sample = None
    if not initial["items"]:
        with tempfile.TemporaryDirectory() as folder:
            subprocess.run(
                ["node", "--test", "database/tests/operations-local.test.cjs"],
                cwd=Path(__file__).resolve().parents[4] / "CSAT-Learning-Portal",
                env={**os.environ, "CSAT_QA_JOURNAL_DIR": folder}, check=True, timeout=120,
            )
            sample = json.loads(Path(folder, "journal.json").read_text(encoding="utf-8"))
            initial = sample["initial"]
    paid = next(i for i in initial["items"] if i["amount"] > 0)
    tuition=[]
    def guard(route):
        data = route.request.post_data_json
        if sample and data.get('op')=='journal' and data.get('action')=='read':
            route.fulfill(json=sample['initial'])
        elif sample and data.get('op')=='journal' and data.get('action')=='preview':
            assert data.get('id')==paid['id'] and data.get('status')=='absent' and data.get('absence')=='excused'
            route.fulfill(json=sample['preview'])
        elif data.get('action')=='reports':
            resp=route.fetch()
            tuition.append(resp.json()['metrics']['tuition'])
            route.fulfill(response=resp)
        elif data.get("action") == "apply":
            route.fulfill(status=409, json={"error": "Dữ liệu đã thay đổi."})
        else:
            route.continue_()

    page.route(url, guard)
    page.goto(base + "/admin/billing")
    button("Từ chối").click()
    page.get_by_role("link", name="Lịch sử tài chính", exact=True).first.click()
    expect(page.locator("details summary").first).to_be_visible(timeout=20000)
    page.locator("details summary").first.click()
    width()
    page.get_by_label("Loại giao dịch").select_option("close")
    with page.expect_download() as download:
        button("Xuất Excel").click()
    assert (
        load_workbook(BytesIO(download.value.path().read_bytes())).active.max_row
        == 1 + sum(row["type"] == "close" for row in initial["log"])
    )
    page.get_by_role("link",name="Buổi đã chốt",exact=True).click()
    buttons = page.get_by_role("button", name="Điều chỉnh", exact=True)
    expect(buttons).to_have_count(len(initial["items"]))
    page.goto(base + "/admin/billing?view=items&room=" + paid["roomid"] + "&session=" + paid["sid"])
    expected = [i for i in initial["items"] if i["roomid"]==paid["roomid"] and i["sid"]==paid["sid"]]
    expect(buttons).to_have_count(len(expected))
    width()
    button("Xóa bộ lọc").click()
    expect(buttons).to_have_count(len(initial["items"]))
    buttons.nth(initial["items"].index(paid)).click()
    dlg = page.locator("dialog[open]")
    expect(button("Xem trước thay đổi")).to_be_disabled()
    dlg.get_by_label("Điểm danh đúng").select_option("absent")
    dlg.get_by_label("Lý do vắng", exact=False).select_option("excused")
    dlg.locator("textarea").fill("Đối soát theo thông báo nghỉ học")
    button("Xem trước thay đổi").click()
    expect(dlg).to_contain_text("Phần CSAT")
    expect(button("Xác nhận ghi sổ")).to_be_disabled()
    page.screenshot(path=".local/phase45-preview.png")
    width()
    dlg.get_by_role("checkbox").check()
    button("Xác nhận ghi sổ").click()
    expect(dlg).to_contain_text("Dữ liệu đã thay đổi")
    button("Đóng").click()
    page.get_by_role("link",name="Khoản dư",exact=True).click()
    page.goto(base + "/admin/reports")
    expect(button("Tài chính")).to_be_visible(timeout=20000)
    expect(page.locator("table").first).to_be_visible(timeout=20000)
    page.screenshot(path=".local/phase45-report.png")
    width()
    for tab in ["Tài chính", "Học viên", "Gia sư", "Lớp học"]:
        page.locator("main nav").get_by_role("button", name=tab, exact=True).click()
        width()
        if tab == "Tài chính":
            with page.expect_download() as download:
                button("Xuất dữ liệu").click()
                page.get_by_role("dialog").get_by_role("button",name="Excel",exact=True).click()
                page.get_by_role("dialog").get_by_role("button",name="Tải Excel",exact=True).click()
            book = load_workbook(BytesIO(download.value.path().read_bytes()))
            assert "Theo lớp" in book.sheetnames and book.active["B2"].value == tuition[-1]
    button("Tháng trước").click()
    expect(page.locator("main table").first).to_be_visible(timeout=15000)
    page.unroute_all(behavior="wait")
    assert not errors, errors
    print(
        "PASS admin guard, journal export, adjustment preview, stale response, 5 report views, XLSX totals, 1366/390/320"
    )
    browser.close()
