from judge.models import Contest

from .evidence import assigned, final, readable, stamp, stats, submissions


def describe(c, profile, problems=None, rows=None, roster=None):
    h = c.users.filter(user=profile, virtual=0).first()
    item = dict(
        contest=dict(
            contest_id=c.pk,
            name=c.name,
            key=c.key,
            url=c.get_absolute_url(),
            start_time=stamp(c.start_time),
            end_time=stamp(c.end_time),
        ),
        participation=None,
        metrics=None,
        rating=None,
        status='not_participated',
    )
    if not h:
        return item
    item['participation'] = dict(
        participation_id=h.pk,
        mode='live',
        state='disqualified' if h.is_disqualified else 'finished' if h.ended else 'active',
    )
    if h.is_disqualified:
        item['status'] = 'disqualified'
        return item
    item['status'] = 'available'
    participants = c.users.filter(virtual=0, is_disqualified=False)
    peers = participants.filter(user_id__in=roster) if roster else None
    metrics = dict(
        score=h.score,
        contest_rank=1 + participants.filter(score__gt=h.score).count(),
        contest_participants=participants.count(),
        rank_scope='score',
        class_rank=1 + peers.filter(score__gt=h.score).count() if roster else None,
        class_participants=peers.count() if roster else None,
        assigned_count=None,
        submission_count=None,
        attempted_count=None,
        solved_count=None,
    )
    item['metrics'] = metrics
    if problems is not None:
        metrics.update(stats(rows), assigned_count=len(problems))
        item['problems'] = []
        for cp in problems:
            tries = [s for s in rows if s.problem_id == cp.problem_id]
            pending = any(not final(s) for s in tries)
            points = None if pending or not tries else max(s.contest.points for s in tries)
            updated = max([s.rejudged_date or s.judged_date or s.date for s in tries], default=c.start_time)
            item['problems'].append(
                dict(
                    problem_id=cp.problem_id,
                    name=cp.problem.name,
                    max_score=cp.points,
                    score=points,
                    status='pending' if pending else 'available' if tries else 'not_submitted',
                    submission_count=len(tries),
                    updated_at=stamp(updated),
                )
            )
    return item


def results(profile, now, data):
    contests = list(assigned(profile, data, 20))
    # Scheduled contests have no public results yet. Expose only their already
    # visible title and times, without querying their scores or problems.
    ids = {c.pk for c, _ in contests}
    pending = set(data['contest_ids']) - ids
    withheld = Contest.objects.filter(pk__in=pending).select_related('lessoncreation')
    if len(withheld) != len(pending):
        raise PermissionError
    upcoming = []
    for c in withheld:
        visible = c.is_visible and c.is_accessible_by(profile.user)
        if visible and c.start_time > now:
            upcoming.append(c)
        elif not hasattr(c, 'lessoncreation'):
            raise PermissionError
        elif visible and (not c.show_scoreboard or c.is_frozen or not c.can_see_full_scoreboard(profile.user)):
            upcoming.append(c)
        # Never return metadata for an uninvited pupil, nor discard the other
        # results in the lesson because a new contest has a narrower audience.
    rows = [
        s
        for s in submissions(profile, now)
        if getattr(s, 'contest', None) and s.contest.problem.contest_id in ids
    ]
    items = [dict(contest=dict(contest_id=c.pk, name=c.name, key=c.key, url=c.get_absolute_url(),
                               start_time=stamp(c.start_time), end_time=stamp(c.end_time)),
                  status='not_started' if c.start_time > now else 'withheld', participation=None, metrics=None, rating=None) for c in upcoming]
    for c, problems in contests:
        roster = data['roster_profile_ids'] if data['roster_complete'] else None
        if c.is_private or c.is_organization_private:
            roster = None
        attempts = [s for s in rows if s.contest.problem.contest_id == c.pk]
        item = describe(c, profile, problems, attempts, roster)
        if data.get('history') is True:
            from .history import enrich
            if item['status'] == 'not_participated':
                # Only after assigned() has checked the contest, scoreboard and every problem.
                item['problems'] = [
                    dict(problem_id=cp.problem_id, name=cp.problem.name, max_score=cp.points,
                         score=None, status='not_submitted', submission_count=0, updated_at=stamp(c.start_time))
                    for cp in problems
                ]
            else:
                enrich(item, c, problems, attempts, roster, profile, now)
        items.append(item)
    return dict(
        contests=items,
        roster_complete=data['roster_complete'],
        class_rank_basis='score',
        totals=dict(stats(rows), assigned_count=sum(len(p) for _, p in contests)),
    )


def listing(profile, params, key, orgs):
    limit = min(20, max(1, int(params.get('limit', 20))))
    cursor = int(params.get('cursor', 0))
    last = cursor
    if orgs:
        qs = profile.organizations.all()
    elif key:
        qs = Contest.objects.filter(key=key)
    else:
        qs = Contest.objects.filter(users__user=profile).distinct()
    items = []
    for obj in qs.filter(pk__gt=cursor).order_by('pk'):
        if not orgs and not readable(obj, profile.user):
            continue
        if len(items) == limit:
            return dict(items=items, next_cursor=str(last))
        last = obj.pk
        items.append(
            dict(organization_id=obj.pk, slug=obj.slug, name=obj.name, url=obj.get_absolute_url())
            if orgs
            else describe(obj, profile)
        )
    return dict(items=items, next_cursor=None)
