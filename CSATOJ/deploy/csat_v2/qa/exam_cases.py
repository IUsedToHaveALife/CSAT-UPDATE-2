"""Small, original practice set on the disposable judge."""
from pathlib import Path

for kind in range(3):
    root = Path('/var/lib/gdg-oj/problems') / ('examqa%d' % (kind+1))
    root.mkdir(exist_ok=True)
    cases = ['test_cases:']
    samples = [[2, 7], [3, 1], [-1, -2], [0, 0], [-10**9, 10**9], [-10**9, -10**9]]
    if kind:
        samples = [[1, 3], [1, 4, 5], [-5, 3, 0], [-3, -2], [10**9]*1000, [-10**9]*999]
    for k, a in enumerate(samples):
        if k % 2 == 0:
            cases.extend(['- points: %d' % [30, 30, 40][k//2], '  batched:'])
        ans = [max(a), sum(a), max(a)-min(a)][kind]
        (root / f'{k}.in').write_text(' '.join(map(str, a))+'\n')
        (root / f'{k}.out').write_text(str(ans)+'\n')
        cases.extend([f'    - in: {k}.in', f'      out: {k}.out'])
    (root / 'init.yml').write_text('\n'.join(cases)+'\n')
