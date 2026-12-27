import { NextResponse } from 'next/server';
import { businessSession, businessError } from '@/lib/business-api';
import { PROGRAM_CODES } from '@/lib/class-programs';

export async function GET(request: Request) {
  const session = await businessSession('admin');
  if (session.response) return session.response;
  const code = new URL(request.url).searchParams.get('program');
  if (!PROGRAM_CODES.some(key => key === code)) {
    return NextResponse.json({ error: 'Mã chương trình không hợp lệ.' }, { status: 422 });
  }
  const { data, error } = await session.supabase.rpc('admin_program_catalog', { p_code: code });
  if (error) return businessError(error);
  return NextResponse.json(data, { headers: { 'Cache-Control': 'private, no-store' } });
}
