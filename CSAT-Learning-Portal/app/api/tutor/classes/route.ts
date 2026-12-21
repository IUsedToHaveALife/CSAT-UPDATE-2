import { NextResponse } from 'next/server';
import { z } from 'zod';
import { businessError, businessSession } from '@/lib/business-api';

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const scheduledSession = z.object({
  date: z.iso.date(),
  start_time: time,
  end_time: time,
}).strict();
const identity = z.object({
  class_id: z.uuid(),
  requestId: z.uuid(),
});
const student = z.object({
  name: z.string().trim().min(2).max(200),
  date_of_birth: z.iso.date().nullable().optional(),
  province: z.string().max(200).nullable().optional(),
  student_contact: z.string().max(2000).nullable().optional(),
  parent_number: z.string().max(20).nullable().optional(),
  parent_link: z.string().max(2000).nullable().optional(),
  parent_name: z.string().max(150).nullable().optional(),
  notes: z.string().max(2000).nullable().optional(),
}).strict();
const schema = z.discriminatedUnion('action', [
  identity.extend({
    action: z.literal('add_sessions'),
    sessions: z.array(scheduledSession).min(1),
  }).strict(),
  identity.extend({
    action: z.literal('cancel_sessions'),
    session_ids: z.array(z.uuid()).min(1), reason: z.string().trim().min(1).max(500).optional(),
  }).strict(),
  identity.extend({
    action: z.literal('extend'),
    start_date: z.iso.date(), end_date: z.iso.date(),
    schedule_configs: z.array(z.object({ dayOfWeek: z.number().int().min(0).max(6), start_time: time, end_time: time }).strict()).min(1).max(21),
  }).strict(),
  identity.extend({
    action: z.literal('set_program'),
    code: z.enum(['A','B','AB','C','AC','BC','ABC','E','K']),
    revision: z.number().int().positive(), reason: z.string().trim().min(5).max(500),
  }).strict(),
  identity.extend({
    action: z.literal('create_student'), student,
    tuition_fee_per_session: z.number().min(0).max(99999999.99),
  }).strict(),
]);

export async function POST(request: Request) {
  const session = await businessSession('tutor', request);
  if (session.response) return session.response;

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'Thao tác hoặc lịch học không hợp lệ.' }, { status: 422 });
  }
  const { action, class_id, requestId, ...details } = parsed.data;
  if (parsed.data.action === 'create_student') {
    const input = parsed.data;
    const result = await session.supabase.rpc('tutor_create_class_student', {
      p_class_id: class_id, p_data: input.student, p_fee: input.tuition_fee_per_session, p_request_id: requestId,
    });
    return result.error ? businessError(result.error) : NextResponse.json(result.data);
  }
  if (parsed.data.action === 'set_program') {
    const input = parsed.data;
    const result = await session.supabase.rpc('admin_set_class_program', {
      p_class_id: class_id, p_code: input.code, p_revision: input.revision, p_reason: input.reason,
    });
    return result.error ? businessError(result.error) : NextResponse.json({ revision: result.data });
  }
  const { data, error } = await session.supabase.rpc('manage_class', {
    p_action: action,
    p_class_id: class_id,
    p_data: details,
    p_request_id: requestId,
  });
  return error ? businessError(error) : NextResponse.json(data);
}
