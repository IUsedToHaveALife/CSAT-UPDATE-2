import re
from collections import Counter, defaultdict
from datetime import date, datetime, time, timedelta
from zoneinfo import ZoneInfo

from judge.models import Contest, Submission

from .clock import verified_seconds
from .exam_evidence import exam_summary
from judge.models.submission import SubmissionTestCase
from .models import Study

VN = ZoneInfo('Asia/Ho_Chi_Minh')


def day(dt):
    return dt.astimezone(VN).date()


def stamp(dt):
    return dt.isoformat(timespec='milliseconds')


def midnight(d):
    return datetime.combine(d, time.min, VN)


def readable(c, user):
    return (
        c.is_visible
        and c.start_time <= datetime.now(VN)
        and c.is_accessible_by(user)
        and not c.is_frozen
        and c.show_scoreboard
        and c.can_see_full_scoreboard(user)
    )


def readable_problem(p, user):
    return p.is_public and p.is_accessible_by(user, skip_contest_problem_check=True)


def period(data, now):
    start = date.fromisoformat(data['from_date']) if data['from_date'] else None
    end = date.fromisoformat(data['until_date'])
    if end > day(now) or (start and start > end):
        raise ValueError
    return start, end


def submissions(profile, now, start=None, end=None):
    qs = (
        Submission.objects.filter(user=profile, date__lte=now)
        .select_related(
            'problem__calibration', 'contest__problem__contest', 'contest__participation', 'first_verdict'
        )
        .prefetch_related('problem__tags')
    )
    if start:
        qs = qs.filter(date__gte=midnight(start))
    if end:
        qs = qs.filter(date__lt=midnight(end + timedelta(days=1)))
    visible = {}
    for index, s in enumerate(qs.order_by('date', 'pk')[:100001].iterator(chunk_size=500)):
        if index == 100000:
            raise ValueError
        entry = getattr(s, 'contest', None)
        if entry:
            contest = entry.problem.contest
            if contest.pk not in visible:
                visible[contest.pk] = readable(contest, profile.user)
            if (
                not visible[contest.pk]
                or entry.participation.is_disqualified
                or entry.participation.user_id != profile.pk
                or entry.participation.virtual != 0
            ):
                continue
        if (
            s.status in ('IE', 'AB')
            or s.result in ('IE', 'AB')
            or not readable_problem(s.problem, profile.user)
        ):
            continue
        yield s


def final(s):
    return (
        s.status in ('D', 'CE')
        and not s.is_pretested
        and not (getattr(s, 'contest', None) and s.contest.is_pretest)
        and (s.points is not None or s.status == 'CE')
    )


def solved(s):
    return final(s) and s.result == 'AC' and s.points == s.problem.points


def tags(p):
    calibration = getattr(p, 'calibration', None)
    names = [x.name for x in p.tags.all()]
    if calibration:
        names += calibration.topics.split(',')
    return sorted({m.group(1) for name in names if (m := re.match(r'^([A-D]\d{2})\b', name.strip()))})


def calibrated_b(p):
    cal = getattr(p, 'calibration', None)
    return cal.difficulty if cal and cal.source else None


def level(p):
    # Collapse only the OJ display scale into the Portal's six curriculum levels.
    return max([800] + [v for v in (1000, 1200, 1500, 1800, 2000) if v <= p.points])


def mastery(profile, now, data):
    start, end = period(data, now)
    if not start or (end - start).days != 55:
        raise ValueError
    rows = list(submissions(profile, now, start, end))
    if len(rows) > 100000:
        raise ValueError
    windows, tasks, studies = defaultdict(list), defaultdict(list), defaultdict(list)
    rows_by_problem = defaultdict(list)
    for s in rows:
        rows_by_problem[s.problem_id].append(s)
        if final(s) and s.problem.points > 0:
            tasks[s.problem_id].append(s)
            windows[s.problem_id, (end - day(s.date)).days // 28].append(s)
    openings = []
    logs = (
        Study.objects.filter(
            profile=profile,
            opened__gte=midnight(start),
            opened__lte=now,
            opened__lt=midnight(end + timedelta(days=1)),
        )
        .select_related('problem__calibration', 'destination__calibration', 'participation__contest')
        .prefetch_related('problem__tags', 'spans')
        .order_by('opened')
    )
    for index, log in enumerate(logs[:10001]):
        if index == 10000:
            raise ValueError
        h = log.participation
        if h and (h.is_disqualified or h.virtual != 0 or not readable(h.contest, profile.user)):
            continue
        p = log.problem
        if not readable_problem(p, profile.user):
            continue
        visits = studies[p.pk]
        opening = dict(
            problem_id=p.pk,
            tags=tags(p),
            difficulty=level(p),
            opened=stamp(log.opened),
            seconds=int(log.seconds),
            returned=bool(visits),
        )
        if calibrated_b(p) is not None:
            opening['b'] = calibrated_b(p)
        if (
            log.destination
            and log.until
            and log.until <= now
            and readable_problem(log.destination, profile.user)
        ):
            if calibrated_b(log.destination) is not None:
                opening['destination_b'] = calibrated_b(log.destination)
            opening.update(switched=stamp(log.until), destination_difficulty=level(log.destination))
        visits.append(log)
        openings.append(opening)
    evidence, model = [], []
    if len(openings) > 10000 or len(tasks) > 5000 or len(windows) > 10000:
        raise ValueError
    cases = defaultdict(list)
    batched = [s.pk for values in tasks.values() for s in values if s.batch and s.problem.partial]
    if batched:
        query = SubmissionTestCase.objects.filter(submission_id__in=batched).only(
            'submission_id', 'batch', 'points', 'total', 'status').order_by('submission_id', 'case')
        for index, case in enumerate(query[:100001].iterator(chunk_size=1000)):
            if index == 100000:
                cases.clear()
                break
            cases[case.submission_id].append(case)
    for (pk, window), attempts in windows.items():
        best = next((s for s in attempts if solved(s)), attempts[-1])
        logs = [
            x for x in studies[pk] if x.opened <= best.date and (end - day(x.opened)).days // 28 == window
        ]
        # Only count distinct failed submissions, never retries of the same event.
        rapid = sum(
            a.result == b.result and a.pk != b.pk and 0 < (b.date-a.date).total_seconds() < 60
            for a, b in zip(attempts, attempts[1:])
            if not solved(a) and not solved(b)
        )
        summary = exam_summary(attempts[:attempts.index(best)+1], cases,
                               lambda s: verified_seconds(logs, s, rows_by_problem[pk]))
        contest_visits = [x for x in logs if x.participation_id and x.until and x.until <= best.date]
        summary['switches'] = sum(bool(x.destination_id) for x in contest_visits)
        summary['longest'] = max((int(x.seconds) for x in contest_visits), default=None)
        if solved(best) and best != attempts[0]:
            first_time = verified_seconds(logs, attempts[0], rows_by_problem[pk])
            last_time = verified_seconds(logs, best, rows_by_problem[pk])
            if first_time is not None and last_time is not None and last_time >= first_time:
                summary['debug'] = last_time - first_time
        evidence.append(
            dict(
                problem_id=pk,
                tags=tags(best.problem),
                difficulty=level(best.problem),
                day=day(best.date).isoformat(),
                last_attempt=stamp(best.date),
                exam=summary,
                solved=solved(best),
                wrong=sum(not solved(s) for s in attempts[: attempts.index(best) + 1]),
                help=next((x.help for x in reversed(logs) if x.help), None),
                seconds=verified_seconds(logs, best, rows_by_problem[pk]) if solved(best) else None,
                returned=len(logs) > 1,
                rapid=rapid,
                unfinished_seconds=verified_seconds(logs, best, rows_by_problem[pk]) if not solved(best) else None,
            )
        )
    for pk, attempts in tasks.items():
        p = attempts[0].problem
        task = dict(
            id='p%d' % pk,
            max=p.points,
            tags=tags(p),
            submissions=[
                dict(at=stamp(s.date), score=s.points or 0, verdict=s.result or s.status) for s in attempts
            ],
        )
        if len(attempts) > 5000:
            raise ValueError
        cal = getattr(p, 'calibration', None)
        if cal and cal.source and cal.difficulty is not None:
            task['difficulty'] = cal.difficulty
        if studies[pk] and studies[pk][0].opened <= attempts[0].date:
            task['opened'] = stamp(studies[pk][0].opened)
        model.append(task)
    result = dict(
        profile_id=profile.pk,
        complete=True,
        from_date=start,
        until_date=end,
        problems=evidence,
        openings=openings,
    )
    if model:
        result['model_v2'] = dict(version=2, asOf=stamp(now), tasks=model)
    return result


def stats(rows):
    return dict(
        submission_count=len(rows),
        attempted_count=len({s.problem_id for s in rows}),
        solved_count=len({s.problem_id for s in rows if solved(s)}),
        last_submission_at=stamp(max(s.date for s in rows)) if rows else None,
    )


def summary(profile, now, params):
    today = day(now)
    year = int(params.get('from', str(today))[:4])
    start, end = date(year, 1, 1), min(date(year, 12, 31), today)
    if year < 2000 or start > end:
        raise ValueError
    all_rows = list(submissions(profile, now))
    if len(all_rows) > 100000:
        raise ValueError
    rows = [s for s in all_rows if start <= day(s.date) <= end]
    count = Counter(day(s.date) for s in rows)
    days = [start + timedelta(days=i) for i in range((end - start).days + 1)]
    activity = dict(
        metric='submission_count',
        timezone='Asia/Ho_Chi_Minh',
        start_date=start,
        end_date=end,
        status='available',
        available_years=sorted({day(s.date).year for s in all_rows}),
        days=[dict(date=d, submission_count=count[d]) for d in days],
        total_submissions=len(rows),
        active_days=len(count),
    )
    practice = stats([s for s in all_rows if not getattr(s, 'contest', None)])
    history = [
        h for h in profile.contest_history.select_related('contest') if readable(h.contest, profile.user)
    ]
    return dict(
        activity=activity,
        learning=dict(
            scope='all', public_practice=practice, practice=practice, learning_total=stats(all_rows)
        ),
        site=dict(
            points=profile.points,
            performance_points=profile.performance_points,
            problem_count=profile.problem_count,
            rating=profile.rating,
            performance_rank=None,
            rating_rank=None,
            rank_status='unavailable',
        ),
        counts=dict(
            organizations=profile.organizations.count(),
            live_contests=sum(h.virtual == 0 for h in history),
            virtual_participations=sum(h.virtual > 0 for h in history),
            registered_contests=len({h.contest_id for h in history}),
        ),
    )


def assigned(profile, data, limit):
    ids = data['contest_ids']
    if (
        not isinstance(ids, list)
        or len(ids) > limit
        or any(type(i) != int or i <= 0 for i in ids)
        or len(set(ids)) != len(ids)
    ):
        raise ValueError
    contests = Contest.objects.in_bulk(ids)
    for pk in ids:
        c = contests.get(pk)
        if not c or not readable(c, profile.user):
            continue
        problems = list(c.contest_problems.select_related('problem').order_by('order')[:501])
        if len(problems) > 500 or any(not readable_problem(cp.problem, profile.user) for cp in problems):
            continue
        yield c, problems


def practice(profile, now, data):
    start, end = period(data, now)
    contests = [
        dict(contest_id=c.pk, problem_ids=[x.problem_id for x in problems])
        for c, problems in assigned(profile, data, 1000)
    ]
    rows = []
    for s in submissions(profile, now, start, end):
        entry = getattr(s, 'contest', None)
        maximum = entry.problem.points if entry else s.problem.points
        if maximum <= 0:
            raise ValueError
        rows.append(
            dict(
                submission_id=s.pk,
                submitted_at=stamp(s.date),
                problem_id=s.problem_id,
                contest_id=entry.problem.contest_id if entry else None,
                official=final(s),
                status='available' if final(s) else 'pending',
                score=(entry.points if entry else s.points or 0) if final(s) else None,
                max_score=maximum,
            )
        )
    if len(rows) > 100000:
        raise ValueError
    return dict(
        from_date=start,
        until_date=end,
        contests=contests,
        submissions=rows,
        status='available' if len(contests) == len(data['contest_ids']) else 'limited',
    )
