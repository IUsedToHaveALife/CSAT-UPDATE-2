"""Published lesson templates, independent drafts and class assignment queries."""
import json
from django.db.models import Q
from judge.models import Contest
from .models import StudioRecord as Record
from .studio_tests import check


def catalog_rows():
    from .studio import BANK
    bank = json.loads((BANK / "curriculum.json").read_text())
    for item in Record.objects.filter(key__startswith="template:"):
        bank[item.data["code"]] = item.data
    for key in Record.objects.filter(key__startswith="retired:").values_list("key", flat=True):
        bank.pop(key.split(":", 1)[1], None)
    for row in bank.values():
        row.setdefault("stage", "published")
        row.setdefault("version", 1)
    return bank


def templates():
    live = {k: t for k, t in catalog_rows().items() if t["stage"] == "published"}
    for item in Record.objects.filter(key__startswith="live:"):
        live[item.data["code"]] = item.data
    return live


def write_revision(data, prev, stage):
    from .studio import save
    code = data["code"]
    data["everPublished"] = bool(stage == "published" or (prev and prev.get("everPublished", prev["stage"] != "draft")))
    if prev:
        save("revision:%s:%s" % (code, prev["version"]), prev)
        if prev["stage"] == "published" and stage == "draft":
            save("live:" + code, prev)
    if stage != "draft":
        Record.objects.filter(pk="live:" + code).delete()
    data.update(stage=stage, version=prev["version"] + 1 if prev else 1)
    save("template:" + code, data)


def transition(d, audit):
    from .studio import rows, save, read
    code, action = d["code"], d["action"]
    old = catalog_rows().get(code)
    check(old and d.get("version") == old["version"], "Mẫu đã thay đổi. Vui lòng tải lại.")
    stage = old["stage"]
    if action == "delete":
        check(stage == "draft" and not read("live:" + code) and not old.get("everPublished", True)
              and not any(r.data.get("source") == "t:" + code for r in Record.objects.filter(pk__startswith="plan:")),
              "Chỉ xóa bản nháp chưa công bố. Với mẫu đã công bố, hãy ngừng sử dụng.")
        save("retired:" + code, {"version": old["version"]})
        Record.objects.filter(pk="template:" + code).delete()
        new = None
    else:
        check(action in ("publish", "archive") and
              (stage != "published" if action == "publish" else stage != "archived"),
              "Trạng thái không hợp lệ.")
        if action == "publish":
            check([x.get("position") for x in old["problems"]] == list(range(1, len(old["problems"])+1)),
                  "Thứ tự bài chưa đúng.")
            rows(old["problems"], None, True)
        new = dict(old)
        write_revision(new, old, "published" if action == "publish" else "archived")
    audit.log(d, object=code, before=old, after=new, reason=action)
    return dict(code=code)


def eligible_contest(org):
    return Contest.objects.filter(organization_id=org, is_visible=True, is_organization_private=True,
                                  is_private=False, registration_start__isnull=True,
                                  registration_end__isnull=True).filter(Q(access_code="") | Q(access_code=None))


def options(d, ledger):
    from .studio import permitted_org
    org = permitted_org(d["org"], ledger)
    bank = templates()
    courses = sorted({t["course"] for t in bank.values()})
    course = d.get("course")
    first, last = d.get("first", 1), d.get("last", 1)
    check(1 <= first <= last <= 999 and last-first < 100, "Chọn từ 1 đến 100 buổi.")
    items = [dict(code=t["code"], name=t["title"], version=t["version"], lesson=t["lesson"],
                  category=t["category"], count=len(t["problems"])) for t in bank.values()
             if t["course"] == course and first <= t["lesson"] <= last]
    choices = list(eligible_contest(org).order_by("-start_time").values("id", "key", "name"))
    names = dict(Contest.objects.filter(pk__in=d.get("ids", []), organization_id=org).values_list("pk", "name"))
    return dict(courses=courses, templates=items, contests=choices, names=names)


def linked(cid):
    from .studio import read
    info = read("portal:links")
    return (any(cid in s["ids"] for s in info.get("sessions", [])) or
            any(cid in r["other"] for r in info.get("classes", [])) or
            any(r.data["id"] == cid for r in Record.objects.filter(pk__startswith="plan:")))


def protect_contest(sender, instance, **kwargs):
    from .studio import local
    from django.core.exceptions import PermissionDenied
    from judge.models import Submission
    if local() and (linked(instance.pk) or instance.users.exists()
                    or Submission.objects.filter(contest_object=instance).exists()):
        raise PermissionDenied("Contest đã giao hoặc đã có người tham gia.")

# The published classwork code identifies a lesson. Homework can reference it
# only when the course and lesson number give an unambiguous match.
def goal_catalog():
    live = templates()
    stored = {row.key[6:]: row.data for row in Record.objects.filter(key__startswith="goals:")}
    goals, aliases, pairs = {}, {}, {}
    for code, t in live.items():
        if t["category"] != "classwork":
            continue
        pairs.setdefault((t["course"], t["lesson"]), []).append(code)
        aliases[code] = code
        last = stored.get(code, {})
        current = last.get("version") == t["version"]
        goals[code] = dict(version=t["version"], revision=last.get("revision", 0),
                           topics=last.get("topics", []) if current else [],
                           review=last.get("review", []) if current else [],
                           stale=bool(last) and not current)
    for code, t in live.items():
        matches = pairs.get((t["course"], t["lesson"]), [])
        if t["category"] == "homework" and len(matches) == 1:
            aliases[code] = matches[0]
    return goals, aliases


def topic_names():
    from pathlib import Path
    return json.loads(Path(__file__).with_name("lesson_topics.json").read_text(encoding="utf8"))


def goal_index():
    goals, aliases = goal_catalog()
    return dict(lessonGoals=goals, goalKeys=aliases, topicNames=topic_names())


def goal_snapshot():
    goals, _ = goal_catalog()
    return dict(complete=True, lessons=[dict(code=k, topics=g["topics"], review=g["review"])
                                      for k, g in goals.items() if g["revision"]])


def approve_goals(data, audit):
    # dispatch holds the same ledger lock as template publication.
    from .studio import save
    code = data["code"]
    old = goal_catalog()[0].get(code)
    check(old and old["version"] == data.get("version") and old["revision"] == data.get("revision"),
          "Mẫu hoặc mục tiêu vừa thay đổi. Hãy tải lại.")
    topics, review = data.get("topics"), data.get("review")
    names = topic_names()
    for group in (topics, review):
        check(isinstance(group, list) and all(isinstance(k, str) and k in names for k in group)
              and len(set(group)) == len(group), "Danh sách kiến thức không hợp lệ.")
    check(not set(topics).intersection(review), "Một kiến thức chỉ thuộc một nhóm trong buổi học.")
    new = dict(version=old["version"], revision=old["revision"] + 1,
               topics=sorted(topics), review=sorted(review), stale=False)
    save("goals:" + code, new)
    audit.log(data, object=code, before=old, after=new)
    return new
