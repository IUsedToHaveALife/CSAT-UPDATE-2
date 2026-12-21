from collections import defaultdict
from types import SimpleNamespace as Obj
from unittest import TestCase
from deploy.csat_v2.exam_evidence import exam_summary, groups


def case(batch, points):
    return Obj(batch=batch, points=points, total=50, status='AC' if points==50 else 'WA')


class GroupTests(TestCase):
    def test_score_and_rejudge(self):
        p = Obj(code='demo', partial=True)
        attempts = [Obj(problem=p, pk=i, batch=True, case_total=100, case_points=50, result='WA') for i in (1,2)]
        cases = defaultdict(list,{1:[case(1,50),case(1,50),case(2,0)],2:[case(1,0),case(2,50)]})
        compute = lambda: exam_summary(attempts, cases, lambda s: s.pk*100)['groups']
        self.assertEqual([g['earned'] for g in compute()],[50,0])
        cases[1][0] = case(1,0)
        attempts[0].case_points = 0
        self.assertEqual([g['earned'] for g in compute()],[0,50])
        self.assertEqual(compute()[1]['seconds'],200)
        p.partial = False
        self.assertEqual(compute(),[])

    def test_ungrouped_and_mixed(self):
        self.assertEqual(groups([case(None,50)]),[])
        self.assertEqual(groups([case(1,50),case(None,50)]),[])
