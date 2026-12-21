"""Only summarize already-authorized, official submissions. Never export test contents."""
from collections import defaultdict


def groups(cases):
    buckets = defaultdict(list)
    for c in cases:
        if not c.batch or c.points is None or c.total is None:
            return []
        buckets[c.batch].append(c)
    result = []
    for batch, rows in sorted(buckets.items()):
        earned = min(r.points for r in rows)
        possible = max(r.total for r in rows)
        if not 0 <= earned <= possible or possible <= 0:
            return []
        result.append(dict(batch=batch, earned=earned, possible=possible,
                           verdict=next((r.status for r in rows if r.status != 'AC'), 'AC')))
    return result


def exam_summary(attempts, cases, elapsed):
    # Keep a single attainable score. Never union passes across incompatible programs.
    eligible = [s for s in attempts if s.batch and s.problem.partial and s.case_total > 0]
    best = max(eligible, key=lambda s: s.case_points / s.case_total, default=None)
    selected = groups(cases[best.pk]) if best else []
    if best and (abs(sum(g['possible'] for g in selected)-best.case_total) > .001 or
                 abs(sum(g['earned'] for g in selected)-best.case_points) > .001):
        selected = []
    if selected:
        for s in eligible:
            passed = {g['batch'] for g in groups(cases[s.pk]) if g['earned'] == g['possible']}
            pending = [item for item in selected if item['batch'] in passed and 'seconds' not in item]
            if pending:
                seconds = elapsed(s)
                for item in pending:
                    item['seconds'] = seconds
            if s == best:
                break
    return dict(code=attempts[0].problem.code, groups=selected[:32] if len(selected)<=32 else [],
                errors=sorted({s.result or s.status for s in attempts if s.result != 'AC'}))
