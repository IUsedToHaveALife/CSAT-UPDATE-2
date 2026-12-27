'use client';
import { useViewState } from '@/components/layout/ViewState';
import { studentStatuses, statusColor } from '../status';
import { CheckSquare, Download, RotateCcw, Search, SlidersHorizontal, X, Plus } from 'lucide-react';
import { Actions, DirectoryFilter, filterOptions, clean } from './DirectoryControls';
import Link from 'next/link';
import { useEffect, useState, useRef, useMemo, type FormEvent } from 'react';
import {
  summarize,
  directoryRow,
  date,
  room,
  titles,
  held,
  money,
  debt,
  post,
  type Data,
  type Note,
  type Preview,
  type Student,
  type Kind,
} from './studentModel';
import { contactUrl } from '@/components/ContactLink';
import { FamilyChoice, familyDraft, familyPayload } from './FamilyChoice';
import { StudentProfile } from './StudentProfile';
import css from './StudentAdmin.module.css';
import { ProfileAccess } from '@/components/oj/Access';
import { FamilyPanel } from '@/app/admin/parents/FamilyPanel';

type FormAction = Kind | 'profile' | 'bulk' | 'note' | 'cancel';
export type Open = (action: FormAction, p?: Student, note?: Note, job?: string, source?: string) => void;
type Panel = {
  action: FormAction;
  p?: Student;
  note?: Note;
  job?: string;
  source?: string;
  target?: string;
  parent?: import('@/app/admin/parents/family').Account;
};
const route = '/admin/students/';
const basic = { school: 'Trường' };
function Directory({
  refresh,
  d,
  open,
  selected,
  pick,
  choosing,
  choose,
}: {
  refresh: () => void;
  d: Data;
  open: Open;
  selected: Student[];
  pick: (a: Student[]) => void;
  choosing: boolean;
  choose: (value: boolean) => void;
}) {
  const [filters, set] = useViewState<Record<string, string>>('students.filters', {});
  const [limit, show] = useViewState('students.limit', 30);
  const rows = useMemo(() => d.list.map((p) => directoryRow(d, p)), [d]);
  const f = filters;
  const [advanced, expand] = useViewState('students.advanced', false);
  const [popup, setPopup] = useState<{kind:'oj'|'parent'; student: Student}>();
  const ids = new Set(selected.map((p) => p.id));
  const options = useMemo(() => filterOptions(d.classes), [d.classes]);
  const rooms = useMemo(() => new Map(d.classes.map((c) => [c.id, c])), [d.classes]);
  function resetSelection() {
    pick([]);
    choose(false);
  }
  function filter(k: string, v: string) {
    set({ ...filters, [k]: v });
    resetSelection();
    show(30);
  }
  const has = (k: string, v: string) => !f[k] || v === f[k];
  const cards = ['Tất cả', ...studentStatuses] as const;
  const results = rows.filter((r) => {
    const { p } = r;
    if (f.card && f.card !== 'Tất cả' && f.card !== r.status) return false;
    if (
      f.search &&
      ![p.name, p.phone, p.contact, p.username, p.parent].some((s) => s && clean(s).includes(clean(f.search)))
    )
      return false;
    if (
      (f.room || f.tutor || f.program) &&
      !r.live.some((e) => {
        const c = rooms.get(e.room);
        return c && has('room', c.id) && has('tutor', c.tutorId || '') && has('program', c.program);
      })
    )
      return false;
    return (
      has('grade', p.extra.grade) &&
      has('school', p.extra.school) &&
      has('province', p.province) &&
      has('level', p.extra.level) &&
      has('fees', r.fees) &&
      has('parent', r.parent) &&
      has('oj', r.oj) &&
      (!f.att ||
        (f.att === 'Vắng liên tiếp' ? r.streak : f.att === 'Có buổi vắng' ? r.absent : !r.attended)) &&
      (!f.sub || (r.available && (f.sub === 'Có bài nộp' ? !!r.attempts.length : !r.attempts.length))) &&
      (!f.flag || r.flags.includes(f.flag))
    );
  });
  function select(key: string, name: string, values: string[]) {
    return (
      <select value={f[key] || ''} aria-label={name} onChange={(e) => filter(key, e.target.value)}>
        <option value="">{name}</option>
        {[...new Set(values.filter(Boolean))]
          .sort((a, b) => a.localeCompare(b, 'vi'))
          .map((x) => (
            <option key={x}>{x}</option>
          ))}
      </select>
    );
  }
  async function download() {
    const XLSX = await import('xlsx');
    const book = XLSX.utils.book_new();
    const items = results
      .filter((r) => !choosing || ids.has(r.p.id))
      .map(({ p, status, live, oj, fees, balance, parent, access, google, attended, absent, ratio }) => ({
        'Họ tên': p.name,
        'Trạng thái': status,
        Lớp: live.map((e) => room(d, e.room) + (held(e) ? ' (tạm dừng)' : '')).join(', '),
        Khối: p.extra.grade,
        Trường: p.extra.school,
        Tỉnh: p.province,
        'Trình độ': p.extra.level,
        'Liên hệ': p.contact,
        'Phụ huynh': p.parent,
        SĐT: p.phone,
        'Liên kết phụ huynh': parent,
        'Quyền xem của phụ huynh': access,
        'Google của phụ huynh': google,
        'Liên hệ phụ huynh': p.parent_link,
        CSATOJ: p.username,
        Quyền: oj,
        'Có mặt': attended,
        Vắng: absent,
        'BTVN đạt': ratio,
        'Học phí': fees,
        'Còn nợ': balance,
      }));
    const sheet = XLSX.utils.json_to_sheet(items);
    sheet['!cols'] = Object.keys(items[0]).map(() => ({ wch: 22 }));
    XLSX.utils.book_append_sheet(book, sheet, 'Học sinh');
    XLSX.writeFile(book, 'Hoc-sinh-' + d.day + '.xlsx');
  }
  return (
    <>
      {popup?.kind === 'oj' && <ProfileAccess owner={popup.student.id} name={popup.student.name} close={() => setPopup(undefined)} refresh={refresh} />}
      {popup?.kind === 'parent' && <FamilyPanel phone={popup.student.phone || ''} close={() => setPopup(undefined)} refresh={() => {}} />}
      <header>
        <h1>Học viên</h1>
        <Link href="/admin/oj/access?kind=student">Liên kết CSATOJ</Link>
        <button className={css.addStudent} onClick={() => open('profile')}>
          <Plus size={16} /> Thêm học viên
        </button>
      </header>
      <section className={css.directory}>
        <div className={css.statusBar} role="group" aria-label="Trạng thái học viên">
          {cards.map((key) => (
            <button
              key={key}
              aria-pressed={(f.card || 'Tất cả') === key}
              onClick={(e) => {
                e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' });
                filter('card', key);
              }}
            >
              {key}
              <strong>{key === 'Tất cả' ? rows.length : rows.filter((r) => r.status === key).length}</strong>
            </button>
          ))}
        </div>
        <div className={css.searchBar}>
          <div className={css.searchBox}>
            <Search size={16} />
            <input
              aria-label="Tìm học sinh"
              type="search"
              value={f.search || ''}
              placeholder="Tên, điện thoại, tài khoản OJ…"
              onChange={(e) => filter('search', e.target.value)}
            />
          </div>
          <DirectoryFilter
            label="Lớp"
            options={options.rooms}
            value={f.room}
            onChange={(v) => filter('room', v)}
          />
          <DirectoryFilter
            label="Gia sư"
            options={options.tutors}
            value={f.tutor}
            onChange={(v) => filter('tutor', v)}
          />
          <button aria-expanded={advanced} aria-controls="student-advanced" onClick={() => expand(!advanced)}>
            <SlidersHorizontal size={15} /> Bộ lọc khác
            {Object.keys(f).filter((k) => f[k] && !['card', 'search', 'tutor', 'room'].includes(k)).length ||
              ''}
          </button>
          <button
            className={css.clear}
            onClick={() => {
              set({});
              resetSelection();
              show(30);
            }}
          >
            <RotateCcw size={14} /> Xóa bộ lọc
          </button>
        </div>
        <div id="student-advanced" hidden={!advanced}>
          <div className={css.grid}>
            {select(
              'grade',
              'Khối',
              d.list.map((p) => p.extra.grade),
            )}
            {select(
              'school',
              'Trường',
              d.list.map((p) => p.extra.school),
            )}
            {select(
              'province',
              'Tỉnh thành',
              d.list.map((p) => p.province),
            )}
            {select(
              'level',
              'Trình độ',
              d.list.map((p) => p.extra.level),
            )}
            {select(
              'program',
              'Chương trình',
              d.classes.map((c) => c.program),
            )}
            {select('att', 'Chuyên cần', ['Có buổi vắng', 'Vắng liên tiếp', 'Chưa học buổi nào'])}
            {select(
              'oj',
              'CSATOJ',
              rows.map((r) => r.oj),
            )}
            {select('sub', 'Bài nộp', ['Có bài nộp', 'Chưa nộp bài'])}
            {select(
              'fees',
              'Học phí',
              rows.map((r) => r.fees),
            )}
            {select(
              'parent',
              'Phụ huynh',
              rows.map((r) => r.parent),
            )}
            {select(
              'flag',
              'Cảnh báo',
              rows.flatMap((r) => r.flags),
            )}
          </div>
        </div>
        <div className={css.tools}>
          <b aria-live="polite">
            {choosing ? 'Đã chọn ' + ids.size + ' / ' + results.length : results.length + ' học viên'}
          </b>
          {choosing && (
            <button disabled={!ids.size} onClick={() => open('bulk')}>
              Cập nhật chung
            </button>
          )}
          <button
            onClick={() => (choosing ? resetSelection() : choose(true))}
            disabled={!choosing && !results.length}
          >
            {choosing ? (
              <>
                <X size={15} /> Hủy chọn
              </>
            ) : (
              <>
                <CheckSquare size={15} /> Chọn nhiều
              </>
            )}
          </button>
          <button disabled={choosing ? !ids.size : !results.length} onClick={download}>
            <Download size={15} /> Xuất Excel ({choosing ? ids.size : results.length})
          </button>
        </div>
        {choosing && (
          <label className={css.selectAll}>
            <input
              type="checkbox"
              ref={(el) => {
                if (el) el.indeterminate = ids.size > 0 && ids.size < results.length;
              }}
              checked={!!results.length && ids.size === results.length}
              onChange={(e) => pick(e.target.checked ? results.map((r) => r.p) : [])}
            />{' '}
            Chọn tất cả {results.length} kết quả
          </label>
        )}
        <div className={css.scroll}>
          <table className={css.directoryTable}>
            <thead>
              <tr>
                {choosing && <th className={css.checkCell} aria-label="Chọn" />}
                {['Học viên', 'Lớp & trạng thái', 'CSATOJ', 'Học phí', 'Thao tác'].map((k) => (
                  <th key={k}>{k}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {results.slice(0, limit).map((r) => (
                <tr key={r.p.id} data-checked={ids.has(r.p.id)}>
                  {choosing && (
                    <td className={css.checkCell}>
                      <input
                        type="checkbox"
                        aria-label={'Chọn ' + r.p.name}
                        checked={ids.has(r.p.id)}
                        onChange={(e) =>
                          pick(
                            e.target.checked ? [...selected, r.p] : selected.filter((p) => p.id !== r.p.id),
                          )
                        }
                      />
                    </td>
                  )}
                  <td className={css.identity}>
                    <Link href={route + r.p.id}>{r.p.name}</Link>
                    <small>
                      {[r.p.extra.grade, r.p.extra.school, r.p.phone].filter(Boolean).join(' · ')}
                    </small>
                    {r.flags
                      .filter((k) => !k.startsWith('OJ') && k !== 'Còn nợ')
                      .map((k) => (
                        <small className={css.warn} key={k}>
                          {k}
                        </small>
                      ))}
                  </td>
                  <td>
                    <b style={{ color: statusColor[r.status] }}>{r.status}</b>
                    {r.live.map((e) => (
                      <small key={e.id}>
                        {room(d, e.room)}
                        {held(e)
                          ? ' · Dự kiến học lại ' + date(e.expected)
                          : e.start > d.day
                            ? ' · Bắt đầu ' + date(e.start)
                            : ''}
                      </small>
                    ))}
                    {r.jobs.map((j) => (
                      <small key={j.id}>
                        {titles[j.payload.kind]} {j.payload.target ? room(d, j.payload.target) : ''} ·{' '}
                        {date(j.day)}
                      </small>
                    ))}
                  </td>
                  <td data-label="CSATOJ">
                    <span>{r.p.username || 'Liên kết'}</span>
                    <small>{r.oj}</small>
                  </td>
                  <td data-label="Học phí" className={r.balance ? css.warn : ''}>
                    {r.balance ? money(r.balance) : r.fees}
                  </td>
                  <td className={css.actionsCell}>
                    <Actions r={r} open={open} showOJ={() => setPopup({kind:'oj', student:r.p})} showParent={() => setPopup({kind:'parent', student:r.p})} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!results.length && <p>Không có học sinh phù hợp.</p>}
        {results.length > limit && <button onClick={() => show(limit + 30)}>Xem thêm</button>}
      </section>
    </>
  );
}

function Impact({ v, d }: { v: Preview; d: Data }) {
  const x = v.clean;
  return (
    <div className={css.stack}>
      <p>
        <b>
          {titles[x.kind]} · {date(x.date)}
        </b>{' '}
        — {x.reason}
      </p>
      {v.exits.map((e) => (
        <p key={e.id}>
          {room(d, e.room)} · {money(e.fee)}/buổi ·{' '}
          {x.keep ? 'Giữ quyền' : x.target === e.room ? 'Khôi phục quyền' : 'Gỡ quyền theo lớp'} OJ (
          {v.rooms.find((c) => c.id === e.room)?.org || 'chưa gắn tổ chức'})
        </p>
      ))}
      {x.expected && (
        <p>
          Dự kiến học lại {date(x.expected)}. Chỉ tiếp tục điểm danh và tính phí sau khi xác nhận học lại.
        </p>
      )}
      {x.target && (
        <p>
          Vào <b>{room(d, x.target)}</b> · {money(x.fee)}/buổi · Đồng bộ OJ (
          {v.rooms.find((c) => c.id === x.target)?.org || 'chưa gắn tổ chức'})
        </p>
      )}
      <p>Quyền từ các lớp khác và lịch sử bài nộp được giữ nguyên.</p>
      {v.conflicts.map((c, i) => (
        <p className={css.warn} key={i}>
          Trùng lịch {date(c.day)} lúc {c.time} với {room(d, c.room)} ({c.other}).
        </p>
      ))}
      <details>
        <summary>
          Ngừng {v.affected.length} buổi · Thêm {v.added.length} buổi đã lên lịch
        </summary>
        {[...v.affected, ...v.added].map((s) => (
          <p key={s.id}>
            {room(d, s.room)} · {date(s.day)} · {s.start}–{s.finish}
          </p>
        ))}
      </details>
      <p>
        {v.unbilled.length} buổi tính phí chưa chốt ·{' '}
        {money(v.unbilled.reduce((n, a) => n + (a.fee || 0), 0))}. Còn nợ {money(debt(v.unpaid))}.
      </p>
      {v.unpaid.map((a, i) => (
        <small key={i}>
          {room(d, a.room)} · {a.period} · {money(a.balance)}
        </small>
      ))}
      <small>
        Không điều chỉnh điểm danh cũ hay học phí đã chốt.{' '}
        {x.date > d.day ? 'Lịch sẽ chạy khi Portal local hoạt động từ ngày hiệu lực.' : ''}
      </small>
    </div>
  );
}
export function StudentEditor({
  d,
  panel,
  selected,
  close,
  saved,
}: {
  d: Data;
  panel: Panel;
  selected: Student[];
  close: () => void;
  saved: () => void;
}) {
  const { action: k, p, note, job } = panel;
  const [draft,setDraft]=useState(()=>panel.parent?{...familyDraft(),mode:'link' as const,phone:panel.parent.phone,match:panel.parent}:familyDraft(p));
  const chooseFamily=k==='profile' && !p?.parent_id;
  const family=chooseFamily ? familyPayload(draft) : undefined;
  const dialog = useRef<HTMLDialogElement>(null);
  const r = p ? summarize(d, p) : null;
  const options = k === 'resume' ? r?.holds : k === 'leave' ? r?.live : r?.active;
  const [source, setSource] = useState(panel.source || options?.[0]?.id || '');
  const from = options?.find((e) => e.id === source);
  const [category, setCategory] = useState(note?.category || 'Học tập');
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const [view, preview] = useState<Preview>();
  const change = Object.hasOwn(titles, k);
  const join = ['enroll', 'transfer', 'resume'].includes(k);
  useEffect(() => {
    const el = dialog.current;
    el?.showModal();
    return () => el?.close();
  }, []);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || (chooseFamily && !family)) return;
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError('');
    try {
      if (k === 'profile' && p?.parent_id && typeof fields.parent_link === 'string') {
        const raw = fields.parent_link.trim();
        if (raw && raw !== p.parent_link) {
          const url = contactUrl(raw);
          if (!url || url.href.length > 2000) throw Error('Nhập liên kết liên hệ hợp lệ hoặc để trống.');
          fields.parent_link = url.href;
        }
      }
      if (change && !view) {
        const v = await post<Preview>({
          op: 'preview',
          input: { ...fields, student: p?.id, kind: k, fee: Number(fields.fee), keep: fields.keep === 'on' },
        });
        preview(v);
        dialog.current?.scrollTo(0, 0);
        return;
      }
      if (view) await post({ op: 'change', input: view.clean, confirm: view.token });
      else if (k === 'note')
        await post({
          op: k,
          student: p?.id,
          note: { ...fields, pinned: !!fields.pinned, id: note?.id, revision: note?.revision },
        });
      else if (k === 'bulk')
        await post({ op: k, versions: Object.fromEntries(selected.map((s) => [s.id, s.revision])), fields });
      else if (k === 'cancel') await post({ op: k, student: p?.id, id: job });
      else await post({ op: k, student: p?.id, revision: p?.revision, fields, family });
      saved();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const profile: Record<string, string> = {
    name: p?.name || '',
    date_of_birth: p?.dob || '',
    student_contact: p?.contact || '',
    province: p?.province || '',
    parent_name: p?.parent || '',
    parent_number: p?.phone || '',
    parent_link: p?.parent_link || '',
    notes: p?.notes || '',
    ...p?.extra,
  };
  const fields =
    k === 'bulk'
      ? basic
      : {
          name: 'Họ tên',
          date_of_birth: 'Ngày sinh',
          ...basic,
          province: 'Tỉnh thành',
          student_contact: 'Liên hệ học sinh',
          parent_name: 'Tên phụ huynh',
          parent_number: 'Điện thoại phụ huynh',
          parent_link: 'Liên kết liên hệ phụ huynh (tùy chọn)',
          notes: 'Ghi chú hồ sơ dùng chung',
        };
  const label = change
    ? titles[k as Kind]
    : k === 'bulk'
      ? 'Cập nhật chung'
      : k === 'cancel'
        ? 'Hủy lịch'
        : k === 'note'
          ? 'Ghi chú nội bộ'
          : p
            ? 'Sửa hồ sơ'
            : 'Thêm học sinh';
  return (
    <dialog
      ref={dialog}
      aria-label={label+(p?' · '+p.name:'')}
      className={k === 'profile' ? css.studentForm : undefined}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <form onSubmit={submit} className={css.stack}>
        <h2>
          {view ? 'Xác nhận · ' : ''}
          {label} {p ? ' · ' + p.name : ''}
        </h2>
        {(k === 'bulk' || k === 'profile') && (
          <>
            {k === 'bulk' && <p>Áp dụng cho {selected.length} học sinh. Để trống để giữ giá trị cũ.</p>}
            <div className={css.grid}>
              {k === 'profile' && p && (
                r?.live.length ? (
                  <div>
                    <strong>Trạng thái · {p.status}</strong>
                    <p>Đóng biểu mẫu, chọn ⋯ → Lớp học để thay đổi trạng thái và quyền OJ.</p>
                  </div>
                ) : (
                  <label>Trạng thái
                    <select name="status" defaultValue={p.status}>
                      {studentStatuses.map((status) => <option key={status}>{status}</option>)}
                    </select>
                  </label>
                )
              )}
              {Object.entries(fields).filter(([key])=>!chooseFamily || !key.startsWith('parent_')).map(([key, text]) => (
                <label key={key}>
                  {text}
                  {key === 'notes' ? (
                    <textarea
                      name={key}
                      rows={2}
                      maxLength={2000}
                      defaultValue={profile[key] || ''}
                    />
                  ) : (
                    <input
                      name={key}
                      required={key === 'name'||(!!panel.parent&&key==='date_of_birth')}
                      maxLength={key === 'parent_link' || key === 'student_contact' ? 2000 : 150}
                      type={key === 'date_of_birth' ? 'date' : 'text'}
                      readOnly={!!p?.parent_id && ['parent_name', 'parent_number'].includes(key)}
                      defaultValue={profile[key] || ''}
                    />
                  )}
                </label>
              ))}
            </div>
            {panel.parent?<label>Liên kết với {panel.parent.display_name} · {panel.parent.phone}
              <textarea required maxLength={300} placeholder="Lý do liên kết" value={draft.reason} onChange={e=>setDraft({...draft,reason:e.target.value})}/>
            </label>:chooseFamily && <FamilyChoice draft={draft} update={setDraft} disabled={busy} />}
            {p?.parent_id && <small>Đổi tên hoặc số điện thoại chung trong mục Phụ huynh. Liên kết phụ huynh dùng chung cho các con.</small>}
          </>
        )}
        {k === 'cancel' && (
          <p>
            Hủy lịch {titles[d.jobs.find((j) => j.id === job)!.payload.kind]} ngày{' '}
            {date(d.jobs.find((j) => j.id === job)!.day)}?
          </p>
        )}
        {k === 'note' && (
          <>
            <label>
              Phân loại
              <select name="category" value={category} onChange={(e) => setCategory(e.target.value)}>
                {['Học tập', 'Lịch học', 'Học phí', 'Phụ huynh', 'Bàn giao'].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            <label>
              Nội dung
              <textarea name="body" rows={4} required maxLength={4000} defaultValue={note?.body} />
            </label>
            <label>
              Nhắc vào ngày
              <input name="reminder" type="date" defaultValue={note?.day || ''} />
            </label>
            <label>
              <input name="pinned" type="checkbox" defaultChecked={note?.pinned} /> Ghim trên hồ sơ
            </label>
            {category === 'Bàn giao' ? (
              <label>
                Chia sẻ nội dung với gia sư phụ trách
                <select name="handoff" defaultValue={note?.handoff || ''}>
                  <option value="">Chỉ admin</option>
                  {r?.active.map((e) => (
                    <option key={e.id} value={e.room}>
                      {room(d, e.room)}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <small>Chỉ admin xem được ghi chú này.</small>
            )}
          </>
        )}
        {change && (
          <fieldset hidden={!!view} disabled={!!view}>
            {k !== 'enroll' && (
              <label>
                Lớp hiện tại
                <select name="source" required value={source} onChange={(e) => setSource(e.target.value)}>
                  {options?.filter(e=>k!=='leave'||!panel.source||panel.source===e.id).map((e) => (
                    <option key={e.id} value={e.id}>
                      {room(d, e.room)} {k!=='transfer' && ' · '+money(e.fee)+'/buổi'} {held(e) ? ' · Tạm dừng' : ''}
                    </option>
                  ))}
                  {k === 'leave' && !panel.source && <option value="all">Tất cả lớp, kể cả tạm dừng</option>}
                </select>
                {k==='transfer' && from && <small className="mt-1 block font-normal text-muted-foreground">Học phí hiện tại · {money(from.fee)}/buổi</small>}
              </label>
            )}
            {join && (
              <div key={source} className={css.grid} data-enrollment-fields="">
                <label>
                  Lớp đích
                  <select name="target" required defaultValue={k === 'resume' ? from?.room : k==='enroll'?panel.target:''}>
                    <option value="">Chọn lớp</option>
                    {d.classes
                      .filter(
                        (c) =>
                          c.status === 'active' && (!panel.target||k!=='enroll'||c.id===panel.target) &&
                          !r?.live.some((e) => e.room === c.id && !(k === 'resume' && e.id === source)),
                      )
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} · {c.tutor || 'Chưa có gia sư'}
                        </option>
                      ))}
                  </select>
                </label>
                <label>
                  Học phí mỗi buổi (đ)
                  <input
                    name="fee"
                    type="number"
                    min="0"
                    max="99999999"
                    required
                    defaultValue={k==='enroll'&&panel.target?100000:from?.fee ?? ''}
                  />
                </label>
              </div>
            )}
            <label>
              Ngày hiệu lực
              <input name="date" type="date" required min={d.day} defaultValue={d.day} />
            </label>
            {k === 'pause' && (
              <>
                <label>
                  Dự kiến học lại
                  <input name="expected" type="date" required min={d.day} />
                </label>
                <label>
                  <input type="checkbox" name="keep" /> Giữ quyền OJ của lớp trong thời gian tạm dừng
                </label>
                <small>Nếu bỏ chọn, quyền theo lớp sẽ được gỡ từ ngày hiệu lực.</small>
              </>
            )}
            <label>
              Lý do
              <textarea name="reason" placeholder="Nhập lý do thay đổi" required rows={2} maxLength={500} />
            </label>
          </fieldset>
        )}
        {view && <Impact v={view} d={d} />}
        {error && (
          <p role="alert" className={css.warn}>
            {error}
          </p>
        )}
        <div data-admin-actions className={css.row}>
          <button type="button" disabled={busy} onClick={close}>
            Đóng
          </button>
          {view && (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                preview(undefined);
                setError('');
              }}
            >
              Chỉnh lại
            </button>
          )}
          <button className={css.primary} disabled={busy || !!view?.conflicts.length || (chooseFamily && !family)} type="submit">
            {busy ? 'Đang xử lý…' : view || k === 'cancel' ? 'Xác nhận' : change ? 'Xem trước' : chooseFamily && draft.mode === 'link' ? 'Lưu và liên kết' : 'Lưu'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
export function StudentAdmin({ studentId }: { studentId?: string }) {
  const [data, load] = useState<Data>(),
    [error, fail] = useState(''),
    [version, reload] = useState(0);
  const [choosing, choose] = useState(false);
  const [selected, pick] = useState<Student[]>([]),
    [panel, edit] = useState<Panel>();
  const [message, notify] = useState('');
  useEffect(() => {
    let live = true;
    post<Data>({ op: 'read', student: studentId })
      .then((d) => {
        if (live) {
          load(d);
          fail('');
        }
      })
      .catch((err) => {
        if (live) fail(err.message);
      });
    return () => {
      live = false;
    };
  }, [version, studentId]);
  const open: Open = (action, p, note, job, source) => {
    notify('');
    edit({ action, p, note, job, source });
  };
  const person = data?.list.find((p) => p.id === studentId);
  return (
    <div className={css.root}>
      {error && (
        <p className={css.warn} role="alert">
          {error} <button onClick={() => reload((n) => n + 1)}>Tải lại</button>
        </p>
      )}
      {message && <p role="status">{message}</p>}
      {data && !studentId && !data.judge && (
        <p className={css.warn}>Chưa đọc được kết quả OJ. Các chỉ số bài nộp tạm ẩn.</p>
      )}
      {data && (!studentId || person) ? (
        person ? (
          <StudentProfile
            key={person.id}
            d={data}
            p={person}
            refresh={() => reload(n => n + 1)}
            open={open}
          />
        ) : (
          <Directory
            refresh={() => reload(n => n + 1)}
            d={data}
            open={open}
            selected={selected}
            pick={pick}
            choosing={choosing}
            choose={choose}
          />
        )
      ) : (
        !error && <p>Đang tải hồ sơ…</p>
      )}
      {data && panel && (
        <StudentEditor
          d={data}
          panel={panel}
          selected={selected}
          close={() => edit(undefined)}
          saved={() => {
            edit(undefined);
            pick([]);
            choose(false);
            notify('Đã lưu thay đổi.');
            reload((n) => n + 1);
          }}
        />
      )}
    </div>
  );
}
export function StudentHandoff({ id }: { id: string }) {
  const [data, set] = useState<{ student: string; notes: { name: string; body: string }[] }>();
  useEffect(() => {
    let live = true;
    post<{ name: string; body: string }[]>({ student: id }, 'handoff')
      .then((notes) => {
        if (live) set({ student: id, notes });
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [id]);
  return data?.student === id && data.notes.length ? (
    <div className={css.root}>
      <section>
        <h2>Bàn giao từ quản trị viên</h2>
        {data.notes.map((n, i) => (
          <p key={i}>
            {n.name} · {n.body}
          </p>
        ))}
      </section>
    </div>
  ) : null;
}
