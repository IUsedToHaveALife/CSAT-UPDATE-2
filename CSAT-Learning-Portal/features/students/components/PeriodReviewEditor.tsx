import { useState } from 'react';
import { Pencil } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { post, type Data } from './studentModel';

import { reviewParagraph } from '@/lib/review-paragraph';
type Review = Data['reviews'][number];

export function PeriodReviewEditor({
  review,
  student,
  refresh,
}: {
  review: Review;
  student: string;
  refresh: () => void;
}) {
  const original = reviewParagraph(
    review.summary,
    review.done,
    review.blocker,
    review.next,
    review.attitude,
    review.logic,
  );
  const [draft, edit] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, fail] = useState('');
  const published = review.status === 'published';
  async function save() {
    if (!draft || busy) return;
    setBusy(true);
    fail('');
    try {
      await savePeriodReview(student, review.id, review.version, draft);
      edit(undefined);
      refresh();
    } catch (e) {
      fail((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="mt-3 space-y-3">
      {draft !== undefined ? (
        <fieldset disabled={busy} className="space-y-3">
          <label className="block text-sm font-medium">
            Nhận xét
            <textarea
              className="mt-1 block w-full rounded-lg border bg-background p-3 font-normal"
              rows={5}
              value={draft}
              maxLength={3000}
              onChange={(e) => edit(e.target.value)}
            />
          </label>
          {draft.length > 3000 && <p role="alert">Hãy rút gọn còn tối đa 3.000 ký tự.</p>}
          <div className="text-sm text-muted-foreground">
            {published
              ? 'Phụ huynh sẽ thấy nội dung mới sau khi lưu.'
              : 'Bản nháp vẫn chỉ dành cho gia sư và Admin.'}
          </div>
          {error && (
            <div role="alert" className="text-sm text-destructive">
              {error}
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              onClick={save}
              disabled={!draft.trim() || draft.length > 3000 || draft.trim() === original}
            >
              {busy ? 'Đang lưu…' : 'Lưu nhận xét'}
            </Button>
            <Button type="button" variant="outline" onClick={() => edit(undefined)}>
              Hủy
            </Button>
          </div>
        </fieldset>
      ) : (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            fail('');
            edit(original);
          }}
        >
          <Pencil size={14} />
          Sửa nhận xét
        </Button>
      )}
      <ReviewHistory history={review.history} />
    </div>
  );
}

export function savePeriodReview(student: string, id: string, version: string, draft: string) {
  return post({ op: 'review', id, student, version, text: [draft.trim(), '', '', '', '', ''] });
}

export function ReviewHistory({ history }: { history: Review['history'] }) {
  if (!history?.length) return null;
  return (
    <details className="text-sm">
      <summary className="cursor-pointer">Lịch sử chỉnh sửa ({history.length})</summary>
      {history.map((e) => (
        <div className="mt-2 border-t py-2 whitespace-pre-wrap [overflow-wrap:anywhere]" key={e.id}>
          <b>{e.author}</b> · {new Date(e.stamp).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}
          <div>Trước khi sửa · {reviewParagraph(...e.before) || 'Trống'}</div>
          <div>Sau khi sửa · {reviewParagraph(...e.after) || 'Trống'}</div>
        </div>
      ))}
    </details>
  );
}
