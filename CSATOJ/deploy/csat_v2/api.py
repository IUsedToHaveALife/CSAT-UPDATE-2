import hashlib
import json
import re
import secrets
from uuid import UUID

from django.conf import settings
from django.db import IntegrityError, transaction
from django.http import JsonResponse
from django.utils import timezone
from django.views.decorators.cache import never_cache
from django.views.decorators.csrf import csrf_exempt

from .catalog import catalog
from .access import issue, manage_access
from .contests import listing, results
from .evidence import mastery, practice, stamp, summary
from .models import Exchange, Grant


def error(code, status=403):
    return JsonResponse({'error': code}, status=status)


def account(p):
    return dict(profile_id=p.pk, username=p.user.username, url=p.get_absolute_url())


def receipt(request_id, body, now):
    digest = None
    if request_id is None:
        request_id = UUID(str(body['request_id']))
        if request_id.version != 4 or not re.fullmatch('[A-Za-z0-9_-]{43}', body['code']):
            raise ValueError
        digest = hashlib.sha256(body['code'].encode()).hexdigest()
    old = Exchange.objects.filter(pk=request_id).first()
    if old:
        if digest and old.digest != digest:
            return error('revision_conflict', 409)
        g = Grant.objects.select_for_update().get(pk=old.grant_id)
        if not g.active or g.revision != old.revision:
            return error('grant_revoked')
    elif digest:
        g = Grant.objects.select_for_update().filter(digest=digest, expires__gt=now).first()
        if not g:
            return error('invalid_code', 422)
        g.revision += 1
        g.active, g.digest, g.expires = True, None, None
        g.save()
        Exchange.objects.create(request_id=request_id, grant=g, revision=g.revision, digest=digest)
    else:
        return error('receipt_unavailable', 404)
    if not g.profile.user.is_active:
        raise PermissionError
    return dict(account=account(g.profile), grant=dict(id=g.pk, revision=g.revision, status='active'))


def authorized(revisions):
    grants = Grant.objects.select_related('profile__user').filter(
        profile_id__in=revisions, active=True, profile__user__is_active=True
    )
    actual = {g.profile_id: g for g in grants}
    if len(actual) != len(revisions) or any(issue(g.profile, 'student') for g in grants):
        raise PermissionError
    if any(actual[k].revision != v for k, v in revisions.items()):
        return None
    return actual


@csrf_exempt
@never_cache
def api(request, profile_id=None, action='summary', key=None, request_id=None):
    cfg = getattr(settings, 'CSAT_V2', {})
    manage = profile_id is None
    secret = cfg.get('manage' if manage else 'read', '')
    if (
        not cfg.get('instance')
        or request.headers.get('X-CSAT-OJ-Instance') != cfg['instance']
        or len(secret) < 32
        or cfg.get('manage') == cfg.get('read')
        or not secrets.compare_digest(request.headers.get('X-CSAT-Portal-Key', '').encode(), secret.encode())
    ):
        return error('source_mismatch')
    post = action in ('practice', 'class-results', 'exchange', 'access', 'catalog')
    if request.method != ('POST' if post else 'GET'):
        return error('invalid_method', 405)
    if post and (request.content_type != 'application/json' or len(request.body) > (1048576 if action in ('access','catalog') else 16384)):
        return error('invalid_input', 422)
    now = timezone.now()
    try:
        data = json.loads(request.body) if post else request.GET
        if post and not isinstance(data, dict):
            raise ValueError
        if action == 'catalog':
            result = catalog(data, now)
        elif action == 'access':
            result = manage_access(data, now)
            if result is None:
                return error('revision_conflict', 409)
        elif manage:
            with transaction.atomic():
                result = receipt(request_id, data, now)
            if isinstance(result, JsonResponse):
                return result
        else:
            rev = int(request.headers['X-CSAT-Grant-Revision'])
            revisions = {profile_id: rev}
            if action == 'class-results':
                members = data['roster_grants']
                roster = data['roster_profile_ids']
                if (
                    not isinstance(roster, list)
                    or not isinstance(members, list)
                    or len(members) > 200
                    or type(data['roster_complete']) != bool
                ):
                    raise ValueError
                revisions = {m['profile_id']: m['revision'] for m in members}
                if (
                    len(revisions) != len(members)
                    or sorted(revisions) != sorted(roster)
                    or revisions.get(profile_id) != rev
                    or any(type(k) != int or type(v) != int for k, v in revisions.items())
                ):
                    raise ValueError
            grants = authorized(revisions)
            if grants is None:
                return error(
                    'invalid_roster' if action == 'class-results' else 'grant_revision_mismatch', 409
                )
            profile = grants[profile_id].profile
            if action == 'mastery':
                result = mastery(profile, now, data)
            else:
                if action in ('organizations', 'contests'):
                    result = listing(profile, data, key, action == 'organizations')
                else:
                    result = {'practice': practice, 'summary': summary, 'class-results': results}[action](
                        profile, now, data
                    )
                result['account'] = account(profile)
            if authorized(revisions) is None:
                return error(
                    'invalid_roster' if action == 'class-results' else 'grant_revision_mismatch', 409
                )
        return JsonResponse(
            dict(api_version='csat-portal-v2', instance_id=cfg['instance'], as_of=stamp(now), data=result)
        )
    except PermissionError:
        if action == 'catalog':
            return error('catalog_denied')
        if action == 'class-results':
            return error('invalid_roster', 403)
        return error('grant_revoked')
    except IntegrityError:
        return error('revision_conflict', 409)
    except (KeyError, ValueError, TypeError, OverflowError):
        return error('invalid_input', 422)
