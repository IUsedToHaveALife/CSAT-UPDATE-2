"""Lesson catalog. Scope and roster are supplied only by the authenticated Portal server."""
import hashlib
import json
from datetime import timedelta

from django.conf import settings
from django.db import transaction
from django.db.models import Q
from judge.models import Contest, Organization, Profile

from .access import issue
from .builder import build
from .evidence import readable_problem, stamp
from .models import AccessLedger, ContestCopy, Grant


def fingerprint(data):
    return hashlib.sha256(json.dumps(data, sort_keys=True, default=str).encode()).hexdigest()


def allowed_orgs(ledger, tutor, requested):
    owned = {o for o, pid, kind in ledger.owned if pid == tutor.pk and kind == 'admins'}
    return {org.pk: org for org in Organization.objects.filter(
        pk__in=owned.intersection(ledger.organizations, requested), admins=tutor, member=tutor,
        is_open=False).filter(Q(access_code=None) | Q(access_code=''))}


def preview(c, tutor, orgs, target, students, now):
    if not c.organization_id and now < c.start_time and tutor.pk not in c.editor_ids:
        return None
    managed = c.organization_id == target.pk and hasattr(c, 'lessoncreation')
    if (not managed and not c.is_accessible_by(tutor.user)) or c.banned_users.filter(pk=tutor.pk).exists():
        return None
    source = orgs.get(c.organization_id)
    copying = bool(source and source.pk != target.pk)
    problems = list(c.contest_problems.select_related('problem').order_by('order', 'pk'))
    if any(not readable_problem(cp.problem, tutor.user) for cp in problems):
        return None
    reason = ''
    if not c.is_visible or c.is_private:
        reason = 'Ẩn trên OJ hoặc chỉ dành cho danh sách được chọn.'
    elif not problems:
        reason = 'Cuộc thi chưa có bài.'
    elif c.access_code or c.registration_start or c.registration_end or c.ranking_access_code:
        reason = 'Cần mã riêng hoặc đăng ký trên OJ.'
    elif c.disallow_virtual and c.end_time <= now:
        reason = 'Đã đóng và không cho phép thi lại.'
    elif c.is_rated or c.problem_label_script or c.run_pretests_only or c.banned_judges.exists():
        reason = 'Cấu hình đặc biệt cần quản lý trực tiếp trên OJ.'
    elif copying and (c.banned_users.exists() or any(x.problem.is_organization_private for x in problems)):
        reason = 'Có giới hạn riêng của lớp nguồn.'
    elif not copying and c.banned_users.filter(pk__in=students).exists():
        reason = 'Có học sinh bị hạn chế tham gia trên OJ.'
    elif not copying and any(not c.is_accessible_by(p.user) or any(
            not readable_problem(cp.problem, p.user) for cp in problems) for p in students.values()):
        reason = 'Có học sinh chưa được cấp quyền xem đề.'
    items = [dict(code=x.problem.code, name=x.problem.name, points=x.points, partial=x.partial,
                  order=x.order, limit=x.max_submissions, pretested=x.is_pretested, prefix=x.output_prefix_override)
             for x in problems]
    state = 'upcoming' if now < c.start_time else 'ended' if now >= c.end_time else 'live'
    info = dict(id=c.pk, key=c.key, name=c.name, start=stamp(c.start_time), end=stamp(c.end_time),
                state=state, mine=c.authors.filter(pk=tutor.pk).exists() or (managed and c.lessoncreation.creator_id==tutor.pk), problems=items,
                org=source.name if source else None, scope='copy' if copying else 'class' if source else 'public',
                reason=reason, duration=int(c.time_limit.total_seconds()) if c.time_limit else None)
    info['version'] = fingerprint([info, c.organization_id, target.pk, c.format_name, c.format_config,
                                   c.scoreboard_visibility, c.show_submission_list, c.description, c.terms])
    return info


def copy_to(c, target, tutor, info):
    # One private destination per source and organization, including retries after lost replies.
    old = ContestCopy.objects.filter(source=c, destination=target).select_related('contest').first()
    if old:
        clone = old.contest
        if clone.organization_id != target.pk or not clone.is_organization_private:
            raise PermissionError
        return clone
    clone = Contest.objects.create(
        organization=target, is_visible=True, is_organization_private=True, is_private=False,
        key='lop_%s_%s' % (target.pk, c.pk), name=c.name, start_time=c.start_time, end_time=c.end_time,
        time_limit=c.time_limit, format_name=c.format_name, format_config=c.format_config,
        scoreboard_visibility=c.scoreboard_visibility, frozen_last_minutes=c.frozen_last_minutes,
        show_submission_list=c.show_submission_list, description=c.description, terms=c.terms,
        hide_problem_tags=c.hide_problem_tags, hide_problem_authors=c.hide_problem_authors,
        points_precision=c.points_precision, disallow_virtual=c.disallow_virtual)
    for cp in c.contest_problems.all():
        cp.pk = None
        cp.contest = clone
        cp.save(force_insert=True)
    ContestCopy.objects.create(source=c, destination=target, contest=clone, creator=tutor,
                               source_version=info['version'])
    return clone


@transaction.atomic
def catalog(data, now):
    ledger = AccessLedger.objects.select_for_update().get(pk=1)
    if not ledger.heartbeat or now-ledger.heartbeat > timedelta(seconds=90):
        raise PermissionError
    if data.get('portal_admin') is True:
        username = getattr(settings, 'CSAT_CONTEST_ADMIN', None)
        if not username or 'tutor' in data:
            raise PermissionError
        tutor = Profile.objects.select_related('user').filter(
            user__username=username, user__is_active=True, user__is_staff=True).first()
        if not tutor or not tutor.user.has_perm('judge.create_private_contest'):
            raise PermissionError
        orgs = {org.pk: org for org in Organization.objects.filter(
            pk__in=set(ledger.organizations).intersection(data['orgs']), is_open=False
        ).filter(Q(access_code=None) | Q(access_code=''))}
    else:
        tutor = Profile.objects.filter(pk=data['tutor'], pk__in=ledger.profiles).first()
        if not tutor or issue(tutor, 'tutor'):
            raise PermissionError
        orgs = allowed_orgs(ledger, tutor, data['orgs'])
    target = orgs.get(data['target'])
    if not target:
        raise PermissionError
    roster = {p['id']: p['revision'] for p in data['students']}
    students = {p.pk: p for p in target.members.select_related('user').filter(
        pk__in=set(roster).intersection(ledger.profiles)) if not issue(p, 'student')}
    valid = {g.profile_id for g in Grant.objects.filter(profile_id__in=students, active=True)
             if roster[g.profile_id] == g.revision}
    if valid != set(roster) or len(roster) != len(data['students']):
        raise PermissionError
    if data.get('mode') in ('builder', 'create'):
        return build(data, tutor, target, students)
    selected = data.get('selected')
    contests = Contest.objects.filter(Q(is_visible=True, is_private=False) |
        Q(organization=target, lessoncreation__isnull=False)).filter(
        Q(organization=None, is_organization_private=False) |
        Q(organization_id__in=orgs, is_organization_private=True))
    if selected is not None:
        if not isinstance(selected, dict) or not 1 <= len(selected) <= 20 or not students:
            raise ValueError
        contests = contests.select_for_update().filter(pk__in=selected.keys())
    copies = dict(ContestCopy.objects.filter(destination=target).values_list('source_id', 'contest_id'))
    items = []
    for c in contests.order_by('-start_time', 'pk'):
        if c.pk in copies:
            continue
        info = preview(c, tutor, orgs, target, students, now)
        if not info:
            continue
        if selected is not None:
            if info['reason'] or selected.get(str(c.pk)) != info['version']:
                raise PermissionError
            if info['scope'] == 'copy':
                clone = copy_to(c, target, tutor, info)
                info = preview(clone, tutor, orgs, target, students, now)
                if not info or info['reason']:
                    raise PermissionError
            info['source'] = c.pk
        items.append(info)
    if selected is not None and len(items) != len(selected):
        raise PermissionError
    return dict(items=items, organization=target.name, verified=len(students))
