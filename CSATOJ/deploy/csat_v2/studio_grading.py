"""Local operator dashboard, immutable previews and grading receipts."""

from collections import Counter
from datetime import timedelta
from uuid import uuid4

from django.core.cache import cache
from django.db import transaction
from django.db.models import Q
from django.utils.timezone import now
from judge.models import Judge, Submission

from .models import StudioRecord as Record
from .studio import digest, parse, read, reference, save
from .studio_tests import ROOT, check

IN_FLIGHT = ("QU", "P", "G")
FAULTS = ("IE", "AB")
LIMIT = 100


def iso(t):
    return t.isoformat() if t else None


def problem_set():
    return Submission.objects.select_related(
        "user__user", "problem", "language", "contest__problem", "contest__participation", "contest_object"
    ).exclude(problem__code__startswith="zzref_")


def fault(sub):
    if sub.status not in FAULTS:
        return ""
    message = (sub.error or "").lower()
    if "checker" in message:
        return "Lỗi checker"
    if any(x in message for x in ("test case", "testcase", "init.yml", "archive", ".zip", ".in'", ".out'")):
        return "Lỗi bộ test"
    return "Đã hủy" if sub.status == "AB" else "Lỗi hệ thống"


def mark(sub):
    pair = getattr(sub, "contest", None)
    return dict(
        status=sub.status,
        result=sub.result,
        points=sub.points,
        contestPoints=pair.points if pair else None,
        rejudged=iso(sub.rejudged_date),
        error=fault(sub),
    )


def info(sub):
    return dict(
        id=sub.pk,
        user=sub.user.user.username,
        profile=sub.user_id,
        code=sub.problem.code,
        language=sub.language.key,
        date=iso(sub.date),
        contest=sub.contest_object_id,
        judge=sub.judged_on_id,
        **mark(sub)
    )


def dashboard():
    machines = []
    for j in Judge.objects.prefetch_related("runtimes").order_by("name"):
        machines.append(
            dict(
                id=j.pk,
                name=j.name,
                online=j.online,
                disabled=j.is_disabled or j.is_blocked,
                start=iso(j.start_time),
                load=j.load,
                ping=j.ping,
                languages=sorted(l.key for l in j.runtimes.all()),
            )
        )
    # Include internal jobs in operational counts, never expose their source.
    qs = Submission.objects.select_related("user__user", "problem", "language", "contest")
    active = list(qs.filter(status__in=IN_FLIGHT).order_by("id"))
    errors = qs.filter(status__in=FAULTS).order_by("-id")
    queue = []
    stamp = now()
    for s in active:
        queue.append(
            dict(**info(s), seconds=max(0, int((stamp - (s.rejudged_date or s.date)).total_seconds())))
        )
    jobs = [summary(r.data) for r in Record.objects.filter(key__startswith="job:").order_by("-updated")[:25]]
    return dict(
        at=iso(stamp),
        machines=machines,
        queue=queue,
        errors=[info(s) for s in errors[:50]],
        totalErrors=errors.count(),
        jobs=jobs,
    )


def select(filters, mode):
    qs = problem_set().order_by("-id")
    if filters.get("id"):
        qs = qs.filter(pk=int(filters["id"]))
    if filters.get("student"):
        qs = qs.filter(user__user__username__iexact=filters["student"])
    if filters.get("code"):
        qs = qs.filter(problem__code=filters["code"])
    if filters.get("contest"):
        qs = qs.filter(contest_object_id=int(filters["contest"]))
    if filters.get("room"):
        selected = Q(pk__in=[])
        for pair in filters["mapped"]:
            selected |= Q(contest_object_id=pair["id"], user_id__in=pair["profiles"])
        qs = qs.filter(selected)
    if filters.get("from"):
        qs = qs.filter(date__gte=parse(filters["from"]))
    if filters.get("until"):
        qs = qs.filter(date__lt=parse(filters["until"]))
    if filters.get("result"):
        qs = qs.filter(result=filters["result"])
    count = qs.count()
    qs = qs.exclude(locked_after__lt=now()).exclude(problem__deleted_at__isnull=False)
    if mode == "rescore":
        qs = qs.filter(status="D", case_total__gt=0, case_points__isnull=False)
    else:
        qs = qs.filter(status__in=("D", "IE", "CE", "AB"), source__isnull=False).exclude(is_pretested=True)
    return count, qs


def scoring(sub):
    p = sub.problem
    cp = sub.contest.problem if hasattr(sub, "contest") else None
    return [
        p.points,
        p.partial,
        p.time_limit,
        p.memory_limit,
        p.short_circuit,
        read("p:" + p.code).get("active"),
        sub.case_points,
        sub.case_total,
        iso(sub.judged_date),
        [cp.points, cp.partial, cp.pk] if cp else None,
    ]


def scaled(sub, maximum, partial):
    value = round(sub.case_points / sub.case_total * maximum, 3)
    return value if partial or value == maximum else 0


def recalculate(sub):
    sub.points = scaled(sub, sub.problem.points, sub.problem.partial)
    sub.save(update_fields=["points"])
    sub.update_contest()


def summary(job):
    totals = Counter(x["state"] for x in job["rows"])
    return dict(
        id=job["id"],
        mode=job["mode"],
        date=job["date"],
        finished=job.get("finished"),
        total=len(job["rows"]),
        counts=dict(totals),
        done=len(job["rows"]) - totals["pending"],
    )


def settle(job):
    if not job.get("finished") and all(x["state"] != "pending" for x in job["rows"]):
        job["finished"] = iso(now())
    save("job:" + job["id"], job)


def compare(row, after):
    before = row["before"]
    row["after"] = after
    if after["error"]:
        row["state"] = "error"
        return
    delta = (after["points"] or 0) - (before["points"] or 0)
    if not delta and before["contestPoints"] is not None:
        delta = (after["contestPoints"] or 0) - before["contestPoints"]
    row["state"] = (
        "up"
        if delta > 0
        else "down" if delta < 0 else "changed" if before["result"] != after["result"] else "same"
    )


def finish():
    active = read("grading:active")
    if not active:
        return dict(active=False)
    job = read("job:" + active["id"])
    pending = {r["target"]: r for r in job["rows"] if r["state"] == "pending"}
    submissions = Submission.objects.select_related("contest").in_bulk(pending)
    changed = False
    for sid, row in pending.items():
        sub = submissions.get(sid)
        if (
            not sub
            or sub.status in IN_FLIGHT
            or (job["mode"] == "rejudge" and iso(sub.rejudged_date) == row["before"]["rejudged"])
        ):
            if (now() - parse(job["date"])) > timedelta(minutes=15):
                row.update(state="error", reason="Chưa có kết quả sau 15 phút. Kiểm tra hàng đợi.")
                changed = True
            continue
        after = mark(sub)
        if job["mode"] == "trial" and row.get("contestMax") is not None and sub.case_total:
            after["contestPoints"] = scaled(sub, row["contestMax"], row["partial"])
        compare(row, after)
        changed = True
    if changed:
        settle(job)
    if job.get("finished"):
        Record.objects.filter(pk="grading:active").delete()
    return dict(active=not job.get("finished"))


def job_info(key):
    job = read("job:" + key)
    check(job, "Không tìm thấy đợt chấm.")
    return {**summary(job), "rows": job["rows"], "filters": job["filters"], "actor": job["actor"]}


def grade(d, undo):
    mode = d["mode"]
    check(mode in ("rejudge", "trial", "rescore"), "Chọn thao tác chấm.")
    filters = d["filters"]
    count, qs = select(filters, mode)
    total = qs.count()
    # Fingerprint all matching rows, including the exact current scoring configuration.
    subs = list(qs[: 3 if mode == "trial" else LIMIT])
    rows = [info(s) for s in subs]
    nonce = d.get("nonce") if d.get("confirm") else uuid4().hex
    signature = digest([mode, filters, count, total, rows, [scoring(s) for s in subs], nonce])
    if not d.get("confirm"):
        return dict(signature=signature, nonce=nonce, matched=count, eligible=total, limit=LIMIT, rows=rows)
    check(subs and (mode == "trial" or total <= LIMIT), "Chọn từ 1 đến 100 lượt hợp lệ.")
    check(d["confirm"] == signature, "Phạm vi hoặc kết quả đã đổi. Vui lòng xem lại.")
    check(not read("grading:active"), "Đang có một đợt chấm. Vui lòng đợi kết quả.")
    check(not read("used:" + signature), "Yêu cầu đã thực hiện. Hãy kiểm tra lịch sử.")
    if mode != "rescore":
        workers = Judge.objects.filter(online=True, is_disabled=False, is_blocked=False)
        for s in subs:
            pool = workers.filter(runtimes=s.language, problems=s.problem)
            if s.contest_object_id:
                pool = pool.exclude(pk__in=s.contest_object.banned_judges.all())
            check(
                pool.exists() and (ROOT / s.problem.code / "init.yml").is_file(),
                "Thiếu máy chấm hoặc bộ test phù hợp cho " + s.problem.code,
            )
    key = uuid4().hex
    job = dict(
        id=key,
        actor=d["actor"],
        mode=mode,
        filters={k: v for k, v in filters.items() if k != "mapped"},
        date=iso(now()),
        rows=[],
    )
    profiles = {}
    for sub, before in zip(subs, rows):
        row = dict(before=before, target=sub.pk, state="pending")
        if mode == "rescore":
            recalculate(sub)
            profiles[sub.user_id] = sub.user
            compare(row, mark(sub))
        elif mode == "trial":
            row["target"] = reference(
                sub.problem, {"source": sub.source.source, "language": sub.language.key}, undo, trial=True
            )["id"]
            if hasattr(sub, "contest"):
                row.update(
                    contestMax=sub.contest.problem.points,
                    partial=sub.contest.problem.partial and sub.problem.partial,
                )
        else:
            transaction.on_commit(lambda s=sub: s.judge(rejudge=True, batch_rejudge=True), robust=True)
        job["rows"].append(row)
    for uid, user in profiles.items():
        user._updating_stats_only = True
        user.calculate_points()
        cache.delete_many(["user_complete:%d" % uid, "user_attempted:%d" % uid])
    if mode != "rescore":
        save("grading:active", dict(id=key))
    save("used:" + signature, dict(id=key))
    settle(job)
    return summary(job)
