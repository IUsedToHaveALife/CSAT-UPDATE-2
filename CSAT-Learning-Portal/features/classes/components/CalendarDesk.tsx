'use client';
import {AdminAssignment} from '@/components/oj/AdminAssignment';
import { useState, useEffect, useRef, type FormEvent, type DragEvent } from 'react';
import Link from 'next/link';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Lesson, type LessonPopup } from './AdminLesson';
import layout from './Classroom.module.css';
import { useSearchParams } from 'next/navigation';
import { date, money } from '@/features/students/components/studentModel';
import {
  plus,
  weekStart,
  dayNo,
  weekdays,
  roomName,
  student,
  teacher,
  lessonPage,
  minute,
  type Session,
} from './teachingModel';
import { useDesk, send, currentDay, movable, states, stateOf, dayText, type Desk } from './deskModel';
import base from '@/features/students/components/StudentAdmin.module.css';
import css from './Coordination.module.css';
type Tool = 'move' | 'cancel' | 'info';
type Selection = { tutor?:boolean; ids?:string[]; matching?:boolean; s: Session; tool: Tool; day?: string; hour?: string;end?:string };
type Slot = { day: string; start: string; finish: string };
type Preview = {
  token: string;
  cancelled?:Slot[];
  title: string;
  warnings: string[];
  blocked: string[];
  items: (Slot & { old?: string; tutor: string; rate: number; roster: string[] })[];
  conflicts: (Slot & { room: string; reasons: string[] })[];
  options: (Slot & { free: boolean })[];
  contests: { id: number; name: string; action: string; start?: string; end?: string }[];
};
const local = (s: string) => new Date(s).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
const fmt = (n: number) => String(n).padStart(2, '0');
const clock = (n: number) => fmt(Math.floor(n / 60)) + ':' + fmt(n % 60);
export function ClassMove({session,close,saved}:{session:Session;close:()=>void;saved:(note:string)=>void}) {
  const {data,error}=useDesk(session.day.slice(0,7));
  const s=data?.sessions.find(x=>x.id===session.id && x.room===session.room);
  if (!data || !s || !movable(data,s)) return <div role="status">
    {error || (data?'Buổi này không còn sửa được.':'Đang tải lịch…')} <button onClick={close}>Đóng</button>
  </div>;
  return <Editor d={data} selection={{s,tool:'move'}} close={close} saved={saved}/>;
}
export type ScheduleChoice={tool:'cancel'|'move';id:string;matching?:boolean;ids?:string[]};
export function ScheduleDialog({room,choice,tutor,close,saved}:{
 room:string;choice:ScheduleChoice;tutor:boolean;close:()=>void;saved:()=>void
}){
 const [data,set]=useState<Desk>();
 const [error,fail]=useState('');
 const prompt=useRef<HTMLDialogElement>(null);
 useEffect(()=>{
   let live=true;
   send<Desk>({op:'read',month:currentDay().slice(0,7),room}).then(d=>{if(live)set(d)}).catch(e=>{if(live)fail(e.message)});
   return ()=>{live=false};
 },[room]);
 const s=data?.sessions.find(s=>s.room===room && s.id===choice.id);
 useEffect(()=>{if(!s&&!prompt.current?.open)prompt.current?.showModal()},[s]);
 return <div className={base.root}>
   {data&&s?<Editor d={data} selection={{s,tutor,tool:choice.tool,matching:choice.matching,ids:choice.ids}}
     close={close} saved={saved}/>:
     <dialog ref={prompt} onCancel={close}><div className={base.stack}>
       <h2>Lịch học</h2>
       {error||(!data?'Đang tải…':'Không tìm thấy buổi trong lớp.')}
       <button onClick={close}>Đóng</button>
     </div></dialog>}
 </div>;
}
function Editor({
  d,
  selection,
  close,
  saved,
}: {
  d: Desk;
  selection: Selection;
  close: () => void;
  saved: (note: string) => void;
}) {
  const { s, tutor, ids, matching } = selection;
  const [setTime,toggleTime]=useState(false);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    el?.showModal();
    return () => el?.close();
  }, []);
  const [kind, set] = useState(selection.tool),
    [scope, range] = useState('one');
  const [day, changeDay] = useState(selection.day || s.day);
  const [start, begin] = useState(selection.hour || s.start),
    [finish, end] = useState(
      selection.end || (selection.hour
        ? clock(Math.min(1439, minute(selection.hour) + minute(s.finish) - minute(s.start)))
        : s.finish),
    );
  const [result, show] = useState<{ v: Preview; input: object }>(),
    [busy, wait] = useState(false),
    [error, fail] = useState('');
  const v = result?.v;
  const month = d.day.slice(0, 7);
  function tool(k: Tool) {
    set(k);
    fail('');
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    wait(true);
    fail('');
    try {
      if (!result) {
        const fields = Object.fromEntries(new FormData(event.currentTarget));
        const input = { ...fields, id: s.id, kind, scope:ids?'selected':matching?'matching':scope, ids,setTime,day,start,finish };
        const v = await send<Preview>({ op: 'preview', input, month });
        show({ v, input });
        ref.current?.scrollTo(0, 0);
      } else {
        const res = await send<{ warning?: string }>({
          op: 'confirm',
          month,
          input: result.input,
          token: result.v.token,
        });
        saved(res.warning || 'Đã lưu và cập nhật lịch học.');
      }
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <form onSubmit={submit} className={base.stack}>
        <header>
          <h2>{kind==='cancel'?'Hủy buổi · ':kind==='move'?'Sửa lịch · ':''}{roomName(d, s.room)}</h2>
          <button type="button" disabled={busy} onClick={close}>
            Đóng
          </button>
        </header>
        <div>
          <b>{dayText(s)}</b>
          <p>
            {teacher(d, s.tutor)} · {states[stateOf(d, s)]}
            {s.locked ? ' · Đã chốt sổ' : ''}
          </p>
        </div>
        {kind === 'info' ? (
          <>
            {(s.content || s.published?.content) && <p>{s.content || s.published?.content}</p>}
            <p>{s.roster.map((id) => student(d, id)).join(', ') || 'Chưa có danh sách'}</p>
            {s.cancellation && <p>Lý do hủy · {s.cancellation}</p>}
            <div data-admin-actions className={base.row}>
              {movable(d, s) && (
                <>
                  <button type="button" className={base.primary} onClick={() => tool('move')}>
                    Đổi lịch
                  </button>
                  <button type="button" onClick={() => tool('cancel')}>
                    Hủy buổi
                  </button>
                </>
              )}
              <Link href={lessonPage(s)}>Mở chi tiết buổi học</Link>
            </div>
          </>
        ) : (
          <>
            <fieldset hidden={!!v} disabled={!!v}>
              {kind === 'move' && !ids && (
                <>
                  <label>
                    Phạm vi
                    <select value={scope} onChange={(e) => range(e.target.value)}>
                      <option value="one">Chỉ buổi này</option>
                      <option value="future">Buổi này và các buổi tiếp theo</option>
                      <option value="weekday">Cùng thứ từ buổi này</option>
                      <option value="range">Khoảng ngày cụ thể</option>
                    </select>
                  </label>
                  {scope === 'range' && (
                    <div className={base.grid}>
                      <label>
                        Từ ngày
                        <input
                          type="date"
                          name="from"
                          required
                          defaultValue={s.day}
                          min={d.day}
                          max={s.day}
                        />
                      </label>
                      <label>
                        Đến ngày
                        <input type="date" name="to" required min={s.day} defaultValue={s.day} />
                      </label>
                    </div>
                  )}
                  {scope !== 'one' && (
                    <small>
                      Các buổi đã xếp của lớp dịch cùng số ngày và cùng mức thay đổi giờ bắt đầu, kết thúc.
                    </small>
                  )}
                </>
              )}
              {ids&&<>
                <b>Đã chọn {ids.length} buổi</b>
                <label><input type="checkbox" checked={setTime} onChange={e=>toggleTime(e.target.checked)}/> Đổi giờ tất cả buổi đã chọn</label>
                <label>Nội dung dự kiến<textarea name="content" maxLength={2000} placeholder="Để trống để giữ nguyên" required={!setTime}/></label>
              </>}
              {matching&&<>
                <b>Hủy các buổi cùng thứ và giờ</b>
                <div className={base.grid}>{['from','to'].map(k=><label key={k}>{k==='from'?'Từ ngày':'Đến ngày'}
                  <input type="date" name={k} required defaultValue={s.day} min={d.day}/></label>)}</div>
              </>}
              {kind === 'move' && (!ids||setTime) && (
                <div className={base.grid} data-session-time="">
                  {!ids&&<label>
                    Ngày mới
                    <input
                      type="date"
                      min={d.day}
                      value={day}
                      onChange={(e) => changeDay(e.target.value)}
                      required
                    />
                  </label>}
                  <label>
                    Bắt đầu
                    <input type="time" value={start} onChange={(e) => begin(e.target.value)} required />
                  </label>
                  <label>
                    Kết thúc
                    <input type="time" value={finish} onChange={(e) => end(e.target.value)} required />
                  </label>
                </div>
              )}
              <label>
                Lý do
                <textarea required name="reason" maxLength={500} rows={2} />
              </label>
            </fieldset>
            {v && (
              <>
                <h2>
                  {v.title} · {v.items.length || v.cancelled?.length || 1} buổi
                </h2>
                {v.cancelled?.map(a=><p key={a.day+a.start}>Hủy buổi {date(a.day)} · {a.start}–{a.finish}</p>)}
                {ids&&!!result&&<p>{String((result.input as {content:string}).content)}</p>}
                {v.items.map((a, i) => (
                  <article key={i}>
                    {a.old && <small>{a.old} →</small>}
                    <b>
                      {date(a.day)} · {a.start}–{a.finish}
                    </b>
                    <p>
                      {teacher(d, a.tutor)}{!tutor&&' · Phí trung tâm '+money(a.rate)}
                    </p>
                    <small>{a.roster.map((id) => student(d, id)).join(', ')}</small>
                  </article>
                ))}
                {!v.conflicts.length && !!v.items.length && (
                  <p>Không trùng lịch đã xếp của lớp, gia sư và học sinh.</p>
                )}
                {[...v.blocked, ...v.warnings].map((w, i) => (
                  <p className={base.warn} key={i}>
                    {w}
                  </p>
                ))}
                {v.conflicts.map((c, i) => (
                  <p role="alert" className={base.warn} key={i}>
                    {c.reasons.join(', ')} trùng {roomName(d, c.room)} · {date(c.day)} {c.start}–{c.finish}
                  </p>
                ))}
                {!!v.options.length && (
                  <>
                    <b>Giờ khác chưa có lớp</b>
                    <div className={base.row}>
                      {v.options.map((a) => (
                        <button
                          key={a.day + a.start}
                          type="button"
                          onClick={() => {
                            changeDay(a.day);
                            begin(a.start);
                            end(a.finish);
                            show(undefined);
                            fail('');
                          }}
                        >
                          {date(a.day)} · {a.start}–{a.finish}
                          {a.free ? ' · Gia sư đã báo rảnh' : ''}
                        </button>
                      ))}
                    </div>
                  </>
                )}
                {!!v.items.length && <small>Lịch trống chưa xác nhận học sinh rảnh.</small>}
                {!!v.contests.length && (
                  <>
                    <h2>Contest CSATOJ</h2>
                    {v.contests.map((c, i) => (
                      <p key={i}>
                        {c.name} · {c.action}{' '}
                        {c.start && c.end && c.action === 'Đổi lịch'
                          ? local(c.start) + ' – ' + local(c.end)
                          : ''}
                      </p>
                    ))}
                  </>
                )}
              </>
            )}
            {error && (
              <p role="alert" className={base.warn}>
                {error}
              </p>
            )}
            <div data-admin-actions className={base.row}>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  if (v) show(undefined);
                  else if(ids||matching||tutor||selection.tool!=='info')close();else set('info');
                  fail('');
                }}
              >
                {v ? 'Chỉnh lại' : 'Quay lại'}
              </button>
              <button
                type="submit"
                className={base.primary}
                disabled={busy || !!v?.blocked.length || !!v?.conflicts.length}
              >
                {busy ? 'Đang kiểm tra…' : v ? 'Xác nhận' : 'Xem trước'}
              </button>
            </div>
          </>
        )}
      </form>
    </dialog>
  );
}

type Mode = 'day' | 'week' | 'month';
const firstMonth = (d: string, step = 0) =>
  new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1 + step, 1)).toISOString().slice(0, 10);
export function CalendarDesk({ session, onDismiss, onChange, revision }: {
  session: string;
  onDismiss: () => void;
  onChange: () => void;
  revision: number;
}) {
  const params = useSearchParams();
  const [day, setDay] = useState(currentDay);
  const [mode, view] = useState<Mode>('week');
  const [allHours, expand] = useState(false);
  const [room, filterRoom] = useState(params.get('room') || ''),
    [tutor, filterTutor] = useState(params.get('tutor') || ''),
    [pupil, filterPupil] = useState(params.get('student') || ''),
    [status, filterStatus] = useState('');
  const { data: d, reload, error, notice } = useDesk(day.slice(0, 7), revision);
  const [selection, select] = useState<Selection>();
  const [popup, show] = useState<LessonPopup>();
  const [ignored, dismiss] = useState('');
  if (!d) return error ? (
    <p role="alert">{error} <button onClick={() => reload()}>Tải lại</button></p>
  ) : <p role="status">Đang tải lịch…</p>;
  const legacy = params.get('action') === 'makeup' || params.get('view') === 'makeup';
  const target = params.get('session');
  const id = session || (legacy || target === ignored ? null : target);
  const focus = id && d.sessions.find((a) => a.id === id);
  const active: Selection | undefined = selection ||
    (focus
      ? {
          s: focus,
          tool:
            !session && params.get('action') === 'move' && movable(d, focus)
              ? 'move'
              : 'info',
        }
      : undefined);
  const close = () => {
    show(undefined);
    select(undefined);
    dismiss(target || '');
    onDismiss();
  };
  const saved = (message: string) => {
    close();
    reload(message);
    onChange();
  };
  const first = mode === 'day' ? day : weekStart(mode === 'month' ? firstMonth(day) : day);
  const length =
    mode === 'day'
      ? 1
      : mode === 'week'
        ? 7
        : Math.ceil((Date.parse(firstMonth(day, 1)) - Date.parse(first)) / 604800000) * 7;
  const days = Array.from({ length }, (_, i) => plus(first, i));
  const turn = (n: number) => setDay(mode === 'month' ? firstMonth(day, n) : plus(day, n * length));
  const stateMatches = (s: Session) =>
    !status ||
    stateOf(d, s) === status ||
    (status === 'late' && s.missing) ||
    (status === 'done' && s.status === 'completed');
  const filtered = d.sessions.filter(
    (s) =>
      (!tutor || s.tutor === tutor) &&
      (!room || s.room === room) &&
      (!pupil || s.roster.includes(pupil)) &&
      stateMatches(s),
  );
  const lessons = filtered.filter((s) => days.includes(s.day));
  const activeHours = lessons.map((s) => Number(s.start.slice(0, 2)));
  const startHour = allHours ? 0 : Math.max(0, Math.min(17, ...activeHours) - 1);
  const endHour = allHours ? 23 : Math.min(23, Math.max(20, ...activeHours) + 1);
  const hours = Array.from({ length: endHour - startHour + 1 }, (_, i) => i + startHour);
  function drop(e: DragEvent, day: string, h?: number) {
    e.preventDefault();
    const id = e.dataTransfer.getData('text/plain');
    const s = lessons.find((x) => x.id === id);
    if (!s || !d || !movable(d, s)) return;
    select({ s, tool: 'move', day, hour: h == null ? undefined : fmt(h) + ':' + s.start.slice(-2) });
  }
  const monthNumber = day.slice(5, 7);
  function cell(day: string, h?: number, compact = false) {
    const items = lessons.filter((s) => s.day === day && (h == null || Number(s.start.slice(0, 2)) === h));
    return (
      <div
        key={day}
        className={css.cell}
        data-day={day}
        data-hour={h}
        data-today={day === d?.day}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => drop(e, day, h)}
      >
        {h == null && (
          <button
            className={css.number}
            onClick={() => {
              setDay(day);
              view('day');
            }}
          >
            {compact && weekdays[dayNo(day)]+' '}{day.slice(-2)}
            {compact || day.slice(5, 7) !== monthNumber ? '/' + day.slice(5, 7) : ''}
          </button>
        )}
        {items.map(
          (s) =>
            d && (
              <button
                className={css.slot}
                key={s.id}
                data-state={stateOf(d, s)}
                draggable={movable(d, s)}
                onDragStart={(e) => e.dataTransfer.setData('text/plain', s.id)}
                onClick={() => select({ s, tool: 'info' })}
              >
                <b>
                  {s.start}–{s.finish}
                </b>
                <span>{roomName(d, s.room)}</span>
                <small>
                  {teacher(d, s.tutor)} · {states[stateOf(d, s)]}
                </small>
              </button>
            ),
        )}
      </div>
    );
  }
  return (
    <div className={base.root} onClickCapture={e=>{
      if(e.button || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey)return;
      const link=(e.target as Element).closest('a');
      if(!link || link.target || link.origin!==location.origin)return;
      const id=new URLSearchParams(link.search).get('session');
      if(!id)return;
      const s=d.sessions.find(x=>x.id===id);
      if(!s || lessonPage(s)!==link.pathname+link.search)return;
      e.preventDefault();
      select(undefined);
      show({kind:'detail',s});
    }}>
      <header className={css.heading}>
        <h2>Lịch học toàn trung tâm</h2>
        <button onClick={() => reload()}>Tải lại</button>
      </header>
      {error && <p role="alert">{error}</p>}
      {session && !focus && <p role="alert">Không tìm thấy buổi học. <button onClick={onDismiss}>Đóng</button></p>}
      {notice && <p role="status">{notice}</p>}
      <section className={css.viewport}>
        <div className={base.row + ' ' + css.filters}>
          <select aria-label="Gia sư" value={tutor} onChange={(e) => filterTutor(e.target.value)}>
            <option value="">Tất cả gia sư</option>
            {d.tutors.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
          <select aria-label="Lớp" value={room} onChange={(e) => filterRoom(e.target.value)}>
            <option value="">Tất cả lớp</option>
            {d.classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select aria-label="Học sinh" value={pupil} onChange={(e) => filterPupil(e.target.value)}>
            <option value="">Tất cả học sinh</option>
            {d.list.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <select aria-label="Trạng thái" value={status} onChange={(e) => filterStatus(e.target.value)}>
            <option value="">Mọi trạng thái</option>
            {Object.entries(states).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
          <button
            onClick={() => {
              filterPupil('');
              filterTutor('');
              filterRoom('');
              filterStatus('');
            }}
          >
            Đặt lại
          </button>
        </div>
        {pupil && (
          <p>
            Lớp đang học ·{' '}
            {d.enrollments
              .filter((e) => e.student === pupil && !e.finish)
              .map((e) => roomName(d, e.room))
              .join(', ') || '—'}
          </p>
        )}
        <div className={base.row}>
          <button aria-label="Kỳ trước" onClick={() => turn(-1)}>
            ←
          </button>
          <b>
            {mode === 'month'
              ? 'Tháng ' + day.slice(5, 7) + '/' + day.slice(0, 4)
              : date(first) + (mode === 'week' ? ' – ' + date(days[6]) : '')}
          </b>
          <button aria-label="Kỳ sau" onClick={() => turn(1)}>
            →
          </button>
          <button onClick={() => setDay(d.day)}>Hôm nay</button>
          <input
            aria-label="Đến ngày"
            type="date"
            value={day}
            onChange={(e) => {
              if (e.target.value) setDay(e.target.value);
            }}
          />
          {(['day', 'week', 'month'] as const).map((k, i) => (
            <button key={k} aria-pressed={mode === k} onClick={() => view(k)}>
              {['Ngày', 'Tuần', 'Tháng'][i]}
            </button>
          ))}
        </div>
        <div className={base.row}>
          {mode !== 'month' && (
            <button className={mode === 'week' ? css.weekHours : undefined} onClick={() => expand(!allHours)}>{allHours ? 'Thu gọn giờ' : 'Hiện 24 giờ'}</button>
          )}
          {Object.entries(states).map(([k, v]) => (
            <small data-state={k} className={css.legend} key={k}>
              {v}
            </small>
          ))}
        </div>
        <small>
          {lessons.length} buổi · Kéo buổi tới ô ngày, giờ mới hoặc chọn buổi để nhập giờ chính xác. Lịch
          chỉ thay đổi sau khi xác nhận.
        </small>
        {mode!=='day' && <div className={css.agenda}>
          {mode==='month' && !lessons.length && <p>Không có buổi phù hợp trong tháng.</p>}
          {days.filter(x=>mode!=='month'||lessons.some(s=>s.day===x)).map(x=>cell(x,undefined,true))}
        </div>}
        <div className={css.scroller} data-grid={mode}>
          <div className={css.calendar} data-mode={mode}>
            <div className={css.days}>
              {mode !== 'month' && <b>Giờ</b>}
              {days.slice(0, 7).map((x) => (
                <b key={x} data-today={d.day === x}>
                  {weekdays[dayNo(x)]}
                  {mode !== 'month' ? ' ' + x.slice(-2) + '/' + x.slice(5, 7) : ''}
                </b>
              ))}
            </div>
            {mode === 'month' ? (
              <div className={css.month}>{days.map((x) => cell(x))}</div>
            ) : (
              hours.map((h) => (
                <div key={h} className={css.hours}>
                  <time>{fmt(h)}:00</time>
                  {days.map((x) => cell(x, h))}
                </div>
              ))
            )}
          </div>
        </div>
      </section>
      {popup && <DeskLessonDialog {...{popup,d,close,saved,reload,onChange,show}}/>}
      {!popup && active && <Editor d={d} selection={active} saved={saved} close={close} />}
    </div>
  );
}

export function DeskLessonDialog({popup,d,close,saved,reload,onChange,show}:{
 popup:LessonPopup; d:Desk; close:()=>void; saved:(message:string)=>void; reload:()=>void; onChange:()=>void; show:(value:LessonPopup)=>void;
}){
 const [assignBusy,setAssignBusy]=useState(false);
 return popup.kind==='move' ?
        <ClassMove session={popup.s} close={close} saved={saved}/> :
        <Dialog open onOpenChange={open=>{if(!open&&!assignBusy){if(popup.kind==='assign')reload();close()}}}>
          <DialogContent className={layout.popup+' sm:max-w-4xl'}>
            <div className={layout.popupHead}>
              <DialogTitle>{popup.kind==='assign'?'Giao bài cho buổi học':'Chi tiết buổi học'}</DialogTitle>
              <DialogDescription>{roomName(d,popup.s.room)} · {dayText(popup.s)}</DialogDescription>
            </div>
            <div className={layout.popupBody}>
              {popup.kind==='assign' ? <AdminAssignment title="Giao bài cho buổi học" room={popup.s.room} session={popup.s.id} onBusy={setAssignBusy} onSaved={onChange}/> :
                <Lesson key={popup.s.id} d={d} s={d.sessions.find(x=>x.id===popup.s.id)??popup.s} show={show} reload={onChange}/>}
            </div>
          </DialogContent>
        </Dialog>;
}
