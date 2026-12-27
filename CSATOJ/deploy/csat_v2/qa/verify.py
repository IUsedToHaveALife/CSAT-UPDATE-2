"""Independent calculation from the known synthetic answers and calibrated test inputs."""

import argparse
import json
import math
from statistics import median
import subprocess
from datetime import datetime, timedelta, timezone
from pathlib import Path

import requests
from bs4 import BeautifulSoup


def calculate(scores):
    theta = info = 0
    for index, score in enumerate(scores):
        b = ((index + 1) % 5 - 2) / 10
        p = 1 / (1 + math.exp(b - theta))
        theta += 0.4 * (score - p) / math.sqrt(1 + index / 5)
        info += p * (1 - p)
    se = 1 / math.sqrt(info)
    return dict(theta=theta, se=se, low=theta - 1.96 * se, high=theta + 1.96 * se)


def fmt(value):
    return f'{value:.2f}'.replace('.', ',')


from portal_login import login
parser = argparse.ArgumentParser()
parser.add_argument('--p1', action='store_true', help='Kiểm tra Portal local theo lớp, không dùng tệp so sánh giao diện cũ.')
args = parser.parse_args()
if not __debug__:
    raise RuntimeError('Không chạy QA với Python -O.')
s = login()
s.trust_env = False
from portal_login import ORIGIN as portal
today = datetime.now(timezone(timedelta(hours=7))).date()
url = portal + '/api/parents/oj?student=20000000-0000-4000-8000-000000000010&kind='
assert s.get(url.replace('010&', '011&') + 'summary', timeout=10).status_code == 403
practice = s.get(url + 'practice&period=all&until=' + str(today), timeout=10).json()['data']['report']
assert practice['regular'] == dict(submissions=7, attempted=6, solved=4)
assert practice['independent'] == dict(submissions=3, attempted=3, solved=2)
assert practice['homework'] == dict(done=2, assigned=3)
assert practice['includingClass'] == dict(submissions=22, attempted=21, solved=11)
assert practice['other'] == dict(submissions=3, attempted=3, solved=2)
# This fixture uses disjoint tasks across categories.
totals = {k:v + practice['other'][k] for k,v in practice['includingClass'].items()}
assert totals == dict(submissions=25, attempted=24, solved=13)
summary = s.get(url + 'summary', timeout=10).json()['data']
assert summary['activity']['total_submissions'] == 25
assert summary['learning']['learning_total']['solved_count'] == 13
for mode in ['contests', 'organizations', 'activity&year=' + str(today.year)]:
    assert s.get(url + mode, timeout=10).status_code == 200, mode
response = s.get(portal + '/parents?student=20000000-0000-4000-8000-000000000010', timeout=30)
response.raise_for_status()
assert all(
    term not in response.text
    for term in ('model_v2', 'grant_revision', 'v2qa24', '"submissions":[', '"abilities":[')
)
page = BeautifulSoup(response.content, 'html.parser')
assert page.select_one('#roadmap + #reviews')
if args.p1:
    assert page.select_one('#insights h2').get_text(strip=True) == 'Đánh giá nhanh'
    assert page.select_one('#growth table') and not page.select_one('#comparison')
    assert page.select_one('#roadmap h2').get_text(strip=True) == 'Kiến thức của con'
else:
    assert page.select_one('#insights article')
assert 'Năng lực theo mô hình v2' not in page.get_text() and 'θ =' not in page.get_text()
scores = [i % 2 for i in range(1, 24)]
report = dict(before=calculate(scores), wrong=calculate(scores + [0]), corrected=calculate(scores + [1]))
# Compare the actual Portal calculation with the independent reference off-screen.
js = """
const ts=require('typescript'),fs=require('fs'),mod={exports:{}};
const src=fs.readFileSync('lib/student-model.ts','utf8');
Function('exports','require',ts.transpileModule(src,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText)(mod.exports,require);
const tasks=JSON.parse(process.argv[1]).map((score,i)=>({
 id:String(i+1),max:1,tags:[],difficulty:((i+1)%5-2)/10,
 submissions:[{at:new Date(1000*i).toISOString(),score,verdict:score?'AC':'WA'}]
}));
const {theta,se,ci}=mod.exports.studentModel({version:2,asOf:new Date().toISOString(),tasks});
console.log(JSON.stringify({theta,se,low:ci[0],high:ci[1]}));
"""
for key, values in zip(report, [scores, scores+[0], scores+[1]]):
    actual = json.loads(subprocess.check_output(['node','-e',js,json.dumps(values)], cwd='../CSAT-Learning-Portal'))
    assert all(math.isclose(actual[k], v, abs_tol=1e-9) for k,v in report[key].items())
if args.p1:
    # The class-scoped UI no longer publishes a comparison. growth.py checks forecasts in Edge.
    print('PASS parent scope, practice, activity, 25 submissions, 24 tasks, 13 AC, 3 independent model calculations')
    raise SystemExit(0)

# Independently reconstruct the three synthetic topic scores using the QA labels.
def compare(stage, answers):
    observed = json.loads(Path(f'outputs/compare-parent-{stage}.json').read_text('utf8'))
    assert observed['current'] != observed['updated']
    assert 'Con làm bài gần mức dự kiến' in observed['updated']
    labels = [
        set(range(1, 25)), {1, 2, 3, 4, 5, 7, 9, 11, 13, 16}, {6, 8, 10, 12, 14, 15, 17, 24},
    ]
    offsets = [0.0] * len(labels)
    theta, difficulties = 0, []

    def logistic(x):
        return 1 / (1 + math.exp(-x))

    for i, score in enumerate(answers, 1):
        b = (i % 5 - 2) / 10
        difficulties.append(b)
        matches = [k for k, codes in enumerate(labels) if i in codes]
        for k in matches:
            offsets[k] += .2 * (score - logistic(theta + offsets[k] - b)) / len(matches)
        theta += .4 * (score - logistic(theta - b)) / math.sqrt(1 + (i - 1) / 5)
    result = []
    assert len(observed['topics']) == len(labels)
    for k, codes in enumerate(labels):
        values = [v for i, v in enumerate(answers, 1) if i in codes]
        correct = sum(values)
        last = 24 in codes and len(answers) == 24 and answers[-1] == 1
        p = logistic(theta + offsets[k] - median(difficulties))
        rate = correct / len(values)
        retry = (correct - last + last / 1.15) / correct
        old = round(100 * (30 * rate + 5 * retry + 5 * last) / (35 + 5 * last))
        new = round(100 * (15 * rate + 30 * p + 5 * retry + 5 * last) / (50 + 5 * last))
        def level(points, gate):
            if points >= 70 and gate:
                return 'Đã vững'
            return 'Đang củng cố' if points >= 45 else 'Cần hỗ trợ'
        row = observed['topics'][k]
        assert f'{old} · {level(old, rate >= .60)}' in row, (old, row)
        assert f'{new} · {level(new, p >= .70)}' in row, (new, row)
        assert f'mục tiêu {round(p * 100)}%' in row
        result.append(dict(current=old, updated=new, expected=p))
    forecast = json.loads(Path(f'outputs/goals-parent-{stage}.json').read_text())
    for i, (weights, trials) in enumerate([([3, 4, 3], [4.5, 5.25, 6]), ([4, 6, 10], [8, 9.5, 11])]):
        expected = .7 * sum(w * k['expected'] for w, k in zip(weights, result)) + .1 * sum(trials)
        assert abs(forecast[i] - expected) < .00501, (forecast, expected)
    print('PASS both forecasts', stage, forecast)
    return result


comparison = {key: compare(key, values) for key, values in zip(
    ('before', 'wrong', 'correct'), [scores, scores + [0], scores + [1]]
)}
print('PASS all 9 topic comparisons against browser output')
out = dict(synthetic=True, date=str(today), totals=totals, independent=report, comparison=comparison, parent_model_visible=False)
Path('outputs/csat-verified.json').write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding='utf8')
print('PASS parent portal, SQL, summary, activity, practice, access, independent formula', report)
