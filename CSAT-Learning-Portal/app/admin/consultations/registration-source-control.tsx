'use client';

import { useEffect, useRef, useState } from 'react';

type Source = { available: boolean; until?: string | null };
const control = 'min-h-11 rounded-xl border bg-background px-3 text-sm font-semibold disabled:opacity-50';
const formatter = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' });

export function RegistrationSourceControl({ requestId }: { requestId: string }) {
  const [source, setSource] = useState<Source | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [hours, setHours] = useState(24);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const saving = useRef(false);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch('/api/admin/consultations?source_status=' + requestId, { cache: 'no-store', signal: controller.signal });
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (!controller.signal.aborted) { setSource(data); setError(''); }
      } catch {
        if (!controller.signal.aborted) setError('Chưa tải được trạng thái nguồn gửi.');
      }
    }
    void load();
    return () => controller.abort();
  }, [requestId, refresh]);

  useEffect(() => {
    if (!source?.until) return;
    const timer = setTimeout(() => setRefresh(n => n + 1), Math.max(1000, Date.parse(source.until) - Date.now() + 1000));
    return () => clearTimeout(timer);
  }, [source]);

  async function save() {
    if (saving.current || !source?.available) return;
    saving.current = true;
    setBusy(true);
    try {
      const change = source.until ? { action: 'unblock', until: source.until } : { action: 'block', hours };
      const response = await fetch('/api/admin/consultations', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ request_id: requestId, ...change }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Chưa cập nhật được nguồn gửi.');
      setSource(data);
      setConfirm(false);
    } catch (e) { setError(e instanceof Error ? e.message : 'Chưa cập nhật được nguồn gửi.'); }
    finally { saving.current = false; setBusy(false); }
  }
  if (error) return <div role="alert" className="text-sm">{error} <button className={control} onClick={() => { setError(''); setSource(null); setConfirm(false); setRefresh(n => n + 1); }}>Tải lại trạng thái chặn</button></div>;
  if (!source?.available) return null;
  return <section aria-label="Chặn nguồn gửi" className="flex flex-wrap items-center gap-3 rounded-xl border p-4">
    {source.until ? <>
      <p role="status" className="text-sm">Đã chặn đến {formatter.format(new Date(source.until))} (giờ Việt Nam).</p>
      <button className={control} disabled={busy} onClick={() => void save()}>Gỡ chặn</button>
    </> : confirm ? <>
      <p className="w-full text-sm">Người dùng chung mạng cũng sẽ tạm thời không gửi được đơn mới.</p>
      <label className="text-sm">Thời hạn <select className={control} disabled={busy} value={hours} onChange={e => setHours(Number(e.target.value))}>
        <option value={24}>24 giờ</option><option value={168}>7 ngày</option>
      </select></label>
      <button className={control} disabled={busy} onClick={() => void save()}>Xác nhận chặn</button>
      <button className={control} disabled={busy} onClick={() => setConfirm(false)}>Hủy</button>
    </> : <button className={control} onClick={() => setConfirm(true)}>Chặn nguồn gửi</button>}
  </section>;
}
