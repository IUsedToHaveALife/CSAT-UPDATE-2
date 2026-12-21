import 'server-only';
import {createAdminClient} from './supabase/service';
import {ojConfig} from './csat-oj-server';
import {grantRequest} from './oj-grants-server';
import {ojContext} from './oj-grants';
import {buildTopicScores,masteryPayload,publishedTopics} from './oj-mastery';
import {evaluateShadow} from './assessment-shadow';
import {classSuggestions,links,type WeeklySource} from './topic-targets-server';
import type {Topic} from './learning-progress';
import {hold,lastSunday,shiftDate,weeklyDecision,type Decision,type Learner} from './weekly-targets';

type Context={size:number;actor:string;program:string;topics:Topic[];links:unknown;manual:string[];drafts:string[];goals:Record<string,number>};

// The reviewer only sees aggregate facts. It can veto a candidate but cannot set any target.
export async function reviewWeekly(decisions:Record<string,Decision>){
  const refs=Object.keys(decisions).filter(ref=>decisions[ref].status==='ready');
  if(!refs.length||process.env.CSAT_WEEKLY_GEMINI_ENABLED!=='true')return;
  const key=process.env.GEMINI_API_KEY,model=process.env.GEMINI_MODEL;
  try{
    if(!key||!model||!/^[-A-Za-z0-9._]{1,100}$/.test(model))throw Error();
    const prompt='Kiểm tra đề xuất nâng mức từng chủ đề. coverage và support là phần trăm lớp đủ dữ liệu và đạt yêu cầu. goal là mục tiêu thi chung. Chỉ chấp thuận nếu bài trên lớp hoặc bài tập về nhà đủ thuyết phục. Trả JSON gồm mỗi mã chủ đề ánh xạ tới một trong ba chuỗi: practice (chấp thuận nhờ bài luyện), exam (chấp thuận vì bài luyện phù hợp mục tiêu thi chung), hold (chưa nên nâng).';
    const res=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+model+':generateContent',{
      method:'POST',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000),
      headers:{'Content-Type':'application/json','x-goog-api-key':key},
      body:JSON.stringify({systemInstruction:{parts:[{text:prompt}]},
        contents:[{role:'user',parts:[{text:JSON.stringify(Object.fromEntries(refs.map(k=>[k,decisions[k].facts])))}]}],
        generationConfig:{temperature:0,responseMimeType:'application/json'}})
    });
    if(!res.ok)throw Error();
    const candidate=(await res.json()).candidates?.[0];
    if(candidate?.finishReason!=='STOP')throw Error();
    const result=JSON.parse(candidate.content.parts[0].text);
    if(Object.keys(result).length!==refs.length||refs.some(k=>!['practice','exam','hold'].includes(result[k])||
      result[k]==='exam'&&!decisions[k].facts?.goal))throw Error();
    for(const k of refs){
      if(result[k]==='hold')decisions[k]=hold('Cần thêm bài luyện để xác nhận mức mới.');
      if(result[k]==='exam')decisions[k].reason='Bài luyện của lớp phù hợp với mục tiêu thi chung.';
    }
  }catch{
    for(const k of refs)decisions[k]=hold('Chưa xác nhận được đề xuất AI. Giữ nguyên mức hiện tại.');
  }
}

export async function runWeeklyTargets(now=new Date()){
  const db=createAdminClient(),week=lastSunday(now);
  async function rpc(id:string|null,run:unknown=null){
    const r=await db.rpc('oj_weekly_targets',{p_class:id,p_week:week,p_run:run});
    if(r.error)throw Error('Chưa đọc được lịch mục tiêu.');
    return r.data;
  }
  const classes:string[]=await rpc(null);
  let done=0;
  for(const id of classes){
    try{
      const ctx:Context|null=await rpc(id);
      if(!ctx)continue;
      const source:WeeklySource={program:ctx.program,links:ctx.links,until:week,tasks:[]};
      const students=links.parse(ctx.links).students;
      const progress={entries:ctx.topics,next_lesson:null};
      const topics=publishedTopics(progress).filter(t=>!ctx.manual.includes(t.ref)&&!ctx.drafts.includes(t.ref));
      const targets=Object.fromEntries(topics.map(t=>[t.ref,t.body.target]));
      const decisions:Record<string,Decision>={};
      const learners:Learner[]=[];
      let partial=false;
      try{
        if(topics.length){
          const info=await classSuggestions(db,id,ctx.actor,source);
          partial=info.partial;
          const from=shiftDate(week,-55);
          for(const student of students){
            if(partial||!source.tasks.length)break;
            if(student.state!=='active')continue;
            const read=async()=>ojContext.parse((await db.rpc('oj_account_context',{
              p_student:student.student_id,p_actor:ctx.actor,p_session:null})).data).mapping;
            const m=await read();
            if(!m||m.instance_id!==ojConfig().instance||m.student_id!==student.student_id)throw Error();
            const remote=await grantRequest('accounts/'+m.profile_id+'/mastery/?from_date='+from+'&until_date='+week,
              masteryPayload,{revision:m.grant_revision});
            const data=remote.data;
            if(data.profile_id!==m.profile_id||data.until_date!==week||data.from_date!==from||
              JSON.stringify(m)!==JSON.stringify(await read())||data.problems.some(p=>p.day<from||p.day>week))throw Error();
            const end=week+'T23:59:59.999+07:00';
            const v2=data.model_v2?evaluateShadow(data.model_v2,data.problems,data.openings??[],progress,targets,week,end):undefined;
            learners.push({id:student.student_id,rows:data.problems,scores:v2?.topics??buildTopicScores(data.problems,progress,week)});
          }
        }
      }catch{partial=true}
      for(const t of topics){
        decisions[t.ref]=partial?hold('Thiếu dữ liệu CSATOJ. Giữ nguyên mức hiện tại.'):
          weeklyDecision(t,week,source.tasks,learners,ctx.size,ctx.goals[t.ref]??0);
      }
      await reviewWeekly(decisions);
      if(await rpc(id,{context:ctx,decisions}))done++;
    }catch{console.warn('Chưa lưu được kết quả tuần của một lớp. Sẽ kiểm tra lại.')}
  }
  return {week,done,total:classes.length};
}

const state=globalThis as typeof globalThis & {csatWeeklyTimer?:ReturnType<typeof setInterval>};
export function startWeeklyTargets(){
  if(state.csatWeeklyTimer)return;
  let busy=false,finished='';
  async function tick(){
    const now=new Date(),week=lastSunday(now);
    if(busy||finished===week)return;
    busy=true;
    try{
      const result=await runWeeklyTargets(now);
      if(result.done===result.total)finished=week;
      console.info('Mục tiêu tuần',week,result.done,'/',result.total);
    }catch{console.warn('Chưa chạy được lịch mục tiêu tuần. Sẽ thử lại.')}
    finally{busy=false}
  }
  state.csatWeeklyTimer=setInterval(tick,60000);
  state.csatWeeklyTimer.unref();
  void tick();
}
