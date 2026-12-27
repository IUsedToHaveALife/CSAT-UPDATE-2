import { NextResponse } from 'next/server';
import { z } from 'zod';
import { businessError, businessSession } from '@/lib/business-api';
const content = z.object({
  course: z.uuid().nullable(), revision: z.number().int().nonnegative().nullable(), seq: z.number().int().nonnegative(),
  mode: z.enum(['teach','review','outside']), items: z.record(z.string().max(150), z.enum(['started','done'])),
  topics: z.array(z.string().max(10)).max(44), reason: z.string().max(500).default('')
}).refine(x => x.mode==='teach' ? x.topics.length>0 : !x.topics.length&&!Object.keys(x.items).length);
const schema = z.object({ focus: z.array(z.object({
  student:z.uuid(), distracted:z.boolean(), reason:z.string().trim().min(5).max(500)
})).optional(), content: content.optional(), sessionId: z.uuid(), attendanceData: z.array(z.object({
  session_id: z.uuid(), student_id: z.uuid(), status: z.enum(['attended','absent']),
  absence_reason: z.enum(['excused','unexcused','unknown']).optional(), notes: z.string().max(10000).optional().nullable()
}).strip()).min(1) });
export async function POST(request: Request) {
  const session = await businessSession('staff', request); if (session.response) return session.response;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success || parsed.data.attendanceData.some(a => a.session_id !== parsed.data.sessionId || (a.status !== 'absent' && a.absence_reason !== undefined)))
    return NextResponse.json({ error: 'Dữ liệu điểm danh không hợp lệ.' }, { status: 422 });
  if (!parsed.data.content && session.user.app_metadata.role !== 'admin')
    return NextResponse.json({ error: 'Cần xác nhận nội dung buổi học.' }, { status: 422 });
  const { data, error } = await session.supabase.rpc('take_attendance_safe', {
    p_session_id: parsed.data.sessionId, p_attendance_data: parsed.data.content ? {marks:parsed.data.attendanceData,content:parsed.data.content,...(parsed.data.focus?.length?{focus:parsed.data.focus}:{})} : parsed.data.attendanceData
  });
  return error ? businessError(error) : NextResponse.json(data);
}
