"""Django QA for admin phases 2.5 and 2.6. Always roll back, never submit for real."""

from django.conf import settings
from django.db import transaction
from django.utils.timezone import now
from datetime import timedelta
from judge.models import Submission, Contest
from csat_v2.studio import dispatch, templates


def call(op, **kw):
    return dispatch(dict(op=op, actor="QA operator", **kw), [])


def reject(op, **kw):
    try:
        with transaction.atomic():
            call(op, **kw)
    except ValueError:
        return
    raise AssertionError(op)


def recent(op):
    log = call("history", kind=op)["items"][0]
    return log["id"], call("entry", id=log["id"])


def revert(key):
    v = call("restore", id=key)
    reject("restore", id=key, confirm="old")
    call("restore", id=key, confirm=v["signature"])


def test():
    assert settings.DATABASES["default"]["NAME"] == "csatqa"
    with transaction.atomic():
        assert call("dashboard")["machines"]
        sample = Submission.objects.get(pk=1)
        observed = call("index")
        assert observed["submissionCounts"][sample.contest_object_id] >= 1
        assert observed["participantCounts"][sample.contest_object_id] >= 1
        sample.status = "IE"
        sample.error = "checker failed"
        sample.save(update_fields=["status", "error"])
        assert any(x["id"] == sample.pk and x["error"] == "Lỗi checker" for x in call("dashboard")["errors"])
        sample.status = "QU"
        sample.save(update_fields=["status"])
        assert any(x["id"] == sample.pk for x in call("dashboard")["queue"])
        sample.status = "D"
        sample.error = None
        sample.save(update_fields=["status", "error"])
        filters = dict(
            id=1,
            student=sample.user.user.username,
            contest=sample.contest_object_id,
            result=sample.result,
            code=sample.problem.code,
            **{
                "from": (sample.date - timedelta(seconds=1)).isoformat(),
                "until": (sample.date + timedelta(seconds=1)).isoformat(),
            }
        )
        preview = call("grade", mode="rescore", filters=filters)
        assert preview["eligible"] == 1
        args = dict(filters=filters, mode="rescore", nonce=preview["nonce"], confirm=preview["signature"])
        reject("grade", **dict(args, mode="rejudge"))
        sample.locked_after = now() - timedelta(seconds=1)
        sample.save(update_fields=["locked_after"])
        reject("grade", **args)
        sample.locked_after = None
        sample.save(update_fields=["locked_after"])
        result = call("grade", **args)
        assert result["done"] == 1 and result["counts"]["same"] == 1
        reject("grade", **args)
        assert call("job", id=result["id"])["rows"][0]["after"]["contestPoints"] == sample.contest.points
        assert len(call("grade", mode="trial", filters={})["rows"]) == 3
        code = "a_plus_b"
        before = call("detail", code=code)
        changed = dict(before, name="QA draft", scope="hidden", description="QA description")
        call("problem", **changed)
        key, event = recent("problem")
        assert event["before"]["scope"] == "public" and event["after"]["scope"] == "hidden"
        assert event["after"]["description"] == "QA description" and event["actor"] == "QA operator"
        assert "zip" not in event["after"] and "solution" not in event["after"]
        revert(key)
        assert call("detail", code=code)["description"] == before["description"]
        reject("restore", id=key)
        hidden = call("problem", **dict(changed, version=call("detail", code=code)["version"]))
        assert hidden["org"] is None
        call("problem", **dict(changed, version=hidden["version"], scope="org", org=1))
        revert(recent("problem")[0])
        result = call("detail", code=code)
        assert result["scope"] == "hidden" and result["org"] is None
        call("problem", **dict(before, version=result["version"]))
        group = dict(codes=[code, "xin_chao"], changes=dict(level="F", topics="QAtag", scope="hidden"))
        sig = call("bulk", **group)["signature"]
        call("bulk", confirm=sig, **group)
        key, event = recent("bulk")
        assert event["before"][code]["public"] and not event["after"][code]["public"]
        revert(key)
        assert call("detail", code=code)["level"] == before["level"]
        assert call("detail", code=code)["scope"] == "public"
        original = next(iter(templates().values()))
        call("template", **dict(original, original=original, title="QA change"))
        key, event = recent("template")
        revert(key)
        assert templates()[original["code"]] == original
        c = next(c for c in call("index")["contests"] if c["key"] == "qa_cpp")
        call("contest", **dict(c, key="qa_ops26", scope="hidden", copiedFrom=c["key"]))
        assert recent("contest")[1]["source"] == "qa_cpp"
        created = next(c for c in call("index")["contests"] if c["key"] == "qa_ops26")
        call("contest", **dict(created, original=created, name="QA update"))
        key, event = recent("contest")
        revert(key)
        assert Contest.objects.get(key="qa_ops26").name == c["name"]
        transaction.set_rollback(True)
    print(
        "PASS controlled grading, stale/replayed submissions, locked rows, journal, problem, access, bulk, template and contest rollback"
    )


test()
