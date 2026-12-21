import 'server-only';
import { getVietnamDate } from '@/lib/calendar';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/service';
import { ojConfig, OJError } from '@/lib/csat-oj-server';
import { ojContext } from '@/lib/oj-grants';
import { grantRequest } from '@/lib/oj-grants-server';
import { buildTopicScores, masteryPayload, publishedTopics } from '@/lib/oj-mastery';
import { familyModel } from '@/lib/student-model';
import { candidates } from '@/lib/learning-insights';
import { rankInsights } from '@/lib/insight-ranker';
import type { LearningAssessment, Progress } from '@/lib/learning-progress';

// Called with the fresh family view, before adding any derived assessment to it.
// Keep raw problems, submission times, help and browsing history on this server.
export async function parentAssessment(
  studentId: string, actorId: string, progress: Progress, closing?:{date:string;phase:string}, staffClass?:string, simulation?:Progress,
): Promise<LearningAssessment | undefined> {
  if (process.env.CSAT_OJ_MASTERY_ENABLED !== 'true') return;
  try {
    const parent = await createClient();
    const db = createAdminClient();
    async function context() {
      const result = await db.rpc('oj_account_context', { p_student: studentId, p_actor: actorId, p_session: null });
      if (result.error) throw new OJError('link_unavailable', 403);
      const ctx = ojContext.parse(result.data);
      const access = ctx.access as { state?: string; student_id?: string } | null;
      // Staff preview requires the authenticated class view and actor-scoped OJ grant.
      if (staffClass ? ctx.mapping?.student_id!==studentId : (access?.state !== 'active' || access.student_id !== studentId)) throw new OJError('link_unavailable', 403);
      return ctx;
    }
    if(staffClass){
      const check=await parent.rpc('learning_progress_view',{p_student:studentId,p_class:staffClass});
      if(check.error||JSON.stringify(check.data)!==JSON.stringify(progress))return;
    }
    const before = await context(), mapping = before.mapping;
    if (!mapping || mapping.student_id !== studentId || mapping.instance_id !== ojConfig().instance) return;

    const snapshot = JSON.stringify(progress);
    async function stillAuthorized() {
      const [current, after] = await Promise.all([
        parent.rpc('learning_progress_view', { p_student: studentId, p_class: staffClass??null }),
        context(),
      ]);
      return !current.error && JSON.stringify(current.data) === snapshot && JSON.stringify(after) === JSON.stringify(before);
    }

    const now=closing&&closing.date!==getVietnamDate(new Date())?new Date(closing.date+'T23:59:59.999+07:00'):new Date();
    const today=getVietnamDate(now);
    const from = getVietnamDate(new Date(now.getTime() - 55 * 86400000));
    const period = new URLSearchParams({ from_date: from, until_date: today });
    const path = 'accounts/' + mapping.profile_id + '/mastery/?' + period;
    const remote = await grantRequest(path, masteryPayload, { revision: mapping.grant_revision }).catch(async error => {
      if (error instanceof OJError && ['account_unavailable', 'revision_conflict', 'grant_revoked', 'grant_revision_mismatch'].includes(error.code)) {
        await db.rpc('oj_invalidate_account', { p_student: studentId, p_revision: mapping.revision });
      }
      throw error;
    });
    const { data, as_of: asOf } = remote;
    if (data.profile_id !== mapping.profile_id || data.from_date !== from || data.until_date !== today) return;
    if (!data.problems.length && !data.openings?.length && !data.model_v2 && !process.env.CSAT_COMPANION_DIR) return;
    if (getVietnamDate(new Date(asOf)) !== today&&!closing) return;
    const cutoff = Date.parse(asOf), start = Date.parse(from + 'T00:00:00+07:00');
    if (data.problems.some(r => r.last_attempt && (Date.parse(r.last_attempt) > cutoff
      || getVietnamDate(new Date(r.last_attempt)) !== r.day))) return;
    if (data.openings?.some(r => Date.parse(r.opened) < start || Date.parse(r.opened) > cutoff
      || (r.switched && Date.parse(r.switched) > cutoff))) return;
    if (!await stillAuthorized()) return;

    const base=staffClass&&simulation?simulation:progress;
    const visible=staffClass?{...base,entries:base.entries.filter(e=>e.published)}:base;
    const topics = buildTopicScores(data.problems, visible, today);
    const targets: Record<string, number> = {};
    for (const topic of publishedTopics(visible)) {
      targets[topic.ref] = Math.max(targets[topic.ref] ?? 0, topic.body.target);
    }
    const model = familyModel(data.model_v2,asOf,new Set(Object.keys(targets)),start);
    const choices = candidates(data.problems, targets, today, asOf, data.openings);
    if (!model && !choices.length && !Object.values(topics).some(t => t.count > 0)&&!process.env.CSAT_COMPANION_DIR) return;


    const store=async (key:string,codes?:string[])=>{
      const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key));
      const saved=await db.rpc('oj_insight_selection',{p_fingerprint:Buffer.from(digest).toString('hex'),p_codes:codes??null});
      return saved.error?null:saved.data;
    };
    const ranked = await rankInsights(choices,model,store);
    let shadow:LearningAssessment['shadow'];
    let next:ReturnType<typeof import('./assessment-shadow').evaluateShadow>;
    let update:Awaited<ReturnType<typeof import('./companion-local').familyUpdate>>;
    let save:(()=>Promise<void>)|undefined;
    const root=process.env.CSAT_SHADOW_LOCAL_DIR;
    if(root&&process.env.NODE_ENV==='development'&&/^http:\/\/127\.0\.0\.1:\d+$/.test(process.env.APP_ORIGIN??'')){
      const fallback={...ranked,topics,reliable:false,history:false,count:model?.n??0,recent:0};
      shadow=fallback;
      if(data.model_v2)try{
        const {localHistory}=await import('./assessment-history');
        const {evaluateShadow}=await import('./assessment-shadow');
        const history=await localHistory(root,[studentId,mapping.instance_id,mapping.profile_id,mapping.grant_id,mapping.grant_revision,mapping.revision],today);
        next=evaluateShadow(data.model_v2,data.problems,data.openings??[],visible,targets,today,asOf,history.previous);
        if(next){
          const selection=next.choices.length?await rankInsights(next.choices,undefined,store,true):ranked;
          shadow={...selection,topics:next.topics,reliable:true,history:!!history.previous,count:next.current.n,recent:next.recent};
          const snapshot=next.current;
          if(closing||!process.env.CSAT_COMPANION_DIR)save=()=>history.save(snapshot);
        }
      }catch{ console.warn('Chưa tính được thẻ thử nghiệm. Giữ đánh giá hiện tại.'); }
    }
    if(shadow&&process.env.CSAT_COMPANION_DIR){
      try{
        const {familyUpdate}=await import('./companion-local');
        const growth=staffClass?{error:true,data:null}:await parent.rpc('parent_growth',{p_student:studentId});
        update=await familyUpdate({periods:growth.error?undefined:growth.data,student:studentId,actor:actorId,mapping,progress:visible,rows:data.problems,next,shadow,date:today,from,now:now.getTime(),phase:closing?.phase});
      }catch{console.warn('Chưa đồng bộ đủ dữ liệu đồng hành. Tạm ẩn lời nhắc.')}
    }
    // A parent link, publication, tutor target or OJ connection can change while ranking.
    if (!await stillAuthorized()) return;
    if(!staffClass)await save?.().catch(()=>console.warn('Chưa lưu được mốc năng lực thử nghiệm.'));
    if(update&&shadow){
      if(!staffClass)await update.commit();
      shadow={...shadow,topics:update.adjustedTopics,items:update.quick};
    }
    let peer:LearningAssessment['peer'];
    if(process.env.CSAT_PEER_ENABLED==='true'&&!closing){
      try{
        const {contextualNotes}=await import('./small-cohorts');
        const result=await parent.rpc('learning_context',{p_student:studentId,p_class:staffClass??null});
        if(!result.error)peer=contextualNotes(result.data,data.problems,today);
      }catch{/* Peer comparisons are optional. */}
    }
    return { peer,items: ranked.items, source: ranked.source, asOf, topics, model, shadow,family:update?.view,exams:update?.exams,examRefs:update?.examRefs };
  } catch {
    // Optional enrichment must never substitute old results or prevent the family page from loading.
    return;
  }
}
