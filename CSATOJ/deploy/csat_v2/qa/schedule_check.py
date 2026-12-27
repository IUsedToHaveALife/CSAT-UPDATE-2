"""Exercise dry-run and follow on disposable QA contests inside a rollback."""

from datetime import timedelta
from django.db import transaction
from django.utils.timezone import now
from csat_v2.studio import Record, Contest, save, forecast, follow, Submission

with transaction.atomic():
    private = next(
        c
        for c in Contest.objects.filter(is_organization_private=True, is_private=False)
        if not c.users.exists() and not Submission.objects.filter(contest_object=c).exists()
    )
    played = next(c for c in Contest.objects.all() if c.users.exists())
    start = (now() + timedelta(days=13)).replace(microsecond=0)
    before = private.start_time
    save(
        "plan:qa-schedule",
        dict(id=private.pk, session="test", org=private.organization_id, follow=True, offset=0, duration=90),
    )
    scenario = dict(
        sessions={"test": dict(ids=[private.pk, played.pk], start=start.isoformat(), cancelled=False)}
    )
    items = forecast(scenario)["items"]
    assert items[0]["start"] == start.isoformat() and "start" not in items[1]
    private.refresh_from_db()
    assert private.start_time == before
    assert follow(scenario)["changes"] == [private.key]
    private.refresh_from_db()
    assert private.start_time == start
    scenario["sessions"]["test"]["cancelled"] = True
    assert forecast(scenario)["items"][0]["action"].startswith("Ẩn")
    transaction.set_rollback(True)
assert Contest.objects.get(pk=private.pk).start_time == before
print("PASS contest forecast, participant protection, follow, rollback")
