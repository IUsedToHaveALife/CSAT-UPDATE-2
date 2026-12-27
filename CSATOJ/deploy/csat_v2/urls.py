from django.urls import path

from .api import api
from .clock import clock
from .studio import studio
from .studio_web import studio_page, staff_action, asset

root = 'accounts/<int:profile_id>/'
urlpatterns = [
    path('studio/', studio_page),
    path('studio/action/', staff_action),
    path('studio/assets/<path:file>', asset),
    path('connections/assignments/', studio),
    path('connections/student-results/', studio, {'results': True}),
    path('connections/catalog/', api, {'action': 'catalog'}),
    path('connections/access/', api, {'action': 'access'}),
    path('connections/exchange/', api, {'action': 'exchange'}),
    path('connections/exchanges/<uuid:request_id>/', api, {'action': 'receipt'}),
    path(root, api),
    path(root + 'contests/<slug:key>/', api, {'action': 'contests'}),
    *[
        path(root + action + '/', api, {'action': action})
        for action in ('practice', 'mastery', 'class-results', 'organizations', 'contests')
    ],
    path('study/<int:pk>/', clock, name='csat_clock'),
]
