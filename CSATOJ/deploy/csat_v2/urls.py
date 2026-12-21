from django.urls import path

from .api import api
from .clock import clock

root = 'accounts/<int:profile_id>/'
urlpatterns = [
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
