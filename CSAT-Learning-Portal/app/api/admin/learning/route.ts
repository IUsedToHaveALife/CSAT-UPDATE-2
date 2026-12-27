import { NextResponse } from 'next/server';
import { z } from 'zod';
import { businessSession, businessError } from '@/lib/business-api';

function mailState() {
  return {
    emailConfigured: !!(
      process.env.RESEND_API_KEY &&
      process.env.CSAT_EMAIL_FROM &&
      process.env.APP_ORIGIN &&
      process.env.CSAT_EMAIL_REPLY_TO &&
      process.env.CRON_SECRET
    ),
    deliveryAllowed: process.env.VERCEL_ENV === 'production',
  };
}

const settings = z
  .object({
    action: z.literal('settings'),
    revision: z.number().int(),
    contact_label: z.string().trim().max(100),
    contact_url: z.union([z.literal(''), z.url().refine((u) => u.startsWith('https://'))]),
    admin_emails: z
      .array(z.email())
      .max(20)
      .refine((list) => new Set(list.map((x) => x.toLowerCase())).size === list.length),
    email_enabled: z.boolean(),
  })
  .strict();
export async function GET(request: Request) {
  const session = await businessSession();
  if (session.response) return session.response;
  const settingsQuery = session.supabase
    .from('parent_portal_settings')
    .select('revision,contact_label,contact_url,admin_emails,email_enabled')
    .single();
  const scope = new URL(request.url).searchParams.get('scope');
  if (scope === 'settings') {
    const result = await settingsQuery;
    return result.error
      ? businessError(result.error)
      : NextResponse.json(
          { settings: result.data, ...mailState() },
          { headers: { 'Cache-Control': 'private, no-store' } },
        );
  }
  const results = await Promise.all([
    scope === 'email' ? { data: undefined, error: null } : settingsQuery,
    scope === 'email'
      ? { data: undefined, error: null }
      : session.supabase.from('class_current_state').select('class_id,name,class_type').order('name'),
    session.supabase
      .from('review_email_outbox')
      .select(
        'outbox_id,month,kind,recipient,status,attempts,error_code,accepted_at,next_attempt_at,email_reconciliations(outcome,note,created_at)',
      )
      .order('created_at', { ascending: false })
      .limit(100),
  ]);
  // Curriculum rollout is independent of the optional email-operations migration.
  let emailOperationsReady = true;
  if (
    results[2].error &&
    ['PGRST200', 'PGRST204', 'PGRST205', '42703', '42P01'].includes(results[2].error.code)
  ) {
    emailOperationsReady = false;
    const legacy = await session.supabase
      .from('review_email_outbox')
      .select('outbox_id,month,kind,recipient,status,attempts,error_code')
      .order('created_at', { ascending: false })
      .limit(100);
    if (legacy.error) return businessError(legacy.error);
    results[2] = {
      ...legacy,
      data: legacy.data.map((row) => ({
        ...row,
        accepted_at: null,
        next_attempt_at: null,
        email_reconciliations: [],
      })),
    };
  }
  const error = results.find((r) => r.error)?.error;
  if (error) return businessError(error);
  return NextResponse.json(
    {
      settings: results[0].data,
      classes: results[1].data,
      emails: results[2].data,
      emailOperationsReady,
      ...mailState(),
    },
    { headers: { 'Cache-Control': 'private, no-store' } },
  );
}
export async function POST(request: Request) {
  const session = await businessSession('admin', request);
  if (session.response) return session.response;
  const parsed = settings.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    const field = parsed.error.issues[0].path[0];
    const error =
      field === 'admin_emails'
        ? 'Kiểm tra địa chỉ email, dòng trùng và giới hạn 20 địa chỉ.'
        : field === 'contact_url'
          ? 'Hãy dùng đường dẫn HTTPS hợp lệ.'
          : 'Vui lòng kiểm tra lại cấu hình.';
    return NextResponse.json({ error, field }, { status: 422 });
  }
  const v = parsed.data;
  if (v.email_enabled && (!v.admin_emails.length || !mailState().emailConfigured))
    return NextResponse.json(
      { field: 'admin_emails', error: 'Cần email Admin và cấu hình gửi trên máy chủ trước khi bật.' },
      { status: 422 },
    );
  const result = await session.supabase.rpc('admin_learning_settings', { p_action: v.action, p_data: v });
  return result.error ? businessError(result.error) : NextResponse.json({ ok: true, data: result.data });
}
