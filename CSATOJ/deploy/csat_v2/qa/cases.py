from pathlib import Path

for i in range(1, 25):
    root = Path('/var/lib/gdg-oj/problems') / ('v2qa%02d' % i)
    root.mkdir(exist_ok=True)
    cases = ['test_cases:']
    for k, (a, b) in enumerate([(2, 6), (-2, -5), (7, 7), (0, 20)]):
        (root / f'{k}.in').write_text(f'{a} {b}\n')
        (root / f'{k}.out').write_text(f'{max(a, b) + i}\n')
        cases.extend([f'- in: {k}.in', f'  out: {k}.out', '  points: 25'])
    (root / 'init.yml').write_text('\n'.join(cases) + '\n')
