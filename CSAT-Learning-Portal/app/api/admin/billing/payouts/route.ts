import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getVietnamDate } from '@/lib/calendar';
import { businessError, businessSession } from '@/lib/business-api';

const schema = z.object({
  requestId: z.uuid(), periodId: z.uuid(), tutorId: z.uuid(),
  paidOn: z.iso.date().refine(date => date >= '0001-01-01' && date <= getVietnamDate()).optional(),
  note: z.string().trim().max(160).optional(),
  reference: z.string().trim().min(1).max(200),
  amount: z.number().positive().lt(1e12).refine(value => Number(value.toFixed(2)) === value),
  expectedBalance: z.number().positive(),
}).strict().refine(p => p.paidOn !== undefined || p.note === undefined);

export async function POST(request: Request) {
  const session = await businessSession('admin', request);
  if (session.response) return session.response;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Kiểm tra lại kỳ lương, số tiền, ngày thực chi, ghi chú và mã giao dịch.' }, { status: 422 });
  const p = parsed.data;
  const { data, error } = await session.supabase.rpc('record_tutor_payout', {
    ...(p.paidOn ? { p_paid_on: p.paidOn, p_note: p.note || null } : {}),
    p_period_id: p.periodId, p_tutor_id: p.tutorId, p_amount: p.amount,
    p_expected_balance: p.expectedBalance, p_reference: p.reference, p_request_id: p.requestId,
  });
  return error ? businessError(error) : NextResponse.json(data);
}
