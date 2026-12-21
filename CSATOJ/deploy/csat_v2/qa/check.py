"""Run using manage.py shell with the disposable data after the AC."""

from datetime import timedelta
from io import StringIO
from unittest.mock import PropertyMock, patch
from uuid import uuid4

from csat_v2.evidence import day
from csat_v2.models import Calibration, Grant, Study
from django.conf import settings
from django.core.management import call_command
from django.db import transaction
from django.test import Client
from django.utils import timezone
from judge.models import (
    Contest,
    ContestParticipation,
    ContestProblem,
    ContestSubmission,
    Problem,
    Submission,
)

assert settings.DATABASES['default']['NAME'] == 'csatqa'
cfg = settings.CSAT_V2
with transaction.atomic():
    grant = Grant.objects.get(profile__user__username='hocvien_v2')
    p = grant.profile
    client = Client(
        HTTP_X_CSAT_OJ_INSTANCE=cfg['instance'],
        HTTP_X_CSAT_PORTAL_KEY=cfg['read'],
        HTTP_X_CSAT_GRANT_REVISION=str(grant.revision),
    )
    root = f'/api/csat/v2/accounts/{p.pk}/'
    now = timezone.now()
    end = day(now)
    params = dict(from_date=str(end - timedelta(days=55)), until_date=str(end))

    def read():
        return client.get(root + 'mastery/', params).json()['data']

    def send(path, data):
        return client.post(root + path + '/', data, content_type='application/json')

    assert Client().get(root).status_code == 403
    assert client.get(root, HTTP_X_CSAT_GRANT_REVISION='0').status_code == 409
    assert client.get(root, HTTP_X_CSAT_PORTAL_KEY=cfg['manage']).status_code == 403
    assert client.get(root + 'mastery/', {'from_date': str(end), 'until_date': str(end)}).status_code == 422
    assert client.get(root + 'organizations/').status_code == 200
    assert 'no-store' in client.get(root)['Cache-Control']
    assert (
        client.get(root, {'from': '2025-01-01T00:00:00+07:00'}).json()['data']['learning']['learning_total'][
            'submission_count'
        ]
        == 25
    )
    print('PASS account scopes, revision, method keys, date range, totals')
    all_rows = read()
    last = Problem.objects.get(code='v2qa24')
    rec = next(x for x in all_rows['problems'] if x['problem_id'] == last.pk)
    assert rec['wrong'] == 1 and rec['solved'] and rec['help'] == 'solo'
    assert len(all_rows['model_v2']['tasks']) == 24
    from csat_v2.models import FirstVerdict

    verdicts = list(
        FirstVerdict.objects.filter(submission__problem=last)
        .select_related('submission')
        .order_by('submission_id')
    )
    assert len(verdicts)==2 and all(v.completed >= v.submission.date for v in verdicts)
    assert all(v.completed >= v.submission.judged_date for v in verdicts if not v.submission.rejudged_date)
    assert rec['seconds'] is not None
    print('PASS bridge verdicts measured after grading began, active seconds', rec['seconds'])
    Calibration.objects.filter(problem=last).update(difficulty=None)
    assert 'difficulty' not in read()['model_v2']['tasks'][-1]
    s = Submission.objects.filter(user=p, problem=last).order_by('-id').first()
    for state in ['QU', 'G', 'IE', 'AB']:
        Submission.objects.filter(pk=s.pk).update(status=state)
        assert len(read()['model_v2']['tasks'][-1]['submissions']) == 1
    Submission.objects.filter(pk=s.pk).update(status='D', is_pretested=True)
    assert len(read()['model_v2']['tasks'][-1]['submissions']) == 1
    Submission.objects.filter(pk=s.pk).update(is_pretested=False)
    print('PASS first AC, help, missing calibration, pending, internal error, abort, pretest')
    c = Contest.objects.create(
        key='qa2026',
        name='Lớp thử',
        is_visible=True,
        start_time=now - timedelta(days=1),
        end_time=now + timedelta(days=1),
        is_private=True,
    )
    cp = ContestProblem.objects.create(contest=c, problem=last, order=0, points=100)
    ContestProblem.objects.create(contest=c, problem=Problem.objects.first(), order=1, points=100)
    h = ContestParticipation.objects.create(user=p, contest=c, real_start=c.start_time, score=100)
    entry = ContestSubmission.objects.create(submission=s, problem=cp, participation=h, points=100)
    body = dict(
        contest_ids=[c.id],
        roster_profile_ids=[p.pk],
        roster_complete=True,
        roster_grants=[dict(profile_id=p.pk, revision=grant.revision)],
    )

    def details():
        return send('class-results', body)

    assert details().status_code == 403
    assert client.get(root + 'contests/qa2026/').json()['data']['items'] == []
    assert not read()['problems'][-1]['solved']
    c.private_contestants.add(p)
    item = details().json()['data']['contests'][0]
    assert item['problems'][0]['score'] == 100 and item['problems'][1]['status'] == 'not_submitted'
    assert item['metrics']['class_rank'] is None
    assert client.get(root + 'contests/qa2026/').json()['data']['items'][0]['contest']['key'] == 'qa2026'
    assert send('practice', dict(params, contest_ids=[c.pk])).json()['data']['status'] == 'available'
    ContestSubmission.objects.filter(pk=entry.pk).update(points=40)
    assert details().json()['data']['contests'][0]['problems'][0]['score'] == 40
    Submission.objects.filter(pk=s.pk).update(status='G')
    assert details().json()['data']['contests'][0]['problems'][0]['status'] == 'pending'
    Submission.objects.filter(pk=s.pk).update(status='D')
    body['roster_grants'][0]['revision'] += 1
    assert details().status_code == 422
    body['roster_grants'][0]['revision'] -= 1
    with patch.object(Contest, 'is_frozen', new_callable=PropertyMock, return_value=True):
        assert details().status_code == 403
        assert send('practice', dict(params, contest_ids=[c.pk])).json()['data']['status'] == 'limited'
    h.is_disqualified = True
    h.save()
    assert 'problems' not in details().json()['data']['contests'][0]
    Contest.objects.filter(pk=c.pk).update(scoreboard_visibility=Contest.SCOREBOARD_HIDDEN)
    assert details().status_code == 403
    assert send('practice', dict(params, contest_ids=[c.pk])).json()['data']['status'] == 'limited'
    print('PASS private contest, access, roster, regrade, pending, disqualification and hidden scoreboard')
    Study.objects.filter(profile=p, problem=last).update(participation=h)
    assert all(x['problem_id'] != last.pk for x in read()['openings'])
    Study.objects.filter(profile=p, problem=last).update(participation=None)
    entry.delete()
    client.force_login(p.user)

    def tick(action, tab='a', problem=last.pk):
        return client.post(f'/api/csat/v2/study/{problem}/', dict(action=action, tab=tab * 16)).json()

    assert tick('start')['state'] == 'solved'
    assert tick('start', 'b')['state'] == 'solved'
    assert tick('beat')['state'] == 'other'
    other = Problem.objects.get(code='v2qa02').pk
    assert tick('start', problem=other)['state'] == 'running'
    assert tick('beat', 'b')['state'] == 'other'
    Study.objects.filter(profile=p, problem_id=other).update(last=now - timedelta(hours=1))
    stale = tick('beat', problem=other)
    assert stale['state'] == 'paused' and 'seconds' not in stale
    assert tick('start', problem=other)['state'] == 'running'
    Study.objects.filter(profile=p, problem_id=other).update(touched=now - timedelta(minutes=16))
    assert tick('beat', problem=other)['state'] == 'paused'
    assert tick('start', problem=other)['state'] == 'running'
    current = Study.objects.get(profile=p, problem_id=other)
    assert tick('pause', problem=other)['state'] == 'paused'
    current.refresh_from_db()
    before = current.seconds
    assert tick('beat', problem=other)['state'] == 'paused'
    current.refresh_from_db()
    assert current.seconds == before
    manage = Client(HTTP_X_CSAT_OJ_INSTANCE=cfg['instance'], HTTP_X_CSAT_PORTAL_KEY=cfg['manage'])
    stream = StringIO()
    call_command('portal_grant', str(p.pk), stdout=stream)
    body = dict(code=stream.getvalue().strip(), request_id=str(uuid4()))

    def exchange(payload):
        return manage.post('/api/csat/v2/connections/exchange/', payload, content_type='application/json')

    receipt = exchange(body).json()['data']
    assert receipt['grant']['revision'] == grant.revision + 1
    assert exchange(body).json()['data'] == receipt
    assert exchange(dict(body, request_id=str(uuid4()))).status_code == 422
    path = '/api/csat/v2/connections/exchanges/' + body['request_id'] + '/'
    assert manage.get(path).json()['data'] == receipt
    assert client.get(root + 'mastery/', params).status_code == 409
    stream = StringIO()
    call_command('portal_grant', str(p.pk), stdout=stream)
    Grant.objects.filter(pk=grant.pk).update(expires=now - timedelta(seconds=1))
    assert exchange(dict(code=stream.getvalue().strip(), request_id=str(uuid4()))).status_code == 422
    call_command('portal_grant', str(p.pk), revoke=True)
    assert manage.get(path).status_code == 403
    print('PASS grant issue, idempotence, receipt, stale revision, expiry, single use')
    assert client.get(root + 'mastery/', params).status_code == 403
    from types import SimpleNamespace

    from csat_v2.clock import active_seconds, verified_seconds

    def at(seconds):
        return now + timedelta(seconds=seconds)

    assert active_seconds(now, at(10), [(at(1), at(3)), (at(2), at(4)), (at(6), at(7))]) == 6
    assert active_seconds(now, at(10), [(at(-2), at(1)), (at(9), None)]) == 8
    span = SimpleNamespace(start=now, end=at(100))
    log = SimpleNamespace(participation_id=None, spans=SimpleNamespace(all=lambda: [span]))
    assert (
        verified_seconds(
            [log],
            SimpleNamespace(date=at(80)),
            [SimpleNamespace(date=at(35), first_verdict=SimpleNamespace(completed=at(39)))],
        )
        == 76
    )
    assert verified_seconds([log], SimpleNamespace(date=at(110)), []) is None
    print('PASS overlapping, pending and fast grading, unverified timing excluded')
    print('PASS clock stop, tabs, switch, idle cap, pause, revocation')
    transaction.set_rollback(True)
