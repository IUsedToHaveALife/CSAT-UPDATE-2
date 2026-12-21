import 'server-only';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';

import { captchaPresentation, turnstileConfig, verifyTurnstile } from '@/lib/turnstile';

export const loginCaptchaPresentation = () => captchaPresentation('login_page');
export const verifyLoginCaptcha = (token: string | undefined, action: 'login_page', fetcher: typeof fetch = fetch, requestId?: string) =>
  verifyTurnstile(token, action, fetcher, requestId);

const bindingCookie = 'csat_login_binding';
export const loginVerificationHeader = 'X-CSAT-Login-Verification';
const bindingPattern = /^[a-f0-9]{64}$/;
const proofPattern = /^v1\.([a-f0-9-]{36})\.([a-f0-9]{64})$/;
const cookieOptions = () => ({ httpOnly: true, secure: process.env.VERCEL_ENV === 'production' || process.env.APP_ORIGIN?.startsWith('https:') || false, sameSite: 'strict' as const, path: '/' });

// Purpose separation: this key is never used as a Turnstile secret or an Auth token.
function signature(binding: string, nonce: string) {
  const value = turnstileConfig('login_page');
  const key = createHmac('sha256', value.secret).update('csat:login-verification:key:v1').digest();
  return createHmac('sha256', key).update(JSON.stringify(['v1', value.hostname, binding, nonce])).digest('hex');
}

export async function prepareLoginVerification() {
  const jar = await cookies();
  if (!bindingPattern.test(jar.get(bindingCookie)?.value || '')) {
    // Session cookie, host-only. Do not touch Supabase refresh/access cookies.
    jar.set(bindingCookie, randomBytes(32).toString('hex'), cookieOptions());
    return false;
  }
  return true;
}

export async function issueLoginVerification(requestId: string) {
  const binding = (await cookies()).get(bindingCookie)?.value || '';
  if (!bindingPattern.test(binding)) return null;
  return `v1.${requestId}.${signature(binding, requestId)}`;
}

export async function requireLoginVerification(request: Request) {
  const value = turnstileConfig('login_page');
  if (!value.enabled) return { ok: true } as const;
  if (!value.ready) return { ok: false, status: 503, error: 'Chưa xác minh được đăng nhập. Vui lòng thử lại hoặc liên hệ CSAT.' } as const;
  const proof = request.headers.get(loginVerificationHeader) || '';
  const match = proofPattern.exec(proof);
  const binding = (await cookies()).get(bindingCookie)?.value || '';
  if (match && bindingPattern.test(binding)) {
    const expected = signature(binding, match[1]);
    if (timingSafeEqual(Buffer.from(match[2], 'hex'), Buffer.from(expected, 'hex'))) return { ok: true } as const;
  }
  return { ok: false, status: 403, error: 'Vui lòng xác minh lại trước khi đăng nhập.', code: 'LOGIN_VERIFICATION_REQUIRED' } as const;
}

export async function clearLoginVerification() {
  (await cookies()).set(bindingCookie, '', { ...cookieOptions(), maxAge: 0 });
}
