"""Create one normal class session and cancel it on the disposable local fixture."""
from datetime import date, timedelta
import os
from playwright.sync_api import sync_playwright, expect
from portal_login import ORIGIN, login

admin = login("quan-tri")
if os.getenv("CSAT_PROFILE_TEST") != "disposable" or admin.get(ORIGIN+"/qa-profile-check").json() != {"disposable": True}:
    raise RuntimeError("Requires disposable profile server")
room = "20000000-0000-4000-8000-000000000031"
headers = {"Origin": ORIGIN}


def read():
    r = admin.post(ORIGIN+"/api/local/coordination", headers=headers,
                   json={"op":"read","month":date.today().isoformat()[:7]})
    r.raise_for_status()
    return r.json()


initial = read()
day = (date.fromisoformat(initial["day"])+timedelta(days=13)).isoformat()
assert not any(s["day"] == day and s["status"] != "cancelled" for s in initial["sessions"])
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="msedge")
    page = browser.new_page()
    page.context.add_cookies([dict(name=c.name,value=c.value,url=ORIGIN) for c in login("gia-su").cookies])
    page.add_init_script("""localStorage.setItem('csat.cookie-preferences.v1',JSON.stringify({version:1,seen:true,optional:false}))""")
    page.goto(ORIGIN+"/tutor/classes/"+room, wait_until="domcontentloaded")
    create = page.get_by_role("button",name="Tạo buổi lẻ",exact=True)
    create.wait_for()
    for width,height in [(1366,768),(390,844),(320,640)]:
        page.set_viewport_size({"width":width,"height":height})
        expect(create).to_be_visible()
        expect(page.locator("main")).not_to_contain_text("học bù")
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
    field = page.locator("#single-session-date")
    field.fill(day)
    with page.expect_response("**/api/tutor/classes") as result:
        create.click()
    assert result.value.ok, result.value.status
    expect(field).to_have_value("")
    current = read()
    added = [s for s in current["sessions"] if s["day"]==day and s["room"]==room and s["status"]=="scheduled"]
    assert len(added)==1 and added[0]["roster"]==[room[:-3]+"012"]
    assert added[0]["rate"]==30000
    assert current["payments"]==initial["payments"] and current["attendance"]==initial["attendance"]
    field.fill(day)
    with page.expect_response("**/api/tutor/classes") as result:
        create.click()
    assert 400 <= result.value.status < 500
    expect(field).to_have_value(day)
    page.keyboard.press("Escape")
    page.reload(wait_until="domcontentloaded")
    page.get_by_role("button",name="Thao tác buổi học "+day,exact=True).click()
    page.get_by_role("menuitem",name="Hủy lẻ",exact=True).click()
    dialog=page.locator("dialog[open]")
    dialog.locator("textarea[name=reason]").fill("Kiểm thử lịch lẻ")
    dialog.get_by_role("button",name="Xem trước").click()
    dialog.get_by_role("button",name="Chỉnh lại").click()
    expect(dialog.locator("textarea[name=reason]")).to_have_value("Kiểm thử lịch lẻ")
    dialog.get_by_role("button",name="Xem trước").click()
    dialog.get_by_role("button",name="Xác nhận").click()
    expect(dialog).to_have_count(0,timeout=30000)
    after = read()
    assert len(after["sessions"])==len(initial["sessions"])+1
    assert next(s for s in after["sessions"] if s["id"]==added[0]["id"])["status"]=="cancelled"
    assert after["payments"]==initial["payments"] and after["attendance"]==initial["attendance"]
    browser.close()
    print("PASS single session, roster, rate, duplicate rejection, cancellation and ledger")
