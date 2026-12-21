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
    const sessions=await db.from('sessions').select('session_id,date,start_time,end_time,status')
      .eq('class_id',classId).gte('date',sessionId?shiftDay(range.end,-180):range.start)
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
    const selected=ids.filter(id=>marked.has(id)).slice(0,sessionId?8:ids.length);
    const present=selected.filter(id=>marked.get(id)==='attended').length;
    const periodIds=sessionId?[sessionId]:selected;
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
