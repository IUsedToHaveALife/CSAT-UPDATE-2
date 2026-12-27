"""Read-only in the running QA classroom. Confirmed writes run in isolated SQL tests."""
from playwright.sync_api import sync_playwright, expect
from portal_login import login, ORIGIN

base = ORIGIN + "/admin/oj/assign"
api = ORIGIN + "/api/local/assignments"
client = login("quan-tri")
headers = {"Origin": ORIGIN}
assert client.post(ORIGIN+"/api/local/studio", json={"op":"index"}, headers=headers).status_code == 403
for op in ("index", "grade", "template", "contest", "restore", "bulk", "problem", "dashboard"):
    assert client.post(api, json={"op":op}, headers=headers).status_code == 422
ctx=client.post(api,json={"op":"context"},headers=headers).json()
room=next(c for c in ctx["classes"] if c["id"].endswith("030"))
slot=next(s for s in ctx["sessions"] if s["class_id"]==room["id"] and s["status"]=="scheduled")
url=base+"?room="+room["id"]+"&session="+slot["id"]
with sync_playwright() as w:
    browser=w.chromium.launch(channel="msedge",args=["--disable-gpu"])
    page=browser.new_page(viewport={"width":1366,"height":880})
    page.context.add_cookies([dict(name=c.name,value=c.value,url=ORIGIN) for c in client.cookies])
    errors=[]
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.set_default_timeout(20000)
    page.goto(url)
    page.locator("#course").select_option("A1")
    expect(page.locator("#preview .line")).to_have_count(2)
    expect(page.locator("#preview")).to_contain_text("Student B")
    page.locator("#save").click()
    expect(page.locator("#notice")).to_contain_text("Cần xác nhận")
    for width in (1366,390,320):
        page.set_viewport_size({"width":width,"height":880})
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.locator("summary").click()
    page.locator("#count").fill("2")
    page.locator("#count").blur()
    expect(page.locator("#preview .line")).to_have_count(4)
    page.locator("#mode").select_option("attach")
    expect(page.locator("#existing")).to_be_visible()
    expect(page.locator("#preview .line")).to_have_count(1)
    page.locator("#slot").select_option("other")
    expect(page.locator("#current")).to_be_visible()
    page.locator("#remove0").click()
    expect(page.get_by_role("dialog")).to_contain_text("Giữ nguyên contest")
    page.get_by_role("button", name="Hủy", exact=True).click()
    expect(page.locator("#fields")).to_be_enabled()
    page.set_viewport_size({"width":1366,"height":880})
    page.goto(ORIGIN+"/admin/dashboard",wait_until="domcontentloaded")
    expect(page.locator('main a[href="/admin/consultations"]')).to_be_visible(timeout=30000)
    expect(page.locator("#judge")).to_have_count(0)
    expect(page.locator("main").first).not_to_contain_text("Máy chấm")
    page.goto(ORIGIN+"/admin/classes/"+room["id"]+"?tab=schedule&session="+slot["id"],wait_until="domcontentloaded")
    assign_button=page.get_by_role("button",name="Giao theo lộ trình",exact=True)
    expect(assign_button).to_be_visible()
    assign_button.click()
    expect(page.get_by_text("Giao theo lộ trình và thiết lập nâng cao",exact=True)).to_be_visible()
    page.get_by_text("Giao theo lộ trình và thiết lập nâng cao",exact=True).click()
    frame=page.locator('iframe[title="Giao bài cho buổi học"]')
    expect(frame).to_be_visible()
    assert frame.get_attribute("src").split("&embedded=")[0] == url.removeprefix(ORIGIN)
    page.keyboard.press("Escape")
    expect(page.locator('iframe[title="Giao bài cho buổi học"]')).to_have_count(0)
    page.goto(ORIGIN+"/admin/oj/studio?tab=templates",wait_until="domcontentloaded")
    assert page.url.startswith("http://127.0.0.1:19765/accounts/login/")
    teacher=login("gia-su")
    page.context.add_cookies([dict(name=c.name,value=c.value,url=ORIGIN) for c in teacher.cookies])
    page.goto(ORIGIN+"/tutor/oj",wait_until="domcontentloaded")
    expect(page.get_by_role("heading",name="Lịch dạy")).to_be_visible(timeout=15000)
    page.locator('select[aria-label="Lớp"]').select_option(value=room["id"])
    expect(page.locator('a[href$="/session/'+slot["id"]+'?section=attendance"]')).to_be_visible()
    for category in ("classwork","homework"):
        response=teacher.post(ORIGIN+"/api/local/lesson-contests",headers=headers,
            json={"op":"builder","category":category,"classId":room["id"],"session":slot["id"]})
        assert response.ok and len(response.json()["templates"]) == 198
    assert not errors, errors
    print("PASS assignment previews, range, roster warning, attach, unlink preview, permissions, 1366/390/320")
    browser.close()
