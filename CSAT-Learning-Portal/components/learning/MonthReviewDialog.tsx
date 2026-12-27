'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { useConfirm } from '@/components/ui/use-dialog';
import { ReviewContent } from '@/components/reviews/ReviewContent';
import { ReviewHistory, savePeriodReview } from '@/features/students/components/PeriodReviewEditor';
import { type Data, post } from '@/features/students/components/studentModel';
import { reviewParagraph } from '@/lib/review-paragraph';
import type { StudentReview } from '@/lib/student-reviews';

const local = process.env.NEXT_PUBLIC_CSAT_LOCAL_LESSONS === '1';
type Info = {
  version: string;
  history: Data['reviews'][number]['history'];
  current_id: string | null;
  current_name: string | null;
  class_name: string;
  transferable: boolean;
};
export type AdminReview = StudentReview & { student_name: string; tutor_name: string };
type Target = {
  room: string;
  month: string;
  student: string;
  name: string;
  className: string;
  id: string | null;
  teacher?: string;
  check?: boolean;
  href?: string;
};
type Props = { target: Target; close: (changed: boolean) => void };
type Mode = 'view' | 'edit' | 'correction' | 'reassign_draft';

export async function followUp(
  action: 'correction' | 'reassign_draft',
  review_id: string,
  request_id: string,
  message: string,
) {
  const r = await fetch('/api/admin/learning/reviews', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, review_id, request_id, message }),
  });
  const data = await r.json();
  if (!r.ok) throw Error(data.error || 'Không thể lưu nhận xét.');
}

export function MonthReviewDialog({ target, close }: Props) {
  const { id, room, month, student } = target;
  const [detail, setDetail] = useState<{ review: AdminReview; info?: Info }>();
  const [error, fail] = useState('');
  const [revision, reload] = useState(0);
  const [notice, setNotice] = useState('');
  const [mode, setMode] = useState<Mode>('view');
  const [text, edit] = useState('');
  const [busy, lock] = useState(false);
  const { confirm, ConfirmDialog } = useConfirm();
  const retries = useRef(new Map<string, string>());
  const [changed, setChanged] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    const { signal } = controller;
    async function read() {
      const query = new URLSearchParams({ class_id: room, month, student_id: student, review_id: id! });
      const response = await fetch('/api/admin/learning/reviews?' + query, { cache: 'no-store', signal });
      const r = await response.json();
      if (!response.ok) throw Error(r.error || 'Chưa tải được nhận xét.');
      if (
        r.review_id !== id ||
        r.student_id !== student ||
        r.class_id !== room ||
        r.month_year !== month ||
        r.review_period !== 'month'
      )
        throw Error('Nhận xét không khớp với học sinh, lớp hoặc tháng.');
      const info = local
        ? await post<Info>({ op: 'review-info', id, room, student, month, version: r.updated_at })
        : undefined;
      if (!signal.aborted) setDetail({ review: r, info });
    }
    read().catch((e) => {
      if (!signal.aborted) fail(e.message);
    });
    return () => controller.abort();
  }, [id, room, student, month, revision]);
  useEffect(() => {
    panel.current?.scrollTo(0, 0);
    field.current?.focus({ preventScroll: true });
  }, [mode]);
  const r = detail?.review,
    info = detail?.info;
  const published = r?.review_status === 'published';
  const original = r
    ? reviewParagraph(
        r.general_assessment,
        r.summary_done,
        r.summary_blocker,
        r.summary_next,
        r.learning_attitude,
        r.logical_thinking,
      )
    : '';
  const dirty = mode !== 'view' && text !== (mode === 'edit' ? original : '');
  async function cancel(exit: boolean) {
    if (busy) return;
    if (
      dirty &&
      !(await confirm({
        title: 'Bỏ thay đổi chưa lưu?',
        description: 'Phần đang nhập sẽ bị mất.',
        cancelText: 'Tiếp tục soạn',
        confirmText: 'Bỏ thay đổi',
        variant: 'destructive',
      }))
    )
      return;
    if (exit) {
      close(changed);
      return;
    }
    setMode('view');
    edit('');
    fail('');
  }
  function begin(action: Mode) {
    setNotice('');
    fail('');
    edit(action === 'edit' ? original : '');
    setMode(action);
  }
  async function save() {
    if (!r || !id || busy || mode === 'view') return;
    const message = text.trim();
    const transfer = mode === 'reassign_draft';
    const title = transfer
      ? 'Chuyển bản nháp'
      : mode === 'correction'
        ? 'Công bố đính chính'
        : published
          ? 'Lưu nhận xét đã gửi'
          : 'Lưu bản nháp';
    lock(true);
    try {
      if (
        !(await confirm({
          title,
          description: (
            <>
              <strong>
                {target.name} · {info?.class_name || target.className} · {month}
              </strong>
              <br />
              {transfer ? (
                'Giữ nguyên bản nháp và chuyển cho ' + (info?.current_name || 'gia sư hiện tại') + '.'
              ) : (
                <>
                  <span>
                    {mode === 'correction'
                      ? 'Phụ huynh sẽ thấy đính chính cùng nhận xét.'
                      : published
                        ? 'Phụ huynh sẽ thấy nội dung mới sau khi lưu.'
                        : 'Bản nháp vẫn chỉ dành cho gia sư và Admin.'}
                  </span>
                  <span className="mt-3 block whitespace-pre-wrap text-foreground">{message}</span>
                </>
              )}
            </>
          ),
          cancelText: 'Xem lại',
          confirmText: transfer
            ? 'Chuyển nháp'
            : mode === 'correction'
              ? 'Công bố đính chính'
              : 'Lưu nhận xét',
        }))
      )
        return;
      fail('');
      if (mode === 'edit' && info) await savePeriodReview(student, id, info.version, message);
      else if (mode === 'correction' || transfer) {
        const signature = JSON.stringify([mode, message]);
        const key = retries.current.get(signature) || crypto.randomUUID();
        retries.current.set(signature, key);
        await followUp(mode, id, key, message);
      } else return;
      setChanged(true);
      setNotice(
        transfer ? 'Đã chuyển bản nháp.' : mode === 'edit' ? 'Đã lưu nhận xét.' : 'Đã công bố đính chính.',
      );
      setMode('view');
      edit('');
      setDetail(undefined);
      reload((v) => v + 1);
    } catch (e) {
      fail(e instanceof Error ? e.message : 'Chưa lưu được. Hãy thử lại.');
    } finally {
      lock(false);
    }
  }
  const teacher = info ? info.current_name : target.teacher;
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v) void cancel(true);
      }}
    >
      <DialogContent
        ref={panel}
        overlayClassName="z-[1050]"
        className="z-[1051] sm:max-w-xl"
        showCloseButton={!busy}
      >
        <DialogHeader>
          <DialogTitle>
            {target.name} · {info?.class_name || target.className}
          </DialogTitle>
          <DialogDescription>
            Tháng {month.slice(5)}/{month.slice(0, 4)} ·{' '}
            {!id ? 'Chưa viết' : r ? (published ? 'Đã gửi' : 'Bản nháp') : 'Đang mở nhận xét'}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          {notice && (
            <p role="status" className="font-medium text-emerald-700">
              {notice}
            </p>
          )}
          {error && (
            <p role="alert" className="text-destructive">
              {error}
            </p>
          )}
          {id &&
            !r &&
            (error ? (
              <Button
                variant="outline"
                onClick={() => {
                  fail('');
                  reload((v) => v + 1);
                }}
              >
                Tải lại
              </Button>
            ) : (
              <p role="status">Đang tải nhận xét…</p>
            ))}
          {(!id || r) && (
            <div className="rounded-lg bg-muted p-3">
              {(!id || info || teacher) && (
                <p>
                  Phụ trách · <strong>{teacher || 'Chưa phân gia sư'}</strong>
                </p>
              )}
              {r && (!info || r.tutor_id !== info.current_id) && (
                <p>Người viết · {r.tutor_name || 'Chưa cập nhật'}</p>
              )}
              {target.check && !changed && (
                <p className="text-amber-800">Kiểm tra phân công và tình trạng theo học trong lớp.</p>
              )}
              {!id && <p>Chưa có nhận xét tháng cho học sinh này.</p>}
              {r && !published && <p>Phụ huynh chưa thấy bản nháp này.</p>}
            </div>
          )}
          {r && mode === 'view' && (
            <>
              <ReviewContent review={r} />
              {info && <ReviewHistory history={info.history} />}
              {info && published && (
                <p className="text-xs leading-5 text-muted-foreground">
                  Sửa nhận xét sẽ thay nội dung phụ huynh đang thấy. Đính chính sẽ thêm thông tin bên cạnh
                  nhận xét hiện tại.
                </p>
              )}
            </>
          )}
          {mode === 'reassign_draft' && (
            <p>
              Chuyển bản nháp cho {info?.current_name || 'gia sư hiện tại'} để tiếp tục hoàn thiện. Nội dung
              và lịch sử được giữ lại.
            </p>
          )}
          {(mode === 'edit' || mode === 'correction') && (
            <label className="block space-y-2 font-medium">
              {mode === 'edit' ? 'Nhận xét' : 'Thông tin đính chính cho phụ huynh'}
              <textarea
                ref={field}
                className="block w-full rounded-lg border bg-background p-3 font-normal leading-6"
                rows={6}
                disabled={busy}
                maxLength={3000}
                value={text}
                onChange={(e) => edit(e.target.value)}
              />
              <span className="block text-right text-xs">{text.length}/3.000</span>
            </label>
          )}
        </div>
        <DialogFooter>
          {mode === 'view' ? (
            <>
              <Button variant="outline" disabled={busy} onClick={() => cancel(true)}>
                Đóng
              </Button>
              {!id && target.href && (
                <Link className="csat-btn" href={target.href}>
                  Mở lớp
                </Link>
              )}
              {info && (
                <Button variant={published ? 'outline' : 'default'} onClick={() => begin('edit')}>
                  Sửa nhận xét
                </Button>
              )}
              {published && <Button onClick={() => begin('correction')}>Thêm đính chính</Button>}
              {r && !published && (!info || info.transferable) && (
                <Button variant="outline" onClick={() => begin('reassign_draft')}>
                  Chuyển nháp
                </Button>
              )}
            </>
          ) : (
            <>
              <Button variant="outline" disabled={busy} onClick={() => cancel(false)}>
                Hủy
              </Button>
              <Button
                disabled={
                  busy ||
                  (mode !== 'reassign_draft' &&
                    (!text.trim() ||
                      text.length > 3000 ||
                      !dirty ||
                      (mode === 'edit' && text.trim() === original)))
                }
                onClick={save}
              >
                {mode === 'reassign_draft' ? 'Xác nhận chuyển' : 'Xem trước'}
              </Button>
            </>
          )}
        </DialogFooter>
        <ConfirmDialog />
      </DialogContent>
    </Dialog>
  );
}

export function MonthReviewButton({
  target,
  label,
  refresh,
}: {
  target: Target;
  label: string;
  refresh: () => void;
}) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  return (
    <>
      <Button
        id={target.href ? 'review-' + target.room + '-' + target.student : undefined}
        ref={trigger}
        className="min-h-10"
        size="sm"
        variant="outline"
        onClick={() => setOpen(true)}
      >
        {label}
      </Button>
      {open && (
        <MonthReviewDialog
          target={target}
          close={(changed) => {
            setOpen(false);
            trigger.current?.focus({ preventScroll: true });
            if (changed) refresh();
          }}
        />
      )}
    </>
  );
}
