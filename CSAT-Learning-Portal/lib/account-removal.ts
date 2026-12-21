import 'server-only';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { businessError } from './business-api';
import { createClient } from './supabase/server';
import { createAdminClient } from './supabase/service';
import { AVATAR_BUCKET } from './tutor-profile';

type Kind = 'student' | 'tutor' | 'parent';
type SessionClient = Awaited<ReturnType<typeof createClient>>;
type Operation = {
  requestId: string;
  kind: Kind;
  id: string;
  mode: 'archive' | 'hard';
  state: 'pending' | 'complete';
  authTargets: { uid: string; role: 'parent' | 'tutor'; action: 'delete' | 'ban' }[];
  avatarPaths: string[];
};
const resumeSchema = z.object({ action: z.enum(['resume_removal', 'removal_status']), operationId: z.uuid() }).strict();
const json = (body: unknown, status = 200) => NextResponse.json(body, {
  status, headers: { 'Cache-Control': 'private, no-store' },
});
function databaseError(error: { code?: string; message?: string }) {
  return ['PGRST202', '42883', '42P01', '42703'].includes(error.code ?? '')
    ? json({ code: 'REMOVAL_MIGRATION_REQUIRED', error: 'Database chưa có phiên bản lưu trữ/xóa mới. Cần cập nhật migration trước khi dùng chức năng này.' }, 503)
    : businessError(error);
}
const result = (op: Operation) => ({ operationId: op.requestId, kind: op.kind, mode: op.mode, state: op.state,
  message: op.state !== 'complete' ? 'Thao tác đã ghi nhận, chưa hoàn tất xử lý tài khoản.' :
    op.mode === 'archive' ? 'Đã lưu trữ và hoàn tất xử lý quyền đăng nhập.' : 'Đã xóa hoàn toàn hồ sơ và tài khoản đăng nhập liên quan.',
});

async function completeExternalRemoval(op: Operation) {
  if (op.state === 'complete') return json(result(op));
  try {
    const service = createAdminClient();
    if (op.avatarPaths.length) {
      const removed = await service.storage.from(AVATAR_BUCKET).remove(op.avatarPaths);
      if (removed.error) throw new Error('Storage');
    }
    for (const target of op.authTargets) {
      const found = await service.auth.admin.getUserById(target.uid);
      const missing = found.error?.code === 'user_not_found' || found.error?.status === 404;
      if (missing) continue;
      if (found.error || !found.data.user) throw new Error('Auth lookup');
      const metadata = found.data.user.app_metadata;
      const role = metadata?.role;
      const isParent = (role === 'parent' || role == null) &&
        (role === 'parent' || metadata?.provider === 'google' || metadata?.providers?.includes('google'));
      if (target.role === 'tutor' ? role !== 'tutor' : !isParent) {
        return json({ operationId: op.requestId, state: 'pending', code: 'ACCOUNT_REQUIRES_REVIEW',
          error: 'Quyền của tài khoản liên quan đã thay đổi. Cần admin đối soát trước khi tiếp tục.' }, 409);
      }
      const changed = target.action === 'ban'
        ? await service.auth.admin.updateUserById(target.uid, { ban_duration: '876000h' })
        : await service.auth.admin.deleteUser(target.uid, false);
      if (changed.error) throw new Error('Auth change');
      if (target.action === 'delete') {
        const check = await service.auth.admin.getUserById(target.uid);
        if (!(check.error?.code === 'user_not_found' || check.error?.status === 404)) throw new Error('Auth confirmation');
      }
    }
    const finished = await service.rpc('finish_account_removal', { p_request_id: op.requestId });
    if (finished.error || finished.data?.state !== 'complete') throw new Error('Database confirmation');
    return json(result({ ...op, state: 'complete' }));
  } catch {
    // The database operation has committed. Never report success or restart with a new target UID.
    return json({ operationId: op.requestId, state: 'pending', code: 'REMOVAL_PENDING',
      error: 'Đã ghi nhận thao tác nhưng chưa hoàn tất xử lý Auth/Storage. Chọn Thử lại để tiếp tục.' }, 503);
  }
}

/** Called only after the route has established an admin session and checked Origin. */
export async function accountRemoval(supabase: SessionClient, kind: Kind, body: unknown): Promise<NextResponse | null> {
  const action = body && typeof body === 'object' && 'action' in body ? body.action : undefined;
  if (action === 'resume_removal' || action === 'removal_status') {
    const parsed = resumeSchema.safeParse(body);
    if (!parsed.success) return json({ error: 'Mã thao tác không hợp lệ.' }, 422);
    const read = await supabase.rpc('account_removal_operation', { p_request_id: parsed.data.operationId });
    if (read.error) return databaseError(read.error);
    const op = read.data as Operation;
    if (!op || op.kind !== kind) return json({ error: 'Không tìm thấy thao tác phù hợp.' }, 404);
    return action === 'removal_status' ? json(result(op)) : completeExternalRemoval(op);
  }
  if (action === 'delete' && kind !== 'parent') {
    return json({ error: 'Tải lại trang và chọn Lưu trữ hoặc Xóa hoàn toàn.' }, 422);
  }
  if (action !== 'archive' && action !== 'hard_delete' && !(kind === 'parent' && action === 'delete')) return null;
  if (kind === 'parent' && action !== 'delete') return json({ error: 'Phụ huynh chỉ có thao tác Xóa hoàn toàn.' }, 422);
  const key = kind === 'parent' ? 'parentId' : `${kind}_id`;
  const parsed = z.object({ action: z.string(), [key]: z.uuid(), requestId: z.uuid(),
    revision: kind === 'tutor' ? z.number().int().positive().optional() : z.number().int().positive(),
  }).strict().safeParse(body);
  if (!parsed.success) return json({ error: 'Kiểm tra định danh, phiên bản và mã yêu cầu.' }, 422);
  const started = await supabase.rpc('admin_start_account_removal', {
    p_kind: kind, p_id: parsed.data[key], p_mode: action === 'archive' ? 'archive' : 'hard',
    p_request_id: parsed.data.requestId, p_revision: parsed.data.revision ?? null,
  });
  return started.error ? databaseError(started.error) : completeExternalRemoval(started.data as Operation);
}
