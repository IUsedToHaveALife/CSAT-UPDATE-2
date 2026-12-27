import { NextResponse } from 'next/server';
import { z } from 'zod';
import { businessError, businessSession } from '@/lib/business-api';
const actions = ['create','archive','hard_delete','extend','edit_session','edit_sessions','change_tutor','update_csat_fee','update_student_fee',
  'rename_class','remove_student','add_sessions','cancel_sessions','set_status','enroll','drop_student','verify_attendance_fee','verify_session_roster'] as const;
const schema = z.object({ action: z.enum(actions), class_id: z.uuid().optional(), session_id: z.uuid().optional(),
  requestId: z.uuid().optional() }).passthrough();
export async function POST(request: Request) {
  const session = await businessSession('admin', request); if (session.response) return session.response;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Thao tác hoặc định danh không hợp lệ.' }, { status: 422 });
  const { action, class_id, requestId, ...details } = parsed.data;
  if (action === 'edit_sessions' || action === 'cancel_sessions') {
    const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
    const selection = z.object({ session_ids: z.array(z.uuid()).min(1).refine(ids => new Set(ids).size === ids.length) });
    const input = action === 'edit_sessions'
      ? selection.extend({ start_time: time.optional(), end_time: time.optional(), planned_content: z.string().trim().min(1).max(2000).optional() })
          .strict().refine(row => (row.start_time && row.end_time) ? row.start_time < row.end_time : !row.start_time && !row.end_time && !!row.planned_content)
      : selection.extend({ reason: z.string().trim().min(1).max(500).optional() }).strict();
    if (!input.safeParse(details).success) return NextResponse.json({ error: 'Danh sách, giờ học hoặc nội dung không hợp lệ.' }, { status: 422 });
  }
  let classId = class_id;
  if (!classId && action === 'edit_session' && details.session_id) {
    const found = await session.supabase.from('sessions').select('class_id').eq('session_id', details.session_id).single();
    if (found.error) return businessError(found.error);
    classId = found.data.class_id;
  }
  if (action !== 'create' && !classId) return NextResponse.json({ error: 'Thiếu lớp học.' }, { status: 422 });
  if (action === 'hard_delete') return NextResponse.json({ error: 'Lớp học được giữ lịch sử. Hãy dùng thao tác lưu trữ/kết thúc lớp.' }, { status: 409 });
  const mapped = action === 'archive' ? 'set_status' : action === 'remove_student' ? 'drop_student' : action;
  if (action === 'create') {
    const fee = z.number().int().min(0).lt(100000000);
    const creation = z.object({
      name: z.string().trim().min(1), tutor_id: z.uuid(),
      teaching_format: z.enum(['individual','group']),
      students: z.array(z.object({ student_id: z.uuid(), tuition_fee_per_session: fee })),
      csat_fee_per_session: fee, sessions: z.array(z.object({date:z.iso.date(),start_time:z.string(),end_time:z.string()})).min(1),
    }).safeParse(details);
    if (!creation.success) return NextResponse.json({error:'Kiểm tra tên lớp, gia sư, mức phí và ít nhất một buổi học.'},{status:422});
    if (creation.data.teaching_format === 'individual' && creation.data.students.length > 1)
      return NextResponse.json({error:'Lớp 1–1 chỉ nhận tối đa một học sinh.'},{status:422});
    const { data, error } = await session.supabase.rpc('create_class_with_learning', {p_data:details,p_request_id:requestId ?? crypto.randomUUID()});
    return error ? businessError(error) : NextResponse.json({...data,data:{class_id:data.class_id}});
  }
  const { data, error } = await session.supabase.rpc('manage_class', { p_action: mapped, p_class_id: classId ?? null,
    p_data: action === 'archive' ? { ...details, status: 'archived' } : details, p_request_id: requestId ?? crypto.randomUUID() });
  return error ? businessError(error) : NextResponse.json(data);
}
