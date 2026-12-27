"""Template data never includes executable tests. Save through the judge's native forms."""
import hashlib
import hmac
import json
from pathlib import Path
from uuid import UUID

from django.conf import settings
from django.db import transaction
from judge.forms import ContestForm, ProposeContestProblemForm
from judge.models import Contest, Problem

from .models import LessonCreation


def inventory(tutor):
    return Problem.get_visible_problems(tutor.user).filter(is_public=True, is_organization_private=False)


def build(data, tutor, target, students):
    if not tutor.user.has_perm('judge.create_private_contest'):
        raise PermissionError
    category = data['category']
    if category not in ('classwork', 'homework', 'other'):
        raise ValueError
    path = Path('/opt/gdg-oj/course_bank/curriculum.json')
    if not path.is_file():
        raise PermissionError
    from .roadmap import templates as read_templates
    bank = read_templates()
    source = json.dumps(bank, sort_keys=True).encode()
    version = hashlib.sha256(source).hexdigest()
    templates = {} if category == 'other' else json.loads(source)
    prefix = ''.join(x for x in target.slug.lower() if x.isalnum()) + '_'
    if data['mode'] == 'builder':
        fields = {f: list(Contest._meta.get_field(f).choices) for f in ('scoreboard_visibility', 'format_name')}
        return dict(prefix=prefix, version=version, templates=[
            {**t,'problems':[{k:p[k] for k in ('code','name','required','role','minutes')} for p in t['problems']]}
            for t in templates.values() if t['category']==category],
            bank=list(inventory(tutor).order_by('code').values_list('code','name')),
            students=[dict(id=p.pk, username=p.user.username) for p in students.values()],
            **fields)
    draft = data['draft']
    rid = UUID(draft['request'])
    if rid.version != 4 or version != draft['version']:
        raise ValueError
    assign_as=data.get('assignAs',category)
    if (category=='other' and assign_as!='other') or (category!='other' and assign_as not in ('classwork','homework')):
        raise ValueError
    code = draft['template']
    if category == 'other':
        if code:
            raise ValueError
    elif code not in templates or templates[code]['category'] != category:
        raise ValueError
    # Bind retries to all inputs, including the authenticated actor and class.
    digest = hmac.new(settings.SECRET_KEY.encode(),json.dumps(data,sort_keys=True).encode(),'sha256').hexdigest()
    old = LessonCreation.objects.filter(pk=rid).select_related('contest').first()
    if old:
        if (old.fingerprint != digest or old.contest.organization_id != target.pk
                or not old.contest.is_organization_private):
            raise PermissionError
        return dict(created=old.contest_id)
    flags = ('use_clarifications','hide_problem_tags','hide_problem_authors','show_short_display','is_visible')
    if any(type(draft[k]) is not bool for k in flags):
        raise ValueError
    selected = draft['participants']
    if not isinstance(selected,list) or any(type(pid) is not int or pid not in students for pid in selected):
        raise PermissionError
    if len(set(selected))!=len(selected):
        raise ValueError
    values = {k:draft[k] for k in (*flags,'key','name','format_name','scoreboard_visibility',
                                    'description','access_code','start_time','end_time')}
    if not values['key'].startswith(prefix) or not values['key'][len(prefix):]:
        raise ValueError
    if Contest.objects.filter(key=values['key']).exists():
        return dict(error='Mã cuộc thi đã được dùng. Hãy đổi phần cuối của mã.')
    values.update(is_private=bool(selected),private_contestants=selected)
    form=ContestForm(values,org_pk=target.pk,user=tutor.user)
    if not form.is_valid():
        return dict(error='Kiểm tra lại tên, mã, định dạng và thời gian thi (tối đa %d ngày).' %
                    settings.VNOJ_CONTEST_DURATION_LIMIT,fields=list(form.errors))
    problems=draft['problems']
    if not isinstance(problems,list) or not 1<=len(problems)<=(settings.MAX_CONTEST_PROBLEMS_COUNT or 200):
        raise ValueError
    available={p.code:p for p in inventory(tutor).filter(code__in=[x['code'] for x in problems])}
    if len(available)!=len(problems):
        return dict(error='Có bài bị trùng hoặc không còn trong kho OJ.')
    forms=[]
    for index,x in enumerate(problems):
        if type(x['points']) is not int or x['points']<1 or (x['limit'] is not None and
                (type(x['limit']) is not int or x['limit']<1)):
            raise ValueError
        pf=ProposeContestProblemForm(dict(problem=available[x['code']].pk, order=index,
            points=x['points'], max_submissions=x['limit']),user=tutor.user)
        if not pf.is_valid():
            return dict(error='Kiểm tra điểm và số lượt nộp của bài %d.' % (index+1))
        forms.append(pf)
    with transaction.atomic():
        contest=form.save(commit=False)
        contest.organization=target
        contest.is_organization_private=True
        contest.save()
        form.save_m2m()
        for pf in forms:
            cp=pf.save(commit=False)
            cp.contest=contest
            cp.save()
        # Tutors lose access on handover. The configured OJ administrator retains editing rights.
        if data.get('portal_admin') is True:
            contest.authors.add(tutor)
        LessonCreation.objects.create(request_id=rid,contest=contest,creator=tutor,template=code,
            category=assign_as,owner=UUID(data['owner']),fingerprint=digest)
    return dict(created=contest.pk)
