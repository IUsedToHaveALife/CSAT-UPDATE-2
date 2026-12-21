"""Reconcile only explicit, managed identities and private organizations."""
from datetime import timedelta

from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from judge.models import Contest, Organization, Profile

from .models import AccessLedger, Grant

TEACHER = 'Giáo viên tổ chức'


def issue(p, kind):
    u = p.user
    if not u.is_active:
        return 'locked'
    if u.is_superuser or u.is_staff or u.get_all_permissions() & {
        'judge.edit_all_organization', 'judge.edit_all_contest', 'judge.see_private_contest',
        'judge.organization_admin', 'judge.edit_all_problem', 'judge.see_private_submission'
    }:
        return 'privileged'
    teacher = u.groups.filter(name=TEACHER).exists()
    if kind == 'student' and (teacher or p.admin_of.exists() or u.groups.exists() or u.get_all_permissions()):
        return 'privileged'
    if kind == 'tutor' and not teacher:
        return 'group'
    return ''


def describe(obj, kind):
    if kind == 'class':
        return dict(id=obj.pk, label=obj.slug, name=obj.name,
                    issue='open' if obj.is_open or obj.access_code else '')
    return dict(id=obj.pk, label=obj.user.username, name=obj.user.get_full_name(), issue=issue(obj, kind))


def lookup(ledger, kind, label):
    if kind == 'class':
        obj = Organization.objects.filter(pk__in=ledger.organizations, slug=label).first()
    elif kind in ('student', 'tutor'):
        obj = Profile.objects.filter(pk__in=ledger.profiles, user__username=label).first()
    else:
        raise ValueError
    if not obj or describe(obj, kind)['label'] != label:
        return None
    return describe(obj, kind)


def reconcile_edges(ledger, desired, now, actor):
    owned = set(map(tuple, ledger.owned))
    changes, warnings, touched = [], [], set()
    # Drop admin before membership, and complete all removals before additions.
    for org, pid, field in sorted(owned - desired):
        o = Organization.objects.filter(pk=org).first()
        if o:
            getattr(o, field).remove(pid)
            touched.add(org)
        changes.append(['-', org, pid, field])
        owned.remove((org, pid, field))
    for org, pid, field in sorted(desired, reverse=True):
        o = Organization.objects.get(pk=org)
        rel = getattr(o, field)
        if not rel.filter(pk=pid).exists():
            if field == 'members':
                Profile.objects.get(pk=pid).organizations.add(o)
            else:
                rel.add(pid)
            touched.add(org)
            owned.add((org, pid, field))
            changes.append(['+', org, pid, field])
    for org in touched:
        Organization.objects.get(pk=org).on_user_changes()
    for o in Organization.objects.filter(pk__in=ledger.organizations):
        for field in ('admins', 'members'):
            for pid in getattr(o, field).values_list('pk', flat=True):
                if (o.pk, pid, field) not in owned:
                    warnings.append([o.pk, pid, field])
        for c in Contest.objects.filter(organization=o):
            for field in ('authors', 'curators', 'testers', 'view_contest_scoreboard', 'private_contestants'):
                for pid in getattr(c, field).values_list('pk', flat=True):
                    if (o.pk, pid, 'members') not in desired:
                        warnings.append([o.pk, pid, field, c.key])
    for org, pid, field in desired:
        if not getattr(Organization.objects.get(pk=org), field).filter(pk=pid).exists():
            raise PermissionError
    ledger.owned = sorted(owned)
    if changes:
        ledger.history = ([dict(at=now.isoformat(), actor=actor, changes=changes)] + ledger.history)[:100]
    return warnings


def student_grant(ledger, row):
    key = str(row['id'])
    prior = ledger.grants.get(key)
    grant, _ = Grant.objects.select_for_update().get_or_create(profile_id=row['id'])
    if prior and prior['binding'] == row['binding']:
        if not grant.active or grant.revision != prior['revision']:
            return None  # Never silently reverse a manual revocation.
    elif row.get('legacy'):
        if not grant.active or grant.revision != row['legacy']:
            return None
    else:
        grant.revision += 1
        grant.active, grant.digest, grant.expires = True, None, None
        grant.save()
    ledger.grants[key] = dict(binding=row['binding'], revision=grant.revision)
    return dict(id=grant.pk, revision=grant.revision)


def sync(ledger, data, now):
    rows = data['rows']
    unique, eligible, wanted, keep = set(), {}, set(), set()
    result = {}
    for row in rows:
        kind, pk = row['kind'], row['id']
        if kind not in ('class', 'student', 'tutor') or type(pk) is not int:
            raise ValueError
        token = (kind == 'class', pk)
        if token in unique or row['owner'] in result:
            raise ValueError
        unique.add(token)
        is_class = kind == 'class'
        model = Organization if is_class else Profile
        scope = ledger.organizations if is_class else ledger.profiles
        obj = model.objects.select_for_update().filter(pk=pk, pk__in=scope).first()
        info = describe(obj, kind) if obj else {'issue': 'missing'}
        result[row['owner']] = info
        if row['active'] is not True:
            info['issue'] = 'inactive'
        if kind == 'student' and obj and not info['issue']:
            grant = student_grant(ledger, row)
            if grant:
                keep.add(str(pk))
                info['grant'] = grant
            else:
                info['issue'] = 'revoked'
        if not info['issue']:
            eligible[row['owner']] = (kind, pk)
    for key in set(ledger.grants) - keep:
        old = ledger.grants[key]
        Grant.objects.filter(profile_id=int(key), revision=old['revision'], active=True).update(
            active=False, revision=old['revision'] + 1, digest=None, expires=None)
        # Retain the revision as a tombstone until explicitly re-linked.
    for org, person in data['edges']:
        if org not in eligible or person not in eligible:
            continue
        a, oid = eligible[org]
        b, pid = eligible[person]
        if a != 'class' or b == 'class':
            raise ValueError
        wanted.add((oid, pid, 'members'))
        if b == 'tutor':
            wanted.add((oid, pid, 'admins'))
    warnings = reconcile_edges(ledger, wanted, now, data['actor'])
    ledger.revision += 1
    ledger.heartbeat = now
    ledger.save()
    return dict(result=result, effective=sorted(wanted), warnings=warnings, history=ledger.history[:20], revision=ledger.revision)


@transaction.atomic
def manage_access(data, now):
    ledger = AccessLedger.objects.select_for_update().filter(pk=1).first()
    if ledger is None:
        raise PermissionError
    if data['op'] == 'preview':
        return dict(account=lookup(ledger, data['kind'], data['label']))
    if data['op'] == 'status':
        return dict(revision=ledger.revision)
    if data['op'] != 'sync' or data['revision'] != ledger.revision:
        return None
    return sync(ledger, data, now)


@transaction.atomic
def sweep():
    ledger = AccessLedger.objects.select_for_update().filter(pk=1).first()
    if not ledger or not ledger.owned:
        return
    now = timezone.now()
    expired = not ledger.heartbeat or now - ledger.heartbeat > timedelta(seconds=90)
    wanted = set()
    if not expired:
        admins = {p for _, p, field in ledger.owned if field == 'admins'}
        for org, pid, field in ledger.owned:
            p = Profile.objects.filter(pk=pid).first()
            if (p and not issue(p, 'tutor' if pid in admins else 'student')
                    and Organization.objects.filter(pk=org, is_open=False).filter(
                        Q(access_code=None) | Q(access_code='')).exists()):
                wanted.add((org, pid, field))
    if wanted != set(map(tuple, ledger.owned)):
        reconcile_edges(ledger, wanted, now, 'lease' if expired else 'oj')
        ledger.revision += 1
        ledger.save()
