"""Rollback-only comparisons using synthetic profiles in the QA database."""
from django.conf import settings
from django.contrib.auth import get_user_model
from django.db import transaction
from django.utils import timezone
from judge.models import Contest, ContestParticipation, Profile
from csat_v2.contests import results

assert settings.DATABASES['default']['NAME']=='csatqa'
with transaction.atomic():
    profile=Profile.objects.get(user__username='hocvien_v2')
    contest=Contest.objects.get(pk=505)
    roster=[profile.pk]
    body={'contest_ids':[505],'roster_complete':True,'roster_profile_ids':roster,'history':True}
    def view():
        return results(profile,timezone.now(),body)['contests'][0]
    assert 'group' not in view()
    for i in range(4):
        user=get_user_model().objects.create(username='history_qa_peer_'+str(i))
        peer,_=Profile.objects.get_or_create(user=user)
        ContestParticipation.objects.create(user=peer,contest=contest,real_start=contest.start_time,score=0)
        roster.append(peer.pk)
    item=view()
    assert item['group']=={'size':5,'average':60,'solved':.6},item['group']
    assert item['metrics']['class_rank']==1
    assert all(t['evidence']['rate']==.2 and t['evidence']['faster'] is None for t in item['problems'])
    body['roster_complete']=False
    assert 'group' not in view()
    body['roster_complete']=True
    ContestParticipation.objects.filter(contest=contest,user=profile).delete()
    item=view()
    assert item['status']=='not_participated' and all(t['status']=='not_submitted' for t in item['problems'])
    print('PASS aggregate comparison, no inference without clock, incomplete roster, no attempts')
    transaction.set_rollback(True)
