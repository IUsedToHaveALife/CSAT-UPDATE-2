'use client';
import { useState } from 'react';
import { useViewState } from '@/components/layout/ViewState';
import { useConfirm } from '@/components/ui/use-dialog';
import {
  describeEdge,
  issues,
  linkStatus,
  request,
  tabs,
  errorText,
  writeError,
  type Account,
  type Kind,
  type Row,
  type Snapshot,
} from './access-data';

export const field =
  'w-full min-w-0 rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground';
export const btn =
  'rounded-lg border bg-background px-3 py-2 text-sm font-medium hover:bg-secondary disabled:opacity-50';
export const primary =
  'rounded-lg bg-teal-800 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-900 disabled:opacity-50';
export const card = 'min-w-0 rounded-2xl border bg-card p-4 text-card-foreground sm:p-5';
export const notice = 'rounded-lg bg-amber-50 p-3 text-sm text-amber-950 dark:bg-amber-950 dark:text-amber-100';
const syncNote = 'Khi lưu, Portal sẽ đồng bộ quyền của tất cả lớp. Quyền cấp riêng được giữ nguyên.';
type Props = {
  data: Snapshot;
  lockedClass?: string;
  busy: boolean;
  wait: (v: boolean) => void;
  done: (s: Snapshot, message: string) => void;
  failed: (message: string) => void;
};
type Batch = {
  results: { owner: string; name: string; label: string; account?: string; error: string }[];
  token: string;
};

export function Bulk({ kind, data, busy, wait, done, failed }: Props & { kind: Kind }) {
  const [raw, change] = useViewState('oj.bulk.' + kind, ''),
    [reason, explain] = useViewState('oj.reason.' + kind, '');
  const [batch, set] = useState<Batch>(),
    [error, warn] = useState('');
  const rows = data.rows.filter((r) => r.kind === kind && r.active && !r.id);
  const valid = batch?.results.filter((x) => !x.error).length || 0;
  const lines = raw.trim() ? raw.trim().split(/\r?\n/) : [];
  function edit(value: string) {
    change(value);
    set(undefined);
    warn('');
  }
  async function submit(apply: boolean) {
    if (busy) return;
    wait(true);
    warn('');
    try {
      const entries = lines.map((line) => {
        const [owner, label, ...rest] = line.trim().split(/[\s,;]+/);
        return { owner, label: rest.length ? '' : label };
      });
      const next = await request({
        op: apply ? 'applyBatch' : 'checkBatch',
        kind,
        entries,
        version: data.version,
        token: batch?.token,
        reason,
      });
      if (apply && batch) {
        edit(lines.filter((_, i) => batch.results[i].error).join('\n'));
        explain('');
        done(
          next,
          'Đã lưu ' +
            valid +
            ' liên kết. ' +
            (next.pending ? 'Chờ OJ xác nhận.' : 'OJ đã xác nhận.') +
            (valid < lines.length ? ' Đã giữ các dòng bị bỏ qua để sửa.' : ''),
        );
      } else set(next);
    } catch (e) {
      if (apply) failed(writeError(e));
      else warn(errorText(e));
      set(undefined);
    } finally {
      wait(false);
    }
  }
  return (
    <fieldset disabled={busy} className="min-w-0 space-y-3">
      <p>{tabs[kind]} · Dán 1–100 dòng gồm mã hồ sơ Portal và tên đăng nhập OJ. Giữ nguyên các liên kết cũ.</p>
      <div className="flex flex-wrap gap-2">
        <button className={btn} onClick={() => edit(rows.map((r) => r.owner + '\t').join('\n'))}>
          Điền mã chưa liên kết
        </button>
        <button
          className={btn}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(rows.map((r) => r.owner + '\t' + r.name).join('\n'));
              warn('Đã sao chép mã và tên. Thay cột tên bằng tên đăng nhập trước khi dán.');
            } catch {
              warn('Trình duyệt chưa cho phép sao chép.');
            }
          }}
        >
          Sao chép mã và tên cho Excel
        </button>
      </div>
      <textarea
        aria-label="Danh sách liên kết"
        rows={batch ? 2 : 5}
        className={field + ' font-mono'}
        value={raw}
        onChange={(e) => edit(e.target.value)}
      />
      <button disabled={!lines.length || lines.length > 100} className={btn} onClick={() => submit(false)}>
        Kiểm tra danh sách
      </button>
      {lines.length > 100 && (
        <p role="alert">Đã nhập {lines.length} dòng. Hãy tách thành các lô tối đa 100 dòng.</p>
      )}
      {batch && (
        <>
          <h3 className="font-semibold">
            {valid}/{lines.length} dòng hợp lệ · Bỏ qua {lines.length - valid}
          </h3>
          {[true, false].map((skip) => (
            <div key={String(skip)}>
              {batch.results.map(
                (r, i) =>
                  !!r.error === skip && (
                    <p
                      key={i}
                      className={
                        'break-words border-b py-2 ' +
                        (skip ? 'text-amber-800 dark:text-amber-300' : 'text-teal-800 dark:text-teal-300')
                      }
                    >
                      {i + 1}. {r.name} → {r.label} {r.account} · {r.error || 'Hợp lệ'}
                    </p>
                  ),
              )}
            </div>
          ))}
          <p className="text-xs text-muted-foreground">{syncNote}</p>
          <label className="block">
            Lý do liên kết hàng loạt
            <input className={field} value={reason} onChange={(e) => explain(e.target.value)} maxLength={300} />
          </label>
          <div data-admin-actions>
            <button disabled={!valid || !reason.trim()} className={primary} onClick={() => submit(true)}>
              Xác nhận liên kết {valid} hồ sơ hợp lệ
            </button>
          </div>
        </>
      )}
      {error && <p role="status">{error}</p>}
    </fieldset>
  );
}

const blank = { label: '', reason: '', co: '', orgName: undefined as string | undefined, mode: '' };
export function AccessEditor({
  row,
  data,
  lockedClass,
  busy,
  wait,
  done,
  failed,
  audit,
}: Props & { row: Row; audit: (room: string) => void }) {
  const { confirm, ConfirmDialog } = useConfirm();
  const [draft, edit] = useViewState('oj.editor.' + row.owner, blank);
  const { label, reason, co, orgName, mode } = draft;
  const [preview, setPreview] = useState<Account>(),
    [message, notify] = useState('');
  const org = row.kind === 'class',
    job = data.jobs.find((j) => j.owner === row.owner);
  const { text, edges } = linkStatus(data, row);
  const removing = edges.some((e) => e.role === 'secondary' && e.person === co);
  const canBind = (row.active || org) && (!job || !!job.error);
  const modes = [
    ...(canBind
      ? [['bind', row.id ? 'Thay liên kết' : org ? 'Liên kết tổ chức có sẵn' : 'Liên kết tài khoản']]
      : []),
    ...(org && !row.id && canBind ? [['createOrg', 'Tạo tổ chức đóng']] : []),
    ...(row.id ? [['unlink', 'Gỡ liên kết']] : []),
    ...(org ? [['secondary', 'Gia sư đồng phụ trách']] : []),
  ];
  const current = modes.some(([k]) => k === mode) ? mode : '';
  function choose(mode: string) {
    edit({ ...draft, mode });
    notify('');
    setPreview(undefined);
  }
  async function run(op: string) {
    if (busy) return;
    const replace = op === 'bind' && row.id;
    if (
      (replace || op === 'unlink' || op === 'createOrg' || (op === 'secondary' && removing)) &&
      !(await confirm({
        title: replace
          ? 'Thay liên kết'
          : op === 'unlink'
            ? 'Gỡ liên kết'
            : op === 'createOrg'
              ? 'Tạo và liên kết'
              : 'Gỡ đồng phụ trách',
        description:
          op === 'createOrg'
            ? 'Tạo tổ chức đóng ' + label + ' cho ' + row.name + '?'
            : (op === 'secondary'
                ? 'Gỡ ' + data.rows.find((t) => t.owner === co)?.name + ' khỏi danh sách đồng phụ trách'
                : replace
                  ? 'Thay ' + row.label + ' bằng ' + preview?.label
                  : 'Gỡ ' + row.label) +
              ' · ' +
              row.name +
              '. Quyền cũ do Portal cấp có thể bị thu hồi ở các lớp liên quan.',
        confirmText: 'Xác nhận',
        variant: op === 'createOrg' ? 'default' : 'destructive',
      }))
    )
      return;
    wait(true);
    notify('');
    try {
      const next = await request({
        op,
        owner: row.owner,
        version: data.version,
        label: label.trim(),
        reason,
        id: preview?.id,
        issue: preview?.issue,
        ...(op === 'secondary'
          ? { tutor: co, add: !removing }
          : op === 'createOrg'
            ? { name: orgName?.trim() || row.name }
            : {}),
      });
      if (op === 'preview') {
        setPreview(next.account);
        return;
      }
      edit(blank);
      setPreview(undefined);
      const job = next.jobs.find((j: { owner: string }) => j.owner === row.owner);
      done(
        next,
        job
          ? job.error || 'Đang chờ tạo tổ chức.'
          : next.pending
            ? 'Đã lưu, chờ OJ xác nhận.'
            : 'Đã lưu. OJ đã xác nhận kết quả đồng bộ.',
      );
    } catch (e) {
      if (op === 'preview') notify(errorText(e));
      else failed(writeError(e));
      setPreview(undefined);
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <ConfirmDialog />
      <fieldset disabled={busy} className="min-w-0 space-y-3 text-sm [overflow-wrap:anywhere]">
        <div className="flex flex-wrap justify-between gap-2">
          <strong>
            {row.label && row.label + ' · '}
            {text}
          </strong>
          <a
            className="text-teal-800 underline dark:text-teal-300"
            href={'/admin/' + (org ? 'classes' : row.kind === 'student' ? 'students' : 'tutors') + '/' + row.owner}
          >
            {org ? 'Mở lớp học' : 'Mở hồ sơ'}
          </a>
        </div>
        <p className="text-xs text-muted-foreground">Mã hồ sơ · {row.owner}</p>
        {job && (
          <p className={notice}>
            {job.label} · {job.error || 'Chờ OJ xác nhận'}
          </p>
        )}
        {!!edges.length && (
          <details open={edges.length <= 3 && !current}>
            <summary className="cursor-pointer font-semibold">
              Phân công và ghi danh hiện tại ({edges.length})
            </summary>
            {edges.map((e) => {
              const d = describeEdge(data, e),
                link = org ? d.user : d.org;
              return (
                <div
                  className="flex flex-wrap justify-between gap-2 border-b py-2"
                  key={e.org + e.person + e.role}
                >
                  <span>
                    {link?.name} {link?.label && '(' + link.label + ')'} ·{' '}
                    {e.role === 'student' ? 'Học viên' : e.role === 'primary' ? 'Gia sư chính' : 'Đồng phụ trách'}{' '}
                    · {d.issue || (e.role === 'student' ? 'Đã là thành viên' : 'Đã có quyền quản trị')}
                    {d.manual ? ' · Cấp riêng' : ''}
                  </span>
                  {!org && (!lockedClass || lockedClass === e.org) && (
                    <button className="underline" onClick={() => audit(e.org)}>
                      Đối soát lớp {d.org?.name}
                    </button>
                  )}
                </div>
              );
            })}
          </details>
        )}
        {org && (
          <button className={btn} onClick={() => audit(row.owner)}>
            Đối soát quyền
          </button>
        )}
        <div className="flex flex-wrap gap-2">
          {modes.map(([key, name]) => (
            <button
              key={key}
              className={current === key ? primary : btn}
              aria-pressed={current === key}
              onClick={() => choose(key)}
            >
              {name}
            </button>
          ))}
        </div>
        {current && (
          <>
            {current === 'createOrg' && (
              <label className="block">
                Tên tổ chức
                <input
                  className={field}
                  value={orgName ?? row.name}
                  onChange={(e) => edit({ ...draft, orgName: e.target.value })}
                />
              </label>
            )}
            {(current === 'bind' || current === 'createOrg') && (
              <div className="flex flex-wrap items-end gap-2">
                <label className="min-w-0 flex-1">
                  {org ? 'Mã tổ chức trên OJ (slug)' : 'Username trên OJ'}
                  <input
                    className={field}
                    value={label}
                    onChange={(e) => {
                      edit({ ...draft, label: e.target.value });
                      setPreview(undefined);
                      notify('');
                    }}
                  />
                </label>
                {current === 'bind' && (
                  <button className={btn} disabled={!label.trim()} onClick={() => run('preview')}>
                    Kiểm tra
                  </button>
                )}
              </div>
            )}
            {preview && (
              <p className="rounded-lg bg-secondary p-3">
                {preview.label} · #{preview.id} {preview.name} · {issues[preview.issue] || 'Đủ điều kiện liên kết'}
                {preview.issue === 'group' && ' · Chưa cấp quyền quản trị.'}
              </p>
            )}
            {current === 'secondary' && (
              <select
                aria-label="Gia sư đồng phụ trách"
                className={field}
                value={co}
                onChange={(e) => edit({ ...draft, co: e.target.value })}
              >
                <option value="">Chọn gia sư</option>
                {data.rows
                  .filter(
                    (x) =>
                      x.kind === 'tutor' &&
                      ((row.active && x.active) ||
                        edges.some((e) => e.role === 'secondary' && e.person === x.owner)),
                  )
                  .map((x) => (
                    <option key={x.owner} value={x.owner}>
                      {x.name}
                    </option>
                  ))}
              </select>
            )}
            <label className="block">
              Lý do thay đổi
              <input
                maxLength={300}
                className={field}
                value={reason}
                onChange={(e) => edit({ ...draft, reason: e.target.value })}
              />
            </label>
            <p className="text-xs text-muted-foreground">{syncNote}</p>
            {message && (
              <p role="alert" className={notice}>
                {message}
              </p>
            )}
            <div data-admin-actions className="flex flex-wrap justify-end gap-2">
              <button className={btn} onClick={() => choose('')}>
                Quay lại
              </button>
              <button
                className={current === 'unlink' ? btn + ' text-destructive' : primary}
                disabled={
                  !reason.trim() ||
                  (current === 'secondary' && !co) ||
                  (current === 'createOrg' && !label.trim()) ||
                  (current === 'bind' && (!preview || !['', 'group'].includes(preview.issue)))
                }
                onClick={() => run(current)}
              >
                {current === 'secondary'
                  ? removing
                    ? 'Gỡ đồng phụ trách'
                    : 'Thêm đồng phụ trách'
                  : current === 'createOrg'
                    ? 'Tạo và liên kết'
                    : current === 'unlink'
                      ? 'Xác nhận gỡ liên kết'
                      : row.id
                        ? 'Xác nhận thay liên kết'
                        : 'Xác nhận liên kết'}
              </button>
            </div>
          </>
        )}
      </fieldset>
    </>
  );
}
