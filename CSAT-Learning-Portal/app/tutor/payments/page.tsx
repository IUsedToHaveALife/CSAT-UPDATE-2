'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import type { TutorInvoice } from '@/app/api/tutor/payments/route';
import { TutorFinanceHeader } from '@/components/layout/TutorFinanceHeader';
import { useViewState } from '@/components/layout/ViewState';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useConfirm } from '@/components/ui/use-dialog';
import { Copy } from '@/features/billing/components/FundsControls';
import { reminderText, simplify, total } from '@/features/billing/funds';
import { formatVND } from '@/lib/utils';
import { formatDateVN } from '@/lib/format';

const endpoint = '/api/tutor/payments';
const code = (row: TutorInvoice) => 'HP' + row.payment_id.slice(-12).toUpperCase();

export default function TutorPayments() {
  const { confirm, ConfirmDialog } = useConfirm();
  const [rows, setRows] = useState<TutorInvoice[]>([]);
  const [room, setRoom] = useViewState('tuition-room', '');
  const [period, setPeriod] = useViewState('tuition-period', '');
  const [search, setSearch] = useViewState('tuition-search', '');
  const [pending, setPending] = useViewState('tuition-pending', false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const request = useRef<AbortController | null>(null);

  const load = useCallback(async () => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    setError('');
    try {
      const res = await fetch(endpoint, { cache: 'no-store', signal: controller.signal });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      if (!controller.signal.aborted) setRows(data.payments);
    } catch {
      if (!controller.signal.aborted) {
        setRows([]);
        setError('Chưa tải được hóa đơn. Hãy kiểm tra quyền phụ trách lớp và tải lại.');
      }
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const classId = new URL(window.location.href).searchParams.get('classId');
    if (classId) setRoom(classId);
    void load();
    return () => request.current?.abort();
  }, [load, setRoom]);

  async function collect(row: TutorInvoice) {
    if (busy || loading || row.balance <= 0) return;
    const ok = await confirm({
      title: 'Xác nhận đã thu học phí',
      description: (
        <span className="block space-y-2 break-words">
          <strong className="block text-foreground">{row.student_name} · {row.class_name}</strong>
          <span className="block">{row.period} · {code(row)}</span>
          <span className="block">Chỉ xác nhận khi bạn đã nhận đủ <strong className="text-foreground">{formatVND(row.balance)}</strong>.</span>
        </span>
      ),
      confirmText: 'Xác nhận đã thu',
    });
    if (!ok) return;
    setBusy(true);
    setNotice('');
    let failure = '';
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          paymentId: row.payment_id, requestId: crypto.randomUUID(), expectedBalance: row.balance,
        }),
      });
      const data = await res.json();
      if (res.ok && data.balance === 0) {
        setNotice('Đã thu ' + formatVND(row.balance) + ' của ' + row.student_name + ' · ' + row.period + '.');
      } else {
        failure = data.error || 'Chưa xác nhận được giao dịch. Kiểm tra lại số dư trước khi thu.';
      }
    } catch {
      failure = 'Mất kết nối. Kiểm tra lại số dư trước khi thu.';
    } finally {
      await load();
      if (failure) setError(failure);
      setBusy(false);
    }
  }

  const classes = new Map(rows.map(r => [r.class_id, r.class_name]));
  const periods = [...new Set(rows.map(r => r.period))];
  const query = simplify(search);
  const filtered = rows.filter(r => (!room || r.class_id === room) && (!period || r.period === period)
    && simplify(r.student_name + ' ' + code(r)).includes(query));
  const unpaid = filtered.filter(r => r.balance > 0);
  const visible = pending ? unpaid : filtered;
  const field = 'w-full min-w-0 rounded-lg border bg-background px-3 text-sm h-11';
  return (
    <div className="space-y-4">
      <TutorFinanceHeader active="payments" />
      <ConfirmDialog />
      <Card>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold">Học phí đã chốt</h2>
              <p className="text-sm text-muted-foreground">Chỉ gồm học sinh đang học trong lớp bạn phụ trách.</p>
            </div>
            <Button variant="outline" disabled={loading || busy} onClick={() => { setNotice(''); void load(); }}>
              <RefreshCw /> Tải lại
            </Button>
          </div>
          <div className="grid min-w-0 gap-2 sm:grid-cols-3">
            <select aria-label="Lớp học" className={field} value={room} onChange={e => setRoom(e.target.value)}>
              <option value="">Tất cả lớp</option>
              {room && !classes.has(room) && <option value={room}>Lớp chưa có hóa đơn</option>}
              {[...classes].map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select>
            <select aria-label="Kỳ học phí" className={field} value={period} onChange={e => setPeriod(e.target.value)}>
              <option value="">Tất cả kỳ</option>
              {period && !periods.includes(period) && <option value={period}>{period}</option>}
              {periods.map(p => <option key={p}>{p}</option>)}
            </select>
            <Input className="h-11" type="search" aria-label="Tìm học sinh hoặc mã hóa đơn" placeholder="Tên học sinh hoặc mã HP" value={search} onChange={e => setSearch(e.target.value)} />
          </div>
          {!loading && rows.length > 0 && (
            <div className="flex flex-wrap justify-between items-center gap-2">
              <strong>Còn thu {formatVND(total(unpaid, r => r.balance))} · {unpaid.length} hóa đơn</strong>
              <Button variant={pending ? 'default' : 'outline'} aria-pressed={pending} onClick={() => setPending(!pending)}>Chỉ hiện khoản còn thu</Button>
            </div>
          )}
          {notice && <p role="status" className="font-medium text-emerald-700 dark:text-emerald-400">{notice}</p>}
          {error && <p role="alert" className="text-destructive">{error}</p>}
          {loading || busy ? <p role="status">{busy ? 'Đang ghi nhận…' : 'Đang tải hóa đơn…'}</p>
            : !visible.length && !error && <p className="py-5 text-center text-muted-foreground">
              {!rows.length ? 'Chưa có hóa đơn đã chốt.' : pending && filtered.length ? 'Không còn khoản phải thu.' : 'Không có hóa đơn khớp bộ lọc.'}
            </p>}
          {!loading && !busy && <div className="divide-y">
            {visible.map(r => {
              const paid = Math.round((r.amount - r.balance) * 100) / 100;
              return (
                <article key={r.payment_id} className="grid gap-3 border-t py-4 first:border-t-0 sm:grid-cols-[1fr_auto] sm:items-center">
                  <div className="min-w-0 space-y-1 break-words">
                    <h3 className="font-semibold text-base">{r.student_name} · {r.class_name}</h3>
                    <p className="text-muted-foreground">{r.period} · {code(r)}{r.due && r.balance > 0 && ' · Hạn ' + formatDateVN(r.due)}</p>
                    <p>Học phí {formatVND(r.amount)} · Đã thu {formatVND(paid)}</p>
                  </div>
                  {r.balance > 0 ? <div className="space-y-2 sm:text-right">
                    <strong className="text-amber-700 dark:text-amber-400">Còn thu {formatVND(r.balance)}</strong>
                    <div className="flex flex-wrap items-center gap-2">
                      <Copy label="Sao chép lời nhắc" text={reminderText([{ ...r, paid, name: r.student_name, room: r.class_name, code: code(r) }])} />
                      <Button className="min-h-10" onClick={() => collect(r)}>Đánh dấu đã thu</Button>
                    </div>
                  </div> : <strong className={r.balance < 0 ? 'text-destructive' : 'text-emerald-700 dark:text-emerald-400'}>
                    {r.balance < 0 ? 'Cần hoàn ' + formatVND(-r.balance) : r.amount === 0 ? 'Không phải thu' : 'Đã thu đủ'}
                  </strong>}
                </article>
              );
            })}
          </div>}
        </CardContent>
      </Card>
    </div>
  );
}
