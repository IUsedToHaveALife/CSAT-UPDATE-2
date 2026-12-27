'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ChevronDown, RotateCw, SlidersHorizontal } from 'lucide-react';
import { roomName, student, teacher, classPage } from './teachingModel';
import { type Alert, type Desk, currentDay, useDesk } from './deskModel';
import {
  qualityList,
  detailText,
  assigned,
  dueText,
  responsible,
  defaults,
  modes,
  measures,
  reasons,
  type Filters,
  type Mode,
} from './qualityModel';
import { Evidence, actionText, evidenceHref } from './QualityEvidence';
import { Settings, Track } from './QualityForms';
import base from '@/features/students/components/StudentAdmin.module.css';
import css from './Quality.module.css';

export function QualityDesk({ owner }: { owner: string }) {
  const query = useSearchParams().toString();
  return <Queue key={query + owner} {...{ query, owner }} />;
}
const validMonth = (s: string) => /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
function Queue({ query, owner }: { query: string; owner: string }) {
  const params = new URLSearchParams(query);
  const initial = params.get('month') || '';
  const group = params.get('group');
  const report = !!params.get('tutor') && !group;
  const [filters, set] = useState<Filters>({
    ...defaults,
    month: validMonth(initial) ? initial : currentDay().slice(0, 7),
    mode: group === 'watch' || group === 'student' ? group : 'teacher',
    tutor: params.get('tutor') || '',
    type: params.get('type') || '',
  });
  const { month, mode, room, tutor, term, state, type, matrix: expanded } = filters;
  const { data: d, error, notice, reload, loading } = useDesk(month);
  const [task, track] = useState<Alert>(),
    [source, view] = useState<Alert>(),
    [settings, edit] = useState(false);
  const [prior, undo] = useState<Filters>();
  const ref = useRef<HTMLDivElement>(null);
  const restore = useRef<{ key?: string; next?: string; y: number } | null>(null);
  const key = 'quality:v1:' + owner;
  const [ready, init] = useState(false);
  const [automatic, auto] = useState(report);
  useEffect(() => {
    try {
      const id = window.history.state?.qualityView;
      const saved = owner && sessionStorage.getItem(key + (id ? ':' + id : ''));
      if (saved && (id || !query)) {
        const v = JSON.parse(saved);
        if (
          Object.hasOwn(modes, v.filters.mode) &&
          validMonth(v.filters.month) &&
          typeof v.filters.term === 'string'
        ) {
          set({ ...defaults, ...v.filters });
          undo(v.prior);
          auto(false);
          restore.current = { y: v.y, key: v.focus };
        }
      }
      if (!id) window.history.replaceState({ ...window.history.state, qualityView: crypto.randomUUID() }, '');
    } catch {}
    init(true);
  }, [key, owner, query]);
  useEffect(() => {
    if (!ready || !owner) return;
    function save() {
      try {
        const value = JSON.stringify({
          filters,
          prior,
          y: window.scrollY,
          focus: document.activeElement?.closest('article')?.id,
        });
        sessionStorage.setItem(key, value);
        const id = window.history.state?.qualityView;
        if (id) sessionStorage.setItem(key + ':' + id, value);
      } catch {}
    }
    save();
    window.addEventListener('pagehide', save);
    window.addEventListener('scrollend', save);
    return () => {
      window.removeEventListener('pagehide', save);
      window.removeEventListener('scrollend', save);
    };
  }, [ready, owner, key, filters, prior]);
  useEffect(() => {
    if (!d || !ready || !automatic) return;
    const { counts } = qualityList(d, filters);
    if (!counts.teacher && counts.student) set((f) => ({ ...f, mode: 'student' }));
    auto(false);
  }, [d, ready, automatic, filters]);
  useEffect(() => {
    if (!d || !ready || loading || task || source || settings || !restore.current) return;
    const marker = restore.current;
    restore.current = null;
    const row = document.getElementById(marker.key || '') || document.getElementById(marker.next || '');
    window.scrollTo(0, marker.y);
    (row || ref.current)?.focus({ preventScroll: true });
    if (row && (row.getBoundingClientRect().bottom < 90 || row.getBoundingClientRect().top > innerHeight))
      row.scrollIntoView({ block: 'center' });
  }, [d, ready, loading, task, source, settings]);
  function change(patch: Partial<Filters>) {
    set((f) => ({ ...f, ...patch }));
    auto(false);
  }
  function reset() {
    change({ ...defaults, state: mode === 'watch' ? '' : 'watch' });
    undo(undefined);
  }
  function drill(k: string, c: string, t: string) {
    undo(filters);
    change({ room: c, tutor: t, type: k, matrix: false });
    requestAnimationFrame(() => ref.current?.scrollIntoView({ block: 'start' }));
  }
  function mark(a: Alert) {
    const row = document.getElementById(a.key);
    restore.current = {
      key: a.key,
      next: row?.nextElementSibling?.id || row?.previousElementSibling?.id,
      y: window.scrollY,
    };
  }
  const close = () => {
    track(undefined);
    edit(false);
  };
  const saved = (msg: string) => {
    close();
    reload(msg);
  };
  const watch = mode === 'watch';
  const selected = [room, tutor, type, watch && filters.owner, watch && state !== 'watch'].filter(
    Boolean,
  ).length;
  if (!d || !ready)
    return (
      <div className={base.root}>
        <h1>Kiểm soát giảng dạy</h1>
        {error ? (
          <p role="alert">
            {error} <button onClick={() => reload()}>Tải lại</button>{' '}
            <button onClick={() => change({ month: currentDay().slice(0, 7) })}>Tháng hiện tại</button>
          </p>
        ) : (
          <p role="status">Đang tải dữ liệu tháng {month}…</p>
        )}
      </div>
    );
  const { rows, counts, matrix, scoped, groups } = qualityList(d, filters);
  const kinds =
    mode === 'teacher'
      ? Object.keys(measures)
      : [...new Set([...groups[mode].map((a) => a.type), ...(type ? [type] : [])])];
  const category = type && (reasons[type] || type);
  const people = new Set(rows.map((a) => a.student).filter(Boolean)).size;
  const actions = { month, d, close, saved, reload: () => reload() };
  return (
    <div className={base.root + ' ' + css.desk}>
      <header>
        <h1>Kiểm soát giảng dạy</h1>
        {!watch ? (
          <input
            aria-label="Tháng"
            type="month"
            value={month}
            onChange={(e) => {
              if (validMonth(e.target.value)) {
                undo(undefined);
                change({ month: e.target.value, type: '' });
              }
            }}
          />
        ) : (
          <b>Mọi tháng</b>
        )}
        <button disabled={!!error || loading} onClick={() => edit(true)}>
          Tiêu chí cảnh báo
        </button>
      </header>
      {error ? (
        <p className={base.warn} role="alert">
          {notice ? 'Đã lưu, chưa tải lại được danh sách. ' : ''}
          {error} <button onClick={() => reload(notice)}>Tải lại</button>
        </p>
      ) : (
        notice && <p role="status">{notice}</p>
      )}
      <nav aria-label="Nhóm công việc">
        {(Object.keys(modes) as Mode[]).map((k) => (
          <button
            key={k}
            aria-pressed={mode === k}
            onClick={() => {
              undo(undefined);
              change({ mode: k, type: '', state: 'watch', owner: '', matrix: false });
            }}
          >
            {modes[k]} <strong>{counts[k]}</strong>
          </button>
        ))}
      </nav>
      <div className={css.tools}>
        <div className={css.search}>
          <input
            type="search"
            aria-label="Tìm học sinh, lớp, gia sư"
            placeholder="Tìm học sinh, lớp, gia sư"
            value={term}
            onChange={(e) => change({ term: e.target.value })}
          />
          <button
            aria-expanded={filters.more}
            aria-label={'Bộ lọc · ' + selected}
            className={css.more}
            onClick={() => change({ more: !filters.more })}
          >
            <SlidersHorizontal size={16} />
            {selected || ''}
          </button>
          <button aria-label="Tải lại" title="Tải lại" disabled={loading} onClick={() => reload()}>
            <RotateCw size={16} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>
        <div className={css.filters} data-expanded={filters.more}>
          <select aria-label="Gia sư" value={tutor} onChange={(e) => change({ tutor: e.target.value })}>
            <option value="">Tất cả gia sư</option>
            {d.tutors.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
          <select aria-label="Lớp" value={room} onChange={(e) => change({ room: e.target.value })}>
            <option value="">Tất cả lớp</option>
            {d.classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            className={mode === 'teacher' ? css.smallOnly : ''}
            aria-label="Loại cảnh báo"
            value={type}
            onChange={(e) => change({ type: e.target.value })}
          >
            <option value="">Tất cả cảnh báo</option>
            {kinds.map((k) => (
              <option key={k} value={k}>
                {reasons[k] || k}
              </option>
            ))}
          </select>
          {watch && (
            <>
              <select
                aria-label="Trạng thái"
                value={state}
                onChange={(e) => change({ state: e.target.value })}
              >
                <option value="watch">Đang theo dõi</option>
                <option value="due">Đến hạn kiểm tra</option>
                <option value="done">Đã xử lý</option>
                <option value="">Mọi trạng thái</option>
              </select>
              <select
                aria-label="Người phụ trách"
                value={filters.owner}
                onChange={(e) => change({ owner: e.target.value })}
              >
                <option value="">Mọi người phụ trách</option>
                {[...new Set(Object.values(d.cases).map((c) => c.owner))].map((id) => (
                  <option key={id} value={id}>
                    {responsible(d, id)}
                  </option>
                ))}
              </select>
            </>
          )}
          <button onClick={reset}>Đặt lại</button>
        </div>
      </div>
      {report && tutor && (
        <p>
          {counts.teacher + counts.student} việc · {counts.teacher} việc gia sư và {counts.student} việc học
          sinh
        </p>
      )}
      {watch && (
        <small>
          Việc đã lưu của mọi tháng, kể cả khi cảnh báo ban đầu đã hết. Số trên tab là việc đang theo dõi.
        </small>
      )}
      {mode === 'student' && (
        <small>
          Chỉ xét bài đã giao có dữ liệu OJ xác minh được. Kết quả tính theo tỷ lệ bài đạt AC. Nhắc học lại và
          kết thúc lớp trong tháng hiện tại.
        </small>
      )}
      {mode === 'teacher' && (
        <div className={css.chips}>
          {['', ...kinds].map((k) => (
            <button key={k} aria-pressed={type === k} onClick={() => change({ type: k === type ? '' : k })}>
              {measures[k] || 'Tất cả'}{' '}
              <strong>{k ? scoped.filter((a) => a.type === k).length : scoped.length}</strong>
            </button>
          ))}
        </div>
      )}
      <section className={css.list}>
        <div className={css.summary} ref={ref} tabIndex={-1}>
          <h2>
            {rows.length}
            {type && '/' + scoped.length} việc ·{' '}
            {mode === 'student' ? people + ' học sinh' : new Set(rows.map((a) => a.room)).size + ' lớp'}
          </h2>
          {mode === 'teacher' && (
            <button aria-expanded={expanded} onClick={() => change({ matrix: !expanded })}>
              Theo lớp <ChevronDown size={16} />
            </button>
          )}
        </div>
        {category && (
          <button className={css.more} onClick={() => change({ type: '' })}>
            {category} ×
          </button>
        )}
        {prior && (
          <button
            className={css.return}
            onClick={() => {
              set(prior);
              undo(undefined);
            }}
          >
            Trở về bộ lọc trước
          </button>
        )}
        {mode === 'teacher' && expanded && (
          <div className={css.matrix}>
            <table>
              <thead>
                <tr>
                  <th>Gia sư</th>
                  <th>Lớp</th>
                  {Object.values(measures).map((k) => (
                    <th key={k}>{k}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[...matrix].map(([key, r]) => (
                  <tr key={key}>
                    <td>{teacher(d, r.tutor)}</td>
                    <td>
                      <Link href={classPage(r.room)}>{roomName(d, r.room)}</Link>
                    </td>
                    {Object.entries(measures).map(([k, label]) => (
                      <td key={k} data-label={label}>
                        {r.counts[k] ? (
                          <button
                            aria-label={roomName(d, r.room) + ' · ' + label + ' · ' + r.counts[k]}
                            onClick={() => drill(k, r.room, r.tutor)}
                          >
                            {r.counts[k]}
                          </button>
                        ) : (
                          '—'
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            <small>Chọn số để xem việc. Dấu — nghĩa là chưa có cảnh báo cần xử lý.</small>
          </div>
        )}
        {!rows.length && (
          <p>
            {selected || term
              ? 'Không có mục phù hợp với bộ lọc.'
              : watch
                ? 'Không còn việc đang theo dõi.'
                : 'Chưa có cảnh báo trong tháng này.'}{' '}
            {(!!selected || term) && <button onClick={reset}>Xóa bộ lọc</button>}
          </p>
        )}
        <div>
          {rows.map((a) => {
            const item = assigned(d, a);
            const missing =
              a.type === 'attendance'
                ? d.sessions
                    .find((s) => s.id === a.session)
                    ?.roster.filter(
                      (id) => !d.attendance.some((m) => m.session === a.session && m.student === id),
                    ).length
                : undefined;
            return (
              <article className={css.row} key={a.key} tabIndex={-1} id={a.key}>
                <div>
                  <span data-level={a.level}>{a.level}</span>
                  <strong>{a.title}</strong>
                  <p>
                    {a.student && <b>{student(d, a.student)} · </b>}
                    {roomName(d, a.room)} · {teacher(d, a.tutor)}
                  </p>
                </div>
                <div>
                  <p>
                    {watch && <b>{a.day.slice(0, 7)} · </b>}
                    {detailText(a)}
                    {!!missing && ' · Thiếu ' + missing + ' học sinh'}
                  </p>
                  {item && (
                    <details>
                      <summary>Hướng xử lý</summary>
                      <p>{item.reason}</p>
                    </details>
                  )}
                </div>
                <div data-late={item?.status === 'watch' && item.due <= d.day}>
                  <strong>{dueText(item, d.day)}</strong>
                  {item && <span>{responsible(d, item.owner)}</span>}
                </div>
                <div className={css.rowActions}>
                  <OpenEvidence
                    d={d}
                    a={a}
                    open={() => {
                      mark(a);
                      view(a);
                    }}
                  />
                  <button
                    disabled={loading || !!error}
                    onClick={() => {
                      mark(a);
                      track(a);
                    }}
                  >
                    {item ? 'Cập nhật' : 'Xử lý'}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>
      {task && (
        <Track
          {...actions}
          a={task}
          open={!source}
          fromQueue={!watch}
          evidence={<OpenEvidence d={d} a={task} open={() => view(task)} />}
        />
      )}
      {settings && <Settings {...actions} room={room} />}
      {source && <Evidence d={d} a={source} reload={reload} close={() => view(undefined)} />}
    </div>
  );
}

function OpenEvidence({ d, a, open }: { d: Desk; a: Alert; open: () => void }) {
  const href = evidenceHref(a);
  return href ? (
    <a
      className={css.open}
      href={href}
      onClick={(e) => {
        if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
        e.preventDefault();
        open();
      }}
    >
      {actionText(d, a)}
    </a>
  ) : (
    <button type="button" className={css.open} onClick={open}>
      {actionText(d, a)}
    </button>
  );
}
