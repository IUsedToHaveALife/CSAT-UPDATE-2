import 'server-only';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { businessSession, businessError } from '@/lib/business-api';
import { createAdminClient } from '@/lib/supabase/service';
import { ojConfig, OJError } from '@/lib/csat-oj-server';
import { grantRequest, grantErrorResponse } from '@/lib/oj-grants-server';
import { ojContext, ojSummary, ojOrganizations, ojContests, ojClassResults, ojDetailedResults, type OJActivity } from '@/lib/oj-grants';
import { practiceData, practiceLessons, practiceReport, reviewLessons, reviewPractice, type ReviewLink } from '@/lib/oj-practice';
const practiceContext = ojContext.extend({ lessons: practiceLessons, other:z.array(z.object({contest_id:z.number().int().positive()})).optional() });
const json = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } });
export async function readOJAccount(request: Request, parentOnly: boolean, reviewScope?:{classId:string;sessionIds:string[]}) {
  const auth = await businessSession(parentOnly ? 'parent' : 'staff'); if (auth.response) return auth.response;
  const actorId = auth.user.id;
  const staffClient=auth.supabase;
  try {
    const today = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10), currentYear = Number(today.slice(0, 4));
    const input = z.object({ student: z.uuid(), kind: z.enum(['summary', 'activity', 'organizations', 'contests', 'session', 'practice']).default('summary'),
      period: z.enum(['week', 'month', 'custom', 'all']).optional(),
      from: z.iso.date().optional(), until: z.iso.date().optional(),
      year: z.coerce.number().int().min(2000).max(currentYear).optional(),
      session: z.uuid().optional(), cursor: z.string().max(4096).optional(), contest: z.string().regex(/^[a-zA-Z0-9_-]{1,128}$/).optional() }).strict().parse(Object.fromEntries(new URL(request.url).searchParams));
    if (input.year !== undefined && input.kind !== 'activity') return json({ error: 'Năm chỉ áp dụng cho lịch hoạt động.' }, 422);
    const details = process.env.CSAT_OJ_DETAILS_ENABLED === 'true';
    if (input.kind === 'practice') {
      if (!details) return json({ error: 'Chưa bật báo cáo luyện bài chi tiết.' }, 404);
      if (!input.until || input.until > today || input.until < '2000-01-01'
        || (input.from && (input.from < '2000-01-01' || input.from > input.until))
        || (input.period === 'week' && (!input.from || new Date(input.from).getUTCDay() !== 1 || Date.parse(input.until) - Date.parse(input.from) > 6 * 86400000))
        || (input.period === 'month' && input.from !== input.until.slice(0, 8) + '01')
        || (input.period === 'all' && input.from)) return json({ error: 'Khoảng ngày không hợp lệ.' }, 422);
    } else if (input.from || input.until || input.period) return json({ error: 'Khoảng ngày chỉ dùng cho báo cáo luyện bài.' }, 422);
    if (parentOnly) {
      const access = await auth.supabase.rpc('parent_access');
      if (access.error || access.data?.state !== 'active' || (access.data.student_id !== input.student && !access.data.children?.some((c:{student_id:string})=>c.student_id===input.student))) return json({ error: 'Không có quyền xem học sinh.' }, 403);
    }
    if(parentOnly&&input.kind==='contests'){
      if(!details||input.contest||input.cursor||input.session)return json({error:'Chỉ xem cuộc thi gia sư đã gắn với buổi học.'},422);
      const {historyForParent}=await import('./contest-history-server');
      return json(await historyForParent(input.student,actorId,today));
    }
    const db = createAdminClient();
    async function context() {
      if (input.kind === 'practice') {
        const r = await db.rpc('oj_practice_context', { p_student: input.student, p_actor: actorId, p_until: input.until });
        if (r.error) throw r.error;
        const parsed=practiceContext.parse(r.data);
        if(!reviewScope)return parsed;
        const group=await staffClient.rpc('oj_grants_workspace',{p_class:reviewScope.classId,p_search:''});
        if(group.error)throw group.error;
        const links=(group.data.sessions as (ReviewLink & {session_id:string})[])
          .filter(s=>reviewScope.sessionIds.includes(s.session_id));
        if(links.length!==reviewScope.sessionIds.length)throw new OJError('invalid_response');
        const scoped=reviewLessons(parsed.lessons,links);
        if(scoped.length!==links.filter(s=>s.contest_ids.length).length)throw new OJError('invalid_response');
        return {...parsed,lessons:scoped,other:[]};
      }
      const r = await db.rpc('oj_account_context', { p_student: input.student, p_session: input.kind === 'session' ? input.session ?? null : null, p_actor: actorId });
      if (r.error) throw r.error;
      return { ...ojContext.parse(r.data), lessons: undefined,other:undefined };
    }
    const before = await context(), mapping = before.mapping;
    if (!mapping) return json({ connected: false });
    if (mapping.instance_id !== ojConfig().instance) throw new OJError('source_mismatch');
    const root = 'accounts/' + mapping.profile_id + '/';
    const options = { revision: mapping.grant_revision };
    let remote;
    let localData: unknown;
    let activity: OJActivity | null = null;
    try {
      if (input.kind === 'summary' || input.kind === 'activity') {
        // Reuse the documented summary filters; no new upstream endpoint.
        const range = input.year === undefined ? '' : '?' + new URLSearchParams({ from: `${input.year}-01-01T00:00:00+07:00`, until: `${input.year + 1}-01-01T00:00:00+07:00` });
        remote = await grantRequest(root + range, ojSummary, options);
        activity = remote.data.activity ?? null;
        if (activity && activity.end_date > today) throw new OJError('invalid_response');
        if (input.kind === 'activity' && input.year !== undefined && activity
          && (activity.start_date !== `${input.year}-01-01` || (input.year < currentYear ? activity.end_date !== `${input.year}-12-31` : !activity.end_date.startsWith(String(input.year) + '-')))) throw new OJError('invalid_response');
      }
      else if (input.kind === 'practice') {
        if (!before.lessons) throw new OJError('invalid_response');
        const contest_ids = [...new Set([...before.lessons.flatMap(s => s.contest_ids),...(before.other??[]).map(x=>x.contest_id)])];
        if(reviewScope&&!contest_ids.length)return json({connected:true,data:{review:null}});
        const body = { from_date: input.from ?? null, until_date: input.until, contest_ids };
        if (contest_ids.length > 1000 || Buffer.byteLength(JSON.stringify(body)) > 16384) throw new OJError('period_too_large', 422);
        remote = await grantRequest(root + 'practice/', practiceData, { ...options, body });
        if (remote.data.from_date !== body.from_date || remote.data.until_date !== body.until_date ||
            remote.data.contests.some(c => !contest_ids.includes(c.contest_id))) throw new OJError('invalid_response');
        localData = reviewScope ? {review:reviewPractice(remote.data,before.lessons)} : { report: practiceReport(remote.data, before.lessons, input.period,before.other) };
      }
      else if (input.kind === 'organizations') remote = await grantRequest(root + 'organizations/?' + new URLSearchParams({ limit: '20', ...(input.cursor ? { cursor: input.cursor } : {}) }), ojOrganizations, options);
      else if (input.kind === 'contests') remote = await grantRequest(root + 'contests/' + (input.contest ? encodeURIComponent(input.contest) + '/' : '') + '?' + new URLSearchParams({ mode: 'all', limit: '20', ...(input.cursor ? { cursor: input.cursor } : {}) }), ojContests, options);
      else {
        const visibleIds=parentOnly?before.contest_ids.filter(id=>before.contest_groups?.some(g=>g.contest_id===id)):before.contest_ids;
        if (!input.session || !visibleIds.length) return json({ connected: true, no_contests: true });
        if (!before.roster.some(r => r.profile_id === mapping.profile_id)) throw new OJError('link_unavailable', 409);
        const body = { contest_ids: visibleIds, roster_profile_ids: before.roster.map(r => r.profile_id), roster_complete: before.roster_complete,
          roster_grants: before.roster.map(r => ({ profile_id: r.profile_id, revision: r.revision })) };
        if (Buffer.byteLength(JSON.stringify(body)) > 16384) throw new OJError('invalid_roster', 422);
        remote = await grantRequest(root + 'class-results/', details ? ojDetailedResults : ojClassResults, { ...options, body });
        const returned = new Set(remote.data.contests.map(c => c.contest.contest_id));
        if ([...returned].some(id => !visibleIds.includes(id))) throw new OJError('invalid_response');
        localData = { ...remote.data, contest_groups: before.contest_groups?.filter(g => returned.has(g.contest_id)) ?? [] };
      }
    } catch (error) {
      if (error instanceof OJError && ['account_unavailable', 'revision_conflict', 'grant_revoked', 'grant_revision_mismatch'].includes(error.code)) {
        await db.rpc('oj_invalidate_account', { p_student: input.student, p_revision: mapping.revision });
      }
      throw error;
    }
    if (remote.data.account.profile_id !== mapping.profile_id) throw new OJError('invalid_response');
    if (JSON.stringify(before) !== JSON.stringify(await context())) return json({ error: 'Quyền hoặc liên kết vừa thay đổi. Vui lòng tải lại.', code: 'link_unavailable' }, 409);
    return json({ connected: true, as_of: remote.as_of, ...(details && input.kind === 'summary' ? { details: true } : {}),
      data: input.kind === 'activity' ? { account: remote.data.account, activity } : localData ?? remote.data });
  } catch (error) {
    if (error instanceof OJError) return grantErrorResponse(error);
    if (error instanceof z.ZodError) return json({ error: 'Dữ liệu kết nối không hợp lệ.' }, 422);
    return businessError(error);
  }
}
