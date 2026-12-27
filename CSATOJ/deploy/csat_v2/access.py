"""Reconcile only explicit, managed identities and private organizations."""
import re
from datetime import timedelta
from uuid import UUID

from django.db import transaction
from django.db.models import Prefetch, Q
from django.utils import timezone
from judge.models import Contest, Organization, Profile

from .models import AccessLedger, Grant, OrganizationCreation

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
    account = describe(obj, kind) if obj else None
    return account if account and account['label'] == label else None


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
        fields = ('authors', 'curators', 'testers', 'view_contest_scoreboard', 'private_contestants')
        contests = Contest.objects.filter(organization=o).only('key').prefetch_related(
            *(Prefetch(field, queryset=Profile.objects.only('pk')) for field in fields)
        )
        for contest in contests:
            for field in fields:
                for person in getattr(contest, field).all():
                    if (o.pk, person.pk, 'members') not in desired:
                        warnings.append([o.pk, person.pk, field, contest.key])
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


def compare_access(ledger, wanted, result, data, now):
    # The unit of repair is one person in one organization. Never split
    # membership from its administrator permission or touch independent grants.
    owned = set(map(tuple, ledger.owned))
    actual = set()
    for org in Organization.objects.filter(pk__in=ledger.organizations):
        for field in ('members', 'admins'):
            actual.update((org.pk, pk, field) for pk in getattr(org, field).values_list('pk', flat=True))
    changes = sorted([['+', *edge] for edge in wanted - actual] +
                     [['-', *edge] for edge in owned - wanted])
    manual = sorted(actual - owned)
    if data['op'] == 'inspect':
        return dict(changes=changes, manual=manual, actual=sorted(actual),
                    issues={k: v['issue'] for k, v in result.items() if v['issue']})
    chosen = data['selected']
    if not chosen or not isinstance(chosen, list) or data.get('expected') != changes:
        return None
    pairs = {tuple(pair) for pair in chosen}
    if len(pairs) != len(chosen) or not pairs <= {(o, p) for _, o, p, _ in changes}:
        return None
    # Apply only the reviewed pairs. Other memberships retain their previous
    # ownership even if there is drift. The periodic sync remains independent.
    subset = {edge for edge in wanted if edge[:2] in pairs}
    remaining = {edge for edge in owned if edge[:2] not in pairs}
    ledger.owned = [edge for edge in owned if edge[:2] in pairs]
    reconcile_edges(ledger, subset, now, data['actor'])
    ledger.owned = sorted(remaining | set(map(tuple, ledger.owned)))
    ledger.revision += 1
    ledger.save()
    return dict(applied=[c for c in changes if tuple(c[1:3]) in pairs])


def sync(ledger, data, now):
    checking = data['op'] in ('inspect', 'repair')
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
            if checking:
                prior = ledger.grants.get(str(pk))
                grant = prior if (prior and prior['binding'] == row['binding'] and
                    Grant.objects.select_for_update().filter(profile_id=pk, active=True,
                                                           revision=prior['revision']).exists()) else None
            else:
                grant = student_grant(ledger, row)
            if grant:
                keep.add(str(pk))
                info['grant'] = grant
            else:
                info['issue'] = 'revoked'
        if not info['issue']:
            eligible[row['owner']] = (kind, pk)
    for key in (() if checking else set(ledger.grants) - keep):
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
    if checking:
        return compare_access(ledger, wanted, result, data, now)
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
    if data['op'] == 'batch':
        labels = data['labels']
        if data['kind'] not in ('student', 'tutor') or not isinstance(labels, list) or len(labels) > 100:
            raise ValueError
        return dict(accounts=[lookup(ledger, data['kind'], label) for label in labels])
    if data['op'] == 'create_org':
        slug, name = data['label'], data['name'].strip()
        if not re.fullmatch(r'[a-z0-9][a-z0-9_-]{1,63}', slug) or not 2 <= len(name) <= 128:
            raise ValueError
        key = UUID(data['requestId'])
        prior = OrganizationCreation.objects.filter(pk=key).first()
        if prior:
            org = prior.organization
            if org.slug != slug or org.name != name or org.pk not in ledger.organizations:
                return dict(conflict=True)
        else:
            if Organization.objects.filter(slug__iexact=slug).exists():
                return dict(conflict=True)
            org = Organization.objects.create(slug=slug, short_name=slug[:20], name=name,
                                              about='Lớp học CSAT Portal', is_open=False, is_unlisted=True)
            OrganizationCreation.objects.create(pk=key, organization=org)
            ledger.organizations.append(org.pk)
            ledger.save(update_fields=['organizations'])
        return dict(account=describe(org, 'class'))
    if data['op'] == 'preview':
        return dict(account=lookup(ledger, data['kind'], data['label']))
    if data['op'] == 'status':
        return dict(revision=ledger.revision)
    if data['op'] == 'inspect':
        return sync(ledger, data, now)
    if data['op'] not in ('sync', 'repair') or data['revision'] != ledger.revision:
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
        private = set(Organization.objects.filter(pk__in={o for o, _, _ in ledger.owned}, is_open=False)
                      .filter(Q(access_code=None) | Q(access_code='')).values_list('pk', flat=True))
        people = Profile.objects.filter(pk__in={p for _, p, _ in ledger.owned}).select_related('user')
        eligible = {p.pk for p in people if not issue(p, 'tutor' if p.pk in admins else 'student')}
        wanted = {(o, p, field) for o, p, field in ledger.owned if o in private and p in eligible}
    if wanted != set(map(tuple, ledger.owned)):
        reconcile_edges(ledger, wanted, now, 'lease' if expired else 'oj')
        ledger.revision += 1
        ledger.save()
