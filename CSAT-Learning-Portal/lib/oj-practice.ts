import { z } from 'zod';
import { ojAccount, ojGroups, type OJGroups } from '@/lib/oj-grants';

const id = z.number().int().positive();
const lessons = z.array(z.object({
  date: z.iso.date(), start_time: z.iso.time(), end_time: z.iso.time(), attended: z.boolean(),
  contest_ids: z.array(id).max(20), contest_groups: ojGroups,
}));
export type Lessons = z.infer<typeof lessons>;
export const practiceLessons = lessons;
export const practiceData = z.object({
  account: ojAccount, from_date: z.iso.date().nullable(), until_date: z.iso.date(),
  status: z.enum(['available', 'limited', 'unavailable']),
  contests: z.array(z.object({ contest_id: id, problem_ids: z.array(id).max(500) })).max(1000),
  submissions: z.array(z.object({
    submission_id: id, submitted_at: z.iso.datetime({ offset: true }), problem_id: id, contest_id: id.nullable(),
    official: z.boolean(), status: z.enum(['available', 'pending', 'withheld']),
    score: z.number().nonnegative().nullable(), max_score: z.number().positive(),
  }).refine(r => r.status === 'available' ? r.score !== null && r.score <= r.max_score : r.score === null)).max(100000),
}).refine(data => new Set(data.submissions.map(r => r.submission_id)).size === data.submissions.length
  && new Set(data.contests.map(c => c.contest_id)).size === data.contests.length);

type Category = OJGroups[number]['category'] | 'unclassified' | 'independent';
type Assignment = { date: string; category: Category };
const dayMs = 86400000;
type Period = 'week' | 'month' | 'all' | 'custom';
function timeline(start: string | null, end: string, mode: Period) {
  const first = start ? Date.parse(start) : null, last = Date.parse(end);
  const span = first === null ? Infinity : (last - first) / dayMs + 1;
  const unit = mode === 'month' ? 'week' : mode === 'all' || span > 84 ? 'month' : span > 14 ? 'week' : 'day';
  const iso = (date: number) => new Date(date).toISOString().slice(0, 10);
  function bucket(day: string) {
    const date = new Date(day);
    if (unit === 'month') return day.slice(0, 7) + '-01';
    if (unit === 'day') return day;
    return iso(Math.max(first!, date.getTime() - ((date.getUTCDay() + 6) % 7) * dayMs));
  }
  function bars(values: Map<string, Map<number, boolean>>) {
    const result = [];
    const begin = start ?? [...values.keys()].sort()[0] ?? end;
    let cursor = bucket(begin);
    const stop = mode === 'week' && first !== null ? iso(first + 6 * dayMs) : end;
    while (cursor <= stop) {
      const date = new Date(cursor);
      if (unit === 'month') date.setUTCMonth(date.getUTCMonth() + 1);
      else date.setUTCDate(date.getUTCDate() + (unit === 'day' ? 1 : 7 - ((date.getUTCDay() + 6) % 7)));
      const items = values.get(cursor);
      result.push({ from: cursor < begin ? begin : cursor, until: cursor > end ? cursor : iso(Math.min(last, date.getTime() - dayMs)),
        future: cursor > end, solved: items ? [...items.values()].filter(Boolean).length : 0, attempted: items?.size ?? 0 });
      cursor = iso(date.getTime());
    }
    return { unit, bars: result };
  }
  return { bucket, bars };
}
function counter(series?: ReturnType<typeof timeline>) {
  const days = new Set<string>(), buckets = new Map<string, Map<number, boolean>>();
  const attempted = new Set<number>(), solved = new Set<number>();
  let submissions = 0;
  return {
    add(day: string, problem: number, full: boolean) {
      days.add(day);
      if (series) {
        const key = series.bucket(day);
        if (!buckets.has(key)) buckets.set(key, new Map());
        const group = buckets.get(key)!;
        group.set(problem, full || !!group.get(problem));
      }
      submissions++;
      attempted.add(problem);
      if (full) solved.add(problem);
    },
    totals: () => ({ submissions, attempted: attempted.size, solved: solved.size }),
    timeline: () => ({ days: days.size, ...series!.bars(buckets) }),
  };
}

export function practiceReport(data: z.infer<typeof practiceData>, sessions: Lessons, period: Period = 'custom', otherLinks:{contest_id:number}[]=[]) {
  const { from_date: start, until_date: end } = data;
  const inPeriod = (day: string) => (!start || day >= start) && day <= end;
  const members = new Map(data.contests.map(c => [c.contest_id, c.problem_ids]));
  const byContest = new Map<number, Assignment[]>(), byProblem = new Map<number, Assignment[]>();
  const homework = new Map<number, string>(), done = new Set<number>();
  const slots = new Map<string, Lessons>();
  // Missing access to even one contest can affect classification and the denominator.
  if (data.status !== 'available' || data.submissions.some(r => r.status === 'withheld')) return null;
  for (const session of sessions) {
    if (session.date > end) continue;
    if (session.attended) {
      if (!slots.has(session.date)) slots.set(session.date, []);
      slots.get(session.date)!.push(session);
    }
    for (const id of session.contest_ids) {
      const problems = members.get(id);
      if (!problems) return null;
      const links: Assignment[] = session.contest_groups.filter(g => g.contest_id === id)
        .map(g => ({ date: session.date, category: g.category }));
      if (!links.length) links.push({ date: session.date, category: 'unclassified' });
      if (!byContest.has(id)) byContest.set(id, []);
      byContest.get(id)!.push(...links);
      for (const problem of problems) {
        if (!byProblem.has(problem)) byProblem.set(problem, []);
        byProblem.get(problem)!.push(...links);
        if (inPeriod(session.date) && links.some(l => l.category === 'homework')) {
          const first = homework.get(problem);
          if (!first || session.date < first) homework.set(problem, session.date);
        }
      }
    }
  }
  for(const {contest_id:id} of otherLinks){
    if(!members.has(id))return null;
    const links=byContest.get(id)??[];
    links.push({date:'',category:'other'});
    byContest.set(id,links);
  }
  const series = timeline(start, end, period);
  const regular = counter(series), includingClass = counter(series), independent = counter(series), withoutHomework = counter(series);
  const other = counter(), unclassified = counter();
  for (const row of data.submissions) {
    const local = new Date(Date.parse(row.submitted_at) + 7 * 3600000).toISOString();
    const day = local.slice(0, 10), time = local.slice(11, 19);
    if (!inPeriod(day)) continue;
    const problem = row.problem_id;
    const full = row.official && row.status === 'available' && row.score === row.max_score;
    const first = homework.get(problem);
    if (first && day >= first && full) done.add(problem);
    const direct = row.contest_id && byContest.get(row.contest_id);
    const categories = new Set((direct || byProblem.get(problem) || []).filter(l => l.date <= day).map(l => l.category));
    if (!categories.size) {
      const inClass = slots.get(day)?.some(s => s.start_time <= time && time < s.end_time);
      categories.add(inClass ? 'classwork' : 'independent');
    }
    const included = categories.has('independent') || categories.has('homework');
    if (categories.has('independent')) independent.add(day, problem, full);
    if (categories.has('independent') || categories.has('classwork')) withoutHomework.add(day, problem, full);
    if (included) regular.add(day, problem, full);
    if (included || categories.has('classwork')) includingClass.add(day, problem, full);
    if (categories.has('other')) other.add(day, problem, full);
    if (categories.has('unclassified')) unclassified.add(day, problem, full);
  }
  return { from: start, until: end, regular: regular.totals(), includingClass: includingClass.totals(),
    independent: independent.totals(), withoutHomework: withoutHomework.totals(),
    series: { regular: regular.timeline(), includingClass: includingClass.timeline(),
      independent: independent.timeline(), withoutHomework: withoutHomework.timeline() },
    other: other.totals(), unclassified: unclassified.totals(), homework: { done: done.size, assigned: homework.size } };
}
export type PracticeReport = ReturnType<typeof practiceReport>;

// Only lessons already authorized by both the student's grant and the tutor's class roster.
export type ReviewLink={date:string;start_time:string;contest_ids:number[];contest_groups:OJGroups};
export function reviewLessons(visible:Lessons,links:ReviewLink[]):Lessons {
  return links.flatMap(link=>{
    if(!link.contest_ids.length)return [];
    const match=visible.find(s=>s.date===link.date && s.start_time===link.start_time &&
      link.contest_ids.every(id=>s.contest_ids.includes(id)) && link.contest_groups.every(group=>
        s.contest_groups.some(g=>g.contest_id===group.contest_id && group.category===g.category)));
    if(!match)return [];
    return [{...match,contest_ids:link.contest_ids,contest_groups:link.contest_groups}];
  });
}

export function reviewPractice(data:z.infer<typeof practiceData>,lessons:Lessons) {
  if(!data.from_date||data.status!=='available')return null;
  const scope=new Map(data.contests.map(c=>[c.contest_id,c.problem_ids]));
  const days=new Set<string>();
  const result=(category:'homework'|'classwork')=>{
    const allowed=new Set<number>();
    const assigned=new Map<number,string>(), attempted=new Set<number>(), solved=new Set<number>();
    for(const lesson of lessons){
      if(lesson.date<data.from_date!||lesson.date>data.until_date)continue;
      for(const group of lesson.contest_groups){
        if(group.category!==category)continue;
        allowed.add(group.contest_id);
        const problems=scope.get(group.contest_id);
        if(!problems)return;
        for(const id of problems)if(!assigned.has(id)||assigned.get(id)!>lesson.date)assigned.set(id,lesson.date);
      }
    }
    if(!assigned.size)return;
    for(const row of data.submissions){
      if(row.contest_id!=null&&!allowed.has(row.contest_id))continue;
      const first=assigned.get(row.problem_id);
      if(!first)continue;
      const day=new Date(Date.parse(row.submitted_at)+7*3600000).toISOString().slice(0,10);
      if(day<first||day>data.until_date)continue;
      if(row.status!=='available')return;
      if(!row.official)continue;
      attempted.add(row.problem_id);
      days.add(day);
      if(row.score===row.max_score)solved.add(row.problem_id);
    }
    return {done:solved.size,total:assigned.size,attempted:attempted.size};
  };
  return {homework:result('homework'),classwork:result('classwork'),practiceDays:days.size};
}
