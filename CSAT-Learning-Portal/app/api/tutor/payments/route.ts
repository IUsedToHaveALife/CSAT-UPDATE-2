import { NextResponse } from 'next/server';
import { z } from 'zod';
import { businessError, businessSession } from '@/lib/business-api';
import { amountOk } from '@/features/billing/money';

const invoice = z.object({
  payment_id: z.uuid(),
  student_name: z.string(),
  class_id: z.uuid(),
  class_name: z.string(),
  period: z.string(),
  due: z.iso.date().nullable(),
  amount: z.number(),
  balance: z.number(),
});
export type TutorInvoice = z.infer<typeof invoice>;

export async function GET() {
  const session = await businessSession('tutor');
  if (session.response) return session.response;
  const { data, error } = await session.supabase.rpc('tutor_payment_accounts');
  if (error) return businessError(error);
  const rows = z.array(invoice).safeParse(data);
  if (!rows.success) return NextResponse.json({ error: 'Chưa xác minh được hóa đơn.' }, { status: 503 });
  return NextResponse.json({ payments: rows.data }, { headers: { 'Cache-Control': 'private, no-store' } });
}

const receipt = z.strictObject({
  paymentId: z.uuid(),
  requestId: z.uuid(),
  expectedBalance: z.number().refine(amountOk),
});

export async function POST(request: Request) {
  const session = await businessSession('tutor', request);
  if (session.response) return session.response;
  const input = receipt.safeParse(await request.json().catch(() => null));
  if (!input.success) return NextResponse.json({ error: 'Chứng từ không hợp lệ.' }, { status: 422 });
  const { data, error } = await session.supabase.rpc('tutor_record_receipt', {
    p_payment_id: input.data.paymentId,
    p_request_id: input.data.requestId,
    p_expected_balance: input.data.expectedBalance,
  });
  return error ? businessError(error) : NextResponse.json(data);
}
