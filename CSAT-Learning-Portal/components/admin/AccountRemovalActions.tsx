'use client';

import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';

type Kind = 'student' | 'tutor' | 'parent';
type Pending = { kind: Kind; id: string; mode: 'archive' | 'hard'; requestId: string; revision?: number; operationId?: string };
const storageKey = 'csat.account-removals.v1';
const changedEvent = 'csat:account-removals';
const completionEvent = 'csat:account-removal-complete';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const activeRequests = new Map<string, Promise<void>>();

function pendingRemovals(): Pending[] {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(storageKey) || '[]');
    return Array.isArray(data) ? data.filter((p): p is Pending => p && ['student', 'tutor', 'parent'].includes(p.kind)
      && ['archive', 'hard'].includes(p.mode) && typeof p.id === 'string' && uuid.test(p.id)
      && typeof p.requestId === 'string' && uuid.test(p.requestId)
      && (p.operationId === undefined || typeof p.operationId === 'string' && uuid.test(p.operationId))
      && (p.revision === undefined || Number.isInteger(p.revision) && p.revision > 0)) : [];
  } catch { return []; }
}
function remember(pending: Pending, remove = false) {
  try {
    const others = pendingRemovals().filter(p => p.requestId !== pending.requestId);
    localStorage.setItem(storageKey, JSON.stringify(remove ? others : [...others, pending]));
  } catch { /* A failed storage write does not undo an already accepted request. */ }
  window.dispatchEvent(new Event(changedEvent));
}
function submitRemoval(pending: Pending): Promise<void> {
  const active = activeRequests.get(pending.requestId);
  if (active) return active;
  const request = executeRemoval(pending).finally(() => activeRequests.delete(pending.requestId));
  activeRequests.set(pending.requestId, request);
  return request;
}
async function executeRemoval(pending: Pending) {
  remember(pending);
  const plural = pending.kind === 'parent' ? 'parents' : pending.kind === 'student' ? 'students' : 'tutors';
  const body = pending.operationId ? { action: 'resume_removal', operationId: pending.operationId } : {
    action: pending.kind === 'parent' ? 'delete' : pending.mode === 'archive' ? 'archive' : 'hard_delete',
    [pending.kind === 'parent' ? 'parentId' : `${pending.kind}_id`]: pending.id,
    requestId: pending.requestId, ...(pending.revision !== undefined ? { revision: pending.revision } : {}),
  };
  const response = await fetch(`/api/admin/${plural}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await response.json();
  if (typeof data.operationId === 'string' && uuid.test(data.operationId)) {
    pending.operationId = data.operationId;
    remember(pending);
  }
  if (!response.ok || data.state !== 'complete') {
    if (response.status < 500 && !pending.operationId) remember(pending, true);
    throw new Error(data.error || 'Chưa hoàn tất thao tác. Chọn Thử lại để tiếp tục.');
  }
  remember(pending, true);
  window.dispatchEvent(new CustomEvent(completionEvent, { detail: { kind: pending.kind, message: data.message || 'Đã hoàn tất thao tác.' } }));
}

export function AccountRemovalActions({ kind, id, name, revision, archived = false, onComplete }: {
  kind: Kind; id: string; name: string; revision?: number; archived?: boolean; onComplete: () => void;
}) {
  const [mode, setMode] = useState<'archive' | 'hard'>('hard');
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const inFlight = useRef(false);
  const pending = useRef<Pending | null>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  function choose(next: 'archive' | 'hard', button: HTMLButtonElement) {
    trigger.current = button;
    pending.current = pendingRemovals().find(p => p.kind === kind && p.id === id && p.mode === next) ?? null;
    setMode(next); setError(''); setOpen(true);
  }
  async function submit() {
    if (inFlight.current) return;
    inFlight.current = true; setBusy(true); setError('');
    pending.current ??= { kind, id, mode, revision, requestId: crypto.randomUUID() };
    try {
      await submitRemoval(pending.current);
      pending.current = null; setOpen(false); onComplete();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chưa hoàn tất thao tác. Chọn Thử lại để tiếp tục.');
    } finally { inFlight.current = false; setBusy(false); }
  }
  const title = mode === 'archive' ? 'Lưu trữ' : 'Xóa hoàn toàn';
  return <>
    {kind !== 'parent' && <Button type="button" variant="outline" size="sm" disabled={busy || archived}
      onClick={event => choose('archive', event.currentTarget)}>Lưu trữ</Button>}
    <Button type="button" variant="destructive" size="sm" disabled={busy}
      onClick={event => choose('hard', event.currentTarget)}>Xóa hoàn toàn</Button>
    <Dialog open={open} onOpenChange={next => { if (!inFlight.current) setOpen(next); }}>
      <DialogContent showCloseButton={!busy} finalFocus={trigger}>
        <DialogHeader>
          <DialogTitle>{title} {name}?</DialogTitle>
          <DialogDescription>{mode === 'hard'
            ? kind === 'parent'
              ? 'Hồ sơ phụ huynh, liên kết và tài khoản đăng nhập Portal sẽ bị xóa vĩnh viễn, không thể khôi phục. Học sinh và dữ liệu học tập, tài chính của học sinh được giữ.'
              : kind === 'tutor'
                ? 'Hồ sơ, tài khoản đăng nhập và dữ liệu riêng của gia sư sẽ bị xóa vĩnh viễn, không thể khôi phục. Gỡ phân công và hủy các buổi chưa học sắp tới; giữ buổi đã học và dữ liệu dùng chung của lớp, học sinh.'
                : 'Hồ sơ và dữ liệu riêng của học sinh sẽ bị xóa vĩnh viễn. Giữ tài khoản gia đình. Không thể khôi phục; lịch sử và tổng báo cáo có thể thay đổi. Dữ liệu dùng chung của người khác được giữ.'
            : kind === 'student'
              ? 'Giữ hồ sơ và lịch sử học sinh, ngừng tham gia các buổi tương lai. Chỉ gỡ liên kết của học sinh này. Tài khoản gia đình được giữ lại.'
              : 'Giữ hồ sơ và lịch sử, khóa đăng nhập, gỡ phân công và hủy các buổi chưa học sắp tới.'}</DialogDescription>
        </DialogHeader>
        {busy && <p role="status">Đang xử lý…</p>}
        {error && <p role="alert" className="text-destructive">{error}</p>}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={busy} onClick={() => setOpen(false)}>Hủy</Button>
          <Button type="button" variant={mode === 'hard' ? 'destructive' : 'default'} disabled={busy} onClick={() => void submit()}>
            {busy ? 'Đang xử lý…' : error ? 'Thử lại' : title}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </>;
}

/** Remains visible after the target row disappears, including after a reload. Stores IDs only. */
export function AccountRemovalRecovery({ kind, onComplete }: { kind: Kind; onComplete: () => void }) {
  const [pending, setPending] = useState<Pending[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const inFlight = useRef(false);
  useEffect(() => {
    const refresh = () => setPending(pendingRemovals().filter(p => p.kind === kind));
    const completed = (event: Event) => {
      const detail = (event as CustomEvent<{ kind: Kind; message: string }>).detail;
      if (detail?.kind === kind) setMessage(detail.message);
    };
    refresh(); window.addEventListener(changedEvent, refresh); window.addEventListener('storage', refresh);
    window.addEventListener(completionEvent, completed);
    return () => { window.removeEventListener(changedEvent, refresh); window.removeEventListener('storage', refresh); window.removeEventListener(completionEvent, completed); };
  }, [kind]);
  async function retry(p: Pending) {
    if (inFlight.current) return;
    inFlight.current = true; setBusy(true); setMessage('Đang tiếp tục xử lý…');
    try { await submitRemoval(p); setMessage('Đã hoàn tất thao tác.'); onComplete(); }
    catch (err) { setMessage(err instanceof Error ? err.message : 'Chưa hoàn tất thao tác.'); }
    finally { inFlight.current = false; setBusy(false); }
  }
  if (!pending.length && !message) return null;
  return <section aria-label="Thao tác tài khoản chưa hoàn tất" className="rounded-lg border border-amber-500/50 p-4 space-y-3">
    {pending.length > 0 && <p>Thao tác đã ghi nhận hoặc chưa xác nhận xong. Chọn Thử lại để tiếp tục.</p>}
    {message && <p role="status">{message}</p>}
    {pending.map(p => <div key={p.requestId} className="flex flex-wrap items-center gap-3">
      <span className="text-sm">{p.mode === 'hard' ? 'Xóa hoàn toàn' : 'Lưu trữ'} · {p.requestId.slice(0, 8)}</span>
      <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => void retry(p)}>Thử lại</Button>
    </div>)}
  </section>;
}
