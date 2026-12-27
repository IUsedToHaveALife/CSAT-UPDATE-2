'use client';
import { ClassReviewQueue } from './ClassReviewQueue';
import { LoadingStatus } from '@/components/ui/LoadingStatus';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { getVietnamMonthRange } from '@/lib/calendar';
import { monthSchema, type MonthlyRow } from '@/lib/learning';
const labels = { missing: 'Chưa viết', draft: 'Bản nháp', published: 'Đã gửi' };
export function MonthlyQueue({
  classId,
  initialMonth,
}: {
  classId?: string;
  initialMonth?: string;
}) {
  const [month, setMonth] = useState(
    monthSchema.safeParse(initialMonth).data ?? getVietnamMonthRange().startDate.slice(0, 7),
  );
  const [rows, setRows] = useState<MonthlyRow[]>([]);
  const [filter, setFilter] = useState('all');
  const [error, setError] = useState('');
  const [locked, setLocked] = useState(false);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    setRows([]);
    if (!monthSchema.safeParse(month).success) {
      setLoading(false);
      setError('Chọn tháng hợp lệ.');
      return;
    }
    const params = new URLSearchParams({ month });
    if (classId) params.set('class_id', classId);
    fetch('/api/learning?' + params, { signal: controller.signal, cache: 'no-store' })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error);
        if (classId && data.class?.class_id !== classId) throw new Error('Không tìm thấy lớp.');
        if (!controller.signal.aborted)
          setRows(classId ? data.queue.filter((r: MonthlyRow) => r.class_id === classId) : data);
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [classId, month]);
  const visible = rows.filter((r) => filter === 'all' || r.status === filter);
  return (
    <section className="space-y-5">
      {!classId && (
        <header>
          <h1 className="text-3xl font-black">Nhận xét tháng</h1>
          <p className="mt-3 text-sm leading-7 text-muted-foreground">
            Mỗi học sinh một nhận xét/tháng trong từng lớp.
          </p>
        </header>
      )}
      <div className="flex flex-wrap items-end gap-4">
        <label className="space-y-2 text-sm">
          Tháng nhận xét
          <input
            aria-label="Tháng nhận xét"
            type="month"
            value={month}
            disabled={locked}
            onChange={(e) => {
              const next = e.target.value;
              if (next === month) return;
              setLoading(true);
              setMonth(next);
              setFilter('all');
            }}
            className="block min-h-11 rounded-lg border bg-background px-3"
          />
        </label>
        <label className="space-y-2 text-sm">
          Trạng thái
          <select
            className="block min-h-11 rounded-lg border bg-background px-3"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          >
            <option value="all">Tất cả</option>
            {Object.entries(labels).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      {loading ? (
        <LoadingStatus>Đang tải danh sách…</LoadingStatus>
      ) : error ? null : classId ? (
        <ClassReviewQueue
          key={month}
          rows={rows}
          month={month}
          filter={filter}
          classId={classId}
          replace={setRows}
          lock={setLocked}
        />
      ) : (
        <>
          <div className="grid grid-cols-3 gap-3">
            {Object.entries(labels).map(([key, label]) => (
              <div key={key} className="rounded-xl border bg-card p-3 sm:p-4">
                <strong className="text-2xl">{rows.filter((r) => r.status === key).length}</strong>
                <p className="mt-2 text-xs">{label}</p>
              </div>
            ))}
          </div>
          <div className="space-y-3">
            {visible.map((r) => (
              <div
                key={r.class_id + '-' + r.student_id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-xl border bg-card p-3 sm:p-4"
              >
                <div>
                  <strong>{r.student_name}</strong>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {!classId && r.class_name}
                  </p>
                  {!r.actionable && (
                    <p className="mt-2 text-xs text-amber-700">
                      Cần admin kiểm tra phân công hoặc tình trạng theo học.
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-xs">{labels[r.status]}</span>
                  {r.actionable && (
                    <Link
                      className="csat-btn text-xs"
                      href={
                        '/tutor/classes/' +
                        r.class_id +
                        '/students/' +
                        r.student_id +
                        '/review?month=' +
                        month
                      }
                    >
                      {r.status === 'published' ? 'Xem nhận xét' : 'Mở nhận xét'}
                    </Link>
                  )}
                </div>
              </div>
            ))}
          </div>
          {!!rows.length && !visible.length && <p role="status">Không có học sinh ở trạng thái này.</p>}
          {!rows.length && (
            <p className="rounded-xl border border-dashed p-6 text-sm">
              Chưa có học sinh với buổi học trong tháng đã chọn.
            </p>
          )}
        </>
      )}
    </section>
  );
}
