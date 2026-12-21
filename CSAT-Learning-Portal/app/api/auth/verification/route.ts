import { NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { isSameOrigin } from '@/lib/parents';
import { createAdminClient } from '@/lib/supabase/service';
import { authAttemptKeys, readLoginBody } from '@/lib/login-security';
import { issueLoginVerification, loginCaptchaPresentation, prepareLoginVerification, requireLoginVerification, verifyLoginCaptcha } from '@/lib/login-captcha';

const schema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('status') }).strict(),
  z.object({ action: z.literal('verify'), captchaToken: z.string().min(1).max(2048), requestId: z.uuid() }).strict(),
]);
const reply = (body: object, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store', 'Vary': 'Cookie, X-CSAT-Login-Verification', ...(status === 429 ? { 'Retry-After': '900' } : {}) } });

function verificationFailure(error: string, code: string, status: number, stage: string, requestId: string) {
  console.warn('[CSAT login verification]', { requestId, stage, code });
  return reply({ error, code, stage, requestId }, status);
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return verificationFailure('Vui lòng mở trang đăng nhập chính thức của CSAT.', 'CSAT-ORIGIN', 403, 'origin-check', randomUUID());
  }
  const input = schema.safeParse(await readLoginBody(request));
  if (!input.success) return reply({ error: 'Yêu cầu xác minh không hợp lệ.' }, 422);
  const requestId = input.data.action === 'verify' ? input.data.requestId : randomUUID();
  let stage = input.data.action === 'status' ? 'bootstrap' : 'cookie-check';
  const failure = (error: string, code: string, status: number) => verificationFailure(error, code, status, stage, requestId);
  try {
    const presentation = loginCaptchaPresentation();
    if (!presentation.enabled) return reply({ verified: true });
    if (!presentation.siteKey) return failure('Chưa cấu hình được xác minh. Vui lòng liên hệ CSAT.', 'CSAT-CONFIG', 503);
    if (input.data.action === 'status') {
      const result = await requireLoginVerification(request);
      stage = 'bootstrap-cookie';
      const cookieReady = await prepareLoginVerification();
      return reply({ verified: result.ok, cookieReady, requestId, stage: 'bootstrap' });
    }
    // Require the bootstrap cookie before consuming the single-use Cloudflare token.
    if (!await issueLoginVerification(input.data.requestId)) return failure('Trình duyệt chưa lưu được cookie xác minh. Vui lòng cho phép cookie và thử lại.', 'CSAT-COOKIE', 409);
    stage = 'budget';
    const keys = authAttemptKeys(request, 'login-verification');
    const budget = await createAdminClient().rpc('consume_auth_attempt', { ...keys, p_identity: keys.p_source });
    if (budget.error) return failure('Dịch vụ xác minh đang gián đoạn. Vui lòng thử lại.', 'CSAT-SERVER', 503);
    if (!budget.data) return failure('Vui lòng chờ 15 phút trước khi thử lại.', 'CSAT-LIMIT', 429);
    stage = 'siteverify';
    const result = await verifyLoginCaptcha(input.data.captchaToken, 'login_page', fetch, input.data.requestId);
    if (!result.ok) {
      return failure(result.error, result.status === 503 ? 'CSAT-SITEVERIFY' : 'CSAT-REJECTED', result.status);
    }
    stage = 'issue-proof';
    return reply({ verified: true, proof: await issueLoginVerification(input.data.requestId) });
  } catch { return failure('Dịch vụ xác minh đang gián đoạn. Vui lòng thử lại hoặc gửi thông tin hỗ trợ cho CSAT.', 'CSAT-SERVER', 503); }
}
