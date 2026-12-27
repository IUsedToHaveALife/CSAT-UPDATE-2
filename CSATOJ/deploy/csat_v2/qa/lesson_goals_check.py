"""Disposable local judge only. Roll back even on success."""
from django.db import transaction
from csat_v2.studio import local, dispatch
from csat_v2.roadmap import goal_catalog, goal_snapshot, templates, write_revision
from csat_v2.studio_web import ROLES


def verify_goals():
    assert local()
    assert "lessonGoals" in ROLES["OJ:publisher"]
    assert not any("lessonGoals" in ROLES[r] for r in ("OJ:editor", "OJ:operator"))
    before = goal_snapshot()
    with transaction.atomic():
        goals, aliases = goal_catalog()
        print("Lessons", len(goals), "aliases", len(aliases), "approved", len(before["lessons"]))
        code = "A1-khoa-2026-02-L01-TL"
        assert aliases[code[:-2]+"VN"] == code
        data = dict(op="lessonGoals", code=code, topics=["A02"], review=["A01"],
                    version=goals[code]["version"], revision=goals[code]["revision"], actor="qa")
        result = dispatch(data, [])
        assert dict(code=code, topics=["A02"], review=["A01"]) in goal_snapshot()["lessons"]
        for changes in ({}, {"topics":["A01"], "revision":result["revision"]},
                        {"topics":["Z99"], "revision":result["revision"]}):
            try:
                dispatch(dict(data, **changes), [])
            except ValueError:
                pass
            else:
                raise AssertionError("Unexpected approval")
        old = templates()[code]
        write_revision(dict(old), old, "draft")
        assert goal_catalog()[0][code]["topics"] == ["A02"]
        from csat_v2.roadmap import catalog_rows
        draft = catalog_rows()[code]
        write_revision(dict(draft), draft, "published")
        assert goal_catalog()[0][code]["stale"] and not goal_catalog()[0][code]["topics"]
        transaction.set_rollback(True)
    assert goal_snapshot() == before
    print("PASS lesson goals and rollback")


verify_goals()
