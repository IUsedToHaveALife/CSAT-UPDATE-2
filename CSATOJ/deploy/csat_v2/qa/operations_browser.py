"""Read-only acceptance checks on the local family fixture. Never confirm a close here."""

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
        for op in ["overview", "audit", "close", "oj"]:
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

    page.goto(base + "/admin/dashboard")
    button("Từ chối").click()
    expect(page.get_by_text("Việc cần xử lý", exact=True)).to_be_visible(timeout=20000)
    expect(page.locator('main a[href="/admin/consultations"]')).to_be_visible(timeout=30000)
    expect(page.locator("#judge")).to_have_count(0)
    expect(page.locator("main").first).not_to_contain_text("Máy chấm")
    page.screenshot(path=".local/phase4-home.png")
    width()
    page.get_by_label("Nhóm công việc").select_option("teacher")
    task = page.locator('a[href*="type=attendance"]').first
    if task.count():
        task.click()
        expect(page.get_by_label("Loại cảnh báo")).to_have_value(
            "attendance", timeout=20000
        )
        page.go_back()
        expect(page.get_by_label("Nhóm công việc")).to_have_value(
            "teacher", timeout=20000
        )
    page.get_by_role("link", name="Đối soát và chốt sổ").click()
    expect(button("Kiểm tra dữ liệu")).to_be_visible(timeout=20000)
    width()
    day = date.fromisoformat(
        page.request.post(
            url,
            headers={"Origin": base},
            data={"op": "overview", "month": date.today().isoformat()[:7]},
        ).json()["day"]
    )

    def period(first, last):
        page.get_by_label("Từ ngày").fill((day - timedelta(days=first)).isoformat())
        page.get_by_label("Đến ngày").fill((day - timedelta(days=last)).isoformat())
        button("Kiểm tra dữ liệu").click()

    period(8, 1)
    expect(button("Xem trước")).to_be_disabled()
    expect(page.get_by_role("main").last).to_contain_text("Cần xử lý trước khi chốt")
    width()
    button("Đối soát điểm danh").click()
    expect(button("Lưu xác minh danh sách")).to_be_visible(timeout=10000)
    page.keyboard.press("Escape")
    button("Đổi kỳ").click()
    period(8, 4)
    expect(button("Xem trước")).to_be_disabled()
    page.get_by_role("checkbox").first.check()
    button("Xem trước").click()
    expect(page.get_by_role("main").last).to_contain_text("90.000")
    for tab in ["Gia sư", "Lớp học", "Học sinh"]:
        button(tab).click()
        page.locator("details summary").first.click()
        width()
    page.screenshot(path=".local/phase4-preview.png")
    button("Tiếp tục chốt sổ").click()
    expect(button("Xác nhận chốt sổ")).to_be_disabled()
    page.get_by_role("checkbox").first.check()
    expect(button("Xác nhận chốt sổ")).to_be_enabled()
    width()
    # Simulate concurrency at the browser boundary without sending a write to the family fixture.
    attempts = []

    def stale_close(route):
        if route.request.post_data_json["op"] == "close":
            attempts.append("close")
            return route.fulfill(status=409, json={"error": "Dữ liệu đã thay đổi."})
        route.continue_()

    page.route(url, stale_close)
    button("Xác nhận chốt sổ").click()
    expect(page.get_by_text("Dữ liệu đã thay đổi.", exact=True)).to_be_visible()
    expect(button("Xem trước")).to_be_disabled()
    assert attempts == ["close"]
    page.get_by_role("link", name="Lịch sử tài chính",exact=True).first.click()
    page.get_by_role("link", name="Kỳ hóa đơn & Excel",exact=True).click()
    expect(button("Xuất Excel")).to_be_visible(timeout=20000)
    assert not errors, errors
    print(
        "PASS roles, origin, dashboard, tasks, attendance, exceptions, preview, confirmation guard, history + 1366/390/320"
    )
    browser.close()
