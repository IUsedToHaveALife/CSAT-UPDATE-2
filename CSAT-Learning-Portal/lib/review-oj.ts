import 'server-only';
import { readOJAccount } from '@/lib/oj-account-api';
import { shiftDay, type reviewRange } from '@/lib/review-knowledge';
import type { OJActivity, OJClassResults } from '@/lib/oj-grants';
import type { PracticeReport } from '@/lib/oj-practice';

export async function reviewOJ(student:string, session:string|null, range:ReturnType<typeof reviewRange>) {
  // Use the existing staff authorization, revocation and result-visibility checks.
  const read=async(kind:string,params:Record<string,string>={})=>{
    const url=new URL('http://localhost/api/oj/accounts');
    url.search=new URLSearchParams({student,kind,...params}).toString();
    const response=await readOJAccount(new Request(url),false);
    if(!response.ok)return null;
    const payload=await response.json();
    return payload.connected ? payload.data : null;
  };
  const {start,end}=range;
  const facts:string[]=[],guidance:string[]=[];
  const periodStart=session?shiftDay(end,-27):start;
  const priorStart=session?shiftDay(end,-55):range.previousStart;
  const priorEnd=session?shiftDay(end,-28):range.previousEnd;
  const detailed=process.env.CSAT_OJ_DETAILS_ENABLED==='true';
  const [summary,current,previous,contest,homework]=await Promise.all([
    read('summary'),
    detailed?read('practice',{from:periodStart,until:end}):null,
    detailed?read('practice',{from:priorStart,until:priorEnd}):null,
    session?read('session',{session}):null,
    detailed&&session?read('practice',{from:priorStart,until:end}):null,
  ]);
  if(!summary)return {facts,guidance};
  const activity:OJActivity|undefined=summary.activity;
  const from=session?shiftDay(end,-13):start;
  if(activity?.status==='available' && activity.start_date<=from && activity.end_date>=end) {
    const days=activity.days.filter(d=>d.date>=from && d.date<=end);
    const active=days.filter(day=>day.submission_count).length;
    if(active)facts.push('Có nộp bài '+active+'/'+days.length+' ngày '+(session?'gần nhất.':'trong kỳ.'));
    if(active && days.length>=14 && active<2)guidance.push('Đề xuất chia thời gian luyện thành các buổi ngắn.');
  }
  const latest:PracticeReport=current?.report, prior:PracticeReport=previous?.report;
  const tasks=(session?homework?.report:latest)?.homework;
  if(tasks?.assigned) {
    facts.push('Làm đúng '+Number(tasks.done)+'/'+Number(tasks.assigned)+' bài về nhà '+(session?'trong 8 tuần.':'trong kỳ.'));
    if(tasks.done<tasks.assigned)guidance.push('Ưu tiên một bài về nhà chưa hoàn thành.');
  }
  if(latest?.includingClass.attempted) {
    const comparison=prior?.includingClass.attempted && (session || range.days===(Date.parse(priorEnd)-Date.parse(priorStart))/86400000+1)
      ? ', kỳ trước làm đúng '+prior.includingClass.solved+' bài':'';
    facts.push('Làm đúng '+latest.includingClass.solved+' bài trong '+(session?'28 ngày gần nhất':'kỳ này')+comparison+'.');
  }
  const scores:OJClassResults|undefined=contest;
  for(const item of scores?.contests??[]) {
    if(item.status==='available' && item.metrics && item.participation && item.participation.state!=='disqualified'){
      facts.push('Một cuộc thi trong buổi học đạt '+Number(item.metrics.score)+' điểm.');
    }
  }
  return {facts,guidance};
}
