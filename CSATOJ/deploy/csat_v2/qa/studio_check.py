"""Run in the disposable VM with manage.py shell. Roll back all database writes."""

import base64
import io
import zipfile
from datetime import timedelta
from django.conf import settings
from django.contrib.auth.models import AnonymousUser
from django.db import transaction
from django.utils.timezone import now
from judge.models import Contest, Submission, Profile, Organization
from csat_v2.studio import dispatch, templates


def call(op, **data):
    return dispatch(dict(data, op=op), [])


def invalid(op, **data):
    try:
        call(op, **data)
    except ValueError:
        return
    raise AssertionError("Expected rejection: " + op)


def archive(files):
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w") as z:
        for name, body in files:
            z.writestr(name, body)
    return base64.b64encode(out.getvalue()).decode()


def verify():
    assert settings.DATABASES["default"]["NAME"] == "csatqa"
    invalid("zip", zip=archive([("one.in", "1")]))
    invalid("zip", zip=archive([("one.in", "1"), ("one.out", "")]))
    invalid("zip", zip=archive([("one.in", "1"), ("ONE.in", "2"), ("one.out", "3")]))
    assert call("zip", zip=archive([("x/one.in", "1"), ("x/one.out", "2")]))["pairs"] == ["x/one"]
    with transaction.atomic():
        base = call("index")
        template = next(t for t in base["templates"] if t["code"] == "A1-khoa-2026-02-L01-TL")
        codes = [p["code"] for p in template["problems"]]
        change = dict(codes=codes, changes=dict(level="F", topics="A01"))
        first = call("bulk", **change)
        call("bulk", confirm=first["signature"], **change)
        invalid("bulk", confirm=first["signature"], **change)
        assert call("detail", code=codes[0])["level"] == "F"
        count = Submission.objects.count()
        org = Organization.objects.get(slug="qa-luyen-thi")
        student = Profile.objects.get(user__username="hocvien_v2")
        start = now() + timedelta(days=5)
        draft = dict(
            org=org.pk,
            classId="demo",
            session="demo",
            category="classwork",
            source="t:" + template["code"],
            students=[student.pk],
            start=start.isoformat(),
            end=(start + timedelta(hours=1)).isoformat(),
            offset=0,
            duration=60,
            follow=True,
        )

        def create(data):
            preview = call("plan", **data)
            return call("plan", confirm=preview["signature"], **data)

        from csat_v2.roadmap import catalog_rows
        from csat_v2.studio_web import allowed
        from django.contrib.auth.models import User
        from django.core.exceptions import PermissionDenied
        editor = User.objects.create(username="qa_editor",is_staff=True)
        editor.groups.add(User.objects.get(username="bien_tap_oj").groups.get(name="OJ:editor"))
        assert "template" in allowed(editor) and not allowed(editor).intersection({"lifecycle","grade","contest"})
        assert not allowed(student.user)
        item = dict(template, code="temp_qa_01")
        call("template", **item)
        assert item["code"] not in templates()
        call("template", **dict(item,original=catalog_rows()[item["code"]]))
        call("lifecycle",code=item["code"],version=2,action="delete")
        assert item["code"] not in catalog_rows()
        invalid("template",**item)
        a = create(draft)
        assert call("plan", **draft)["id"] == a["id"]
        c = Contest.objects.get(pk=a["id"])
        assert c.is_accessible_by(student.user) and not c.is_accessible_by(AnonymousUser())
        assert not c.is_accessible_by(Profile.objects.get(user__username="hocvien_c").user)
        second = Organization.objects.get(slug="qa-cpp")
        outsider = Profile.objects.get(user__username="hocvien_c")
        # The second synthetic class starts without a student grant.
        from csat_v2.models import Grant
        Grant.objects.update_or_create(profile=outsider, defaults={"active": True})
        second.members.add(outsider)
        other = dict(draft, org=second.pk, classId="second", session="second-session", students=[outsider.pk])
        invalid("plan", **dict(other, students=[student.pk]))
        b = create(other)
        assert b["id"] != a["id"] and call("plan", **other)["id"] == b["id"]
        copy = Contest.objects.get(pk=b["id"])
        assert copy.organization_id == second.pk and copy.is_organization_private
        assert copy.is_accessible_by(outsider.user) and not copy.is_accessible_by(student.user)
        assert not c.is_accessible_by(outsider.user)
        assert not c.private_contestants.exists() and not c.view_contest_scoreboard.exists()
        assert call("plan", **dict(draft,source="a:"+str(c.pk)))["existing"]
        try:
            with transaction.atomic():
                c.delete()
        except PermissionDenied:
            pass
        else:
            raise AssertionError("Linked contest deleted")
        change_time = dict(start=(start + timedelta(days=1)).isoformat(), cancelled=False)
        call("follow", sessions={"demo": change_time})
        c.refresh_from_db()
        assert c.start_time == start + timedelta(days=1)
        change_time["cancelled"] = True
        call("follow", sessions={"demo": change_time})
        c.refresh_from_db()
        assert not c.is_visible
        copy.refresh_from_db()
        assert copy.is_visible and copy.start_time == start
        call("template", **dict(template, original=template, title="Updated template"))
        assert templates()[template["code"]]["title"] == template["title"]
        call("lifecycle", code=template["code"], version=2, action="publish")
        assert templates()[template["code"]]["title"] == "Updated template" and c.name == template["title"]
        invalid("template", **dict(template, original=template, title="Stale version"))
        invalid("lifecycle",code=template["code"],version=2,action="archive")
        invalid("plan",**dict(draft,session="new-session",version=1))
        call("lifecycle",code=template["code"],version=3,action="archive")
        assert template["code"] not in templates()
        invalid("plan",**dict(draft,session="new-session",version=4))
        call("lifecycle",code=template["code"],version=4,action="publish")
        assert templates()[template["code"]]["version"] == 5
        assert Contest.objects.get(pk=a["id"]).name == template["title"]
        original = next(x for x in base["contests"] if x["key"] == "v2sync")
        another = create(dict(draft, source="c:" + str(original["id"]), session="demo2"))
        assert another["id"] != original["id"]
        assert next(x for x in call("index")["contests"] if x["key"] == "v2sync") == original
        contest = dict(
            key="studio_qa_invite",
            scope="invite",
            org=org.pk,
            name="Demo",
            start=draft["start"],
            end=draft["end"],
            invited=[student.pk],
            problems=[dict(code=codes[0], points=75, limit=5)],
        )
        result = call("contest", **contest)
        c = Contest.objects.get(pk=result["id"])
        assert c.is_accessible_by(student.user) and not c.is_accessible_by(AnonymousUser())
        assert c.contest_problems.get().max_submissions == 5
        old = next(x for x in call("index")["contests"] if x["key"] == c.key)
        call("contest", **dict(contest, original=old, name="Updated contest"))
        assert Contest.objects.get(pk=c.pk).name == "Updated contest"
        invalid("contest", **dict(contest, original=old))
        assert count == Submission.objects.count()
        transaction.set_rollback(True)
    print(
        "PASS archives, bulk and stale previews, templates, invitations, class copies, access, schedule, cancellation and rollback"
    )


verify()
