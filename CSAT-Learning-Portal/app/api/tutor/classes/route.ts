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
]);

export async function POST(request: Request) {
  const session = await businessSession('tutor', request);
  if (session.response) return session.response;

  const body = await request.json().catch(() => null);
  if (['create_student', 'add_student', 'enroll'].includes(body?.action)) {
    return NextResponse.json({ error: 'Chỉ quản trị viên được tạo hoặc thêm học sinh vào lớp.' }, { status: 403 });
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Thao tác hoặc lịch học không hợp lệ.' }, { status: 422 });
  }
  const { action, class_id, requestId, ...details } = parsed.data;
  const { data, error } = await session.supabase.rpc('manage_class', {
    p_action: action,
    p_class_id: class_id,
    p_data: details,
    p_request_id: requestId,
  });
  return error ? businessError(error) : NextResponse.json(data);
}
