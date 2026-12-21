import re
from datetime import timedelta

from django.contrib.auth.decorators import login_required
from django.db import transaction
from django.http import Http404, JsonResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.views.decorators.cache import never_cache
from django.views.decorators.http import require_POST
from judge.models import Problem, Profile, Submission

from .models import Study

GAP = timedelta(seconds=45)
IDLE = timedelta(minutes=15)


def active_seconds(start, stop, attempts):
    """Subtract the union of grading intervals, including short and overlapping runs."""
    elapsed = 0
    for sent, judged in sorted(attempts, key=lambda pair: pair[0]):
        if sent >= stop:
            break
        if judged and judged <= start:
            continue
        elapsed += max(0, (sent - start).total_seconds())
        start = max(start, judged or stop)
    return elapsed + max(0, (stop - start).total_seconds())


def verified_seconds(visits, best, attempts):
    """Use only measured time through the first full score in this contest context."""
    entry = getattr(best, 'contest', None)
    context = entry.participation_id if entry else None
    spans = [
        (span.start, span.end)
        for log in visits
        if log.participation_id == context
        for span in log.spans.all()
        if span.start <= best.date
    ]
    if not spans or not any(a <= best.date <= b for a, b in spans):
        return None
    times = []
    first_open = min(a for a, _ in spans)
    for s in attempts:
        link = getattr(s, 'contest', None)
        if (link.participation_id if link else None) != context or s.date >= best.date:
            continue
        if s.date < first_open:
            continue
        verdict = getattr(s, 'first_verdict', None)
        if not verdict or verdict.completed < s.date:
            return None
        times.append((s.date, verdict.completed))
    return int(sum(active_seconds(a, min(b, best.date), times) for a, b in spans))


def settle(row, now):
    attempts = Submission.objects.filter(
        user_id=row.profile_id, problem_id=row.problem_id, contest__participation_id=row.participation_id
    )
    ac = (
        attempts.exclude(contest__is_pretest=True)
        .filter(status='D', result='AC', points__gte=row.problem.points, is_pretested=False)
        .order_by('date')
        .values_list('date', flat=True)
        .first()
    )
    pending = attempts.filter(status__in=('QU', 'P', 'G')).exists()
    stop = min(now, row.touched + IDLE, ac or now)
    if row.state in ('running', 'pending') and row.last < stop and now - row.last <= GAP:
        span = row.spans.order_by('-id').first()
        if span and span.end == row.last:
            span.end = stop
            span.save(update_fields=['end'])
        else:
            row.spans.create(start=row.last, end=stop)
        from django.db.models import Q

        waits = (
            attempts.filter(date__lt=stop)
            .filter(Q(first_verdict__completed__gt=row.last) | Q(status__in=('QU', 'P', 'G')))
            .values_list('date', 'first_verdict__completed')
        )
        row.seconds += active_seconds(row.last, stop, waits)
    inactive = now - row.last > GAP or now - row.touched >= IDLE
    row.last = now
    return ac, pending, inactive


@never_cache
@login_required
@require_POST
@transaction.atomic
def clock(request, pk):
    action, tab = request.POST.get('action'), request.POST.get('tab', '')
    seq = request.POST.get('seq', '0')
    choice = request.POST.get('help')
    if (
        action not in ('start', 'beat', 'pause', 'leave', 'help')
        or not re.fullmatch('[a-zA-Z0-9-]{12,36}', tab)
        or not re.fullmatch('[0-9]{1,9}', seq)
        or (action == 'help' and choice not in ('solo', 'hint', 'tutor', 'solution'))
    ):
        return JsonResponse({}, status=400)
    profile = Profile.objects.select_for_update().get(user=request.user)
    problem = get_object_or_404(Problem, pk=pk)
    if not problem.is_accessible_by(request.user):
        raise Http404
    now = timezone.now()
    participation = profile.current_contest
    context = participation.pk if participation else None
    row = Study.objects.filter(profile=profile).order_by('-id').first()
    same = row and row.problem_id == pk and row.participation_id == context and not row.until
    if action != 'start' and (not same or row.tab != tab):
        return JsonResponse({'state': 'other'})
    if same and row.tab == tab and int(seq) and int(seq) <= row.sequence:
        return JsonResponse({'state': row.state, 'help': row.help})
    if not same:
        if row and not row.until:
            settle(row, now)
            row.until, row.state = now, 'paused'
            if row.participation_id == context:
                row.destination = problem
            row.save()
        row = Study.objects.create(
            profile=profile,
            problem=problem,
            participation=participation,
            tab=tab,
            opened=now,
            last=now,
            touched=now,
        )
    ac, pending, inactive = settle(row, now)
    row.tab, row.sequence = tab, int(seq)
    if action == 'help':
        row.help = choice
    if action == 'start' or request.POST.get('active') == '1':
        row.touched = now
    if ac:
        row.state = 'solved'
    elif action in ('pause', 'leave') or (action != 'start' and (inactive or row.state == 'paused')):
        row.state = 'paused'
    else:
        row.state = 'pending' if pending else 'running'
    row.save()
    return JsonResponse({'state': row.state, 'help': row.help})
