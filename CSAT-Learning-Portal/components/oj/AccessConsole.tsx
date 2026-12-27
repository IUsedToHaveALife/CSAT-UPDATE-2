'use client';

import { useEffect, useState } from 'react';
import { ArrowUpRight, ChevronRight, Users, GraduationCap, BookOpen, RefreshCw, ShieldCheck } from 'lucide-react';
import { useConfirm } from '@/components/ui/use-dialog';
import { useViewState } from '@/components/layout/ViewState';
import {
  accessPath,
  linkStatus,
  syncConfirmation,
  errorText,
  writeError,
  type Kind,
  describeEdge,
  detail,
  identifiers,
  issues,
  request,
  roles,
  stamp,
  tabs,
  type Change,
  type Snapshot,
} from './access-data';

const card = 'min-w-0 rounded-2xl border bg-card p-4 text-card-foreground sm:p-5';
const button =
  'inline-flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold hover:bg-secondary disabled:opacity-50';
const action =
  'rounded-lg bg-teal-800 px-4 py-2 font-semibold text-sm text-white hover:bg-teal-900 disabled:opacity-50';
const field = 'min-w-0 rounded-lg border bg-background px-3 py-2 text-sm';
const link = 'font-semibold text-teal-800 hover:underline dark:text-teal-300';
const subtle = 'text-sm text-muted-foreground';
const warn = 'rounded-lg bg-amber-50 p-3 text-sm text-amber-950 dark:bg-amber-950 dark:text-amber-100';
const auditPath = accessPath + '?view=audit';

export function Overview({
  data: s,
  open,
  audit,
  links,
}: {
  data: Snapshot;
  open: (id: string) => void;
  audit: (id: string) => void;
  links: (kind: Kind) => void;
}) {
  const [search, find] = useViewState('oj.queue.search', '');
  const [room, filter] = useViewState('oj.queue.room', '');
  const [category, choose] = useViewState('oj.queue.category', '');
  const tasks: {
    key: string;
    title: string;
    label?: string | null;
    text: string;
    rooms: string[];
    category: string;
    action: string;
    run: () => void;
  }[] = [];
  const classes = s.rows.filter((r) => r.kind === 'class' && r.active);
  const { name } = identifiers(s);
  for (const row of s.rows) {
    const { issue, edges } = linkStatus(s, row);
    const org = row.kind === 'class';
    if (!row.active || !issue || issue === 'Chờ xác nhận') continue;
    const rooms = org ? [row.owner] : [...new Set(edges.map((e) => e.org))];
    const count = new Set(edges.map((e) => e.person)).size;
    tasks.push({
      key: row.owner,
      title: row.name,
      label: row.label,
      rooms,
      category:
        row.id || s.jobs.some((j) => j.owner === row.owner)
          ? 'Cần kiểm tra'
          : org
            ? 'Thiếu tổ chức'
            : 'Thiếu tài khoản',
      text: issue + (org && count ? ' · ' + count + ' người' : ''),
      action: row.id ? 'Kiểm tra' : org ? 'Thiết lập tổ chức' : 'Liên kết',
      run: () => open(row.owner),
    });
  }
  const seen = new Set<string>();
  if (!s.pending)
    for (const e of s.edges) {
      const { user, org, issue } = describeEdge(s, e),
        key = e.org + '-' + e.person;
      if (issue === 'Thiếu quyền' && user && org && !seen.has(key)) {
        seen.add(key);
        tasks.push({
          key,
          title: user.name,
          label: user.label,
          rooms: [e.org],
          text: e.role === 'student' ? 'Thiếu quyền thành viên' : 'Thiếu quyền của gia sư',
          category: 'Thiếu quyền',
          action: 'Đối soát',
          run: () => audit(e.org),
        });
      }
    }
  const filtered = tasks.filter(
    (t) =>
      (!room || t.rooms.includes(room)) &&
      (!category || t.category === category) &&
      [t.title, t.label, t.text, ...t.rooms.map(name)]
        .join(' ')
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  );
  return (
    <>
      <section aria-label="Tình trạng liên kết" className="grid grid-cols-3 gap-2 sm:gap-3">
        {(
          [
            ['student', Users],
            ['tutor', GraduationCap],
            ['class', BookOpen],
          ] as const
        ).map(([kind, Icon]) => {
          const rows = s.rows.filter((r) => r.kind === kind && r.active);
          const total = rows.length,
            count = rows.filter((r) => r.id).length;
          return (
            <button
              key={kind}
              onClick={() => links(kind)}
              className={card + ' text-left max-sm:p-2 hover:border-teal-600'}
            >
              <div className="flex items-center gap-2 text-xs font-semibold sm:text-sm">
                <Icon className="hidden sm:block" size={18} />
                {tabs[kind]}
                <ArrowUpRight size={16} className="ml-auto hidden sm:block" />
              </div>
              <strong className="my-2 block text-lg tabular-nums sm:text-2xl">
                {count} / {total}
              </strong>
              <div className="h-1.5 rounded-full bg-secondary">
                <div
                  className="h-full rounded-full bg-teal-600"
                  style={{ width: (total ? (100 * count) / total : 0) + '%' }}
                />
              </div>
            </button>
          );
        })}
      </section>
      <p className={subtle}>Đã liên kết / Đang hoạt động · Quyền theo lớp được kiểm tra riêng.</p>
      <section className={card + ' space-y-3'}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">Cần xử lý · {filtered.length}</h2>
          <a className={link + ' text-sm'} href={auditPath}>
            Kiểm tra quyền thực tế →
          </a>
        </div>
        <div className="grid gap-2 sm:grid-cols-[1.4fr_1fr_1fr]">
          <input
            type="search"
            aria-label="Tìm việc cần xử lý"
            className={field}
            placeholder="Tìm tên, tài khoản, lớp…"
            value={search}
            onChange={(e) => find(e.target.value)}
          />
          <select
            aria-label="Lớp cần xử lý"
            className={field}
            value={room}
            onChange={(e) => filter(e.target.value)}
          >
            <option value="">Tất cả lớp</option>
            {room && !classes.some((r) => r.owner === room) && <option value={room}>Lớp ngoài phạm vi</option>}
            {classes.map((r) => (
              <option key={r.owner} value={r.owner}>
                {r.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Loại vấn đề"
            className={field}
            value={category}
            onChange={(e) => choose(e.target.value)}
          >
            <option value="">Tất cả vấn đề</option>
            {['Thiếu tổ chức', 'Thiếu tài khoản', 'Thiếu quyền', 'Cần kiểm tra'].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </div>
        <div className="divide-y">
          {filtered.map((t) => (
            <div
              key={t.key}
              className="grid items-center gap-1 py-3 text-sm [overflow-wrap:anywhere] sm:grid-cols-[1fr_1fr_1.3fr_10rem] sm:gap-3"
            >
              <strong>
                {t.title}
                <span className="block font-normal text-muted-foreground">{t.label}</span>
              </strong>
              <span>{t.rooms.map(name).join(', ') || 'Chưa có lớp'}</span>
              <span className="text-amber-800 dark:text-amber-300">{t.text}</span>
              <button data-oj-row className={button + ' sm:justify-self-end'} onClick={t.run}>
                {t.action}
                <ChevronRight size={15} />
              </button>
            </div>
          ))}
        </div>
        {!filtered.length && (
          <p role="status" className={subtle}>
            {tasks.length
              ? 'Không có việc phù hợp với bộ lọc.'
              : s.pending
                ? 'Chưa xác nhận được trạng thái từ OJ.'
                : 'Không có việc cần xử lý từ lần đồng bộ gần nhất.'}
          </p>
        )}
        {!!s.warnings.length && (
          <a
            className={warn + ' block'}
            href={auditPath + (room ? '&class=' + encodeURIComponent(room) : '') + '#manual'}
          >
            Quyền cấp riêng trên OJ ·{' '}
            {s.warnings.filter(([id]) => !room || classes.some((c) => c.owner === room && c.id === id)).length} ·
            Xem chi tiết →
          </a>
        )}
      </section>
      <details className={card}>
        <summary className="cursor-pointer font-semibold">Quyền theo lớp</summary>
        {classes.map((r) => {
          const edges = s.edges.filter((e) => e.org === r.owner);
          const ok = edges.filter((e) => describeEdge(s, e).granted).length;
          return (
            <a
              className="mt-3 flex flex-wrap justify-between gap-2 border-t pt-3 text-sm"
              key={r.owner}
              href={'/admin/classes/' + r.owner + '?tab=oj'}
            >
              <span className={link}>{r.name}</span>
              <span>{s.pending ? 'Chờ xác nhận' : ok + ' / ' + edges.length}</span>
            </a>
          );
        })}
      </details>
    </>
  );
}
type Inspection = {
  changes: Change[];
  manual: [number, number, string][];
  issues: Record<string, string>;
  version: string;
  token: string;
  time: number;
};
export function Audit({
  data: s,
  onApplied,
  onUpdate,
  room,
  locked,
  selectRoom,
  open,
  busy,
  wait,
}: {
  data: Snapshot;
  room: string | null;
  locked: boolean;
  selectRoom: (id: string) => void;
  open: (id: string) => void;
  busy: boolean;
  wait: (v: boolean) => void;
  onApplied: (text: string) => void;
  onUpdate: (next: Snapshot) => void;
}) {
  const [plan, setPlan] = useState<Inspection>(),
    [selection, select] = useState<string[]>([]);
  const [reason, explain] = useViewState('oj.audit.' + (room ?? '*'), ''),
    [preview, setPreview] = useState(false);
  const [error, fail] = useState('');
  const { org, person, change, name } = identifiers(s);
  const classes = s.rows.filter((r) => r.kind === 'class');
  const target = classes.find((r) => r.owner === room);
  const orgId = target?.id;
  const scoped = room !== null;
  const blocked = scoped && !orgId;
  const visible = (o: number) => !scoped || o === orgId;
  const groups = new Map<string, Change[]>();
  for (const c of plan?.changes || []) {
    const key = c[1] + '-' + c[2];
    if (visible(c[1])) groups.set(key, [...(groups.get(key) || []), c]);
  }
  const incomplete = s.edges
    .filter((e) => !scoped || room === e.org)
    .map((e) => ({ ...e, ...describeEdge(s, e) }))
    .filter((e) => e.user?.active && e.org?.active && (!e.user.id || !e.org.id));
  const manual = [...(plan?.manual || []), ...s.warnings.filter((w) => w[3])].filter(([o]) => visible(o));
  const selected = selection.flatMap((k) => groups.get(k) || []);
  useEffect(() => {
    if (blocked) return;
    let live = true;
    request({ op: 'inspect' })
      .then((audit: Inspection) => {
        if (!live) return;
        if (audit.version !== s.version) {
          fail('Danh mục đã thay đổi. Hãy kiểm tra lại.');
          return;
        }
        setPlan(audit);
      })
      .catch((e) => {
        if (live) fail(errorText(e));
      });
    return () => {
      live = false;
    };
  }, [s, blocked]);
  async function refresh(apply = false) {
    if (busy) return;
    wait(true);
    fail('');
    setPreview(false);
    select([]);
    setPlan(undefined);
    let saved = false;
    try {
      if (apply && plan) {
        const response = await request({
          op: 'repair',
          classId: room,
          version: plan.version,
          token: plan.token,
          selected: selection,
          reason,
        });
        saved = true;
        onApplied('OJ đã xác nhận ' + response.applied.length + ' thay đổi.');
        explain('');
      }
      onUpdate(await request({ op: 'read' }));
    } catch (e) {
      fail(saved ? 'Đã lưu nhưng chưa tải lại được. Hãy kiểm tra lại.' : apply ? writeError(e) : errorText(e));
    } finally {
      wait(false);
    }
  }
  return (
    <div className="space-y-4">
      <section className={card + ' space-y-4'}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Đối chiếu với OJ</h2>
            <p className={subtle}>{plan ? 'Đọc lúc ' + stamp(plan.time) : 'Chưa có kết quả kiểm tra'}</p>
          </div>
          <button className={button} disabled={busy || (!blocked && !plan && !error)} onClick={() => refresh()}>
            <RefreshCw size={15} />
            Kiểm tra lại
          </button>
        </div>
        <select
          aria-label="Lọc theo lớp"
          className={field + ' max-w-full'}
          value={scoped && !target ? 'invalid' : (room ?? '')}
          disabled={busy || locked}
          onChange={(e) => selectRoom(e.target.value)}
        >
          {scoped && !target && <option value="invalid">Lớp ngoài phạm vi</option>}
          <option value="">Tất cả tổ chức</option>
          {classes.map((c) => (
            <option key={c.owner} value={c.owner}>
              {c.name}
            </option>
          ))}
        </select>
        {blocked && (
          <div role="alert" className={warn}>
            {target ? (
              <>
                {target.name} chưa liên kết tổ chức.{' '}
                <button className={button} onClick={() => open(target.owner)}>
                  Thiết lập tổ chức
                </button>
              </>
            ) : (
              'Không tìm thấy lớp trong phạm vi đối soát.'
            )}
          </div>
        )}
        {error && (
          <p role="alert" className={warn}>
            {error}
          </p>
        )}
        {!blocked && !plan && !error && !busy && <p role="status">Đang kiểm tra quyền thực tế…</p>}
        <p className={subtle}>
          Chỉ sửa quyền thành viên và quản trị do Portal quản lý. Đồng bộ tự động vẫn chạy định kỳ.
        </p>
        {plan && !!Object.keys(plan.issues).length && (
          <div className="space-y-1">
            {Object.entries(plan.issues)
              .filter(([id]) => !scoped || room === id || s.edges.some((e) => e.person === id && e.org === room))
              .map(([id, code]) => (
                <p key={id} className={warn}>
                  <button className={link} onClick={() => open(id)}>
                    {name(id)}
                  </button>{' '}
                  · {issues[code] || 'Cần xác minh'}
                </p>
              ))}
          </div>
        )}
        {plan && !groups.size && (
          <p className="flex items-center gap-2 text-sm">
            <ShieldCheck size={18} />
            Không có quyền nào cần cấp hoặc thu hồi trong phạm vi này.
          </p>
        )}
        {!!groups.size && (
          <fieldset disabled={busy || s.pending} className="min-w-0 space-y-3 [overflow-wrap:anywhere]">
            <label className="flex items-center gap-2 text-sm font-medium">
              <input
                type="checkbox"
                disabled={preview}
                checked={selection.length === groups.size}
                onChange={(e) => select(e.target.checked ? [...groups.keys()] : [])}
              />
              Chọn tất cả ({groups.size})
            </label>
            {!preview &&
              [...groups].map(([key, changes]) => (
                <label key={key} className="flex items-start gap-3 border-t pt-3 text-sm">
                  <input
                    className="mt-1"
                    type="checkbox"
                    checked={selection.includes(key)}
                    disabled={preview}
                    onChange={(e) =>
                      select(e.target.checked ? [...selection, key] : selection.filter((k) => k !== key))
                    }
                  />
                  <span>
                    {changes.map((c) => (
                      <span key={c.join()} className="block">
                        {change(c)}
                      </span>
                    ))}
                  </span>
                </label>
              ))}
            {preview ? (
              <div className="space-y-3 rounded-xl border p-4">
                <strong>Xác nhận {selected.length} thay đổi</strong>
                {[...new Set(selected.map((c) => c[1]))].map((o) => (
                  <p key={o}>
                    {org(o)} · {new Set(selected.filter((c) => c[1] === o).map((c) => c[2])).size} người
                  </p>
                ))}
                <p>
                  Cấp {selected.filter((c) => c[0] === '+').length} quyền · Thu hồi{' '}
                  {selected.filter((c) => c[0] === '-').length} quyền
                </p>
                {selected.map((c) => (
                  <p key={c.join()} className="text-sm">
                    {change(c)}
                  </p>
                ))}
                <input
                  aria-label="Lý do điều chỉnh"
                  placeholder="Lý do điều chỉnh"
                  className={field + ' w-full'}
                  value={reason}
                  maxLength={300}
                  onChange={(e) => explain(e.target.value)}
                />
                <div data-admin-actions className="flex flex-wrap gap-2">
                  <button className={button} onClick={() => setPreview(false)}>
                    Quay lại
                  </button>
                  <button disabled={!reason.trim()} className={action} onClick={() => refresh(true)}>
                    Xác nhận áp dụng
                  </button>
                </div>
              </div>
            ) : (
              <button className={action} disabled={!selection.length} onClick={() => setPreview(true)}>
                Xem trước {selected.length} thay đổi
              </button>
            )}
          </fieldset>
        )}
      </section>
      {!blocked && !!incomplete.length && (
        <section className={card}>
          <h2 className="font-semibold">Chưa đủ liên kết · {incomplete.length}</h2>
          {incomplete.map((e) => (
            <div
              key={e.org?.owner + e.person + e.role}
              className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-sm"
            >
              <span>
                {e.user?.name} · {e.org?.name}
              </span>
              <button className={link} onClick={() => open(e.org?.id ? e.person : e.org?.owner || '')}>
                {e.org?.id ? 'Liên kết tài khoản' : 'Thiết lập tổ chức'}
              </button>
            </div>
          ))}
        </section>
      )}
      {plan && (
        <section id="manual" className={card}>
          <h2 className="font-semibold">Quyền ngoài Portal · {manual.length}</h2>
          <p className={subtle}>Các quyền độc lập được giữ nguyên. Kiểm tra trực tiếp trên OJ nếu cần thu hồi.</p>
          {manual.map(([o, p, f, c]) => (
            <p key={[o, p, f, c].join()} className="mt-3 border-t pt-3 text-sm">
              {org(o)} · {person(p)} · {roles[f] || f} {c}
            </p>
          ))}
        </section>
      )}
    </div>
  );
}

const events: Record<string, string> = {
  bind: 'Liên kết tài khoản hoặc tổ chức',
  unlink: 'Gỡ liên kết',
  secondary: 'Đổi đồng phụ trách',
  sync: 'Đồng bộ quyền',
  repair: 'Điều chỉnh quyền',
  retry: 'Chờ kết nối lại',
  failed: 'Thao tác chưa hoàn tất',
  organization: 'Liên kết tổ chức',
  rename: 'Cập nhật tên trên OJ',
  transfer: 'Chuyển lớp',
  cancelTransfer: 'Hủy lịch chuyển',
  program: 'Đổi chương trình',
  transferDone: 'Hoàn tất chuyển lớp',
  create: 'Tạo lớp',
  student: 'Cập nhật học sinh',
  enroll: 'Ghi danh',
  drop_student: 'Dừng học',
  change_tutor: 'Đổi gia sư',
  set_status: 'Đổi trạng thái lớp',
  extend: 'Gia hạn lớp',
  applyBatch: 'Liên kết hàng loạt',
  createOrg: 'Tạo tổ chức',
  add_sessions: 'Thêm lịch học',
  edit_session: 'Dời buổi học',
  cancel_sessions: 'Hủy lịch học',
  edit_sessions: 'Sửa lịch học',
  rename_class: 'Đổi tên lớp',
  update_csat_fee: 'Điều chỉnh phí trung tâm',
  update_student_fee: 'Điều chỉnh học phí',
};
export function Journal({ data: s, classId }: { data: Snapshot; classId?: string }) {
  const key = 'oj.history.' + (classId ?? '*');
  const [query, search] = useViewState(key + '.q', ''),
    [filter, select] = useViewState(key + '.filter', ''),
    [limit, setLimit] = useViewState(key + '.limit', 20);
  const { name, change, org } = identifiers(s);
  const orgId = s.rows.find((r) => r.owner === classId)?.id;
  const members = new Set(s.edges.filter((e) => e.org === classId).map((e) => e.person));
  const logs = s.log.flatMap((entry) => {
    const d = entry.detail;
    const changes = Array.isArray(d.changes) ? d.changes.filter((c) => !classId || c[1] === orgId) : [];
    const problems = (d.issues || []).filter(([id]) => !classId || id === classId || members.has(id));
    const warnings = (d.warnings || []).filter((w) => !classId || (Array.isArray(w) && w[0] === orgId));
    if (
      classId &&
      !changes.length &&
      !problems.length &&
      !warnings.length &&
      ![d.source, d.target, d.owner].includes(classId)
    )
      return [];
    const actor = entry.actor ? 'Quản trị mẫu' : 'Hệ thống';
    const title = events[entry.event] || 'Cập nhật quyền';
    const failed = ['failed', 'retry'].includes(entry.event);
    const state = failed
      ? 'Cần kiểm tra'
      : d.state === 'recovered'
        ? 'Đã kết nối lại'
        : problems.length || warnings.length
          ? 'Có cảnh báo'
          : entry.event === 'sync' || entry.event === 'repair'
            ? 'Đã xác nhận'
            : 'Đã lưu';
    const target = d.name || name(d.owner) || [...new Set(changes.map((c) => org(c[1])))].join(', ');
    const details = [
      d.action && events[d.action],
      d.message,
      (d.before || d.after) && [d.before || 'Chưa có', d.after || 'Đã gỡ'].join(' → '),
      d.priorTutor && 'Gia sư trước · ' + name(d.priorTutor),
      d.tutor && (d.add === undefined ? 'Gia sư' : d.add ? 'Thêm' : 'Gỡ') + ' · ' + name(d.tutor),
      name(d.student),
      d.source && [name(d.source), name(d.target)].join(' → '),
      d.date && 'Ngày hiệu lực ' + d.date,
      d.reason && 'Lý do · ' + d.reason,
      ...changes.map(change),
      ...problems.map(([id, code]) => name(id) + ' · ' + (issues[code] || code)),
      warnings.length ? 'Quyền ngoài Portal · ' + warnings.length : '',
    ].filter(Boolean);
    if (filter && !(filter === 'attention' ? failed || state === 'Có cảnh báo' : filter === actor)) return [];
    if (![actor, title, target, state, ...details].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
      return [];
    return [{ entry, actor, title, target, state, details, failed }];
  });
  return (
    <section className={card + ' space-y-4'}>
      <h2 className="text-lg font-semibold">Nhật ký CSATOJ</h2>
      <div className="flex flex-wrap gap-2">
        <input
          type="search"
          className={field + ' flex-1'}
          aria-label="Tìm trong nhật ký"
          placeholder="Tên, lớp, tài khoản, lý do…"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        <select aria-label="Lọc nhật ký" className={field} value={filter} onChange={(e) => select(e.target.value)}>
          <option value="">Tất cả hoạt động</option>
          <option>Quản trị mẫu</option>
          <option>Hệ thống</option>
          <option value="attention">Cần kiểm tra</option>
        </select>
      </div>
      <p className={subtle}>{logs.length} kết quả trong 300 bản ghi gần nhất toàn hệ thống · Giờ Việt Nam</p>
      <div className="divide-y">
        {logs.slice(0, limit).map(({ entry, title, target, actor, state, details, failed }) => (
          <details key={entry.seq} className="py-3 text-sm">
            <summary className="cursor-pointer break-words">
              <strong>{title}</strong> {target}
              <span
                className={
                  'ml-2 text-xs font-semibold ' +
                  (failed || state === 'Có cảnh báo' ? 'text-amber-700' : 'text-teal-700')
                }
              >
                {state}
              </span>
              <span className="mt-1 block pl-4 text-xs text-muted-foreground">
                {stamp(entry.recorded_at)} · {actor}
              </span>
            </summary>
            <div className="ml-4 mt-2 space-y-1 break-words rounded-lg bg-secondary/50 p-3">
              {details.length ? details.map((text, i) => <p key={i}>{text}</p>) : 'Không có thay đổi quyền.'}
              {entry.actor && (
                <p className="break-all text-xs text-muted-foreground">Mã quản trị viên · {entry.actor}</p>
              )}
            </div>
          </details>
        ))}
      </div>
      {limit < logs.length && (
        <button className={button} onClick={() => setLimit(limit + 20)}>
          Xem thêm
        </button>
      )}
    </section>
  );
}

export function ClassAccess({ classId, history = false }: { classId: string; history?: boolean }) {
  const [s, set] = useState<Snapshot>(),
    [busy, wait] = useState(false),
    [message, notify] = useState('');
  useEffect(() => {
    let live = true;
    request({ op: 'read' })
      .then((v) => {
        if (live) set(v);
      })
      .catch((e) => {
        if (live) notify(e.message);
      });
    return () => {
      live = false;
    };
  }, [classId]);
  const { confirm, ConfirmDialog } = useConfirm();
  async function sync() {
    if (busy || !(await confirm(syncConfirmation))) return;
    wait(true);
    notify('');
    try {
      const next = await request({ op: 'sync' });
      set(next);
      notify(next.pending ? 'Đang chờ OJ xác nhận.' : 'Đã cập nhật quyền từ OJ.');
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Chưa kết nối được OJ.');
    } finally {
      wait(false);
    }
  }
  if (!s)
    return (
      <p role="status" className={subtle}>
        {message || 'Đang kiểm tra liên kết…'}
      </p>
    );
  if (history) return <Journal data={s} classId={classId} />;
  const row = s.rows.find((r) => r.owner === classId);
  if (!row) return <p className={warn}>Lớp này nằm ngoài phạm vi đồng bộ CSATOJ.</p>;
  const list = s.edges.filter((e) => e.org === classId).map((e) => ({ ...e, ...describeEdge(s, e) }));
  const manual = s.warnings.filter(([id]) => id === row.id);
  const job = s.jobs.find((j) => j.owner === classId);
  const count = (student: boolean) => {
    const group = list.filter((r) => (r.role === 'student') === student);
    return (s.pending ? '—' : group.filter((r) => r.granted).length) + ' / ' + group.length;
  };
  return (
    <section className={card + ' space-y-5'}>
      <ConfirmDialog />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="break-all text-lg font-semibold">{row.label || 'Chưa liên kết tổ chức'}</h2>
          <p className={subtle}>
            {s.checked ? 'Xác nhận gần nhất · ' + stamp(s.checked) : 'Chưa có xác nhận từ OJ'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {row.label && (
            <a
              target="_blank"
              rel="noopener noreferrer"
              className={button}
              href={'http://127.0.0.1:19765/organization/' + encodeURIComponent(row.label)}
            >
              Mở tổ chức OJ <ArrowUpRight size={15} />
            </a>
          )}
          <a className={button} href={detail(classId)}>
            Quản lý tổ chức
          </a>
        </div>
      </div>
      {(message || job || s.pending) && (
        <p role="status" className={warn}>
          {job?.error ||
            (job ? 'Đang tạo tổ chức.' : message || 'OJ chưa xác nhận. Quyền cũ có thể vẫn còn hiệu lực.')}
        </p>
      )}
      <div className="grid gap-2 sm:grid-cols-3">
        {[
          ['Học sinh có quyền', count(true)],
          ['Phân công có quyền', count(false)],
          ['Quyền cấp riêng', String(manual.length)],
        ].map(([text, n]) => (
          <div key={text} className="rounded-xl bg-secondary/60 p-3">
            <strong className="block text-xl tabular-nums">{n}</strong>
            <span className={subtle}>{text}</span>
          </div>
        ))}
      </div>
      <div className="divide-y">
        {list.map((e) => (
          <div
            key={e.person + e.role}
            className="grid items-center gap-1 py-3 text-sm sm:grid-cols-[1.3fr_1fr_1.3fr] sm:gap-3"
          >
            <a className={link + ' break-words'} href={detail(e.person)}>
              {e.user?.name}{' '}
              <span className="block break-all font-normal text-muted-foreground">
                {e.user?.label || 'Liên kết tài khoản'}
              </span>
            </a>
            <span>
              {e.role === 'student' ? 'Học sinh' : e.role === 'primary' ? 'Gia sư chính' : 'Đồng phụ trách'}
            </span>
            <span>
              {e.issue || (e.role === 'student' ? 'Thành viên' : 'Quản trị viên')}
              {e.manual ? ' · Cấp riêng' : ''}
            </span>
          </div>
        ))}
      </div>
      {manual.map(([o, p, f, c]) => (
        <p key={[o, p, f, c].join()} className={warn}>
          {identifiers(s).person(p)} · {roles[f] || f} {c} · Giữ nguyên quyền cấp riêng
        </p>
      ))}
      <div className="flex flex-wrap gap-2">
        <button className={action} disabled={busy} onClick={sync}>
          {busy ? 'Đang đồng bộ…' : 'Đồng bộ tất cả lớp'}
        </button>
        {row.id && (
          <a className={button} href={auditPath + '&class=' + classId}>
            Kiểm tra sai lệch
          </a>
        )}
        <a className={button} href={accessPath + '?view=history'}>
          Nhật ký toàn hệ thống
        </a>
      </div>
    </section>
  );
}
