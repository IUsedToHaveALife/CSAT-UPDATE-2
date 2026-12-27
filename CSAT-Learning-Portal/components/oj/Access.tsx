'use client';
import { useEffect, useRef, useState } from 'react';
import { useConfirm } from '@/components/ui/use-dialog';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { useViewState } from '@/components/layout/ViewState';
import {
  tabs,
  request,
  stamp,
  accessPath,
  linkStatus,
  syncConfirmation,
  errorText,
  writeError,
  type Kind,
  type Snapshot,
} from './access-data';
import { Overview, Audit, Journal } from './AccessConsole';
import { AccessEditor, Bulk, btn, card, field, notice } from './AccessEditor';

export function ProfileAccess({
  owner,
  name,
  close,
  refresh,
}: {
  owner: string;
  name: string;
  close: () => void;
  refresh: () => void;
}) {
  const changed = useRef(false);
  const [busy, wait] = useState(false);
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (open || busy) return;
        close();
        if (changed.current) refresh();
      }}
    >
      <DialogContent overlayClassName="z-[1000]" className="z-[1001] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Tài khoản và quyền CSATOJ</DialogTitle>
          <DialogDescription>{name}</DialogDescription>
        </DialogHeader>
        <Access
          heading={name}
          key={owner}
          query={'?owner=' + encodeURIComponent(owner)}
          onBusy={wait}
          changed={() => {
            changed.current = true;
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
type Props = {
  query?: string;
  searchParams?: string;
  changed?: () => void;
  heading?: string;
  lockedClass?: string;
  onBusy?: (v: boolean) => void;
};
export function Access({ query, changed, heading, searchParams, lockedClass, onBusy }: Props) {
  const inline = !!query;
  const [inside, move] = useState(query);
  const q = new URLSearchParams(inside ?? searchParams);
  const [data, setData] = useState<Snapshot>(),
    [busy, setBusy] = useState(false),
    [message, notify] = useState(''),
    [retry, block] = useState('');
  const [generation, reload] = useState(0);
  const [lastLinks, rememberLinks] = useState('kind=student');
  const [terms, setTerms] = useViewState<Record<string, string>>('oj.search', {});
  const { confirm, ConfirmDialog } = useConfirm();
  const focus = useRef<{ el: HTMLElement; index: number } | null>(null);
  const owner = q.get('owner'),
    row = data?.rows.find((r) => r.owner === owner);
  const group = q.get('kind');
  const kind: Kind =
    group === 'class' || group === 'student' || group === 'tutor' ? group : row?.kind || 'student';
  const tab = q.get('view');
  const view = group
    ? 'links'
    : tab === 'audit' || tab === 'history' || tab === 'overview'
      ? tab
      : owner
        ? 'links'
        : 'overview';
  const scope = q.get('scope') || '',
    all = q.get('all') === '1',
    bulk = q.has('batch') && kind !== 'class';
  const search = terms[kind] || '';
  const room = q.getAll('class').length > 1 ? '' : q.get('class');
  const popup = owner !== null || bulk;
  function wait(v: boolean) {
    setBusy(v);
    onBusy?.(v);
  }
  useEffect(() => {
    let live = true;
    request({ op: 'read' })
      .then((s) => {
        if (live) {
          setData(s);
          block('');
        }
      })
      .catch((e) => {
        if (live) block(errorText(e));
      });
    return () => {
      live = false;
    };
  }, [generation]);
  function navigate(next: URLSearchParams, replace = false) {
    if (!inline && view === 'links' && !popup && !next.has('owner') && !next.has('batch'))
      rememberLinks(q.toString() || 'kind=student');
    if (inline) move('?' + next.toString());
    else window.history[replace ? 'replaceState' : 'pushState'](null, '', accessPath + '?' + next.toString());
  }
  function patch(values: Record<string, string | null>, replace = false) {
    const next = new URLSearchParams(q);
    for (const [key, value] of Object.entries(values))
      if (value === null) next.delete(key);
      else next.set(key, value);
    navigate(next, replace);
  }
  function open(id: string) {
    if (busy) return;
    notify('');
    if (document.activeElement instanceof HTMLElement)
      focus.current = {
        el: document.activeElement,
        index: Array.from(document.querySelectorAll('[data-oj-row]')).indexOf(document.activeElement),
      };
    patch({ owner: id, batch: null, view: view === 'overview' ? 'overview' : tab });
  }
  function close() {
    if (inline) {
      move(query);
      return;
    }
    const next = new URLSearchParams(q);
    next.delete('owner');
    next.delete('batch');
    if (!next.has('kind') && !next.has('view')) next.set('kind', kind);
    navigate(next, true);
    const last = focus.current;
    requestAnimationFrame(() => {
      const rows = document.querySelectorAll<HTMLElement>('[data-oj-row]');
      const target = last?.el.isConnected
        ? last.el
        : rows[Math.max(0, Math.min(last?.index ?? 0, rows.length - 1))] || document.getElementById('oj-title');
      target?.focus();
    });
  }
  function audit(id: string) {
    notify('');
    navigate(new URLSearchParams({ view: 'audit', class: lockedClass ?? id }));
  }
  function done(s: Snapshot, text: string) {
    changed?.();
    setData(s);
    notify(text);
    if (!inline && popup) close();
  }
  async function sync() {
    if (busy || !(await confirm(syncConfirmation))) return;
    wait(true);
    notify('');
    try {
      const s = await request({ op: 'sync' });
      done(
        s,
        s.pending
          ? 'Chưa xác nhận được quyền. Hệ thống sẽ thử lại.'
          : 'OJ đã xác nhận kết quả đồng bộ tất cả lớp.',
      );
    } catch (e) {
      block(writeError(e));
    } finally {
      wait(false);
    }
  }
  const props = {
    data: data!,
    lockedClass,
    busy,
    wait,
    done,
    failed: (text: string) => {
      changed?.();
      block(text);
    },
  };
  const fault = retry && (
    <div role="alert" className={notice}>
      {retry}{' '}
      <button
        className={btn}
        onClick={() => {
          block('');
          setData(undefined);
          reload((n) => n + 1);
        }}
      >
        Tải lại
      </button>
    </div>
  );
  const form = !data ? null : bulk ? (
    <Bulk key={kind + data.version} kind={kind} {...props} />
  ) : row ? (
    <AccessEditor key={row.owner + data.version} row={row} audit={audit} {...props} />
  ) : (
    <p role="alert">Không tìm thấy hồ sơ trong phạm vi đồng bộ.</p>
  );
  const active = data?.rows.filter((r) => all || r.active) || [];
  const list = (inline || view !== 'links' ? [] : active)
    .filter(
      (r) =>
        r.kind === kind &&
        [r.name, r.label, r.owner].join(' ').toLowerCase().includes(search.trim().toLowerCase()),
    )
    .map((r) => ({ r, status: linkStatus(data!, r) }))
    .filter(({ r, status }) =>
      scope === 'missing'
        ? !r.id
        : scope === 'partial'
          ? status.partial
          : scope === 'locked'
            ? status.code === 'locked'
            : scope === 'error'
              ? status.error
              : scope === 'ok'
                ? status.ok
                : scope === 'linked'
                  ? !!r.id
                  : true,
    );
  const Root = inline ? 'div' : 'main';
  return (
    <Root className={inline ? 'min-w-0 space-y-3' : 'mx-auto max-w-6xl space-y-4 pb-10 text-foreground'}>
      <ConfirmDialog />
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div>
          {!inline && (
            <>
              <p className="text-xs font-semibold uppercase tracking-widest text-teal-800 dark:text-teal-300">
                CSAT UPDATE 2 · Máy thử
              </p>
              <h1 id="oj-title" tabIndex={-1} className="mt-1 text-2xl font-bold">
                Thiết lập CSATOJ
              </h1>
            </>
          )}
          <p className="text-sm text-muted-foreground">
            {data?.checked ? 'Lần đồng bộ gần nhất · ' + stamp(data.checked) : 'Chưa có xác nhận từ OJ'}
          </p>
        </div>
        {inline ? (
          inside !== query && (
            <button disabled={busy} className={btn} onClick={() => move(query)}>
              Quay lại
            </button>
          )
        ) : (
          <details className="relative ml-auto">
            <summary className={btn + ' cursor-pointer'}>Tác vụ</summary>
            <div className="absolute right-0 z-10 mt-1 w-56 rounded-xl border bg-popover p-2 shadow-md">
              <button
                className={btn + ' mb-1 w-full'}
                disabled={busy}
                onClick={(e) => {
                  e.currentTarget.closest('details')?.removeAttribute('open');
                  notify('');
                  setData(undefined);
                  reload((n) => n + 1);
                }}
              >
                Tải lại trạng thái
              </button>
              <button
                className={btn + ' w-full'}
                disabled={!data || busy || !!retry}
                onClick={(e) => {
                  e.currentTarget.closest('details')?.removeAttribute('open');
                  void sync();
                }}
              >
                Đồng bộ tất cả lớp
              </button>
            </div>
          </details>
        )}
      </header>
      {message && (
        <p role="status" className="rounded-xl border bg-card p-3 text-sm">
          {message}
        </p>
      )}
      {!popup && fault}
      {data?.pending && (
        <p role="alert" className={notice}>
          Đang chờ OJ xác nhận. Quyền cũ có thể chưa được thu hồi.
        </p>
      )}
      {!inline && (
        <nav aria-label="Quản lý CSATOJ" className="grid grid-cols-2 gap-1 border-b pb-2 text-sm sm:flex">
          {Object.entries({
            overview: 'Cần xử lý',
            links: 'Liên kết',
            audit: 'Đối soát quyền',
            history: 'Nhật ký',
          }).map(([key, title]) => (
            <a
              key={key}
              aria-current={view === key ? 'page' : undefined}
              className={
                'rounded-lg px-2 py-2 text-center font-semibold sm:px-3 ' +
                (view === key ? 'bg-teal-800 text-white' : 'hover:bg-secondary')
              }
              href={accessPath + (key === 'links' ? '?kind=student' : '?view=' + key)}
              onClick={(e) => {
                if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
                e.preventDefault();
                if (!busy) {
                  notify('');
                  navigate(
                    key === 'links'
                      ? new URLSearchParams(view === 'links' ? q : lastLinks)
                      : new URL(e.currentTarget.href).searchParams,
                  );
                }
              }}
            >
              {title}
            </a>
          ))}
        </nav>
      )}
      {!data && !retry && <p role="status">Đang tải quyền và liên kết…</p>}
      {!data && popup && fault}
      {data && (!inline || !popup) && !retry && (
        <>
          {view === 'overview' && (
            <Overview
              data={data}
              open={open}
              audit={audit}
              links={(k) => {
                setTerms({ ...terms, [k]: '' });
                navigate(new URLSearchParams({ kind: k }));
              }}
            />
          )}
          {view === 'audit' && (
            <Audit
              key={JSON.stringify([lockedClass ?? room, data.version, data.checked])}
              data={data}
              room={lockedClass ?? room}
              locked={inline}
              selectRoom={(id) => patch({ class: id || null })}
              open={open}
              busy={busy}
              wait={wait}
              onApplied={(text) => {
                changed?.();
                notify(text);
              }}
              onUpdate={(s) => {
                setData(s);
              }}
            />
          )}
          {view === 'history' && <Journal data={data} />}
          {view === 'links' && (
            <section className={card + ' space-y-3'}>
              <div className="grid grid-cols-3 gap-2">
                {(Object.keys(tabs) as Kind[]).map((k) => {
                  const rows = active.filter((r) => r.kind === k);
                  return (
                    <button
                      key={k}
                      disabled={busy}
                      aria-pressed={kind === k}
                      className={
                        'rounded-xl border px-1 py-2 text-sm sm:px-3 ' +
                        (kind === k
                          ? 'border-teal-700 bg-teal-50 text-teal-950 dark:bg-teal-950 dark:text-teal-100'
                          : 'hover:bg-secondary')
                      }
                      onClick={() => navigate(new URLSearchParams({ kind: k, ...(all ? { all: '1' } : {}) }))}
                    >
                      {tabs[k]}{' '}
                      <strong className="block tabular-nums sm:inline">
                        {rows.filter((r) => r.id).length} / {rows.length}
                      </strong>
                    </button>
                  );
                })}
              </div>
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={all} onChange={() => patch({ all: all ? null : '1' })} />
                  Gồm cả hồ sơ ngừng hoạt động
                </label>
                {kind !== 'class' && (
                  <button
                    className={btn + ' sm:ml-auto'}
                    onClick={() => {
                      notify('');
                      patch({ batch: '1' });
                    }}
                  >
                    Liên kết hàng loạt
                  </button>
                )}
              </div>
              <div className="grid gap-2 sm:grid-cols-[1fr_17rem]">
                <input
                  type="search"
                  aria-label="Tìm hồ sơ"
                  className={field}
                  placeholder="Tìm tên, tài khoản hoặc mã"
                  value={search}
                  onChange={(e) => setTerms({ ...terms, [kind]: e.target.value })}
                />
                <select
                  aria-label="Trạng thái OJ"
                  className={field}
                  value={scope}
                  onChange={(e) => patch({ scope: e.target.value || null }, true)}
                >
                  <option value="">Tất cả trạng thái</option>
                  <option value="missing">Chưa liên kết</option>
                  <option value="linked">Đã liên kết</option>
                  <option value="partial">Thiếu quyền hoặc tổ chức</option>
                  <option value="locked">Bị khóa</option>
                  <option value="error">Có lỗi</option>
                  <option value="ok">Đã đồng bộ đủ</option>
                </select>
              </div>
              <p className="text-sm text-muted-foreground">
                {list.length} kết quả · {all ? 'Tất cả hồ sơ' : 'Đang hoạt động'}
              </p>
              <div className="divide-y">
                {list.map(({ r, status }) => (
                  <button
                    data-oj-row
                    key={r.owner}
                    className="grid w-full items-center gap-1 rounded-lg p-3 text-left text-sm [overflow-wrap:anywhere] hover:bg-secondary sm:grid-cols-[1fr_1.5fr_auto]"
                    onClick={() => open(r.owner)}
                  >
                    <span>
                      <strong>{r.name}</strong>
                      <span className="block text-muted-foreground">{r.label}</span>
                    </span>
                    <span
                      className={
                        status.ok ? 'text-teal-800 dark:text-teal-300' : 'text-amber-800 dark:text-amber-300'
                      }
                    >
                      {status.text}
                    </span>
                    <span className="font-semibold">{r.id ? 'Quản lý' : 'Liên kết'} ›</span>
                  </button>
                ))}
              </div>
              {!list.length && <p>Không có hồ sơ phù hợp.</p>}
            </section>
          )}
        </>
      )}
      {data &&
        popup &&
        (inline ? (
          <>
            {row?.name !== heading && <h2 className="font-semibold">{row?.name}</h2>}
            {fault || form}
          </>
        ) : (
          <Dialog
            open
            onOpenChange={(v) => {
              if (!v && !busy) close();
            }}
          >
            <DialogContent overlayClassName="z-[1000]" className="z-[1001] overflow-y-auto sm:max-w-2xl">
              <DialogHeader>
                <DialogTitle>{bulk ? 'Liên kết hàng loạt' : row?.name || 'Liên kết CSATOJ'}</DialogTitle>
                <DialogDescription>
                  {bulk
                    ? tabs[kind]
                    : row?.kind === 'class'
                      ? 'Tổ chức và quyền CSATOJ'
                      : 'Tài khoản và quyền CSATOJ'}
                </DialogDescription>
              </DialogHeader>
              {data.pending && <p className={notice}>OJ chưa xác nhận quyền. Quyền cũ có thể còn hiệu lực.</p>}
              {fault || form}
            </DialogContent>
          </Dialog>
        ))}
    </Root>
  );
}
