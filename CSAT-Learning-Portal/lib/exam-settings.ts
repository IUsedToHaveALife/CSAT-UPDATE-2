import {z} from 'zod';
import {trialPaper,paperScore} from './exam-trials.ts';

const points=z.number().min(0).max(999).multipleOf(.01);
const minutes=z.number().int().min(1).max(480);
const fields={
  ref:z.guid(),revision:z.number().int().positive(),due:z.iso.date(),minutes,
  source:z.string().trim().min(3).max(240),year:z.number().int().min(2000).max(2099),
  note:z.string().trim().max(350),visible:z.boolean(),
  trials:z.array(z.strictObject({date:z.iso.date(),score:points,minutes,comparable:z.boolean(),paper:trialPaper.optional()})).max(50)
};
export const examSettings=z.strictObject({
  student:z.guid(),room:z.guid(),version:z.number().int().positive(),
  goals:z.tuple([
    z.strictObject({...fields,format:z.literal('specialized'),weight:points.positive().max(10),
      other:points.nullable(),cutoff:points.positive()}),
    z.strictObject({...fields,format:z.literal('competition'),award:z.number().int().min(0).max(3),
      levels:z.tuple([points,points,points,points]).refine(a=>a.every((n,i)=>n>0&&n<=20&&(!i||n<a[i-1])))})
  ])
}).refine(s=>s.goals[0].ref!==s.goals[1].ref&&s.goals.every((g,i)=>
  new Set(g.trials.map(t=>t.date)).size===g.trials.length&&g.trials.every(t=>t.score<=(i?20:10)&&t.date<=g.due&&(!t.paper||(t.minutes<=t.paper.minutes&&paperScore(t.paper,i?20:10)===t.score)))));
export type ExamGoal=z.infer<typeof examSettings>['goals'][number];
