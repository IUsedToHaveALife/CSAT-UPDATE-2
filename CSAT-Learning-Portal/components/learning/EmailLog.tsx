'use client';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { mailStatuses } from '@/lib/consultations';
import { EmailReconciliation, type Reconciliation } from './EmailReconciliation';

type Job = {
  outbox_id: string;
  month: string;
  kind: string;
  recipient: string;
  status: string;
  error_code: string | null;
  attempts: number;
  next_attempt_at?: string;
  email_reconciliations?: Reconciliation[];
};
export type LogData = { emails: Job[]; emailOperationsReady: boolean };
const labels: Record<string, string> = { ...mailStatuses, skipped: 'Bỏ qua' };
export function vnTime(date: string) {
  return new Date(date).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) + ' (VN)';
}

export function EmailLog({
  data,
  month,
  setMonth,
  error,
  loading,
  reload,
  onSaved,
}: {
  data?: LogData;
  month: string;
  setMonth: (m: string) => void;
  error: string;
  loading: boolean;
  reload: () => void;
  onSaved: () => Promise<void>;
}) {
  const [status, setStatus] = useState(''),
    [query, setQuery] = useState('');
  const emails = data?.emails ?? [];
  function matches(e: Job) {
    return (
      (!month || e.month === month) &&
      (!status || e.status === status) &&
      (e.recipient || '').toLowerCase().includes(query.trim().toLowerCase())
    );
  }
  const count = emails.filter(matches).length;
  return (
    <section className="min-w-0 space-y-4 rounded-2xl border bg-card p-4 shadow-sm sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold">Nhật ký email</h2>
        <Button className="min-h-11" variant="outline" onClick={reload} disabled={loading}>
          Tải lại nhật ký
        </Button>
      </div>
      <p className="text-muted-foreground">
        Lọc trong 100 thư gần nhất. Trạng thái tiếp nhận chưa xác nhận thư đã đến hộp thư.
      </p>
      <div className="grid items-end gap-3 md:grid-cols-[1fr_1.4fr_1.4fr_auto]">
        <label className="grid min-w-0 gap-1">
          Tháng đợt nhắc
          <Input className="min-h-11" type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
        </label>
        <label className="grid min-w-0 gap-1">
          Trạng thái
          <select
            aria-label="Trạng thái"
            className="min-h-11 min-w-0 w-full rounded-lg border bg-background px-2"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="">Tất cả trạng thái</option>
            {Object.entries(labels).map(([k, v]) => (
              <option value={k} key={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label className="grid min-w-0 gap-1">
          Người nhận
          <Input
            className="min-h-11"
            type="search"
            placeholder="Tìm theo email"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <Button
          className="min-h-11"
          variant="outline"
          onClick={() => {
            setMonth('');
            setQuery('');
            setStatus('');
          }}
        >
          Đặt lại
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-destructive">
          {error} {data && 'Đang hiển thị bản tải trước.'}
        </p>
      )}
      {loading && <p role="status">Đang tải nhật ký…</p>}
      {data && !data.emailOperationsReady && <p>Chỉ xem nhật ký. Cần nâng cấp công cụ email để đối chiếu.</p>}
      {data && !loading && !error && (
        <p role="status" className="text-muted-foreground">
          {count
            ? count + ' thư'
            : !emails.length
              ? 'Chưa phát sinh lượt gửi email.'
              : emails.length >= 100
                ? 'Không tìm thấy trong 100 thư gần nhất.'
                : 'Không có thư phù hợp.'}
        </p>
      )}
      <div className="divide-y">
        {emails.map((e) => (
          <details hidden={!matches(e)} key={e.outbox_id} className="min-w-0 py-1">
            <summary className="min-h-11 cursor-pointer py-3 [overflow-wrap:anywhere]">
              <span className="font-semibold">
                {e.month} · {e.kind === 'tutor' ? 'Gia sư' : 'Admin'} · {e.recipient || 'Thiếu email'}
              </span>
              <span className="ml-2 text-muted-foreground">{labels[e.status] || e.status}</span>
            </summary>
            <div className="space-y-2 rounded-xl bg-muted/40 p-3 [overflow-wrap:anywhere]">
              <p>
                Đã thử {e.attempts} lần{e.error_code && ' · ' + e.error_code}
              </p>
              {e.next_attempt_at &&
                e.status === 'failed' &&
                !e.email_reconciliations?.some((n) => n.outcome !== 'checked') && (
                  <p>Có thể thử lại từ {vnTime(e.next_attempt_at)}, nếu còn đủ điều kiện.</p>
                )}
              {data?.emailOperationsReady &&
                ['failed', 'manual_review', 'skipped'].includes(e.status) &&
                e.error_code !== 'already_completed' && (
                  <fieldset className="min-w-0" disabled={!!error || loading}>
                    <EmailReconciliation
                      kind="review"
                      id={e.outbox_id}
                      notes={e.email_reconciliations}
                      onSaved={onSaved}
                    />
                  </fieldset>
                )}
            </div>
          </details>
        ))}
      </div>
    </section>
  );
}
