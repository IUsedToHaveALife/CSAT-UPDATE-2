import { NextResponse } from 'next/server';
import { z } from 'zod';
import { businessError, businessSession } from '@/lib/business-api';

export async function GET(_request: Request, context: { params: Promise<{ studentId: string }> }) {
  const session = await businessSession('tutor');
  let response: Response;
  if (session.response) response = session.response;
  else {
    const parsed = z.uuid().safeParse((await context.params).studentId);
    if (!parsed.success) response = NextResponse.json({ error: 'Mã học sinh không hợp lệ.' }, { status: 422 });
    else {
      const result = await session.supabase.rpc('student_detail', { p_student_id: parsed.data });
      const legacyProfile = result.data?.student && ('notes' in result.data.student || result.data.payments?.length);
      response = result.error?.code === 'PGRST202' || legacyProfile
        ? NextResponse.json({ error: 'Hồ sơ đầy đủ chưa được bật trên môi trường này. Vui lòng liên hệ CSAT.' }, { status: 503 })
        : result.error ? businessError(result.error) : NextResponse.json(result.data);
    }
  }
  response.headers.set('Cache-Control', 'private, no-store');
  response.headers.set('Vary', 'Cookie');
  response.headers.set('X-Robots-Tag', 'noindex, noarchive');
  return response;
}
