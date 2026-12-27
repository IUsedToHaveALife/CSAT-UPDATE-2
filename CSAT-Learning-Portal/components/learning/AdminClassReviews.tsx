'use client';
import { useEffect, useState, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useConfirm } from '@/components/ui/use-dialog';
import { ReviewContent } from '@/components/reviews/ReviewContent';
import { reviewPeriodLabel } from '@/lib/student-reviews';
import { MonthReviewButton, followUp, type AdminReview } from './MonthReviewDialog';

export function AdminClassReviews({
  classId,
  className = '',
  month,
  refresh,
}: {
  classId: string;
  className?: string;
  month: string;
  refresh?: () => void;
}) {
  const [rows, setRows] = useState<AdminReview[]>([]),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [messages, setMessages] = useState<Record<string, string>>({});
  const [revision, reload] = useState(0);
  const [loading, setLoading] = useState(true);
  const keys = useRef(new Map<string, string>());
  const { confirm, ConfirmDialog } = useConfirm();
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    fetch('/api/admin/learning/reviews?' + new URLSearchParams({ class_id: classId, month }), {
      cache: 'no-store',
      signal: controller.signal,
    })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw Error(data.error);
        if (!controller.signal.aborted) setRows(data);
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [classId, month, revision]);
  function changed() {
    reload((n) => n + 1);
    refresh?.();
  }
  async function save(row: AdminReview, action: 'correction' | 'reassign_draft') {
    const message = messages[row.review_id] || '';
    if (
      !(await confirm({
        title: action === 'correction' ? 'Công bố đính chính' : 'Chuyển bản nháp cho gia sư hiện tại',
        description:
          action === 'correction'
            ? 'Nội dung đính chính sẽ hiển thị cùng nhận xét gốc cho phụ huynh. Lịch sử được giữ nguyên.'
            : 'Giữ nội dung nháp và ghi lại việc đổi người phụ trách. Gia sư hiện tại có thể tiếp tục hoàn thiện.',
        confirmText: 'Xác nhận',
        cancelText: 'Xem lại',
      }))
    )
      return;
    const signature = JSON.stringify([row.review_id, action, message]);
    const requestId = keys.current.get(signature) || crypto.randomUUID();
    keys.current.set(signature, requestId);
    setBusy(true);
    setError('');
    try {
      await followUp(action, row.review_id, requestId, message);
      setMessages((v) => ({ ...v, [row.review_id]: '' }));
      changed();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Chưa lưu được.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="space-y-3 rounded-2xl border bg-card p-3 sm:p-5">
      <ConfirmDialog />
      <h2 className="text-lg font-bold">Nhận xét và đính chính · {month}</h2>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error} <button onClick={() => reload((n) => n + 1)}>Tải lại</button>
        </p>
      )}
      {loading && <p role="status">Đang tải nhận xét…</p>}
      {rows.map((r) => {
        const label = (
          <>
            {r.student_name} · {reviewPeriodLabel(r)} ·{' '}
            {r.review_status === 'published' ? 'Đã gửi' : 'Bản nháp'} · {r.tutor_name}
          </>
        );
        if (r.review_period === 'month' && r.student_id)
          return (
            <div
              key={r.review_id}
              className="flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-sm"
            >
              <strong>{label}</strong>
              <MonthReviewButton
                label={r.review_status === 'draft' ? 'Xem nháp' : 'Xem nhận xét'}
                refresh={changed}
                target={{
                  id: r.review_id,
                  room: classId,
                  student: r.student_id,
                  month,
                  name: r.student_name,
                  className,
                }}
              />
            </div>
          );
        return (
          <details className="rounded-xl border p-4" key={r.review_id}>
            <summary className="cursor-pointer text-sm font-bold">{label}</summary>
            <div className="mt-4 space-y-4">
              <ReviewContent review={r} />
              {r.review_status === 'published' ? (
                <>
                  <label className="block space-y-2 text-sm">
                    Thông tin đính chính cho phụ huynh
                    <Textarea
                      maxLength={3000}
                      value={messages[r.review_id] || ''}
                      onChange={(e) => setMessages((v) => ({ ...v, [r.review_id]: e.target.value }))}
                    />
                  </label>
                  <Button
                    disabled={busy || !messages[r.review_id]?.trim()}
                    onClick={() => save(r, 'correction')}
                  >
                    Công bố đính chính
                  </Button>
                </>
              ) : (
                <Button variant="outline" disabled={busy} onClick={() => save(r, 'reassign_draft')}>
                  Chuyển nháp cho gia sư hiện tại
                </Button>
              )}
            </div>
          </details>
        );
      })}
      {!loading && !error && !rows.length && (
        <p className="text-sm text-muted-foreground">Chưa có nhận xét trong tháng đã chọn.</p>
      )}
    </section>
  );
}
