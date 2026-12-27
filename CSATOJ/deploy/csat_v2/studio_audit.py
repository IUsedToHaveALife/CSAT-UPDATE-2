"""Admin change journal. Never store submitted source, credentials or ZIP payloads."""

from uuid import uuid4

from django.utils.timezone import now
from judge.models import Contest, Problem, Submission

from .models import Calibration, StudioRecord as Record
from .studio import (
    metadata,
    affected,
    contest,
    contests,
    detail,
    digest,
    read,
    save,
    store_problem,
    catalog_rows,
)
from .studio_tests import check


def snapshot(op, key):
    if op == "problem":
        p = Problem.objects.filter(code=key).first()
        if not p:
            return None
        x = detail(p)
        m = x.pop("meta")
        x.pop("impact")
        x["storage"] = dict(
            source=p.source,
            memory=p.memory_limit,
            private=p.is_organization_private,
            fields={k: m[k] for k in ("topics", "level") if k in m},
            calibration=Calibration.objects.filter(problem=p)
            .values("topics", "source", "difficulty")
            .first(),
        )
        x["test"] = next((v for v in m.get("versions", []) if v["id"] == m.get("active")), m.get("original"))
        return x
    if op == "template":
        return catalog_rows().get(key)
    if op == "contest":
        return next(contests(Contest.objects.filter(key=key)), None)
    if op == "bulk":
        ps = Problem.objects.filter(code__in=key).order_by("code")
        records = Record.objects.in_bulk(["p:" + code for code in key])
        cal = {r.problem_id: r.topics for r in Calibration.objects.filter(problem__in=ps)}
        data = {}
        for p in ps:
            record = records.get("p:" + p.code)
            extra = record.data if record else {}
            data[p.code] = dict(
                shownLevel=extra.get("level", metadata().get(p.code, {}).get("level")),
                shownTopics=extra.get("topics", metadata().get(p.code, {}).get("topics", cal.get(p.pk))),
                public=p.is_public,
                org=p.organization_id,
                private=p.is_organization_private,
                topics=extra.get("topics"),
                level=extra.get("level"),
                calibration=cal.get(p.pk),
            )
        return data
    if op == "follow":
        return {
            r.data["key"]: r.data for r in Record.objects.filter(key__startswith="plan:") if r.data["follow"]
        }
    return None


def log(d, **fields):
    op = d["op"]
    entry = dict(op=op, actor=d.get("actor", "Admin local"), date=now().isoformat(), **fields)
    save("log:" + uuid4().hex, entry)


def receipt(d, answer, before):
    op = d["op"]
    key = d.get("code") or d.get("key") or answer.get("key") or ""
    extra = {}
    if op == "bulk":
        key = str(answer["count"]) + " bài"
        extra["impact"] = answer
    if op == "plan":
        extra.update(
            source=d["source"],
            room=d["classId"],
            category=d["category"],
            session=d["session"],
            batch=d.get("batch"),
            after=answer,
        )
    if op == "reference":
        extra.update(submission=answer["id"], language=d["language"])
    if op == "follow":
        key = ", ".join(answer["changes"])
        plans = {r.data["key"]: r.data for r in Record.objects.filter(key__startswith="plan:")}
        extra.update(
            before={k: before[k] for k in answer["changes"]}, after={k: plans[k] for k in answer["changes"]}
        )
    if op in ("problem", "template", "contest", "bulk"):
        after = snapshot(op, d["codes"] if op == "bulk" else key)
        if (
            op == "problem"
            and before
            and before.get("test")
            and not before["test"].get("id")
            and after.get("test", {})
        ):
            versions = answer["meta"].get("versions", [])
            if versions:
                before["test"] = versions[0]
        extra.update(before=before, after=after, canRestore=bool(before and after != before))
        if d.get("copiedFrom"):
            extra["source"] = str(d["copiedFrom"])[:160]
    log(d, object=key, **extra)


def list_logs(d):
    offset = max(0, int(d.get("offset", 0)))
    rows = Record.objects.filter(pk__startswith="log:").order_by("-updated", "key")
    # Return summary fields only. The details view requests the full snapshot.
    if d.get("kind"):
        rows = rows.filter(data__op=d["kind"])
    if d.get("batch"):
        rows = rows.filter(data__batch=d["batch"])
    if d.get("query"):
        from django.db.models import Q

        text = str(d["query"])[:128]
        rows = rows.filter(
            Q(data__object__icontains=text)
            | Q(data__actor__icontains=text)
            | Q(data__source__icontains=text)
            | Q(data__roomName__icontains=text)
        )
    keys = (
        "op",
        "object",
        "actor",
        "room",
        "roomName",
        "category",
        "batch",
        "outcome",
        "source",
        "job",
        "canRestore",
    )
    return dict(
        total=rows.count(),
        items=[
            dict(id=r.pk, date=r.data.get("date", r.updated), **{k: r.data[k] for k in keys if k in r.data})
            for r in rows[offset : offset + 30]
        ],
    )


def entry(key):
    check(key.startswith("log:"), "Mã nhật ký không hợp lệ.")
    data = read(key)
    check(data, "Không tìm thấy nhật ký.")
    return data


def restore_bulk(before):
    ps = list(Problem.objects.select_for_update().filter(code__in=before))
    records = Record.objects.in_bulk(["p:" + p.code for p in ps])
    calibrations = {c.problem_id: c for c in Calibration.objects.filter(problem__in=ps)}
    removed = []
    for p in ps:
        row = before[p.code]
        p.is_public, p.organization_id, p.is_organization_private = row["public"], row["org"], row["private"]
        record = records.get("p:" + p.code)
        if record:
            for k in ("level", "topics"):
                if row[k] is None:
                    record.data.pop(k, None)
                else:
                    record.data[k] = row[k]
            record.updated = now()
        cal = calibrations.get(p.pk)
        if cal:
            if row["calibration"] is None:
                check(cal.source == "CSATOJ" and cal.difficulty is None, "Hiệu chuẩn đã thay đổi.")
                removed.append(cal.pk)
            else:
                cal.topics = row["calibration"]
    Problem.objects.bulk_update(ps, ["is_public", "organization", "is_organization_private"], batch_size=200)
    Record.objects.bulk_update(list(records.values()), ["data", "updated"], batch_size=200)
    Calibration.objects.bulk_update(list(calibrations.values()), ["topics"], batch_size=200)
    Calibration.objects.filter(pk__in=removed).delete()


def restore(d, ledger, undo):
    event = entry(d["id"])
    check(event.get("canRestore"), "Thao tác này không hỗ trợ hoàn tác tự động.")
    op = event["op"]
    old = event["before"]
    key = list(old) if op == "bulk" else event["object"]
    current = snapshot(op, key)
    check(current == event["after"], "Dữ liệu đã thay đổi sau thao tác này. Không thể ghi đè.")
    impact = {}
    if op in ("problem", "contest") and old["org"]:
        check(old["org"] in ledger.organizations, "Tổ chức cũ không còn được quản lý.")
    if op in ("problem", "bulk"):
        ps = list(Problem.objects.filter(code__in=key if op == "bulk" else [key]))
        impact = affected(ps)
        if op == "bulk":
            check(
                all(not x["private"] or x["org"] in ledger.organizations for x in old.values()),
                "Tổ chức cũ không còn được quản lý.",
            )
        else:
            check(old.get("test") or not current.get("test"), "Không tự động gỡ bộ test đầu tiên.")
    elif op == "contest":
        c = Contest.objects.get(key=key)
        impact = dict(
            contests=[c.pk],
            submissions=Submission.objects.filter(contest_object=c).count(),
            participants=c.users.count(),
            count=len(old["problems"]),
        )
        check(
            not impact["submissions"] and not impact["participants"], "Đã có người thi. Giữ nguyên kết quả."
        )
        check(
            not any(r.data["id"] == c.pk for r in Record.objects.filter(key__startswith="plan:")),
            "Contest theo kế hoạch lớp cần chỉnh sửa trực tiếp.",
        )
    token = digest([d["id"], current, impact])
    if not d.get("confirm"):
        return dict(signature=token, impact=impact)
    check(d["confirm"] == token, "Tác động đã thay đổi. Vui lòng xem lại.")
    if op == "template":
        from .roadmap import write_revision
        write_revision(dict(old), current, "draft")
    elif op == "problem":
        data = {**old, "version": current["version"]}
        if old["test"] != current["test"]:
            data["restore"] = old["test"]["id"]
        store_problem(data, ledger, undo)
        p = Problem.objects.get(code=key)
        raw = old["storage"]
        # The edit form displays inherited metadata and MB. Restore the original stored values.
        p.source = raw["source"]
        p.memory_limit = raw["memory"]
        p.organization_id = old["org"]
        p.is_organization_private = raw["private"]
        p.save(update_fields=["source", "memory_limit", "organization", "is_organization_private"])
        if raw["calibration"] is None:
            Calibration.objects.filter(problem=p, difficulty=None, source="").delete()
        else:
            Calibration.objects.update_or_create(problem=p, defaults=raw["calibration"])
        m = read("p:" + key)
        for k in ("topics", "level"):
            m.pop(k, None)
        m.update(raw["fields"])
        save("p:" + key, m)
    elif op == "contest":
        contest(dict(old, original=current), ledger)
        if old["scope"] == "hidden":
            Contest.objects.filter(key=key).update(
                organization_id=old["org"], is_organization_private=bool(old["org"])
            )
    elif op == "bulk":
        restore_bulk(old)
    else:
        check(False, "Không hỗ trợ.")
    restored = snapshot(op, key)
    if op == "problem":
        check(
            restored["version"] == old["version"]
            or (
                restored["test"] == old["test"]
                and {k: v for k, v in restored.items() if k != "version"}
                == {k: v for k, v in old.items() if k != "version"}
            ),
            "Không phục hồi được đầy đủ dữ liệu cũ.",
        )
    log(d, object=event["object"], source=d["id"], before=current, after=restored)
    return dict(ok=True)
