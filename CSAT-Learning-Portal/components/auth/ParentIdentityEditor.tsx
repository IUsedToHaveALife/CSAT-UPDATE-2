'use client';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
export function ParentIdentityEditor({
  parentId,
  identity,
  onSaved,
  onBusy,
  onDirty,
}: {
  onBusy?: (value: boolean) => void;
  onDirty?: (value: boolean) => void;
  parentId: string;
  identity: { auth_uid: string; state: string; revision: number } | null;
  onSaved: () => void;
}) {
  const [email, setEmail] = useState(''),
    [reason, setReason] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  async function change(blocked: boolean) {
    if (busy) return;
    setBusy(true);
    onBusy?.(true);
    setError('');
    try {
      let uid = identity?.auth_uid;
      if (!blocked && email.trim()) {
        const found = await fetch('/api/admin/parents?view=google&q=' + encodeURIComponent(email.trim()), {
          cache: 'no-store',
        });
        const data = await found.json();
        if (!found.ok || data.users?.length !== 1)
          throw new Error('Không tìm thấy tài khoản đã đăng nhập Google với email này.');
        uid = data.users[0].id;
      }
      if (!uid) throw new Error('Nhập email tài khoản Google đã đăng nhập.');
      const res = await fetch('/api/admin/parents/identity', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ parentId, authUid: uid, revision: identity?.revision ?? 0, reason, blocked }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setEmail('');
      setReason('');
      onBusy?.(false);
      onSaved();
    } catch (e) {
      onBusy?.(false);
      setError(e instanceof Error ? e.message : 'Chưa lưu được liên kết.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <details open className="rounded-lg border p-3">
      <summary className="cursor-pointer font-medium">
        Google: {identity ? (identity.state === 'active' ? 'Đã liên kết' : 'Đã khóa') : 'Chưa liên kết'}
      </summary>
      <div className="mt-4 space-y-3">
        <p className="text-sm">Chuyển quyền sẽ ngừng quyền của tài khoản cũ ngay khi lưu.</p>
        <label className="block text-sm">
          Email Google nhận quyền
          <Input
            className="mt-1 h-10"
            type="email"
            autoComplete="off"
            value={email}
            disabled={busy}
            onChange={(e) => {
              setEmail(e.target.value);
              onDirty?.(!!(e.target.value || reason));
            }}
            placeholder="Nhập khi chuyển tài khoản"
          />
        </label>
        <label className="block text-sm">
          Lý do
          <Input
            className="mt-1 h-10"
            required
            maxLength={2000}
            value={reason}
            disabled={busy}
            onChange={(e) => {
              setReason(e.target.value);
              onDirty?.(!!(e.target.value || email));
            }}
          />
        </label>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <div data-admin-actions className="flex flex-wrap justify-end gap-2 border-t">
          <Button
            type="button"
            disabled={busy || !reason.trim()}
            onClick={() => change(false)}
            className="h-10"
          >
            Xác nhận liên kết
          </Button>
          {identity && (
            <Button
              type="button"
              disabled={busy || !reason.trim()}
              onClick={() => change(true)}
              variant="destructive"
              className="h-10"
            >
              Khóa quyền
            </Button>
          )}
        </div>
      </div>
    </details>
  );
}
