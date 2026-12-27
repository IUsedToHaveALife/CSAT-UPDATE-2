import { NextResponse } from 'next/server';
import { z } from 'zod';
import { businessSession, businessError } from '@/lib/business-api';
import { portalRole } from '@/lib/auth-routing';
import { monthSchema, type LearningWorkspace } from '@/lib/learning';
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
  return NextResponse.json({ error: 'Đã ngừng nhập nội dung tại đây. Hãy dùng mục Nhận xét tháng.' }, { status: 403 });
}
