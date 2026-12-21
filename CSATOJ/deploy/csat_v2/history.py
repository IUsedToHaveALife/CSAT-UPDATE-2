"""Contest evidence for a linked family. No peer identifiers leave the judge."""
from collections import defaultdict
from statistics import mean, median

from .clock import verified_seconds
from .evidence import final, tags, calibrated_b, level, stamp
from .models import Study


def enrich(item, contest, problems, rows, roster, profile, now):
    if item['status'] != 'available' or not problems:
        return
    members = list(contest.users.filter(virtual=0, is_disqualified=False, user_id__in=roster or [profile.pk]))
    mine = next((m for m in members if m.user_id == profile.pk), None)
    if not mine:
        return
    compare = bool(roster and len(members) >= 5 and now >= contest.end_time)
    ids = [m.pk for m in members] if compare else [mine.pk]
    logs = defaultdict(list)
    for log in Study.objects.filter(participation_id__in=ids, opened__lte=now).select_related('participation').prefetch_related('spans').order_by('opened'):
        if log.profile_id == log.participation.user_id:
            logs[log.participation_id, log.problem_id].append(log)
    by_task = defaultdict(list)
    for s in rows:
        by_task[mine.pk, s.problem_id].append(s)
    if compare:
        from judge.models import Submission
        others = Submission.objects.filter(contest__participation_id__in=ids, date__lte=now).exclude(user=profile).select_related(
            'contest__participation', 'contest__problem', 'first_verdict').order_by('date', 'pk')
        for s in others:
            if s.contest.participation.user_id != s.user_id or s.status in ('IE','AB') or s.result in ('IE','AB'):
                continue
            if not final(s):
                compare = False
                break
            by_task[s.contest.participation_id, s.problem_id].append(s)
    totals = defaultdict(float)
    done = defaultdict(int)
    for cp, task in zip(problems, item['problems']):
        times = {}
        for mid in ids:
            attempts = by_task[mid, cp.problem_id]
            wins = [s for s in attempts if final(s) and s.contest.points == cp.points]
            totals[mid] += max((s.contest.points for s in attempts if final(s)), default=0)
            done[mid] += int(bool(wins))
            visits = logs[mid, cp.problem_id]
            if wins:
                elapsed = verified_seconds(visits, wins[0], attempts)
                if elapsed and elapsed >= 60:
                    times[mid] = elapsed
        attempts = by_task[mine.pk, cp.problem_id]
        visits = logs[mine.pk, cp.problem_id]
        wins = [s for s in attempts if final(s) and s.contest.points == cp.points]
        cutoff = wins[0].date if wins else now
        elapsed = times.get(mine.pk)
        task['evidence'] = dict(
            topics=tags(cp.problem), level=level(cp.problem), b=calibrated_b(cp.problem),
            first=stamp(attempts[0].date) if attempts else None,
            solved_at=stamp(wins[0].date) if wins else None,
            failures=attempts.index(wins[0]) if wins else len(attempts),
            correct=len(wins), opened=bool(visits),
            returned=len([v for v in visits if v.opened <= cutoff]) > 1,
            help=next((v.help for v in reversed(visits) if v.help and v.opened <= cutoff), None),
            seconds=elapsed or (verified_seconds(visits, attempts[-1], attempts) if attempts and not wins else None),
            median=median(times.values()) if compare and len(times)>=5 else None,
            faster=sum(t>elapsed for t in times.values())/(len(times)-1) if compare and elapsed and len(times)>=5 else None,
            rate=sum(any(final(s) and s.contest.points == cp.points for s in by_task[mid, cp.problem_id]) for mid in ids)/len(ids) if compare else None,
        )
    if compare and not any(t['status']=='pending' for t in item['problems']):
        item['group'] = dict(average=mean(totals.values()), solved=mean(done.values()), size=len(ids))

