import { NextResponse } from 'next/server';
import { z } from 'zod';
import { businessError, businessSession } from '@/lib/business-api';
const earnings = z.object({
  periods: z.array(z.string()),
  totalTutorSalary: z.number().optional(),
  settlement: z.object({ paid: z.number(), offset: z.number() }).nullish(),
  sessions: z
    .array(
      z.object({
        session_id: z.uuid(),
        class_id: z.uuid(),
        class_name: z.string(),
        date: z.string(),
        start_time: z.string(),
        end_time: z.string(),
        net: z.number(),
        attended: z.number(),
        total: z.number(),
      }),
    )
    .optional(),
});

export async function GET(request: Request) {
  const session = await businessSession('tutor');
  if (session.response) return session.response;
  const period = new URL(request.url).searchParams.get('billingPeriod');
  const { data, error } = await session.supabase.rpc('tutor_billing_history', { p_period: period });
  if (error) return businessError(error);
  const result = earnings.safeParse(data);
  if (!result.success || (period !== null && (!result.data.sessions || result.data.totalTutorSalary == null))) {
    return NextResponse.json({ error: 'Chưa thể tải thu nhập. Vui lòng liên hệ CSAT.' }, { status: 503 });
  }
  return NextResponse.json(result.data, { headers: { 'Cache-Control': 'private, no-store' } });
}
