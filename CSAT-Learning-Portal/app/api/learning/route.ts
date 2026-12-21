import { NextResponse } from 'next/server';
import { z } from 'zod';
import { businessSession, businessError } from '@/lib/business-api';
import { portalRole } from '@/lib/auth-routing';
import { monthSchema, saveLearningSchema, type LearningWorkspace } from '@/lib/learning';
import { getReviewTag } from '@/lib/student-reviews';
const query = z.object({ class_id: z.string().uuid().optional(), month: monthSchema });
const json = (data: unknown) => NextResponse.json(data, { headers: { 'Cache-Control': 'private, no-store' } });
export async function GET(request: Request) {
  const session = await businessSession('staff'); if (session.response) return session.response;
  const parsed = query.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!parsed.success) return NextResponse.json({ error: 'Chọn lớp và tháng hợp lệ.' }, { status: 422 });
  const { class_id, month } = parsed.data;
  const { data, error } = class_id
    ? await session.supabase.rpc('learning_workspace', { p_class_id: class_id, p_month: month })
    : await session.supabase.rpc('learning_month_queue', { p_month: month });
  if (error) return businessError(error);
  if (class_id && portalRole(session.user) === 'tutor') {
    const workspace = data as LearningWorkspace;
    return json({
      class: workspace.class, sessions: workspace.sessions, queue: workspace.queue,
      records: workspace.records.filter(row => row.kind === 'session'),
    });
  }
  return json(data);
}
export async function POST(request: Request) {
  const session = await businessSession('staff', request); if (session.response) return session.response;
  const parsed = saveLearningSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 422 });
  const v = parsed.data;
  if (portalRole(session.user) === 'tutor') {
    const b = v.body;
    if (v.kind !== 'session' || b.curriculum || b.source_parts || b.source_snapshot || b.template_id ||
        b.program || b.format || b.stage_index !== null || b.goal || b.next_step || b.focus_tags.length)
      return NextResponse.json({ error: 'Gia sư chỉ có thể cập nhật nội dung buổi học tại đây.' }, { status: 403 });
  }
  if (new Set(v.body.focus_tags).size !== v.body.focus_tags.length || v.body.focus_tags.some(id => !['knowledge','skill'].includes(getReviewTag(id)?.group || '')))
    return NextResponse.json({ error: 'Chọn thẻ kiến thức hoặc kỹ năng trong danh mục.' }, { status: 422 });
  const { data, error } = await session.supabase.rpc('save_learning_record', {
    p_class_id: v.class_id, p_kind: v.kind, p_student_id: v.student_id, p_session_id: v.session_id,
    p_expected_revision: v.expected_revision, p_body: v.body, p_publish: v.publish,
  });
  if (error) return businessError(error);
  return json(data);
}
