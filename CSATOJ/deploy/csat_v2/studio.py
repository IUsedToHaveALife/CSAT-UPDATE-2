"""Administration tools restricted to the CSAT UPDATE 2 test instance."""

import hashlib
import json
import logging
import re
import secrets
import zipfile
from datetime import datetime, timedelta
from functools import lru_cache
from pathlib import Path
from uuid import uuid4

import bleach
import markdown2
from django.conf import settings
from django.contrib.auth import get_user_model
from django.db import transaction
from django.db.models import Q, Count
from django.http import Http404, HttpResponse, JsonResponse
from django.utils.timezone import now
from django.views.decorators.cache import never_cache
from django.views.decorators.csrf import csrf_exempt
from judge.models import (
    Contest,
    ContestProblem,
    ContestParticipation,
    Language,
    Organization,
    Problem,
    ProblemGroup,
    Profile,
    Submission,
    SubmissionSource,
)

from .models import AccessLedger, Calibration, StudioRecord as Record
from .roadmap import goal_index, goal_snapshot, approve_goals, templates, catalog_rows, transition, write_revision, options, eligible_contest
from .studio_tests import ROOT, check, describe, switch, unpack

BANK = Path("/opt/gdg-oj/course_bank")
LOG = logging.getLogger(__name__)


def digest(obj):
    return hashlib.sha256(json.dumps(obj, default=str, sort_keys=True).encode()).hexdigest()


def read(key):
    return Record.objects.filter(pk=key).values_list("data", flat=True).first() or {}


def save(key, data):
    Record.objects.update_or_create(pk=key, defaults={"data": data})



@lru_cache(maxsize=1)
def metadata():
    return {
        p["code"]: dict(
            source=p.get("source", ""),
            level=p["level"],
            topics=",".join(filter(None, p["tag_codes"])),
            labels=" ".join(t["label"] for t in p["tags"]),
        )
        for p in json.loads((BANK / "bank.json").read_text())
    }


def scope(item):
    if isinstance(item, Contest):
        if not item.is_visible:
            return "hidden"
        if item.is_private:
            return "invite"
    elif not item.is_public:
        return "hidden"
    return "org" if item.is_organization_private else "public"


def problem_info(p, extra, cal):
    base = metadata().get(p.code, {})
    return dict(
        code=p.code,
        name=p.name,
        level=extra.get("level", base.get("level", "")),
        topics=extra.get("topics", base.get("topics", cal)),
        labels=base.get("labels", "") if "topics" not in extra else "",
        scope=scope(p),
        org=p.organization_id,
        source=p.source or base.get("source", ""),
        points=p.points,
        tests=(ROOT / p.code / "init.yml").is_file(),
        author=", ".join(a.user.username for a in p.authors.all()),
    )


def contests(qs):
    for c in qs.prefetch_related("contest_problems__problem", "authors__user", "private_contestants"):
        yield dict(
            id=c.pk,
            key=c.key,
            name=c.name,
            org=c.organization_id,
            scope=scope(c),
            start=c.start_time.isoformat(),
            end=c.end_time.isoformat(),
            description=c.description,
            authors=[a.user.username for a in c.authors.all()],
            invited=[a.pk for a in c.private_contestants.all()],
            problems=[
                dict(code=r.problem.code, points=r.points, limit=r.max_submissions)
                for r in sorted(c.contest_problems.all(), key=lambda x: x.order)
            ],
        )


def index(ledger):
    cal = dict(Calibration.objects.values_list("problem_id", "topics"))
    extra = {r.pk[2:]: r.data for r in Record.objects.filter(pk__startswith="p:")}
    ac = set(Submission.objects.filter(result="AC").values_list("problem_id", flat=True))
    checked = set(
        Submission.objects.filter(
            pk__in=[m["reference"] for m in extra.values() if m.get("reference")], result="AC"
        ).values_list("pk", flat=True)
    )
    problems = [
        dict(
            **problem_info(p, extra.get(p.code, {}), cal.get(p.pk, "")),
            ac=p.pk in ac or extra.get(p.code, {}).get("reference") in checked
        )
        for p in Problem.objects.filter(deleted_at=None)
        .exclude(code__startswith="zzref_")
        .defer("description")
        .prefetch_related("authors__user")
        .order_by("code")
    ]
    return dict(
        problems=problems,
        submissionCounts=dict(
            Submission.objects.exclude(contest_object_id=None)
            .values_list("contest_object_id")
            .annotate(Count("pk"))
        ),
        participantCounts=dict(ContestParticipation.objects.values_list("contest_id").annotate(Count("pk"))),
        contests=list(contests(Contest.objects.all().order_by("-start_time"))),
        templates=list(catalog_rows().values()), **goal_index(),
        orgs=list(Organization.objects.filter(pk__in=ledger.organizations).values("id", "name")),
        users=list(Profile.objects.filter(pk__in=ledger.profiles).values("id", "user__username")),
        plans=list(Record.objects.filter(pk__startswith="plan:").values_list("data", flat=True)),
    )


def permitted_org(oid, ledger):
    check(
        oid in ledger.organizations
        and Organization.objects.filter(pk=oid, is_open=False)
        .filter(Q(access_code=None) | Q(access_code=""))
        .exists(),
        "Tổ chức chưa được quản lý hoặc đang mở.",
    )
    return oid


def visibility(obj, data, ledger):
    mode = data["scope"]
    check(mode in ("hidden", "public", "org", "invite"), "Phạm vi không hợp lệ.")
    obj.organization_id = (
        permitted_org(data["org"], ledger)
        if mode in ("org", "invite")
        else obj.organization_id if mode == "hidden" else None
    )
    obj.is_organization_private = bool(obj.organization_id)
    if isinstance(obj, Contest):
        obj.is_visible = mode != "hidden"
        obj.is_private = mode == "invite"
    else:
        check(mode != "invite", "Bài không hỗ trợ danh sách mời.")
        obj.is_public = mode != "hidden"


def classify(p, m, data, persist=True):
    if "level" in data:
        check(data["level"] in list("ABCDEF") + [""], "Chọn mức A đến F.")
        m["level"] = data["level"]
    if "topics" in data:
        topics = data["topics"].strip()
        check(len(topics) <= 200, "Mã kiến thức quá dài.")
        m["topics"] = topics
        if persist:
            Calibration.objects.update_or_create(problem=p, defaults={"topics": topics})


def affected(items):
    ids = [p.pk for p in items]
    return dict(
        count=len(ids),
        contests=list(
            ContestProblem.objects.filter(problem_id__in=ids)
            .order_by("contest_id")
            .values_list("contest_id", flat=True)
            .distinct()
        ),
        submissions=Submission.objects.filter(problem_id__in=ids).count(),
    )


def bulk(data, ledger):
    items = list(
        Problem.objects.select_for_update()
        .filter(code__in=data["codes"], deleted_at=None)
        .exclude(code__startswith="zzref_")
        .order_by("pk")
    )
    check(items and len(items) == len(data["codes"]), "Danh sách bài đã thay đổi.")
    impact = affected(items)
    changes = data["changes"]
    sig = digest(
        [
            changes,
            impact,
            [(p.code, p.organization_id, p.is_public, p.is_organization_private) for p in items],
            list(
                Record.objects.filter(pk__in=["p:" + p.code for p in items])
                .order_by("pk")
                .values_list("updated", flat=True)
            ),
        ]
    )
    if not data.get("confirm"):
        return dict(**impact, signature=sig)
    check(data["confirm"] == sig, "Cần xem lại thay đổi.")
    for p in items:
        if changes.get("scope"):
            check(
                changes["scope"] == "hidden"
                or (p.description.strip() and (ROOT / p.code / "init.yml").exists()),
                "Có bài thiếu đề hoặc bộ test.",
            )
            visibility(p, changes, ledger)
    if changes.get("scope"):
        Problem.objects.bulk_update(
            items, ["is_public", "is_organization_private", "organization"], batch_size=300
        )
    if "topics" in changes or "level" in changes:
        records = Record.objects.in_bulk(["p:" + p.code for p in items])
        inserts = []
        for p in items:
            key = "p:" + p.code
            if key not in records:
                inserts.append(Record(pk=key))
            row = records.get(key) or inserts[-1]
            classify(p, row.data, changes, False)
            row.updated = now()
        Record.objects.bulk_create(inserts, batch_size=250)
        Record.objects.bulk_update(list(records.values()), ["data", "updated"], batch_size=250)
        if "topics" in changes:
            topics = changes["topics"].strip()
            calibrated = Calibration.objects.filter(problem__in=items)
            known = set(calibrated.values_list("problem_id", flat=True))
            calibrated.update(topics=topics)
            Calibration.objects.bulk_create(
                [Calibration(problem=p, topics=topics, source="CSATOJ") for p in items if p.pk not in known],
                batch_size=250,
            )
    return impact


def detail(p):
    m = read("p:" + p.code)
    cal = Calibration.objects.filter(problem=p).first()
    info = problem_info(p, m, cal.topics if cal else "")
    if info["tests"] and not m.get("versions"):
        m["original"] = describe(ROOT / p.code)
    if m.get("reference"):
        m["verdict"] = (
            Submission.objects.filter(pk=m["reference"]).values("status", "result", "points").first()
        )
    return dict(
        **info,
        description=p.description,
        seconds=p.time_limit,
        memory=p.memory_limit // 1024,
        meta=m,
        impact=affected([p]),
        version=digest([info, p.description, p.time_limit, p.memory_limit, m.get("active")])
    )


def store_problem(d, ledger, undo):
    code = d["code"]
    check(re.fullmatch("[a-z][a-z0-9_]{0,31}", code) and not code.startswith("zzref_"), "Mã bài chưa hợp lệ.")
    p = Problem.objects.select_for_update().filter(code=code).first()
    if p:
        check(d.get("version") == detail(p)["version"], "Mã đã dùng hoặc bài đã thay đổi. Hãy mở lại bài.")
    else:
        check(not d.get("version") and not (ROOT / code).exists(), "Mã đã dùng.")
        p = Problem(
            code=code,
            group=ProblemGroup.objects.get(name="csatlocal"),
            partial=True,
            is_manually_managed=True,
            submission_source_visibility_mode="O",
        )
    m = read("p:" + code)
    p.name, p.description, p.source = d["name"].strip(), d["description"], d["source"]
    check(
        0 < len(p.name) <= 100
        and len(p.source) <= 200
        and 0 < d["seconds"] <= 20
        and 8 <= d["memory"] <= 1024
        and 0 < d["points"] <= 10000,
        "Kiểm tra tên, nguồn, giới hạn và điểm.",
    )
    if (p.time_limit, p.memory_limit) != (d["seconds"], d["memory"] * 1024):
        m.pop("reference", None)
    p.time_limit, p.memory_limit, p.points = d["seconds"], d["memory"] * 1024, d["points"]
    visibility(p, d, ledger)
    if d.get("copyFrom"):
        src = d["copyFrom"]
        check(
            not p.pk
            and re.fullmatch("[a-z0-9_]+", src)
            and not src.startswith("zzref_")
            and Problem.objects.filter(code=src).exists()
            and (ROOT / src / "init.yml").is_file(),
            "Không thể sao chép bộ test.",
        )
    if d.get("zip") or d.get("restore") or d.get("copyFrom"):
        check(
            not Submission.objects.filter(problem_id=p.pk, status__in=["QU", "P", "G"]).exists(),
            "Đang chấm bài.",
        )
        switch(code, m, d, undo)
    check(
        not p.is_public or (p.description.strip() and (ROOT / code / "init.yml").exists()),
        "Cần có đề và bộ test trước khi mở bài.",
    )
    creating = not p.pk
    p.save()
    if creating:
        p.allowed_languages.set(Language.objects.filter(key__in=["CPP17", "PY3"]))
    classify(p, m, d)
    save("p:" + code, m)
    p.refresh_from_db()
    return detail(p)


def reference(p, d, undo, trial=False):
    # Never submit the reference as a learner or expose its source on the target problem.
    check(
        0 < len(d["source"]) <= (1000000 if trial else 64000) and d["language"] in ("CPP17", "PY3"),
        "Cần mã nguồn C++17 hoặc Python 3.",
    )
    check((ROOT / p.code / "init.yml").is_file(), "Lưu bộ test trước.")
    user, created = get_user_model().objects.get_or_create(
        username="csat_studio_checker", defaults={"is_active": False}
    )
    if created:
        user.set_unusable_password()
        user.save()
    check(not user.is_active and not user.has_usable_password(), "Tài khoản kiểm tra chưa sẵn sàng.")
    actor, _ = Profile.objects.get_or_create(user=user, defaults={"is_unlisted": True})
    code = "zzref_" + uuid4().hex[:16]
    shadow = Problem.objects.create(
        code=code,
        name="Kiểm tra " + p.code,
        group=p.group,
        description="",
        time_limit=p.time_limit,
        memory_limit=p.memory_limit,
        points=p.points if trial else 100,
        partial=p.partial if trial else True,
        short_circuit=p.short_circuit,
        is_public=False,
        is_manually_managed=True,
        submission_source_visibility_mode="O",
    )
    link = ROOT / code
    link.symlink_to((ROOT / p.code).resolve())
    undo.append(link.unlink)
    lang = Language.objects.get(key=d["language"])
    shadow.allowed_languages.add(lang)
    for rule in p.language_limits.filter(language=lang):
        rule.pk = None
        rule.problem = shadow
        rule.save(force_insert=True)
    sub = Submission.objects.create(problem=shadow, user=actor, language=lang)
    SubmissionSource.objects.create(submission=sub, source=d["source"])
    if trial:
        transaction.on_commit(lambda: sub.judge(force_judge=True), robust=True)
        return dict(id=sub.pk)
    m = read("p:" + p.code)
    m["reference"] = sub.pk
    save("p:" + p.code, m)
    transaction.on_commit(lambda: sub.judge(force_judge=True), robust=True)
    return dict(id=sub.pk)


def rows(items, org=None, expose=False):
    found = {
        p.code: p
        for p in Problem.objects.filter(code__in=[x["code"] for x in items], deleted_at=None).exclude(
            code__startswith="zzref_"
        )
    }
    check(
        len(found) == len(items) and 0 < len(items) <= 200,
        "Danh sách trống, trùng, thiếu bài hoặc vượt 200 bài.",
    )
    result = []
    for i, x in enumerate(items):
        p = found[x["code"]]
        points = x.get("points", 100)
        limit = x.get("limit")
        check(
            type(points) in (int, float)
            and 0 < points <= 10000
            and (limit is None or type(limit) is int and 0 < limit <= 10000),
            "Kiểm tra điểm và giới hạn lượt nộp.",
        )
        if expose:
            check(
                p.is_public
                and (not p.is_organization_private or p.organization_id == org)
                and (ROOT / p.code / "init.yml").is_file(),
                "Bài bị ẩn, sai tổ chức hoặc thiếu test · " + p.code,
            )
        result.append(
            ContestProblem(problem=p, order=i, points=points, partial=p.partial, max_submissions=limit)
        )
    return result


def template(d):
    t = catalog_rows().get(d["code"])
    check(
        re.fullmatch(r"[\w-]{1,120}", d["code"]) and t == d.get("original") and not read("retired:" + d["code"]),
        "Mã đã dùng hoặc mẫu đã đổi.",
    )
    check(
        d["category"] in ("classwork", "homework")
        and 0 < len(d["course"].strip()) <= 80
        and type(d["lesson"]) is int and 0 < d["lesson"] <= 999
        and 0 < len(d["title"].strip()) <= 100,
        "Kiểm tra khóa, số buổi và tên mẫu.",
    )
    ps = rows(d["problems"])
    data = dict(t or {}, **{k: d[k] for k in ("code", "title", "lesson", "category", "course")})
    data["course"] = data["course"].strip()
    data["kind"] = "Trên lớp" if data["category"] == "classwork" else "Bài tập về nhà"
    data["problems"] = [
        dict(
            dict(required="Bắt buộc", role="Bài tập", minutes=0) | x, position=i + 1, name=ps[i].problem.name
        )
        for i, x in enumerate(d["problems"])
    ]
    data["minutes"] = sum(float(x["minutes"] or 0) for x in data["problems"])
    data["required"] = sum(x["required"] == "Bắt buộc" for x in data["problems"])
    write_revision(data, t, "draft")
    return dict(code=data["code"], version=data["version"])


def parse(s):
    dt = datetime.fromisoformat(s.replace("Z", "+00:00"))
    check(dt.tzinfo, "Thiếu múi giờ.")
    return dt


def contest(d, ledger):
    key = d["key"]
    check(
        re.fullmatch("[a-z0-9_]{1,32}", key) and 0 < len(d["name"].strip()) <= 100,
        "Kiểm tra mã và tên contest.",
    )
    c = Contest.objects.select_for_update().filter(key=key).first()
    existing = None
    if c:
        existing = next(contests(Contest.objects.filter(pk=c.pk)))
        from .roadmap import linked
        if linked(c.pk):
            check(d["scope"] == existing["scope"] and d.get("org") == existing["org"],
                  "Contest đang gắn với lớp. Hãy giữ nguyên quyền.")
        check(d.get("original") == existing, "Mã đã dùng hoặc contest đã thay đổi.")
        check(
            not c.is_rated
            and not c.access_code
            and not c.registration_start
            and not c.registration_end
            and not c.problem_label_script
            and not c.run_pretests_only,
            "Contest có cấu hình đặc biệt.",
        )
    else:
        check(not d.get("original"), "Không được đổi mã contest.")
        c = Contest(key=key)
    visibility(c, d, ledger)
    c.start_time, c.end_time = parse(d["start"]), parse(d["end"])
    check(c.start_time < c.end_time, "Giờ kết thúc phải sau giờ mở.")
    c.name, c.description = d["name"], d.get("description", "")
    if (
        existing
        and existing["org"]
        and c.organization_id
        and existing["org"] != c.organization_id
        and c.is_visible
    ):
        check(False, "Hãy sao chép contest nội bộ để giữ nguyên quyền của lớp cũ.")
    invited = d.get("invited", []) if c.is_private else []
    if c.is_private:
        check(
            invited
            and set(invited) <= set(ledger.profiles)
            and set(invited) <= set(c.organization.members.values_list("pk", flat=True)),
            "Chỉ mời thành viên của tổ chức.",
        )
    changed = not existing or existing["problems"] != d["problems"]
    problems = rows(d["problems"], c.organization_id, c.is_visible)
    if existing and (
        changed
        or any(existing[k] != d.get(k) for k in ("scope", "org"))
        or parse(existing["start"]) != c.start_time
        or set(existing["invited"]) != set(invited)
    ):
        check(
            not Submission.objects.filter(contest_object=c).exists() and not c.users.exists(),
            "Đã có người tham gia. Hãy tạo bản sao để giữ kết quả.",
        )
    c.save()
    c.private_contestants.set(invited)
    if changed:
        c.contest_problems.all().delete()
        for r in problems:
            r.contest = c
            r.save()
    if existing:
        for record in Record.objects.filter(pk__startswith="plan:"):
            if record.data.get("id") == c.pk:
                record.data.update(
                    follow=False, start=c.start_time.isoformat(), end=c.end_time.isoformat(), name=c.name
                )
                save(record.pk, record.data)
    return dict(id=c.pk, key=c.key)


def plan(d, ledger):
    check(
        ledger.heartbeat and now() - ledger.heartbeat < timedelta(seconds=90),
        "Quyền OJ chưa được đồng bộ. Hãy đối soát lại tổ chức.",
    )
    org = permitted_org(d["org"], ledger)
    source = d["source"]
    identity = [org, d["classId"], d["session"], d["category"], source]
    key = "plan:" + digest(identity)
    old = read(key)
    valid = set(
        Organization.objects.get(pk=org)
        .members.filter(user__is_active=True, pk__in=ledger.profiles, grant__active=True)
        .values_list("pk", flat=True)
    )
    check(set(d["students"]) <= valid, "Có học sinh chưa được cấp quyền. Đối soát lại tổ chức.")
    if old:
        c = Contest.objects.filter(
            pk=old["id"], organization_id=org, is_organization_private=True, is_visible=True, is_private=False
        ).first()
        check(c, "Bản đã giao bị ẩn hoặc đổi quyền. Kiểm tra lại contest.")
        return dict(**old, existing=True)
    version = None
    if source.startswith("a:"):
        c = eligible_contest(org).select_for_update().filter(pk=int(source[2:])).first()
        check(c, "Contest không thuộc tổ chức của lớp hoặc bị giới hạn.")
        info = next(contests(Contest.objects.filter(pk=c.pk)))
        rows(info["problems"], org, True)
        return dict(id=c.pk, key=c.key, name=c.name, start=info["start"], end=info["end"],
                    signature=digest(info), existing=True)
    if source.startswith("t:"):
        t = templates().get(source[2:])
        check(t, "Mẫu chưa công bố hoặc đã ngừng sử dụng.")
        version = t["version"]
        check(d.get("version", version) == version, "Mẫu đã đổi. Hãy chọn lại phiên bản.")
        check(d["category"] == t["category"] or d["category"] == "other", "Mẫu không đúng nhóm.")
        title, items = t["title"], t["problems"]
    else:
        qs = Contest.objects.filter(pk=int(source[2:]))
        c = qs.get()
        check(
            not (
                c.is_private
                or c.access_code
                or c.registration_start
                or c.registration_end
                or c.is_rated
                or c.problem_label_script
                or c.run_pretests_only
                or c.banned_users.exists()
                or c.banned_judges.exists()
                or c.format_name != "default"
                or c.time_limit
                or c.ranking_access_code
            ),
            "Contest giới hạn riêng. Hãy tạo bản nháp và kiểm tra cấu hình.",
        )
        title, items = c.name, next(contests(qs))["problems"]
        check(not c.contest_problems.filter(is_pretested=True).exists(), "Contest có bài cấu hình riêng.")
    description = "" if source.startswith("t:") else c.description
    rows(items, org, True)
    check(parse(d["start"]) < parse(d["end"]), "Khoảng giờ không hợp lệ.")
    signature = digest(
        [identity, version, items, title, description, d["start"], d["end"], d["students"], d["follow"]]
    )
    if not d.get("confirm"):
        return dict(signature=signature, name=title, count=len(items), **(dict(course=t["course"], lesson=t["lesson"]) if version else {}))
    check(signature == d["confirm"], "Dữ liệu đã đổi. Xem lại trước khi giao.")
    result = contest(
        dict(
            key="lop_" + key[5:25],
            scope="org",
            org=org,
            name=title,
            start=d["start"],
            end=d["end"],
            description=description,
            problems=items,
            plan=True,
        ),
        ledger,
    )
    created = Contest.objects.get(pk=result["id"])
    if source.startswith("c:"):
        for attr in (
            "scoreboard_visibility",
            "frozen_last_minutes",
            "show_submission_list",
            "terms",
            "hide_problem_tags",
            "hide_problem_authors",
            "points_precision",
            "disallow_virtual",
            "format_config",
        ):
            setattr(created, attr, getattr(c, attr))
        created.save()
        for before, after in zip(
            c.contest_problems.order_by("order", "pk"), created.contest_problems.order_by("order", "pk")
        ):
            after.output_prefix_override = before.output_prefix_override
            after.partial = before.partial
            after.save()
    record = {
        k: d[k]
        for k in ("classId", "session", "category", "source", "follow", "start", "end", "offset", "duration")
    }
    record.update(**result, org=org, name=title, version=version)
    if version:
        record.update(course=t["course"], lesson=t["lesson"])
    save(key, record)
    return record


def forecast(d):
    """Project the existing follow rules without modifying a contest or a plan."""
    plans = {
        (r.data.get("session"), r.data.get("id")): r.data
        for r in Record.objects.filter(pk__startswith="plan:")
    }
    result = []
    for sid, slot in d["sessions"].items():
        for cid in slot["ids"]:
            c = Contest.objects.filter(pk=cid).first()
            m = plans.get((sid, cid))
            row = dict(session=sid, id=cid, name=c.name if c else str(cid), action="Giữ nguyên")
            if not c:
                row.update(action="Không tìm thấy, cần kiểm tra")
            elif Submission.objects.filter(contest_object=c).exists() or c.users.exists():
                row.update(action="Đã tham gia, giữ lịch cũ")
            elif m and m.get("follow"):
                if c.organization_id != m["org"] or not c.is_organization_private or c.is_private:
                    row.update(action="Đã đổi quyền, giữ lịch cũ")
                else:
                    start = parse(slot["start"]) + timedelta(minutes=m["offset"])
                    end = start + timedelta(minutes=m["duration"])
                    if (c.start_time, c.end_time, c.is_visible) != (start, end, not slot["cancelled"]):
                        row.update(
                            action="Ẩn theo buổi hủy" if slot["cancelled"] else "Đổi lịch",
                            start=start.isoformat(),
                            end=end.isoformat(),
                        )
            result.append(row)
    return dict(items=result)


def follow(d):
    changes = []
    for r in Record.objects.filter(pk__startswith="plan:"):
        m = r.data
        if not m["follow"] or m["session"] not in d["sessions"]:
            continue
        s = d["sessions"][m["session"]]
        if "ids" in s and m["id"] not in s["ids"]:
            continue
        c = Contest.objects.select_for_update().get(pk=m["id"])
        start = parse(s["start"]) + timedelta(minutes=m["offset"])
        end = start + timedelta(minutes=m["duration"])
        hide = s["cancelled"]
        if (c.start_time, c.end_time, c.is_visible) == (start, end, not hide):
            continue
        if c.organization_id != m["org"] or not c.is_organization_private or c.is_private:
            m.update(warning="Đã đổi quyền, giữ lịch cũ", follow=False)
        elif Submission.objects.filter(contest_object=c).exists() or c.users.exists():
            m.update(warning="Đã tham gia, giữ lịch cũ", follow=False)
        else:
            c.start_time, c.end_time, c.is_visible = start, end, not hide
            c.save()
            m.update(start=start.isoformat(), end=end.isoformat(), cancelled=hide)
        save(r.pk, m)
        changes.append(c.key)
    return dict(changes=changes)


def student_results(d):
    """The local admin adapter supplies the linked profiles. Never expose source or test data."""
    from .models import Grant

    ledger = AccessLedger.objects.get(pk=1)
    ids = list(
        Grant.objects.filter(
            profile_id__in=set(d["users"]).intersection(ledger.profiles), active=True
        ).values_list("profile_id", flat=True)
    )
    contests = Contest.objects.filter(pk__in=d["contests"], is_visible=True)
    visible = {c.pk: c.name for c in contests if not c.is_frozen}
    problems = {}
    for cid, pid in ContestProblem.objects.filter(contest_id__in=visible).values_list(
        "contest_id", "problem_id"
    ):
        problems.setdefault(cid, []).append(pid)
    attempts = (
        Submission.objects.filter(user_id__in=ids, problem__is_public=True)
        .filter(Q(contest_object_id__in=visible) | Q(contest_object=None, is_pretested=False))
        .exclude(problem__code__startswith="zzref_")
        .select_related("problem", "language", "contest")
        .order_by("-date")
    )
    return dict(
        users=ids,
        names=visible,
        keys={c.pk: c.key for c in contests if c.pk in visible},
        problems=problems,
        attempts=[
            dict(
                id=s.pk,
                user=s.user_id,
                day=(s.date + timedelta(hours=7)).date().isoformat(),
                contest=s.contest_object_id,
                problem=s.problem_id,
                code=s.problem.code,
                name=s.problem.name,
                result=s.result or s.status,
                points=s.contest.points if hasattr(s, "contest") else s.points,
                language=s.language.key,
            )
            for s in attempts
        ],
    )


def dispatch(d, undo):
    op = d["op"]
    if op == "markdown":
        check(len(d["text"]) <= 100000, "Bản xem trước vượt 100.000 ký tự.")
        return dict(
            html=bleach.clean(
                markdown2.markdown(d["text"], extras=["tables", "fenced-code-blocks"], safe_mode="escape"),
                tags=[
                    "p",
                    "h1",
                    "h2",
                    "h3",
                    "h4",
                    "pre",
                    "code",
                    "blockquote",
                    "ul",
                    "ol",
                    "li",
                    "em",
                    "strong",
                    "table",
                    "thead",
                    "tbody",
                    "tr",
                    "td",
                    "th",
                    "hr",
                    "br",
                    "sub",
                    "sup",
                ],
                attributes={},
            )
        )
    if op == "zip":
        return dict(pairs=unpack(d)[1])
    if op == "index":
        return index(AccessLedger.objects.get(pk=1))
    if op == "detail":
        return detail(Problem.objects.exclude(code__startswith="zzref_").get(code=d["code"]))
    from . import studio_audit as audit, studio_grading as grading

    if op == "goalSnapshot":
        return goal_snapshot()
    if op == "options":
        return options(d, AccessLedger.objects.get(pk=1))
    if op == "forecast":
        return forecast(d)
    if op == "studentResults":
        return student_results(d)
    if op == "dashboard":
        return grading.dashboard()
    if op == "history":
        return audit.list_logs(d)
    if op == "entry":
        return audit.entry(d["id"])
    if op == "job":
        return grading.job_info(d["id"])
    if op == "impact":
        c = Contest.objects.get(pk=d["id"])
        return dict(
            key=c.key,
            name=c.name,
            participants=c.users.count(),
            submissions=Submission.objects.filter(contest_object=c).count(),
        )
    if op == "tick" and not read("grading:active"):
        return dict(active=False)
    ledger = AccessLedger.objects.select_for_update().get(pk=1)
    if op == "lessonGoals":
        return approve_goals(d, audit)
    if op == "lifecycle":
        return transition(d, audit)
    if op == "tick":
        return grading.finish()
    if op == "grade":
        result = grading.grade(d, undo)
        if d.get("confirm"):
            audit.log(dict(d, op=d["mode"]), object=str(result["total"]) + " lượt", job=result["id"])
        return result
    if op == "links":
        save("portal:links", dict(d["links"], synced=now().isoformat()))
        return dict(ok=True)
    if op == "portalLog":
        item = d["item"]
        save("log:" + item["id"], item)
        return dict(ok=True)
    if op in ("bulk", "problem", "restore", "contest") and read("grading:active"):
        check(False, "Đợi đợt chấm kết thúc trước khi thay đổi đề.")
    if op == "restore":
        return audit.restore(d, ledger, undo)
    before = None
    if op in ("problem", "contest", "template", "follow") or op == "bulk" and d.get("confirm"):
        before = audit.snapshot(op, d.get("code") or d.get("key") or d.get("codes"))
    if op == "bulk":
        answer = bulk(d, ledger)
    elif op == "problem":
        answer = store_problem(d, ledger, undo)
    elif op == "template":
        answer = template(d)
    elif op == "contest":
        answer = contest(d, ledger)
    elif op == "plan":
        answer = plan(d, ledger)
    elif op == "follow":
        answer = follow(d)
    elif op == "reference":
        p = Problem.objects.select_for_update().exclude(code__startswith="zzref_").get(code=d["code"])
        check(d["version"] == detail(p)["version"], "Mở lại phiên bản đã lưu.")
        answer = reference(p, d, undo)
    else:
        check(False, "Thao tác chưa hỗ trợ.")
    if (op == "follow" and not answer["changes"]) or (op in ("bulk", "plan") and not d.get("confirm")):
        return answer
    audit.receipt(d, answer, before)
    return answer


def local():
    return settings.DATABASES["default"]["NAME"] == "csatqa"


@csrf_exempt
@never_cache
def studio(request, results=False):
    cfg = getattr(settings, "CSAT_V2", {})
    key = cfg.get("manage", "")
    if (
        not local()
        or request.method != "POST"
        or len(key) < 32
        or key == cfg.get("read")
        or not cfg.get("instance")
        or request.headers.get("X-CSAT-OJ-Instance") != cfg["instance"]
        or not secrets.compare_digest(request.headers.get("X-CSAT-Portal-Key", "").encode(), key.encode())
    ):
        raise Http404
    undo = []
    try:
        with transaction.atomic():
            data = json.loads(request.body)
            allowed = {"studentResults"} if results else {"goalSnapshot", "options", "impact", "plan", "forecast", "follow", "links", "portalLog"}
            if data["op"] not in allowed:
                return JsonResponse(dict(instance=cfg["instance"], error="Không có quyền."), status=403)
            if data["op"] == "plan":
                check(data["source"].startswith(("t:", "a:")), "Nguồn giao bài không hợp lệ.")
                if data["source"].startswith("t:"):
                    check(type(data.get("version")) is int, "Cần phiên bản mẫu.")
            answer = dispatch(data, undo)
            response = JsonResponse(dict(instance=cfg["instance"], data=answer))
    except Exception as e:
        for rollback in reversed(undo):
            rollback()
        if type(e) is ValueError and not str(e).isascii():
            message = str(e)
        elif isinstance(e, zipfile.BadZipFile):
            message = "Tệp ZIP không hợp lệ."
        else:
            LOG.exception("Studio operation failed")
            message = "Kiểm tra dữ liệu hoặc tải lại trang."
        return JsonResponse(dict(instance=cfg["instance"], error=message), status=422)
    return response
