'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, Search, SlidersHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { getVietnamMonthRange } from '@/lib/calendar';
import { monthSchema, type MonthlyRow } from '@/lib/learning';
import { normalizeKnowledgeSearch as normalize } from '@/lib/knowledge-map-search';
import { MonthReviewButton } from './MonthReviewDialog';

const labels = { all: 'Tất cả', missing: 'Chưa viết', draft: 'Bản nháp', published: 'Đã gửi' };
const actions = { missing: 'Xem phân công', draft: 'Xem nháp', published: 'Xem nhận xét' };
const rank = { missing: 0, draft: 1, published: 2 };
const defaults = {
  room: '',
  teacher: '',
  term: '',
  status: 'all',
  check: false,
  expanded: {} as Record<string, boolean>,
};
type Filters = typeof defaults;
type Props = { owner: string; initialMonth?: string; rooms: { class_id: string; name: string }[] };
const compare = (a: string, b: string) => a.localeCompare(b, 'vi', { numeric: true });
const keyOf = (r: MonthlyRow) => r.class_id + '-' + r.student_id;
const teacherId = (r: MonthlyRow) => r.tutor_id || 'unassigned';
const teacherName = (r: MonthlyRow) => r.tutor_name || 'Chưa phân gia sư';
const link = (id: string, month: string) =>
  process.env.NEXT_PUBLIC_CSAT_LOCAL_LESSONS === '1'
    ? '/admin/classes/' + id + '?tab=reviews&month=' + month
    : '/admin/learning/' + id + '?month=' + month;

function groupRows(rows: MonthlyRow[], f: Filters) {
  const term = normalize(f.term);
  const scoped = rows.filter(
    (r) =>
      (!f.room || r.class_id === f.room) &&
      (!f.teacher || teacherId(r) === f.teacher) &&
      normalize(r.student_name).includes(term),
  );
  const map = new Map<string, MonthlyRow[]>();
  for (const row of scoped) {
    const group = map.get(row.class_id) ?? [];
    group.push(row);
    map.set(row.class_id, group);
  }
  const groups = Array.from(map, ([id, list]) => {
    const visible = list.filter(
      (r) => (f.status === 'all' || f.status === r.status) && (!f.check || !r.actionable),
    );
    visible.sort(
      (a, b) =>
        Number(a.actionable) - Number(b.actionable) ||
        rank[a.status] - rank[b.status] ||
        compare(a.student_name, b.student_name),
    );
    return {
      id,
      room: list[0],
      visible,
      total: list.length,
      pending: list.filter((r) => r.status !== 'published').length,
      check: list.some((r) => !r.actionable),
    };
  }).filter((g) => g.visible.length);
  groups.sort(
    (a, b) =>
      Number(b.check) - Number(a.check) ||
      b.pending - a.pending ||
      compare(a.room.class_name, b.room.class_name),
  );
  return { scoped, groups };
}

export function AdminMonthQueue({ owner, initialMonth, rooms }: Props) {
  const [month, setMonth] = useState(
    monthSchema.safeParse(initialMonth).data ?? getVietnamMonthRange().startDate.slice(0, 7),
  );
  const [filters, update] = useState(defaults);
  const [options, show] = useState(false);
  const [rows, replace] = useState<MonthlyRow[]>([]);
  const [loading, load] = useState(true);
  const [error, fail] = useState('');
  const [notice, notify] = useState('');
  const [revision, reload] = useState(0);
  const list = useRef<HTMLDivElement>(null);
  const restore = useRef<{ focus: string; y: number; next?: string } | null>(null);
  const storage = 'admin-month:' + owner + ':' + month;
  const valid = monthSchema.safeParse(month).success;
  const { scoped, groups } = groupRows(rows, filters);
  const count = (status: string) =>
    status === 'all' ? scoped.length : scoped.filter((r) => r.status === status).length;
  const checks = scoped.filter((r) => !r.actionable).length;
  const teachers = new Map(rows.map((r) => [teacherId(r), teacherName(r)]));
  const classes = new Map(rooms.map((r) => [r.class_id, r.name]));
  for (const row of rows) classes.set(row.class_id, row.class_name);
  const selected = Number(!!filters.room) + Number(!!filters.teacher);
  function change(patch: Partial<Filters>) {
    const next = { ...filters, ...patch };
    update(next);
    notify('');
    if (valid) remember(next);
  }
  function remember(value: Filters, focus = '', y = 0) {
    try {
      sessionStorage.setItem(storage, JSON.stringify({ value, focus, y }));
    } catch {}
  }
  function pick(next: string) {
    if (next === month) return;
    replace([]);
    load(true);
    setMonth(next);
    notify('');
    update(defaults);
    if (monthSchema.safeParse(next).success) window.history.replaceState(null, '', '?month=' + next);
  }
  function step(delta: number) {
    const date = new Date((valid ? month : getVietnamMonthRange().startDate.slice(0, 7)) + '-01T00:00:00Z');
    date.setUTCMonth(date.getUTCMonth() + delta);
    const value = date.toISOString().slice(0, 7);
    if (monthSchema.safeParse(value).success) pick(value);
  }
  useEffect(() => {
    if (!valid) return;
    try {
      const raw = sessionStorage.getItem(storage);
      if (raw) {
        const { value, focus, y } = JSON.parse(raw);
        if (typeof value?.term === 'string' && Object.hasOwn(labels, value.status)) {
          update({ ...defaults, ...value });
          if (focus) restore.current = { focus, y };
        }
      }
    } catch {}
  }, [storage, valid]);
  useEffect(() => {
    fail('');
    if (!valid) {
      fail('Chọn tháng hợp lệ.');
      load(false);
      return;
    }
    const controller = new AbortController();
    const { signal } = controller;
    fetch('/api/learning?month=' + month, { signal, cache: 'no-store' })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok || !Array.isArray(data)) throw Error(data.error || 'Chưa tải được danh sách.');
        if (!signal.aborted) replace(data);
      })
      .catch((e) => {
        if (!signal.aborted) fail(e.message);
      })
      .finally(() => {
        if (!signal.aborted) load(false);
      });
    return () => controller.abort();
  }, [month, revision, valid]);
  useEffect(() => {
    if (loading || error || !restore.current) return;
    const { focus, y, next } = restore.current;
    restore.current = null;
    const el = document.getElementById(focus) ?? (next ? document.getElementById(next) : null);
    window.scrollTo({ top: y, behavior: 'instant' });
    (el ?? list.current?.querySelector<HTMLElement>('[data-row] button') ?? list.current)?.focus({
      preventScroll: true,
    });
  }, [loading, error, rows]);
  function openClass(id: string) {
    return (
      <Link
        id={'open-' + id}
        prefetch={false}
        className="inline-flex min-h-10 items-center text-sm font-semibold text-primary underline-offset-4 hover:underline"
        href={link(id, month)}
        onClick={() => remember(filters, 'open-' + id, window.scrollY)}
      >
        Mở lớp
      </Link>
    );
  }
  function refresh(row: MonthlyRow) {
    notify('Đã cập nhật nhận xét của ' + row.student_name + '.');
    const buttons = Array.from(list.current?.querySelectorAll<HTMLButtonElement>('[data-row] button') ?? []);
    const focus = 'review-' + keyOf(row);
    const index = buttons.findIndex((button) => button.id === focus);
    restore.current = { focus, y: window.scrollY, next: (buttons[index + 1] ?? buttons[index - 1])?.id };
    reload((n) => n + 1);
  }
  return (
    <div className="space-y-3" ref={list} tabIndex={-1}>
      <div className="space-y-3 rounded-2xl border bg-card p-3 sm:p-5">
        <header className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-xl font-bold sm:text-2xl">Nhận xét tháng</h1>
          <div className="flex max-w-full items-center gap-1 rounded-lg border">
            <Button
              variant="ghost"
              size="icon"
              aria-label="Tháng trước"
              disabled={month === '2000-01'}
              onClick={() => step(-1)}
            >
              <ChevronLeft />
            </Button>
            <label className="group relative flex min-h-10 min-w-0 items-center text-sm font-semibold">
              {valid && (
                <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center bg-card px-1 group-focus-within:hidden">
                  Tháng {month.slice(5)}/{month.slice(0, 4)}
                </span>
              )}
              <input
                type="month"
                aria-label="Tháng nhận xét"
                className={
                  'min-h-10 w-40 min-w-0 text-sm font-semibold ' +
                  (valid ? 'text-transparent focus:text-foreground' : '')
                }
                value={month}
                onChange={(e) => pick(e.target.value)}
              />
            </label>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Tháng sau"
              disabled={month === '2099-12'}
              onClick={() => step(1)}
            >
              <ChevronRight />
            </Button>
          </div>
          {!loading && !error && (
            <div className="flex grow items-center gap-3 text-sm font-semibold sm:max-w-56">
              <progress
                className="h-2 w-16 grow appearance-none overflow-hidden rounded-full bg-muted accent-primary [&::-webkit-progress-bar]:bg-muted [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-primary"
                aria-label="Tiến độ gửi"
                max={scoped.length || 1}
                value={count('published')}
              />
              Đã gửi {count('published')}/{scoped.length}
            </div>
          )}
        </header>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex min-h-10 min-w-0 flex-1 items-center gap-2 rounded-lg border px-3 text-sm">
            <Search className="size-4 shrink-0 text-muted-foreground" />
            <input
              className="w-full min-w-0"
              type="search"
              value={filters.term}
              placeholder="Tìm học sinh"
              aria-label="Tìm học sinh"
              onChange={(e) => change({ term: e.target.value, expanded: {} })}
            />
          </label>
          <Button
            className="min-h-10 md:hidden"
            variant="outline"
            aria-expanded={options}
            onClick={() => show(!options)}
          >
            <SlidersHorizontal />
            Bộ lọc{selected ? ' (' + selected + ')' : ''}
          </Button>
          <div
            className={
              (options ? 'flex' : 'hidden') + ' w-full flex-wrap items-center gap-2 md:flex md:w-auto'
            }
          >
            <select
              className="h-10 w-full min-w-0 rounded-lg border bg-card px-2 text-sm md:w-44"
              aria-label="Lớp"
              value={filters.room}
              onChange={(e) => change({ room: e.target.value, expanded: {} })}
            >
              <option value="">Tất cả lớp</option>
              {Array.from(classes, ([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
            <select
              className="h-10 w-full min-w-0 rounded-lg border bg-card px-2 text-sm md:w-44"
              aria-label="Gia sư"
              value={filters.teacher}
              onChange={(e) => change({ teacher: e.target.value })}
            >
              <option value="">Tất cả gia sư</option>
              {Array.from(teachers, ([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
            <Button variant="ghost" onClick={() => change(defaults)}>
              Đặt lại
            </Button>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="grid w-full grid-cols-2 gap-1 rounded-xl bg-muted p-1 sm:flex sm:w-auto">
            {Object.entries(labels).map(([key, label]) => (
              <button
                key={key}
                aria-pressed={filters.status === key}
                onClick={() => change({ status: key, expanded: {} })}
                className="min-h-10 rounded-lg px-2 text-sm font-medium aria-pressed:bg-card aria-pressed:text-primary aria-pressed:shadow-sm sm:px-3"
              >
                {label} <b>{loading || error ? '–' : count(key)}</b>
              </button>
            ))}
          </div>
          <label className="flex min-h-9 items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="size-4 accent-primary"
              checked={filters.check}
              onChange={(e) => change({ check: e.target.checked, expanded: {} })}
            />
            Cần kiểm tra ({checks})
          </label>
        </div>
      </div>
      {notice && (
        <p role="status" className="text-sm text-emerald-700">
          {notice}
        </p>
      )}
      {loading ? (
        <p role="status">Đang tải danh sách…</p>
      ) : error ? (
        <div role="alert">
          {error}{' '}
          {valid && (
            <Button
              variant="outline"
              onClick={() => {
                load(true);
                reload((n) => n + 1);
              }}
            >
              Tải lại
            </Button>
          )}
        </div>
      ) : (
        <>
          <h2 className="sr-only">Nhận xét theo lớp</h2>
          {!groups.length && (
            <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-card p-4 text-sm">
              <p role="status">
                {!rows.length
                  ? 'Chưa có học sinh với buổi học trong tháng đã chọn.'
                  : filters.room && !rows.some((r) => r.class_id === filters.room)
                    ? 'Lớp chưa có học sinh trong danh sách tháng này.'
                    : 'Không có học sinh phù hợp với bộ lọc.'}
              </p>
              {filters.room && classes.has(filters.room) && openClass(filters.room)}
              <Button variant="outline" onClick={() => change(defaults)}>
                Xóa bộ lọc
              </Button>
            </div>
          )}
          {groups.map(({ id, room, visible, total, pending, check }) => {
            const expanded =
              filters.expanded[id] ??
              (!!pending ||
                check ||
                !!filters.term ||
                !!filters.room ||
                filters.status !== 'all' ||
                groups.length === 1);
            return (
              <section className="rounded-2xl border bg-card" key={id}>
                <div className="flex items-center justify-between gap-2 px-3 py-2 sm:px-5">
                  <button
                    className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 text-left"
                    aria-expanded={expanded}
                    onClick={() => change({ expanded: { ...filters.expanded, [id]: !expanded } })}
                  >
                    <ChevronDown className={'size-4 shrink-0 ' + (expanded ? '' : '-rotate-90')} />
                    <span className="min-w-0 flex-1 basis-32 [overflow-wrap:anywhere]">
                      <strong>{room.class_name}</strong>
                      <span className="block text-sm text-muted-foreground">{teacherName(room)}</span>
                    </span>
                    <span className="mr-3 text-sm font-medium">
                      Đã gửi {total - pending}/{total}
                    </span>
                  </button>
                  {openClass(id)}
                </div>
                {expanded &&
                  visible.map((r) => (
                    <div
                      key={keyOf(r)}
                      data-row
                      className="flex flex-wrap items-center gap-2 border-t px-3 py-3 sm:px-5"
                    >
                      <div className="min-w-0 flex-1 basis-28 [overflow-wrap:anywhere] sm:flex sm:items-center sm:gap-4">
                        <strong className="block flex-1 text-sm">{r.student_name}</strong>
                        {!r.actionable && (
                          <span className="mr-2 text-xs font-medium text-amber-800">Cần kiểm tra</span>
                        )}
                        <span
                          className={
                            'inline-flex items-center gap-1.5 text-sm sm:w-28 ' +
                            (r.status === 'published'
                              ? 'text-emerald-700'
                              : r.status === 'draft'
                                ? 'text-primary'
                                : 'text-muted-foreground')
                          }
                        >
                          <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-current" />
                          {labels[r.status]}
                        </span>
                      </div>
                      <MonthReviewButton
                        label={actions[r.status]}
                        target={{
                          room: id,
                          month,
                          student: r.student_id,
                          name: r.student_name,
                          className: r.class_name,
                          id: r.review_id,
                          teacher: teacherName(r),
                          check: !r.actionable,
                          href: link(id, month),
                        }}
                        refresh={() => refresh(r)}
                      />
                    </div>
                  ))}
              </section>
            );
          })}
        </>
      )}
    </div>
  );
}
