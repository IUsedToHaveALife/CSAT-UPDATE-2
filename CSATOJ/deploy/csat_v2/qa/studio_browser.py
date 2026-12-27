"""Read-only QA on the local disposable Portal and CSATOJ."""

import re
from pathlib import Path

import requests
from playwright.sync_api import sync_playwright, expect

from portal_login import ORIGIN as base
api = base + "/api/local/assignments"
url = base + "/admin/oj/assign"


def ticket(filename):
    html = Path(".local/" + filename + ".html").read_text(encoding="utf8")
    return re.search('name="ticket" value="([^"]+)', html).group(1)


for name, endpoint in [("gia-su", "qa-teacher"), ("phu-huynh", "qa-parent")]:
    session = requests.Session()
    session.post(base + "/" + endpoint, data={"ticket": ticket(name)}, allow_redirects=False)
    assert session.get(url).status_code == 403
    assert session.post(api, headers={"Origin": base}, json={"op": "index"}).status_code == 403

with sync_playwright() as w:
    browser = w.chromium.launch(channel="msedge")
    page = browser.new_page(viewport={"width": 1360, "height": 900})
    page.set_default_timeout(25000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.request.post(base + "/qa-access", form={"ticket": ticket("quan-tri-oj")}, max_redirects=0)
    assert page.request.post(api, data={"op": "index"}, headers={"Origin": "http://other.test"}).status == 403
    oj="http://127.0.0.1:19765/api/csat/v2/studio/"
    page.goto(oj, wait_until="domcontentloaded")
    user, password = Path(".local/studio-login.txt").read_text(encoding="utf-8-sig").splitlines()
    page.locator('input[name=username]').first.fill(user)
    page.locator('input[name=password]').first.fill(password)
    page.locator('input[name=password]').first.press("Enter")
    page.wait_for_url(oj, wait_until="domcontentloaded")
    page.locator("#search").wait_for()
    home=page.request.get("http://127.0.0.1:19765/")
    assert home.ok and 'href="/api/csat/v2/studio/"' in home.text()
    # This site-vnoj fixture returns an empty 405 on failed CSRF validation.
    denied = page.request.post(oj+"action/",data={"op":"index"})
    assert denied.status == 403 or (denied.status == 405 and not denied.body())
    print("PASS independent OJ login")

    def click(name):
        page.get_by_role("button", name=name, exact=True).first.click()

    def width():
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")

    page.locator("#search").fill("a_plus_b")
    page.locator("#results input").first.check()
    with page.expect_download() as download:
        click("Xuất Excel")
    assert Path(download.value.path()).read_bytes()[:2] == b"PK"
    click("Sửa hàng loạt")
    page.select_option("#bLevel", "B")
    click("Xem tác động")
    expect(page.locator("dialog")).to_contain_text("Xác nhận sửa hàng loạt")
    click("Đóng")
    click("Thêm vào contest")
    click("Mở trình soạn")
    expect(page.locator("#order")).to_contain_text("a_plus_b")
    page.locator("#codes").fill("a_plus_b xin_chao")
    click("Thêm các mã")
    expect(page.locator("#order tbody tr")).to_have_count(2)
    click("↓")
    expect(page.locator("#order tbody tr").first).to_contain_text("xin_chao")
    click("Kho bài")
    click("+ Soạn bài")
    page.locator("#description").fill("## Tổng ~x+y~")
    page.locator(".katex").first.wait_for()
    click("Giáo trình")
    click("Tạo contest")
    page.locator("#order tbody tr[draggable]").first.wait_for()
    click("Giáo trình")
    click("Ngừng dùng")
    expect(page.locator("dialog")).to_contain_text("được giữ nguyên")
    click("Đóng")
    click("Máy chấm")
    expect(page.locator("#health")).to_contain_text("gdgjudge")
    page.locator("#gid").fill("1")
    for name, label in [
        ("Xem trước chấm lại", "Chấm lại"),
        ("Chấm thử tối đa 3 lượt", "Chấm thử"),
        ("Xem trước tính lại điểm", "Tính lại điểm"),
    ]:
        click(name)
        expect(page.locator("#gradePreview h3")).to_contain_text(label)
        expect(page.locator("#gradePreview")).to_contain_text("v2qa01")
    click("Xác nhận tính lại điểm")
    expect(page.locator("dialog")).to_contain_text("Không chạy mã nguồn")
    click("Đóng")
    click("Xóa bộ lọc")
    page.select_option("#groom", "20000000-0000-4000-8000-000000000030")
    page.select_option("#gresult", "WA")
    click("Xem trước chấm lại")
    expect(page.locator("#gradePreview tbody")).to_contain_text("hocvien_v2")
    click("Lịch sử")
    for size in [1360, 390, 320]:
        page.set_viewport_size({"width": size, "height": 850})
        for tab in ["Kho bài", "+ Soạn bài", "Contest", "Giáo trình", "Máy chấm", "Lịch sử"]:
            click(tab)
            if tab == "Máy chấm":
                page.locator("#health").wait_for()
            if tab == "Lịch sử":
                page.locator("#links").wait_for()
            width()
    assert not errors, errors
    browser.close()
    print(
        "PASS role and origin checks, catalogue, Excel, preview, ordering, math, templates, grading, history and responsive views"
    )
