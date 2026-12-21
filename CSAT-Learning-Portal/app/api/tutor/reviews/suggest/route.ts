import {reviewMatch} from '@/lib/month-queue';
import type {Progress,LearningAssessment} from '@/lib/learning-progress';
import {classPractice,learningSignals} from '@/lib/month-sources';
import { anonymize, monthReview, type MonthEvidence } from '@/lib/month-review';
import { z } from 'zod';
import { authorize, databaseError, json } from '@/lib/review-access';
import { isSameOrigin } from '@/lib/parents';
import { getVietnamDate } from '@/lib/calendar';
import { getReviewTag, REVIEW_LEVELS, scopeSchema, validReviewScope } from '@/lib/student-reviews';
import { attendanceFacts, historyTopics, reviewRange, reviewReferences, shiftDay } from '@/lib/review-knowledge';
import { geminiDraft } from '@/lib/review-gemini';
import { reviewOJ } from '@/lib/review-oj';

const tag=z.object({tag_id:z.string().max(64),level:z.enum(['guided','independent','consolidate','transfer'])});
const schema=scopeSchema.extend({
  student_id:z.uuid(),class_id:z.uuid(),month:z.string().regex(/^20\d{2}-(0[1-9]|1[0-2])$/),
  action:z.enum(['suggest','rewrite','shorten']).optional(),notes:z.string().trim().max(3000).optional(),
  tags:z.array(tag.strict()).max(64),use_oj:z.boolean(),use_gemini:z.boolean(),
}).strict().refine(data=>validReviewScope(data,data.month));
function labels(tags:unknown) {
  const values=z.array(z.unknown()).safeParse(tags);
  if(!values.success)return [];
  return values.data.flatMap(input=>{
    const parsed=tag.safeParse(input);
    if(!parsed.success)return [];
    const item=getReviewTag(parsed.data.tag_id);
    const level=REVIEW_LEVELS.find(l=>l.id===parsed.data.level);
    return item && level && ['knowledge','skill'].includes(item.group)?[item.label+' — '+level.label]:[];
  });
}

export async function POST(request:Request) {
  if(!isSameOrigin(request))return json({error:'Yêu cầu không hợp lệ.'},403);
  const parsed=schema.safeParse(await request.json().catch(()=>null));
  if(!parsed.success)return json({error:'Kiểm tra lại kỳ và thẻ nhận xét.'},400);
  const input=parsed.data;
  const {class_id:classId,student_id:studentId,session_id:sessionId}=input;
  try{
    const access=await authorize(classId,studentId);
    if(access.response)return access.response;
    const db=access.supabase;
    const today=getVietnamDate();
    const range=reviewRange(input,today);
    if(range.days<1)return json({error:'Kỳ nhận xét chưa bắt đầu.'},400);
    const {action}=input;
    const clean=(value:string)=>anonymize(value,access.student.name);
    const notes=clean(input.notes??'');
    if(action && (input.review_period!=='month' || (action!=='suggest' && !notes)))return json({error:'Hãy nhập vài ý để AI hỗ trợ.'},400);
    const sessions=await db.from('sessions').select('session_id,date,start_time,end_time,status')
      .eq('class_id',classId).gte('date',sessionId?shiftDay(range.end,-180):action==='suggest'?range.previousStart:range.start)
      .lte('date',range.end).order('date',{ascending:false}).order('start_time',{ascending:false}).limit(200);
    if(sessions.error)return databaseError(sessions.error);
    const ended=(sessions.data??[]).filter(s=>s.status!=='cancelled' && Date.parse(s.date+'T'+s.end_time+'+07:00')<=Date.now());
    const index=ended.findIndex(s=>s.session_id===sessionId);
    if(sessionId && index<0)return json({error:'Chưa thể nhận xét buổi này.'},400);
    const ids=ended.slice(sessionId?index:0).map(s=>s.session_id);
    const attendance=ids.length?await db.from('attendance_current').select('session_id,status,student_id')
      .in('session_id',ids).eq('student_id',studentId):{data:[],error:null};
    if(attendance.error)return databaseError(attendance.error);
    const marked=new Map((attendance.data??[]).map(a=>[a.session_id,a.status]));
    if(sessionId && !marked.has(sessionId))return json({error:'Hãy điểm danh học sinh trước khi tạo gợi ý sau buổi học.'},422);
    const previousIds=action==='suggest'?ended.filter(s=>s.date<range.start&&marked.has(s.session_id)).map(s=>s.session_id):[];
    const priorSet=new Set(previousIds);
    const selected=ids.filter(id=>marked.has(id)&&!priorSet.has(id)).slice(0,sessionId?8:ids.length);
    const present=selected.filter(id=>marked.get(id)==='attended').length;
    const periodIds=sessionId?[sessionId]:selected;
    if(action){
      const attended=selected.filter(id=>marked.get(id)==='attended');
      const [lessons,sessionReviews,prior,practice,previousPractice,view]=await Promise.all([
        attended.length?db.from('learning_records').select('published').eq('class_id',classId)
          .eq('kind','session').in('session_id',attended):{data:[]},
        db.from('student_reviews').select('general_assessment,learning_attitude,logical_thinking,summary_done,summary_blocker,summary_next,session_id')
          .eq('class_id',classId).eq('student_id',studentId).eq('review_status','published')
          .eq('review_period','session').eq('month_year',input.month).order('period_start',{ascending:false}).limit(30),
        db.from('student_reviews').select('general_assessment,summary_done,summary_blocker,summary_next')
          .eq('class_id',classId).eq('student_id',studentId).eq('review_status','published')
          .eq('review_period','month').eq('month_year',range.previousStart.slice(0,7)).limit(1),
        input.use_oj?classPractice(studentId,classId,selected,range.start,range.end).catch(()=>null):null,
        input.use_oj && selected.length && previousIds.length?
          classPractice(studentId,classId,previousIds,range.previousStart,range.previousEnd).catch(()=>null):null,
        db.rpc('learning_progress_view',{p_student:studentId,p_class:classId}),
      ]);
      const facts:string[]=[];
      const history=(prior.data??[]).flatMap(historyTopics).slice(0,2);
      const evidence:MonthEvidence={topics:[],observations:[],history};
      if(selected.length){
        evidence.attendance={done:present,total:selected.length};
        facts.push('Có mặt '+present+'/'+selected.length+' buổi đã điểm danh.');
      }
      evidence.topics=(lessons.data??[]).map(r=>r.published?.title).filter(t=>typeof t==='string'&&t.trim()).slice(0,5).map(t=>clean(t).slice(0,100));
      if(evidence.topics.length)facts.push('Nội dung buổi đã tham gia: '+evidence.topics.join(', '));
      for(const row of (sessionReviews.data??[]).filter(r=>attended.includes(r.session_id)).slice(0,4)){
        const line=clean([row.general_assessment,row.learning_attitude,row.logical_thinking,row.summary_done,row.summary_blocker,row.summary_next].filter(Boolean).join(' '));
        if(line){
          facts.push('Nhận xét buổi học đã gửi: '+line.slice(0,320));
          if(line.length<=320&&!line.includes('[đã ẩn]'))evidence.observations.push(line);
        }
      }
      if(practice){
        const {homework,classwork,practiceDays}=practice;
        if(homework)facts.push('Bài về nhà của lớp trên OJ: đã nộp '+homework.attempted+'/'+homework.total+', làm đúng '+homework.done+'/'+homework.total+'.');
        if(classwork)facts.push('Bài trên lớp: làm đúng '+classwork.done+'/'+classwork.total+'.');
        Object.assign(evidence,{homework,classwork,practiceDays});
        if(homework&&previousPractice?.homework){
          evidence.previousHomework=previousPractice.homework;
          facts.push('Tháng trước, cùng lớp: làm đúng '+previousPractice.homework.done+'/'+previousPractice.homework.total+' bài về nhà. Số bài và độ khó có thể khác.');
        }
        if(practiceDays)facts.push('Có lượt nộp bài của lớp trong '+practiceDays+' ngày.');
      }
      if(history.length)facts.push('Tháng trước, chỉ dùng để đối chiếu: '+history.join('. '));
      const progress=view.data as Progress|null;
      if(!view.error && progress?.entries && progress.entries.every(entry=>entry.class_id===classId)){
        let report:LearningAssessment|undefined;
        if(action==='suggest' && input.use_oj && input.month===today.slice(0,7) && !process.env.GEMINI_API_KEY && selected.length){
          const {parentAssessment}=await import('@/lib/parent-assessment');
          report=await parentAssessment(studentId,access.actorId,progress,undefined,classId);
        }
        learningSignals(progress,report,classId,range.start,range.end,clean,evidence,facts);
      }
      const result=await monthReview(action,notes,evidence);
      // Compare only the authorized class and period. No peer name, ID or text leaves this endpoint.
      let duplicate:string|null|undefined;
      if('text' in result && result.text){
        const candidate=result.text;
        const roster=await db.from('class_students_current').select('student_id')
          .eq('class_id',classId).eq('status','active');
        const ids=(roster.data??[]).map(r=>r.student_id).filter(id=>id!==studentId);
        if(!roster.error){
          duplicate=null;
          // The local review service requires an exact student filter. Limit concurrent reads.
          for(let i=0;i<ids.length;i+=4){
            const peers=await Promise.all(ids.slice(i,i+4).map(id=>db.from('student_reviews')
              .select('general_assessment,review_status').eq('student_id',id)
              .eq('class_id',classId).eq('month_year',input.month).eq('review_period','month')));
            if(peers.some(group=>group.error))duplicate=undefined;
            const match=peers.flatMap(group=>group.data??[])
              .filter(row=>row.review_status==='draft'||row.review_status==='published')
              .map(row=>reviewMatch(candidate,row.general_assessment??'')).find(Boolean);
            if(match){duplicate=match;break;}
          }
        }
      }
      const after=await authorize(classId,studentId);
      if(after.response)return after.response;
      if(after.tutor.tutor_id!==access.tutor.tutor_id)return json({error:'Quyền nhận xét đã thay đổi.'},403);
      if(progress && !view.error){
        const check=await db.rpc('learning_progress_view',{p_student:studentId,p_class:classId});
        if(check.error||JSON.stringify(check.data)!==JSON.stringify(progress))return json({error:'Hồ sơ vừa thay đổi. Hãy tạo lại gợi ý.'},409);
      }
      return json({...result,facts,duplicate},result.error?(result.code==='conflict'?409:result.code?422:503):200);
    }
    const marks=periodIds.length?await db.from('attendance_current').select('student_id,status')
      .in('session_id',periodIds).limit(1000):{data:[],error:null};
    const group=marks.error?[]:marks.data??[];
    const enough=group.length<1000 && new Set(group.map(row=>row.student_id)).size>=5;
    const {facts,guidance}=attendanceFacts({present,absent:selected.length-present,current:sessionId?marked.get(sessionId):undefined,
      groupPresent:group.filter(row=>row.status==='attended').length,groupTotal:enough?group.length:0},!!sessionId);
    const current=labels(input.tags);
    facts.unshift(...current);
    if(input.tags.some(t=>t.level==='guided'||t.level==='consolidate'))guidance.push('Nêu phần cần hỗ trợ và một cách tự kiểm tra.');
    const previous=await db.from('student_reviews').select('month_year,period_start,review_period,review_tags,summary_done,summary_blocker,summary_next,general_assessment,learning_attitude,logical_thinking')
      .eq('class_id',classId).eq('student_id',studentId).eq('review_status','published')
      .lte('month_year',input.month).order('updated_at',{ascending:false}).limit(40);
    const history=(previous.data??[]).filter(r=>{
      if(r.review_period==='session')return r.period_start>=range.previousStart && r.period_start<=(sessionId?range.previousEnd:range.end);
      return r.review_period===input.review_period && (r.period_start??r.month_year+'-01')===range.previousStart;
    }).flatMap(r=>[...historyTopics(r),...labels(r.review_tags)]).slice(0,10);
    const lessons=periodIds.length?await db.from('learning_records').select('published').eq('class_id',classId)
      .eq('kind','session').in('session_id',periodIds):{data:[]};
    const titles=(lessons.data??[]).map(r=>r.published?.title).filter(Boolean);
    let note='';
    if(input.use_oj){
      const oj=await reviewOJ(studentId,sessionId,range).catch(()=>null);
      if(oj?.facts.length){facts.push(...oj.facts);guidance.push(...oj.guidance);}
      else note='Chưa đủ dữ liệu CSATOJ để đưa vào gợi ý.';
    }
    if(!facts.length)return json({error:'Chưa có dữ kiện trong kỳ. Hãy bổ sung thẻ có minh chứng hoặc tiếp tục viết tay.'},422);
    const references=reviewReferences([...current,...titles,...history,...guidance].join(' '));
    const evidence={facts,guidance,history,references};
    const recheck=await authorize(classId,studentId);
    if(recheck.response)return recheck.response;
    const generated=input.use_gemini?await geminiDraft(evidence):null;
    if(generated){
      const after=await authorize(classId,studentId);
      if(after.response)return after.response;
    }
    return json({evidence,summary:generated?.summary,note:[note,generated?.note].filter(Boolean).join(' ')});
  } catch {return json({error:'Chưa tạo được gợi ý. Bạn vẫn có thể viết tay.'},500);}
}
