"""Run inside a private working copy of site-vnoj, after copying csat_v2 here."""

from pathlib import Path
from shutil import copyfile

copyfile('csat_v2/templates/csat_clock.html', 'templates/csat_clock.html')
edits = [
    (
        'templates/base.html',
        "                                <li><a href=\"{{ url('admin:index') }}\">",
        """                                {% if request.user.is_superuser or request.user.groups.filter(name__in=['OJ:editor','OJ:publisher','OJ:operator']).exists() %}
                                <li><a href="/api/csat/v2/studio/">{{ nav_icon('settings') }}Kho bài &amp; contest</a></li>
                                {% endif %}
""",
        True,
    ),
    (
        'dmoj/urls.py',
        "    path('api/csat/v1/',",
        "    path('api/csat/v2/', include('csat_v2.urls')),\n",
        True,
    ),
    (
        'templates/problem/problem.html',
        '{% block info_float %}',
        '\n    {% include "csat_clock.html" %}',
        False,
    ),
    ('templates/problem/submit.html', '{% block body %}', '\n    {% include "csat_clock.html" %}', False),
    (
        'templates/submission/status.html',
        '{% block body %}',
        '\n    {% if request.user == submission.user.user %}{% with problem=submission.problem %}'
        '{% include "csat_clock.html" %}{% endwith %}{% endif %}',
        False,
    ),
]
# Native VNOJ auto-assigns an unrelated global group on every organization edit.
# Managed organizations require an independent, explicit teacher approval.
edits.append(('judge/utils/organization.py', '    org = form.save()',
              '\n    from csat_v2.models import AccessLedger\n'
              '    ledger = AccessLedger.objects.filter(pk=1).first()\n'
              '    if ledger and org.pk in ledger.organizations:\n        return org\n', False))
for name, marker, snippet, before in edits:
    path = Path(name)
    text = path.read_text(encoding='utf-8')
    if snippet not in text:
        if text.count(marker) != 1:
            raise RuntimeError(name)
        path.write_text(
            text.replace(marker, snippet + marker if before else marker + snippet), encoding='utf-8'
        )
settings = Path('dmoj/local_settings.py')
addition = "INSTALLED_APPS += ('csat_v2',)"
if addition not in settings.read_text(encoding='utf-8'):
    with settings.open('a', encoding='utf-8') as f:
        f.write('\n' + addition + '\n')
