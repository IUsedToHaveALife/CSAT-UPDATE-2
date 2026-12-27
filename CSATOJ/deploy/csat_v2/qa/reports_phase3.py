"""Read-only Edge acceptance for report exports on the local synthetic QA fixture."""
import json
from copy import deepcopy
from io import BytesIO
from pathlib import Path

import requests
from openpyxl import load_workbook
from playwright.sync_api import expect, sync_playwright

from portal_login import ORIGIN, login

out = Path(".local/reports-phase3")
out.mkdir(parents=True, exist_ok=True)
api = ORIGIN + "/api/local/operations"
url = ORIGIN + "/admin/reports"
for client in (requests.Session(), login("gia-su"), login("phu-huynh")):
    for action in ("reports", "reportAccess"):
        r = client.post(api, headers={"Origin": ORIGIN}, json={"op": "journal", "action": action}, timeout=25)
        assert r.status_code == 403
print("PASS guest, parent, tutor denied")

with sync_playwright() as pw:
    b = pw.chromium.launch(channel="msedge")
    p = b.new_page(viewport=dict(width=1366, height=768))
    p.set_default_timeout(35000)
    expect.set_options(timeout=15000)
    p.context.add_cookies([dict(name=c.name, value=c.value, url=ORIGIN) for c in login("quan-tri").cookies])
    p.add_init_script("localStorage.setItem('csat.cookie-preferences.v1',JSON.stringify({version:1,seen:true,optional:false}))")
    p.route_web_socket("**/_next/webpack-hmr*", lambda socket: None)
    errors, requests_seen, downloads = [], [], []
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.on("download", lambda d: downloads.append(d.suggested_filename))
    p.on("request", lambda r: requests_seen.append(r.post_data_json) if r.url == api else None)
    main = p.locator("main").last
    dialog = p.get_by_role("dialog")
    trigger = main.get_by_role("button", name="Xuất dữ liệu", exact=True)
    scope = dialog.get_by_label("Phạm vi")
    save = dialog.get_by_role("button", name="Tải JSON", exact=True)
    search = main.get_by_role("searchbox")
    label = main.get_by_label("Lọc theo nhãn")

    def button(name):
        return dialog.get_by_role("button", name=name, exact=True)

    def tab(name):
        control = main.locator("nav").get_by_role("button", name=name, exact=True)
        control.click()
        expect(control).to_have_attribute("aria-pressed", "true")

    def show(value="page"):
        trigger.click()
        expect(scope).to_have_value(value)
        expect(save).to_be_visible()

    def snapshot(key):
        for w, h in [(1366, 768), (390, 844), (320, 640)]:
            p.set_viewport_size(dict(width=w, height=h))
            p.wait_for_timeout(250)
            assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
            assert dialog.evaluate("""e => {
              const r = e.getBoundingClientRect()
              return r.top>=-1 && r.bottom<=innerHeight+1 && r.left>=-1 && r.right<=innerWidth+1 &&
                [e,...e.querySelectorAll('div,ul')].every(x=>x.scrollWidth<=x.clientWidth+1)
            }"""), (key, w)
            expect(button("Hủy")).to_be_in_viewport()
            p.screenshot(path=out/f"{key}-{w}.png", animations="disabled")

    def read():
        n = len(requests_seen)
        with p.expect_download() as dl:
            save.click()
        assert requests_seen[n:] == [dict(op="journal", action="reportAccess")]
        assert dl.value.suggested_filename.endswith(".json")
        content = dl.value.path().read_text(encoding="utf-8")
        assert "QA_PRIVATE" not in content and "http://" not in content and "https://" not in content
        data = json.loads(content)
        assert set(data) == {"meta","definitions","summary","trend","rows","labels","quality"}
        assert data["meta"]["rowCounts"] == {k:len(v) for k,v in data["rows"].items()}
        assert len(data["trend"]["months"]) == 6
        expect(dialog).to_have_count(0)
        return data

    with p.expect_response(lambda r:r.url == api and r.request.post_data_json.get("action") == "reports") as response:
        p.goto(url+"?tab=finance", timeout=60000)
    original = response.value.json()
    expect(main.get_by_role("button", name="Xuất Excel")).to_have_count(0)
    expect(trigger).to_be_enabled(timeout=35000)
    show()
    scope.select_option("all")
    expect(dialog).to_contain_text("lương gia sư")
    snapshot("all")
    p.keyboard.press("Escape")
    expect(dialog).to_have_count(0)
    expect(trigger).to_be_focused()
    show()
    button("Excel").click()
    snapshot("excel")
    with p.expect_download() as dl:
        button("Tải Excel").click()
    book = load_workbook(BytesIO(dl.value.path().read_bytes()))
    assert len(book.sheetnames) == 6 and book.active["B2"].value == original["metrics"]["tuition"]
    show()
    scope.select_option("all")
    first = read()
    rows, summary = first["rows"], first["summary"]
    assert len(rows["teachers"]) == len(original["teachers"])
    assert len(rows["rooms"]) == len(original["rooms"])
    assert len(rows["pupils"]) == len(original["pupils"])
    for key in ("attendance", "homework"):
        x = summary["samples"][key]
        a, n = (x["attended"], x["marks"]) if key == "attendance" else (x["ac"], x["required"])
        if n:
            assert abs(a*100/n - summary["current"][key]) <= 0.051
    assert abs(sum(e["flow"] for e in rows["cash"])-summary["current"]["flow"]) < 0.001
    assert abs(sum(e["balance"] for e in rows["receivables"])-summary["current"]["debt"]) < 0.001
    room_ids = {r["id"] for r in rows["rooms"]}
    assert all(set(r["rooms"]) <= room_ids for r in rows["pupils"])
    if rows["cash"]:
        assert rows["cash"][0]["owner"] in {r["id"] for r in rows["pupils"]+rows["teachers"]}
    for group in ("teachers","rooms","pupils","cash"):
        for r in original[group]:
            assert r["id"] not in json.dumps(first)
    (out / "sample.json").write_text(json.dumps(first, ensure_ascii=False, indent=2), encoding="utf-8")
    print("PASS preview, keyboard, 3 widths, Excel, 5 pages, aliases, ratios, cash, debt")
    for name, keys in [("Tổng quan",["open"]), ("Học viên",["pupils"]), ("Gia sư",["teachers"]),
                       ("Lớp học",["rooms"]), ("Tài chính",["cash","teachers","rooms","open","receivables"])]:
        tab(name)
        show()
        data = read()
        assert set(data["rows"]) == set(keys)
        if name == "Học viên":
            assert data["rows"]["pupils"][0]["id"] != rows["pupils"][0]["id"]
    print("PASS five individual scopes and fresh aliases")

    data = deepcopy(original)
    dirty = "QA_PRIVATE"
    month = data["cut"][:7]
    data.update(pupils=[], cash=[], teachers=[], rooms=[])
    for i in range(23):
        pupil = deepcopy(original["pupils"][0])
        pupil.update(name=dirty+f" {i:02}", id=dirty+str(i), classes=dirty, roomIds=[dirty+"-class"],
                     alerts=[], tasks="", verified=i!=22, month=False if i<2 else None if i==22 else True,
                     last=dirty, state="Đang học", attendance=50, attended=3, marks=6, note=dirty, email=dirty)
        if i<7:
            pupil["tasks"] = dirty
            for c in range(2 if i==0 else 1):
                pupil["alerts"].append(dict(type="low", title=dirty, detail=dirty, name=dirty,
                    room=dirty+("-class" if not c else "-other"), overdue=False,
                    threshold=dict(attendance=70,minimum=4), sessions=[
                        dict(id=dirty+f"session{c}-{j}",day=month+"-01",attended=j<3) for j in range(6)]))
        data["pupils"].append(pupil)
    data["metrics"].update(students=23, attention=7, coverage=22, inactive=2, behind=0, busy=1)
    t = deepcopy(original["teachers"][0])
    t.update(id=dirty+"-teacher", name=dirty, alerts=[dict(type="review", title=dirty, studentId=dirty+"0",
        room=dirty, roomId=dirty+"-class", session=dirty+"session0-0", student=dirty, detail=dirty)])
    data["teachers"].append(t)
    room = deepcopy(original["rooms"][0])
    room.update(id=dirty+"-class", name=dirty, sync=dirty, alerts=[dirty])
    data["rooms"].append(room)
    for i in range(12):
        data["cash"].append(dict(id=dirty+f"event{i}",account=dirty+"-account",period=dirty,
            name=dirty,ref=dirty,code=dirty,reason=dirty,note=dirty,admin=dirty,room=dirty,
            day=None,date=month+"-01",delta=25.75 if i==11 else -10.25,salary=i==11,
            ownerId=dirty+("-teacher" if i==11 else "0")))
    data["receivables"]=[dict(period=dirty,balance=10.25)]
    data["open"]=[dict(id=dirty+"session0-0",room=dirty+"-class",day=month+"-01",name=dirty)]
    status = 200
    pending = []
    def replace(route):
        x = route.request.post_data_json
        if x["action"] == "reportAccess":
            if status == 0:
                pending.append(route)
            elif status == 200:
                route.continue_()
            else:
                route.fulfill(status=status,json={})
        elif x["action"] == "reports":
            if status == 503:
                route.fulfill(status=503,json={"error":"Lỗi thử"})
            elif status == -1:
                pending.append(route)
            else:
                route.fulfill(json=data)
        else:
            raise AssertionError(x["action"])
    p.route("**/api/local/operations",replace)
    p.set_viewport_size(dict(width=1366,height=768))
    p.goto(url+"?tab=students&month="+month+"&compare="+month)
    expect(search).to_be_visible()
    search.fill(dirty)
    label.select_option("low")
    show("filtered")
    expect(dialog).not_to_contain_text(dirty)
    snapshot("filtered")
    f=read()
    assert f["meta"]["label"]=="low" and f["meta"]["searchApplied"]
    assert f["meta"]["month"]==f["meta"]["compare"]==month
    pupils=f["rows"]["pupils"]
    assert len(pupils)==7 and sum("inactive" in r["labels"] for r in pupils)==2
    assert len(pupils[0]["alerts"])==2
    assert len(set(r["id"] for r in pupils))==7
    assert pupils[0]["rooms"][0]==pupils[0]["alerts"][0]["room"]
    assert pupils[0]["alerts"][0]["thresholdPercent"]==70
    assert f["summary"]["current"]["students"]==23
    expect(search).to_have_value(dirty)
    show("filtered")
    scope.select_option("all")
    f=read()
    rows=f["rows"]
    assert not f["meta"]["searchApplied"] and f["meta"]["label"] is None
    assert len(rows["pupils"])==23 and len(rows["teachers"])==1
    task=rows["teachers"][0]["tasks"][0]
    assert task["room"]==rows["rooms"][0]["id"]==rows["pupils"][0]["rooms"][0]
    assert task["student"]==rows["pupils"][0]["id"]==rows["cash"][0]["owner"]
    assert task["session"]==rows["pupils"][0]["alerts"][0]["sessions"][0]["id"]
    assert rows["cash"][-1]["owner"]==rows["teachers"][0]["id"]
    assert rows["cash"][0]["period"]==rows["receivables"][0]["period"]
    assert rows["pupils"][-1]["attempts"] is None and f["quality"]["unverified"]==1
    assert "unknown" in rows["pupils"][-1]["labels"]
    print("PASS synthetic identifiers, cross-links, 7 pupils, 2 inactive, duplicate evidence and fresh scopes")

    tab("Tài chính")
    label.select_option("refund")
    main.get_by_role("button",name="Trang sau").click()
    show("filtered")
    f=read()
    assert set(f["rows"])=={"cash"} and len(f["rows"]["cash"])==11
    assert all(e["usedLedgerDay"] and e["flow"]==-10.25 for e in f["rows"]["cash"])
    label.select_option("payout")
    show("filtered")
    assert len(read()["rows"]["cash"])==1
    label.select_option("receipt")
    show("filtered")
    expect(save).to_be_disabled()
    button("Hủy").click()
    tab("Lớp học")
    main.get_by_role("button",name="Đồng bộ lớp hiện tại",exact=True).click()
    label.select_option("sync")
    show("filtered")
    assert set(read()["rows"]["rooms"][0])=={"id","syncRequired","labels"}
    main.get_by_role("button", name="Theo lớp", exact=True).click()
    search.fill(dirty)
    show("filtered")
    assert read()["meta"]["rowCounts"] == {"rooms":1}
    tab("Gia sư")
    main.get_by_role("button",name=dirty+" 1 việc").click()
    show("filtered")
    selected=read()
    assert selected["meta"]["selectedEntity"] and selected["meta"]["rowCounts"]=={"teachers":1}
    tab("Tổng quan")
    search.fill(month[:4])
    show("filtered")
    selected=read()
    assert set(selected["rows"])=={"trend"} and all(t["month"].startswith(month[:4]) for t in selected["rows"]["trend"])
    main.locator("#report-details").get_by_role("button", name="Buổi chưa chốt", exact=True).click()
    search.fill(dirty)
    show("filtered")
    assert read()["meta"]["rowCounts"]=={"open":1}
    tab("Học viên")
    main.get_by_role("button",name="Hoạt động CSATOJ",exact=True).click()
    show("filtered")
    selected=read()
    assert selected["meta"]["table"]=="oj" and "debt" not in selected["rows"]["pupils"][0]
    print("PASS filtered room, selected teacher, trend, pending sessions and OJ-only view")
    label.select_option("")
    search.fill(dirty+" 0")
    show("filtered")
    assert len(read()["rows"]["pupils"])==10
    print("PASS 0, 1, 10, 11 and 23 rows, pagination, refund-only, signed decimals, sync-only")

    n=len(downloads)
    status=403
    show("filtered")
    save.click()
    expect(dialog.get_by_role("alert")).to_contain_text("đăng nhập")
    assert len(downloads)==n
    status=200
    assert len(read()["rows"]["pupils"])==10
    expect(search).to_have_value(dirty+" 0")
    status=0
    show("filtered")
    with p.expect_request(lambda r:r.url==api):
        save.click()
    button("Hủy").click()
    expect(dialog).to_have_count(0)
    pending.pop().fulfill(json={"authorized":True})
    p.wait_for_timeout(350)
    assert len(downloads)==n+1
    status=503
    main.get_by_role("button", name="Tải lại").click()
    expect(main.get_by_role("alert")).to_have_text("Lỗi thử")
    expect(trigger).to_be_disabled()
    expect(main.get_by_role("button",name="Xuất Excel")).to_have_count(0)
    status=-1
    with p.expect_request(lambda r:r.url==api):
        main.get_by_role("button",name="Tải lại").click()
    expect(trigger).to_be_disabled()
    p.set_viewport_size(dict(width=1366,height=768))
    status=200
    data["oj"]=False
    data["metrics"].update(coverage=None, homework=None, inactive=None, unsynced=None)
    for pupil in data["pupils"]:
        pupil.update(verified=False,hw=None,homework=None,month=None)
    data["priorCut"]=data["trend"][-2]["month"]+"-01"
    main.get_by_label("Tháng so sánh").fill(data["priorCut"][:7])
    expect(trigger).to_be_enabled()
    pending.pop().fulfill(json=original)
    expect(search).to_have_value(dirty+" 0")
    show("filtered")
    expect(dialog).to_contain_text("Thiếu dữ liệu CSATOJ")
    f=read()
    assert not f["meta"]["ojAvailable"] and f["meta"]["compareCut"]==data["priorCut"]
    assert f["summary"]["current"]["homework"] is None
    assert all(r["active30"] is None for r in f["rows"]["pupils"])
    p.context.clear_cookies()
    n=len(downloads)
    show("filtered")
    button("Excel").click()
    button("Tải Excel").click()
    expect(dialog.get_by_role("alert")).to_contain_text("đăng nhập")
    assert len(downloads)==n
    assert not errors,errors
    print("PASS expired session, retry, cancel, disabled while loading, stale response and missing OJ")
    b.close()
