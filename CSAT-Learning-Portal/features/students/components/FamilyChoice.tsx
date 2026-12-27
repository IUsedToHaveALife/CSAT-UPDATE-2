'use client';

import { useEffect, useState } from 'react';
import { findAccount, type Account } from '@/app/admin/parents/family';
import { ContactLink, contactUrl } from '@/components/ContactLink';
import { normalizeParentPhone, type StudentFamily } from '@/lib/parents';

type Mode = StudentFamily['mode'];
type Draft = {
  mode: Mode;
  phone: string;
  name: string;
  link: string;
  reason: string;
  match?: Account | null;
};

export function familyDraft(student?: {
  parent_opt_out: boolean;
  phone: string;
  parent: string;
  parent_link: string;
}): Draft {
  return {
    mode: student?.parent_opt_out ? 'none' : 'later',
    phone: student?.phone || '',
    name: student?.parent || '',
    link: student?.parent_link || '',
    reason: '',
  };
}

export function familyPayload(draft: Draft): StudentFamily | undefined {
  const { mode, match } = draft;
  if (mode !== 'link') return { mode };
  const phone = normalizeParentPhone(draft.phone);
  if (!phone || match === undefined || !draft.reason.trim()) return;
  if (match) {
    if (!match.active || match.phone !== phone) return;
    return { mode, phone, parentId: match.parent_id, revision: match.revision, reason: draft.reason.trim() };
  }
  const link = contactUrl(draft.link)?.href;
  if (draft.link.trim() && (!link || link.length > 2000)) return;
  const contact = { mode, phone, name: draft.name.trim() || 'Phụ huynh', link } as const;
  return { ...contact, reason: draft.reason.trim() };
}

export function FamilyChoice({
  draft,
  update,
  disabled = false,
}: {
  draft: Draft;
  update: React.Dispatch<React.SetStateAction<Draft>>;
  disabled?: boolean;
}) {
  const { mode, match } = draft;
  const phone = normalizeParentPhone(draft.phone);
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    if (mode !== 'link' || !phone || match !== undefined) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const result = await findAccount('phone', phone);
        if (!cancelled)
          update((prev) =>
            normalizeParentPhone(prev.phone) === phone ? { ...prev, match: result ?? null } : prev,
          );
      } catch {
        if (!cancelled) setFailed(true);
      }
    }, 220);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [mode, phone, match, attempt, update]);
  function recheck() {
    setFailed(false);
    update((prev) => ({ ...prev, match: undefined, reason: '' }));
    retry((v) => v + 1);
  }
  const field = 'mt-1 block h-10 w-full min-w-0 rounded-lg border bg-background px-3 text-sm';
  return (
    <fieldset disabled={disabled} className="min-w-0 grid gap-3 border-t pt-3 text-sm">
      <div className={mode === 'link' ? 'grid gap-3 sm:grid-cols-2' : undefined}>
        <label className="block font-medium">
          Liên kết phụ huynh
          <select
            aria-label="Liên kết phụ huynh"
            className={field}
            value={mode}
            onChange={(e) => {
              setFailed(false);
              update({ ...draft, mode: e.target.value as Mode, match: undefined, reason: '' });
            }}
          >
            <option value="later">Liên kết sau</option>
            <option value="link">Liên kết phụ huynh</option>
            <option value="none">Không có nhu cầu</option>
          </select>
        </label>
        {mode === 'link' && (
          <label className="block font-medium">
            Số điện thoại phụ huynh
            <input
              className={field}
              required
              type="tel"
              maxLength={30}
              value={draft.phone}
              placeholder="0912 345 678"
              onChange={(e) => {
                setFailed(false);
                const next = e.target.value;
                const reset = phone && phone !== normalizeParentPhone(next);
                update({
                  ...draft,
                  phone: next,
                  ...(reset ? { name: '', link: '' } : {}),
                  match: undefined,
                  reason: '',
                });
              }}
            />
          </label>
        )}
      </div>
      {mode === 'none' && (
        <p className="text-xs text-muted-foreground">
          Không nhắc bổ sung phụ huynh. Có thể liên kết lại từ hồ sơ học sinh.
        </p>
      )}
      {mode === 'link' && (
        <>
          {draft.phone && !phone && <small>Nhập đủ số di động Việt Nam.</small>}
          {phone &&
            match === undefined &&
            (failed ? (
              <div role="alert">
                Không tra cứu được.{' '}
                <button type="button" onClick={recheck}>
                  Thử lại
                </button>
              </div>
            ) : (
              <p role="status">Đang kiểm tra số điện thoại…</p>
            ))}
          {match && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-muted p-3 [overflow-wrap:anywhere]">
              <strong>
                {match.display_name} · {match.phone}
              </strong>
              {match.contact_link && (
                <div>
                  <ContactLink value={match.contact_link} />
                </div>
              )}
              {match.active ? (
                <p className="order-last w-full text-xs">
                  Thêm học sinh vào gia đình này và giữ nguyên {match.parent_student_links.length} liên kết hiện
                  có.
                </p>
              ) : (
                <p role="alert">Hồ sơ đang khóa. Chọn liên kết sau hoặc mở khóa trong Hồ sơ phụ huynh.</p>
              )}
              <button type="button" onClick={recheck} className="ml-auto text-primary underline">
                Kiểm tra lại
              </button>
            </div>
          )}
          {match === null && (
            <>
              <p className="text-xs text-muted-foreground">
                Số chưa đăng ký. Hồ sơ phụ huynh sẽ được tạo khi lưu học sinh.
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <label>
                  Tên phụ huynh
                  <input
                    className={field}
                    maxLength={150}
                    value={draft.name}
                    placeholder="Phụ huynh"
                    onChange={(e) => update({ ...draft, name: e.target.value })}
                  />
                </label>
                <label>
                  Liên kết liên hệ (tùy chọn)
                  <input
                    className={field}
                    maxLength={2000}
                    inputMode="url"
                    value={draft.link}
                    placeholder="facebook.com/…"
                    onChange={(e) => update({ ...draft, link: e.target.value })}
                  />
                </label>
              </div>
              {draft.link.trim() &&
                (!contactUrl(draft.link) || (contactUrl(draft.link)?.href.length ?? 0) > 2000) && (
                  <p role="alert">Nhập liên kết hợp lệ hoặc để trống.</p>
                )}
            </>
          )}
          {(match === null || match?.active) && (
            <label className="block">
              Lý do và căn cứ xác minh
              <input
                className={field}
                required
                maxLength={300}
                value={draft.reason}
                onChange={(e) => update({ ...draft, reason: e.target.value })}
              />
            </label>
          )}
        </>
      )}
    </fieldset>
  );
}
