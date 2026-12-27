'use client';

import { useRef, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { getVietnamDate } from '@/lib/calendar';
import { postBusiness } from '@/lib/business-client';
import type { TutorPayout } from '../report';

type Props = {
  periodId: string; tutorId: string | null;
  ledger: { payouts: TutorPayout[]; paid: number; remaining: number };
  onUpdated: () => void;
};
const money = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 2 }) + ' ₫';

export function TutorPayoutLedger({ periodId, tutorId, ledger, onUpdated }: Props) {
  const [amount, setAmount] = useState('');
  const [paidOn, setPaidOn] = useState(() => getVietnamDate());
  const [note, setNote] = useState('');
  const [reference, setReference] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (lock.current) return;
    lock.current = true; setBusy(true); setError('');
    try {
      await postBusiness('/api/admin/billing/payouts', { periodId, tutorId, amount: Number(amount),
        paidOn, note: note.trim(), reference: reference.trim(), expectedBalance: ledger.remaining });
      setAmount(''); setReference(''); setPaidOn(getVietnamDate()); setNote(''); onUpdated();
    } catch (e) { setError(e instanceof Error ? e.message : 'Chưa ghi nhận được khoản chi.'); }
    finally { lock.current = false; setBusy(false); }
  }
  return <details className="border-t px-4 py-3 text-sm">
    <summary className="cursor-pointer">Đã chi {money(ledger.paid)} · {ledger.remaining < 0
      ? (ledger.paid + ledger.remaining < 0 ? 'Lương âm · Cần đối soát ' : 'Chi vượt sau điều chỉnh ') + money(-ledger.remaining) : 'Còn phải trả ' + money(ledger.remaining)}</summary>
    <ul className="mt-2 divide-y">
      {ledger.payouts.map(p => <li key={p.payout_id} className="break-words py-2">
        {p.paid_on ? 'Chi ngày ' + p.paid_on.split('-').reverse().join('/') : 'Chưa ghi ngày thực chi'} · {p.reference} · <strong>{money(p.amount)}</strong>
        {p.note && <p>{p.note}</p>}
        <p className="text-xs text-muted-foreground">Ghi sổ lúc {new Date(p.recorded_at).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}</p>
      </li>)}
    </ul>
    {tutorId && ledger.remaining > 0 && process.env.NEXT_PUBLIC_CSAT_LOCAL_LESSONS==='1'&&<a href={'/admin/billing?view=salary&focus='+periodId+':'+tutorId}>Ghi nhận thực chi →</a>}
    {tutorId && ledger.remaining > 0 && process.env.NEXT_PUBLIC_CSAT_LOCAL_LESSONS!=='1'&& <form onSubmit={submit}>
      <p className="text-muted-foreground">Chỉ ghi nhận khoản đã thanh toán bên ngoài. Portal không chuyển tiền.</p>
      <fieldset className="mt-2 flex flex-wrap items-end gap-2" disabled={busy}>
        <label>Số tiền đã chi (đồng)
          <Input type="number" required min="0.01" max={ledger.remaining} step="0.01" value={amount} onChange={e => setAmount(e.target.value)} />
        </label>
        <label>Ngày thực chi
          <Input type="date" required max={getVietnamDate()} value={paidOn} onChange={e => setPaidOn(e.target.value)} />
        </label>
        <label>Mã giao dịch hoặc phiếu chi
          <Input required maxLength={200} value={reference} onChange={e => setReference(e.target.value)} />
        </label>
        <label>Ghi chú (không bắt buộc)
          <Input maxLength={160} value={note} onChange={e => setNote(e.target.value)} />
        </label>
        <Button type="submit" disabled={!reference.trim() || busy}>{busy ? 'Đang lưu…' : 'Ghi nhận đã chi'}</Button>
      </fieldset>
      {error && <p role="alert" className="mt-2 text-destructive">{error}</p>}
    </form>}
  </details>;
}
