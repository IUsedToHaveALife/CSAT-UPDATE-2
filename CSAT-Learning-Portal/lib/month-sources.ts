import 'server-only';
import type {Progress,LearningAssessment,Topic,Assessment,ExamEntry} from '@/lib/learning-progress';
import {subjects,marks,verdicts} from '@/lib/learning-progress';
import type {MonthEvidence} from './month-review';
import type {reviewPractice} from './oj-practice';
import {readOJAccount} from '@/lib/oj-account-api';

export async function classPractice(student:string,classId:string,sessionIds:string[],start:string,end:string){
  if(!sessionIds.length || process.env.CSAT_OJ_DETAILS_ENABLED!=='true')return null;
  const url=new URL('http://localhost/api/oj/accounts');
  url.search=new URLSearchParams({student,kind:'practice',from:start,until:end}).toString();
  const response=await readOJAccount(new Request(url),false,{classId,sessionIds});
  if(!response.ok)return null;
  return (await response.json()).data?.review as ReturnType<typeof reviewPractice>|undefined;
}

export function learningSignals(progress:Progress,report:LearningAssessment|undefined,classId:string,start:string,end:string,
  clean:(s:string)=>string,e:MonthEvidence,facts:string[]){
  const from=Date.parse(start+'T00:00:00+07:00'),until=Date.parse(end+'T23:59:59.999+07:00');
  const entries=progress.entries.filter(x=>x.class_id===classId&&x.published&&Date.parse(x.recorded_at)<=until);
  const topics=entries.filter((x):x is Topic=>x.kind==='topic'&&x.body.taught&&!!subjects[x.ref]);
  const assessments=entries.filter((x):x is Assessment=>x.kind==='assessment'&&Date.parse(x.recorded_at)>=from&&
    topics.some(t=>t.ref===x.ref&&t.revision===x.body.topic_revision)&&!!x.body.reason?.trim())
    .sort((a,b)=>(b.body.mark??-1)-(a.body.mark??-1));
  const exams=entries.filter((x):x is ExamEntry=>x.kind==='exam'&&!!x.body.due&&x.body.due>=end);
  const current=report?.shadow??report;
  const priority=(topic:Topic)=>{
    const mark=assessments.find(a=>a.ref===topic.ref)?.body;
    const signal=current?.topics[classId+':'+topic.ref];
    const needsHelp=mark ? (mark.mark!=null?mark.mark<80:['help','growing'].includes(mark.level??'')):
      !!signal?.count && ['help','growing'].includes(signal.level??'');
    const exam=exams.some(x=>x.body.parts.some(part=>part.code===topic.ref||part.requires?.includes(topic.ref)));
    const revisit=e.history?.some(x=>x.toLowerCase().includes(subjects[topic.ref].toLowerCase()));
    return (needsHelp?8:0)+(exam?4:0)+(revisit?2:0)+(mark||signal?.count?1:0);
  };
  const focus=topics.sort((a,b)=>priority(b)-priority(a)||(a.body.position??99)-(b.body.position??99))[0];
  if(focus && priority(focus)>0){
    const signal=current?.topics[classId+':'+focus.ref];
    e.focus=subjects[focus.ref];
    facts.push('Chủ đề tham khảo trong lộ trình đã dạy: '+e.focus+'.');
    if(signal?.count && signal.level && !assessments.some(a=>a.ref===focus.ref))
      facts.push('Mức tham khảo từ OJ trong 56 ngày, không phải điểm tháng: '+verdicts[signal.level]+'.');
    e.exam=exams.some(x=>x.body.parts.some(part=>part.code===focus.ref||part.requires?.includes(focus.ref)));
    if(e.exam)facts.push('Chủ đề này có trong mục tiêu thi đã công bố của học sinh.');
  }
  if(assessments.length){
    const sample=[assessments[0],assessments.at(-1)];
    for(const row of new Set(sample)){
      if(!row)continue;
      const reason=clean(row.body.reason);
      const label=row.body.mark!=null?marks[row.body.mark]:row.body.level?verdicts[row.body.level]:'';
      facts.push('Đánh giá đã công bố · '+subjects[row.ref]+(label?' · '+label:'')+'. '+reason);
      if(reason.length<=320&&!reason.includes('[đã ẩn]')&&!e.observations.includes(reason))e.observations.push(reason);
    }
  }
  if(current?.items.length){
    e.quickCodes=current.items.map(x=>x.code);
    facts.push('Đánh giá nhanh hiện tại, chỉ dùng để chọn cách luyện: '+current.items.slice(0,3).map(i=>i.title).join(' · '));
  }
}
