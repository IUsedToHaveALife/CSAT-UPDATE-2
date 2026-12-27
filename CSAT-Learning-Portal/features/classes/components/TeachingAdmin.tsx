'use client';
import {AdminAssignment} from '@/components/oj/AdminAssignment';
import {Lesson, ContestLink, type LessonPopup} from './AdminLesson';
import { TutorDetail } from './TutorDetail';
import { Table, Timeline, when } from './TeachingTable';
import { AccountRemovalRecovery } from '@/components/admin/AccountRemovalActions';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  UserPlus,
  CalendarClock,
  CircleCheck,
  ClipboardList,
  Users,
  Clock3,
  CalendarDays,
  ChevronDown,
  Ellipsis,
  Plus,
  Search,
  RotateCcw,
  ChevronRight,
  ArrowLeft,
  Pencil,
  BookOpen,
  KeyRound,
} from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { DirectoryFilter, filterOptions } from '@/features/students/components/DirectoryControls';
import ui from './TutorDirectory.module.css';
import Link from 'next/link';
import { ProfileTabs } from '@/components/layout/ProfileTabs';
import { MonthReviewButton } from '@/components/learning/MonthReviewDialog';
import { AdminClassReviews } from '@/components/learning/AdminClassReviews';
import { getVietnamMonthRange } from '@/lib/calendar';
import { monthSchema } from '@/lib/learning';
import { movable } from './deskModel';
import { ClassDetail, type ClassTools } from './ClassDetail';
import { ClassTermsSection } from './ClassTermsSection';
import { weekLabel } from '@/lib/class-week';
import { ClassScheduleSection } from './ClassScheduleSection';
import { ClassStudentsSection } from './ClassStudentsSection';
import { ClassAccess } from '@/components/oj/AccessConsole';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import layout from './Classroom.module.css';
import { useState, useEffect, useLayoutEffect, useRef } from 'react';
import css from '@/features/students/components/StudentAdmin.module.css';
import { date, money, post, titles } from '@/features/students/components/studentModel';
import { available as freeSlots, matches } from '@/lib/tutor-week';
import { useTutorFilters } from './TutorDirectoryFilters';
import { initialWork, TutorWorkFields } from './TutorWorkFields';
import { TeachingForm } from './TeachingForm';
import {
  type Tutor,
  type State,
  type Session,
  type Action,
  type Open,
  type Class,
  active,
  activity,
  acceptance,
  tutorTab,
  tutorChoices,
  stats,
  loadTutor,
  dayNo,
  plus,
  text,
  roomName,
  members,
  enroll,
  lessonPage,
  tutorPage,
  classPage,
  lessonPay,
  teacher,
  assignPage,
  student,
  weekStart,
} from './teachingModel';
import { ClassDirectory, ClassListLink } from './ClassDirectory';
import { Access, ProfileAccess } from '@/components/oj/Access';
import { StudentEditor } from '@/features/students/components/StudentAdmin';
import type { Data as StudentData } from '@/features/students/components/studentModel';
import { ClassMove } from './CalendarDesk';
import { CourseProgress } from '@/features/classes/components/CourseProgress';
import { classKind, classProgramLabel } from '@/lib/class-programs';
function Tabs({ items, tab, base }: { items: Record<string, string>; tab: string; base: string }) {
  return (
    <ProfileTabs
      items={items}
      tab={tab}
      select={(key) => {
        const query = new URLSearchParams({tab:key});
        const month = new URLSearchParams(location.search).get('month');
        if (month) query.set('month',month);
        window.history.pushState(null, '', base + '?' + query);
      }}
    />
  );
}
const binding = (t: Tutor) => (t.username ? 'Đã liên kết' : 'Chưa liên kết');
const pupil = (id: string, name: string) => <Link href={'/admin/students/' + id}>{name}</Link>;
const linkOJ = (_id: string, label: string) => <span>{label || 'Liên kết OJ'}</span>;
type Props = { d: State; open: Open };
function TutorActions({ t, assign, showOJ }: { t: Tutor; assign?: () => void; showOJ?: () => void }) {
  const router = useRouter();
  const [more, setMore] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const restore = useRef<'assign' | 'escape' | null>(null);
  const base = tutorPage(t.id);
  return (
    <DropdownMenu
      onOpenChange={(visible, event) => {
        if (visible) {
          restore.current = null;
          setMore(false);
        } else if (event.reason === 'escape-key') restore.current = 'escape';
      }}
      onOpenChangeComplete={(visible) => {
        if (!visible && restore.current) {
          trigger.current?.focus();
          if (restore.current === 'assign') assign?.();
          restore.current = null;
        }
      }}
    >
      <DropdownMenuTrigger ref={trigger} className={css.more} aria-label={'Thao tác cho ' + t.name}>
        <Ellipsis size={20} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className={ui.menu}>
        {more ? (
          <>
            <DropdownMenuItem closeOnClick={false} onClick={() => setMore(false)}>
              <ArrowLeft />
              Quay lại
            </DropdownMenuItem>
            {Object.entries({
              quality: 'Chất lượng',
              pay: 'Thù lao',
              history: 'Lịch sử',
            }).map(([tab, name]) => (
              <DropdownMenuItem key={tab} onClick={() => router.push(base + '?tab=' + tab)}>
                {name}
              </DropdownMenuItem>
            ))}
          </>
        ) : (
          <>
            <DropdownMenuItem
              disabled={!assign}
              onClick={() => {
                restore.current = 'assign';
              }}
            >
              <UserPlus />
              Phân công
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => router.push(base + '?tab=profile')}>
              <Pencil />
              Sửa hồ sơ
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => showOJ?.()}>
              <KeyRound />
              Liên kết CSATOJ
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => router.push(base + '?tab=classes')}>
              <BookOpen />
              Lớp phụ trách
            </DropdownMenuItem>
            <DropdownMenuItem closeOnClick={false} onClick={() => setMore(true)}>
              Xem thêm
              <ChevronRight className="ml-auto" />
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
function Tutors({ d, open, reload }: Props & { reload: () => void }) {
  const { filters: values, update, reset } = useTutorFilters();
  const { search, status, receiving, oj, load, room, matchOnly, day = d.day, work } = values;
  const { slots, skills, programs } = work;
  const [ojTutor, setOjTutor] = useState<Tutor>();
  const invalid = !day || day < d.day;
  const at = invalid ? d.day : day;
  const snapshot =
    at === d.day
      ? d
      : {
          ...d,
          classes: d.classes.map((c) => ({
            ...c,
            lead: d.terms.find((x) => x.room === c.id && x.day <= at)?.tutor || c.lead,
          })),
        };
  const all = d.tutors.map((t) => loadTutor(snapshot, t, at));
  const groups = ['Tất cả', 'Chưa có lớp', '1–2 lớp', 'Từ 3 lớp'];
  const group = (n: number) => groups[n === 0 ? 1 : n < 3 ? 2 : 3];
  const filters = [
    {
      label: 'Hoạt động',
      value: status,
      set: (status: string) => update({ status }),
      get: activity,
      options: ['Đang hoạt động', 'Chưa hoạt động', 'Ngừng hoạt động'],
    },
    {
      label: 'Nhận lớp',
      value: receiving,
      set: (receiving: string) => update({ receiving }),
      get: acceptance,
      options: ['Nhận thêm lớp', 'Chưa khai báo', 'Tạm ngừng nhận'],
    },
    {
      label: 'CSATOJ',
      value: oj,
      set: (oj: string) => update({ oj }),
      get: binding,
      options: ['Đã liên kết', 'Chưa liên kết'],
    },
  ];
  const resetMatch = () => update({ work: initialWork({ slots: [] }), day: undefined, matchOnly: false });
  const criteria = [
    skills,
    programs,
    day && day !== d.day && date(day),
    slots.length > 0 && slots.length + ' ca',
    matchOnly && 'Chỉ hiện phù hợp',
  ]
    .filter(Boolean)
    .join(' · ');
  const items = all
    .map((r) => {
      const { t } = r;
      const match = tutorChoices.every(({ key }) => {
        if (!work[key]) return true;
        const values = text(t.card[key])
          .split(',')
          .map((v) => v.trim());
        return text(work[key])
          .split(', ')
          .some((v) => values.includes(v));
      });
      const clash = slots.find((w) =>
        r.all.some(
          (s) => s.day >= at && dayNo(s.day) === w.weekday && w.start < s.finish && w.finish > s.start,
        ),
      );
      const busy =
        at === d.day
          ? t.busy
          : r.rooms.flatMap((room) =>
              (room.fixedWeek ?? []).map((s) => ({
                weekday: s.dayOfWeek,
                start: s.start_time,
                finish: s.end_time,
              })),
            );
      const times = freeSlots(t.card.slots, busy);
      const free = slots.every((w) => matches(times, w));
      const suitable = active(t) && t.card.accepting === true && match && !clash && free;
      const rank =
        (!active(t) ? 100 : 0) +
        (t.card.accepting === false ? 60 : 0) +
        (clash ? 40 : 0) +
        (!match ? 20 : 0) +
        (!free ? 10 : 0) +
        (t.card.accepting == null ? 5 : 0);
      return { ...r, suitable, rank };
    })
    .filter(
      (r) =>
        (!matchOnly || r.suitable) &&
        filters.every((f) => !f.value || f.get(r.t) === f.value) &&
        text([r.t.name, r.t.email, r.t.username, r.t.card.phone].join(' ')).includes(text(search)) &&
        (!room || r.rooms.some((c) => c.id === room)) &&
        (!load || group(r.rooms.length) === load),
    )
    .sort((a, b) => a.rank - b.rank || a.hours - b.hours);
  return (
    <>
      {ojTutor && <ProfileAccess owner={ojTutor.id} name={ojTutor.name} close={() => setOjTutor(undefined)} refresh={reload} />}
      <header>
        <h1>Gia sư</h1>
        <Link href="/admin/oj/access?kind=tutor" className={ui.manage}>
          Liên kết CSATOJ
        </Link>
        <button className={css.addStudent} onClick={() => open({ kind: 'card' })}>
          <Plus size={16} />
          Thêm gia sư
        </button>
      </header>
      <AccountRemovalRecovery kind="tutor" onComplete={reload} />
      <section className={css.directory}>
        <div className={css.statusBar} role="group" aria-label="Số lớp">
          {groups.map((name, i) => (
            <button
              key={name}
              aria-pressed={(load || groups[0]) === name}
              onClick={(e) => {
                update({ load: i ? name : '' });
                e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' });
              }}
            >
              {name}
              <strong>{i ? all.filter((r) => group(r.rooms.length) === name).length : all.length}</strong>
            </button>
          ))}
        </div>
        <div className={css.searchBar + ' ' + ui.search}>
          <div className={css.searchBox}>
            <Search size={16} />
            <input
              type="search"
              placeholder="Tên, liên hệ, tài khoản OJ…"
              aria-label="Tìm gia sư"
              value={search}
              onChange={(e) => update({ search: e.target.value })}
            />
          </div>
          {filters.map(({ label, value, set, get, options }) => (
            <DropdownMenu key={label}>
              <DropdownMenuTrigger className={css.filterTrigger} aria-label={label} data-active={!!value}>
                <span>{value || label}</span>
                <ChevronDown size={15} />
              </DropdownMenuTrigger>
              <DropdownMenuContent className={ui.menu}>
                {['', ...options].map((key) => (
                  <DropdownMenuItem key={key} onClick={() => set(key)}>
                    {key || 'Tất cả'}
                    <b className="ml-auto">{key ? all.filter((r) => get(r.t) === key).length : all.length}</b>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          ))}
          <DirectoryFilter
            label="Lớp"
            options={filterOptions(snapshot.classes.filter((c) => c.status === 'active')).rooms}
            value={room}
            onChange={(room) => update({ room })}
          />
          <button className={css.clear} onClick={reset}>
            <RotateCcw size={14} />
            Xóa bộ lọc
          </button>
        </div>
        <details className={ui.match}>
          <summary>
            <CalendarDays size={16} className="inline mr-2" />
            Lọc nâng cao
          </summary>
          <div className={ui.advanced}>
            <div className={css.stack}>
              <label>
                Từ ngày
                <input
                  type="date"
                  min={d.day}
                  value={day}
                  onChange={(e) => update({ day: e.target.value })}
                />
              </label>
              <small>
                Ưu tiên gia sư nhận lớp, khớp chuyên môn và rảnh tất cả các ca đã chọn. Lịch đã xếp được xét
                từ ngày trên.
              </small>
              <label>
                <input
                  type="checkbox"
                  checked={matchOnly}
                  onChange={(e) => update({ matchOnly: e.target.checked })}
                />{' '}
                Chỉ hiện gia sư phù hợp
              </label>
              <button onClick={resetMatch}>Đặt lại tiêu chí</button>
            </div>
            <div className={css.stack}>
              <TutorWorkFields filtering work={work} onChange={(work) => update({ work })} />
            </div>
          </div>
        </details>
        {criteria && <small className={ui.criteria}>{criteria}</small>}
        {invalid && (
          <p role="alert" className={css.warn}>
            Chọn ngày bắt đầu từ hôm nay.
          </p>
        )}
        <div className={css.tools}>
          <b>
            {items.length} gia sư · {items.filter((r) => r.rooms.length).length} đang dạy
          </b>
          {criteria && !invalid && <span>{items.filter((r) => r.suitable).length} phù hợp</span>}
        </div>
        {!items.length ? (
          <p>
            {!all.length
              ? 'Chưa có gia sư.'
              : room && load === groups[1]
                ? 'Đã chọn một lớp. Hãy bỏ lọc Chưa có lớp.'
                : matchOnly &&
                    ((receiving && receiving !== 'Nhận thêm lớp') || (status && status !== 'Đang hoạt động'))
                  ? 'Gia sư phù hợp phải đang hoạt động và nhận thêm lớp. Hãy kiểm tra lại hai bộ lọc này.'
                  : 'Không có gia sư phù hợp. Hãy thử bỏ bớt điều kiện.'}
          </p>
        ) : (
          <div className={css.scroll}>
            <table className={css.directoryTable + ' ' + ui.table}>
              <thead>
                <tr>
                  <th>Tên</th>
                  <th>Liên kết CSATOJ</th>
                  <th>Liên lạc</th>
                  <th title={'Tuần bắt đầu ' + date(weekStart(at))}>Khối lượng dạy</th>
                  <th title="Trong 30 ngày gần nhất">Cần kiểm tra</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {items.map((r) => {
                  const expiring = r.rooms.filter((c) => c.finish >= at && c.finish <= plus(at, 14));
                  return (
                    <tr key={r.t.id}>
                      <td className={css.identity}>
                        <Link href={tutorPage(r.t.id)}>{r.t.name}</Link>
                      </td>
                      <td data-label="CSATOJ">{linkOJ(r.t.id, r.t.username)}</td>
                      <td data-label="Liên lạc">
                        {r.t.card.phone || r.t.email || '—'}
                        {r.t.email && r.t.card.phone && <small>{r.t.email}</small>}
                      </td>
                      <td data-label="Khối lượng dạy">
                        {r.rooms.length ? (
                          <details>
                            <summary>
                              {r.rooms.length} lớp · {r.pupils.length} học viên
                            </summary>
                            {r.rooms.map((c) => (
                              <div key={c.id}>
                                <Link href={classPage(c.id)}>{c.name}</Link>
                                <small>
                                  {members(d, c.id)
                                    .map((p) => p.name)
                                    .join(', ') || 'Chưa có học viên'}
                                </small>
                              </div>
                            ))}
                          </details>
                        ) : (
                          '0 lớp · 0 học viên'
                        )}
                        {expiring.map((c) => (
                          <small key={c.id} className={css.warn}>
                            <Link href={classPage(c.id)}>{c.name}</Link> · Hết hạn {date(c.finish)}
                          </small>
                        ))}
                        <small>
                          {r.week.length} buổi · {r.hours} giờ
                        </small>
                      </td>
                      <td data-label="Cần kiểm tra">
                        <Link href={tutorPage(r.t.id) + '?tab=quality'} className={!r.pending ? ui.zero : ''}>
                          {r.pending} việc
                        </Link>
                      </td>
                      <td>
                        <TutorActions
                          t={r.t}
                          showOJ={() => setOjTutor(r.t)}
                          assign={
                            active(r.t) && !invalid
                              ? () => open({ kind: 'transfer', tutor: r.t.id, date: day })
                              : undefined
                          }
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
function ClassTab({active,children}:{active:boolean;children:React.ReactNode}){
  const [visited,setVisited]=useState(active);
  if(active&&!visited)setVisited(true);
  return active||visited ? <div className={active?'contents':'hidden'}>{children}</div> : null;
}
function Classroom({
  d,
  c,
  open,
  tab,
  sid,
  tools,
}: Props & { c: Class; tab: string; sid: string; tools: ClassTools }) {
  const a = stats(d, c);
  const { people, live, plans, missing, done, holds, lessons, active } = a;
  const current = lessons.find((s) => s.id === sid);
  const last = done.at(-1);
  const unlinked = people.filter((p) => !p.profile || p.missing?.includes(c.id));
  const previous = d.enrollments.filter((e) => e.room === c.id && e.finish);
  const payments = d.payments.filter((p) => p.room === c.id);
  const reviews = d.reviews.filter((r) => r.room === c.id);
  const action = (kind: Action['kind']) => open({ kind, room: c.id });
  const { data, refresh, actions, program, history } = tools;
  const scroll = useRef(new Map<string,number>());
  useLayoutEffect(()=>{
    const y=scroll.current.get(tab);
    if(y!==undefined)window.scrollTo({top:y,behavior:'instant'});
    return ()=>{scroll.current.set(tab,window.scrollY)};
  },[tab]);
  const [choice, show] = useState<LessonPopup>();
  const [access, setAccess] = useState('');
  const [generation, bump] = useState(0);
  const [transfer, setTransfer] = useState<{data:StudentData;student:string;source?:string;action:"enroll"|"transfer"|"leave"}>();
  const [assignBusy,setAssignBusy]=useState(false);
  const dirty=useRef(false);
  const frame=useRef<HTMLIFrameElement>(null);
  useEffect(()=>{
    function saved(e:MessageEvent){
      if(e.origin===location.origin && e.source===frame.current?.contentWindow && e.data==='class-contests-saved') dirty.current=true;
    }
    window.addEventListener('message',saved);
    return ()=>window.removeEventListener('message',saved);
  },[]);
  async function startTransfer(student:string,action:'enroll'|'transfer'|'leave'='transfer'){
    try{
      const data=await post<StudentData>({op:'read'});
      const source=data.enrollments.find(e=>e.student===student&&e.room===c.id&&!e.finish);
      if(!data.list.some(p=>p.id===student)||(action==='enroll'?!!source:!source))throw Error('Ghi danh đã thay đổi. Hãy tải lại lớp.');
      setTransfer({data,student,source:source?.id,action});
    }catch(e){notify(e instanceof Error?e.message:'Không tải được ghi danh.')}
  }
  const chosen=choice?.s ?? current;
  const session=chosen && d.sessions.find(x=>x.id===chosen.id);
  const kind=choice?.kind ?? (current?'detail':undefined);
  const [notice, notify] = useState('');
  const [contest, setContest] = useState<'other' | 'assign' | null>(null);
  const contestTitle = contest === 'other' ? 'Contest khác của lớp' : 'Giao bài cho lớp';
  const { classInfo, studentsInClass, allStudents, classSessions } = data;
  const pending = plans.filter((s) => !s.groups.some((g) => g.category === 'homework'));
  const targets =
    missing.length + unlinked.length + pending.length + Number(!c.org) + Number(!c.program) + Number(a.soon);
  const programPage = classPage(c.id) + '?tab=program';
  const query = useSearchParams();
  const month =
    monthSchema.safeParse(query.get('month')).data ?? getVietnamMonthRange().startDate.slice(0, 7);
  const filters = [
    { key: 'all', title: 'Tất cả', rows: lessons },
    { key: 'planned', title: 'Sắp tới', rows: plans },
    { key: 'past', title: 'Đã qua', rows: live.filter((s) => s.over).reverse() },
    { key: 'missing', title: 'Thiếu điểm danh', rows: missing },
    { key: 'locked', title: 'Đã chốt', rows: live.filter((s) => s.locked) },
    { key: 'cancelled', title: 'Đã hủy', rows: lessons.filter((s) => s.status === 'cancelled') },
  ];
  const [lastFilter,remember]=useState('all');
  const selected = tab === 'attendance' ? 'past' : query.get('status')||lastFilter;
  const filter = filters.find((f) => f.key === selected) ?? filters[0];
  const scheduleUrl = classPage(c.id) + '?tab=schedule' + (query.has('month') ? '&month='+month : '');
  const back = scheduleUrl + (filter.key === 'all' ? '' : '&status=' + filter.key);
  function close(saved=false){
    if(sid)window.history.replaceState(null,'',back);
    show(undefined);setContest(null);setAccess('');setTransfer(undefined);
    if(saved||dirty.current){dirty.current=false;bump(n=>n+1);void refresh()}
  }
  const editor=kind==='move';
  const assigning=kind==='assign'||!!contest;
  const title=access?'Kết nối CSATOJ':contest?contestTitle:assigning?'Giao bài cho buổi học':'Chi tiết buổi học';
  const source=contest?assignPage(c.id, contest==='assign'?plans[0]?.id:undefined)+'&embedded=1&classPopup=1'+(contest==='other'?'&other=1':''):
    session?assignPage(session.room,session.id)+'&embedded=1':'';
  function intercept(e:React.MouseEvent){
    if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||e.button!==0)return;
    const link=(e.target as Element).closest('a');
    if(!link||link.target==='_blank'||link.origin!==location.origin)return;
    const q=new URLSearchParams(link.search);
    if(link.pathname==='/admin/oj/access'&&(q.has('owner')||q.get('view')==='audit')){
      e.preventDefault();setAccess(link.search);return;
    }
    if(link.pathname!==classPage(c.id))return;
    const s=lessons.find(x=>x.id===q.get('session'));
    if(s){e.preventDefault();show({kind:'detail',s});return}
    if(q.get('tab')==='reviews'&&kind){show(undefined)}
  }
  return (
    <div className={layout.page} onClickCapture={intercept}>
      {notice&&<p role="status">{notice}</p>}
      <div className={css.root+" "+layout.formHost}>
      {transfer&&<StudentEditor d={transfer.data} selected={[]} panel={{action:transfer.action,target:c.id,source:transfer.source,p:transfer.data.list.find(x=>x.id===transfer.student)}} close={()=>close()} saved={()=>{notify('Đã lưu thay đổi ghi danh.');close(true)}}/>}
      {editor&&session&&<ClassMove session={session} close={()=>close()} saved={note=>{notify(note);close(true)}}/>}
      </div>
      <Dialog open={!!(contest||access||(!editor&&session))} onOpenChange={open=>{if(!open&&!assignBusy)close()}}>
        <DialogContent overlayClassName="z-[1000]" className={layout.popup+" z-[1001] sm:max-w-4xl"}>
          <div className={layout.popupHead}>
            <DialogTitle className="text-lg font-semibold">{title}</DialogTitle>
            <DialogDescription>{c.name}{session && ' · '+when(session)}</DialogDescription>
          </div>
          <div className={layout.popupBody}>
          {access?<Access lockedClass={c.id} onBusy={setAssignBusy} heading={c.name} key={access} query={access} changed={()=>{dirty.current=true}}/>:
            assigning&&!contest&&session?<AdminAssignment title={title} room={c.id} session={session.id} onBusy={setAssignBusy} onSaved={()=>{dirty.current=true}}/>:
            assigning?<iframe ref={frame} title={title} className="block h-[65dvh] w-full" src={source}/>:
            session&&<Lesson key={session.id} reload={refresh} d={d} s={session} show={show}/>}
          </div>
        </DialogContent>
      </Dialog>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <ClassListLink />
      </div>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-3xl font-bold tracking-tight normal-case!">{classInfo.name}</h1>
            <span
              className={
                'rounded-full px-3 py-1 text-xs font-semibold ' +
                (active ? 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-300' : 'bg-secondary')
              }
            >
              {active ? 'Đang hoạt động' : 'Đã kết thúc'}
            </span>
          </div>
          <p className="flex flex-wrap gap-x-3 text-sm text-muted-foreground">
            <span>
              Gia sư ·{' '}
              {c.lead ? (
                <Link className="font-semibold text-foreground" href={tutorPage(c.lead)}>
                  {c.tutor}
                </Link>
              ) : (
                'Chưa phân công'
              )}
            </span>
            <span>
              {date(c.start)} – {date(c.finish)}
            </span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">{actions}</div>
      </header>
      <Tabs
        base={classPage(c.id)}
        tab={tab === 'attendance' ? 'schedule' : tab}
        items={{
          overview: 'Tổng quan',
          students: 'Học sinh',
          schedule: 'Buổi học',
          program: 'Chương trình học',
          oj: 'Contest của lớp',
          reviews: 'Nhận xét',
          finance: 'Tài chính',
          history: 'Lịch sử',
        }}
      />
      <ClassTab active={tab === 'overview'}>
        <>
          <div className="grid gap-4 md:grid-cols-[1.15fr_1fr]">
            <section className={layout.card + ' border-t-4 border-t-primary'}>
              <h2>
                <CalendarClock size={19} className="text-primary" />
                Buổi tiếp theo
              </h2>
              {plans.length ? (
                <Link className="text-lg" href={lessonPage(plans[0])}>
                  {when(plans[0])} →
                </Link>
              ) : (
                <p>Chưa có lịch tiếp theo.</p>
              )}
              {active && !c.fixedWeek ?
                <ClassScheduleSection setupOnly classId={c.id} sessions={classSessions} onSaved={refresh}>{()=>null}</ClassScheduleSection>
                : <p className="text-sm text-muted-foreground">Lịch cố định · {weekLabel(c.fixedWeek)}</p>}
              <p className="border-t pt-3 text-sm">
                Đã học <strong>{done.length}</strong> trong <strong>{live.length}</strong> buổi đã xếp lịch
                <span className="text-muted-foreground"> (không tính buổi đã hủy)</span>
              </p>
              <Link href={programPage}>
                {[classKind(c.classType, c.program), classProgramLabel(c.program, 'Chưa gắn chương trình'),
                  c.teachingFormat === 'individual' ? 'Học 1–1' : c.teachingFormat === 'group' ? 'Học nhóm' : '']
                  .filter(Boolean)
                  .join(' · ')}
              </Link>
            </section>
            <section className={layout.card}>
              <h2>
                <CircleCheck size={19} className="text-emerald-600" />
                Buổi gần nhất
              </h2>
              {last ? (
                <>
                  <Link href={lessonPage(last)}>{when(last)}</Link>
                  <p className="text-muted-foreground">
                    {last.published?.content || last.content || 'Chưa cập nhật nội dung'}
                  </p>
                  <small>{last.groups.length} contest</small>
                </>
              ) : (
                <p>Chưa học buổi nào.</p>
              )}
              <Link
                className="flex items-center gap-2 border-t pt-3"
                href={classPage(c.id) + '?tab=students'}
              >
                <Users size={16} />
                {people.length} học sinh{holds.length ? ' · ' + holds.length + ' tạm dừng' : ''}
              </Link>
            </section>
          </div>
          <section className={layout.card}>
            <h2>
              <ClipboardList size={19} className="text-amber-600" />
              Việc cần xử lý ({targets})
            </h2>
            {!!targets && (
              <div className="divide-y [&>*]:block [&>*]:py-3">
                {!!missing.length && (
                  <Link href={scheduleUrl + '&status=missing'}>{missing.length} buổi thiếu điểm danh →</Link>
                )}
                {!!pending.length && (
                  <details>
                    <summary className="cursor-pointer font-medium">
                      {pending.length} buổi chưa giao bài tập về nhà
                    </summary>
                    {pending.map((s) => (
                      <button className="mt-2 block text-primary" key={s.id} onClick={()=>show({kind:'assign',s})}>
                        {date(s.day)} · Giao bài tập về nhà
                      </button>
                    ))}
                  </details>
                )}
                {!!unlinked.length && (
                  <details>
                    <summary className="cursor-pointer font-medium">
                      {unlinked.length} học sinh cần kiểm tra quyền OJ
                    </summary>
                    {unlinked.map((p) => (
                      <Link className="mt-2 block" key={p.id} href={'/admin/oj/access?owner=' + p.id}>
                        {p.name} · Kiểm tra quyền OJ
                      </Link>
                    ))}
                  </details>
                )}
                {!c.org && linkOJ(c.id, 'Liên kết tổ chức OJ')}
                {!c.program && <Link href={programPage}>Gắn chương trình</Link>}
                {a.soon && (
                  <p className="font-medium text-amber-800 dark:text-amber-300">
                    Còn {plans.length} buổi theo lịch
                  </p>
                )}
              </div>
            )}
            {!targets && <p>Không có cảnh báo.</p>}
          </section>
          <ClassTermsSection
            classInfo={classInfo}
            tutors={data.allTutors}
            onSaved={refresh}
            transfer={
              <Button
                variant="outline"
                className="w-full"
                disabled={!active}
                onClick={() => action('transfer')}
              >
                Đổi gia sư
              </Button>
            }
          />
          {active && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card px-5 py-4">
              <span className="flex items-center gap-2 text-sm font-semibold">
                <Clock3 size={16} />
                Hạn lớp · {date(c.finish)}
              </span>
              <Button variant="outline" onClick={() => action('extend')}>
                Gia hạn
              </Button>
              {c.stop ? (
                <>
                  <p className="text-sm">
                    Ngừng từ {date(c.stop.day)} · {c.stop.error || c.stop.reason}
                  </p>
                  <Button variant="outline" onClick={() => action('cancel')}>
                    Hủy lịch kết thúc
                  </Button>
                </>
              ) : (
                <Button
                  variant="ghost"
                  className="text-destructive sm:ml-auto"
                  onClick={() => action('close')}
                >
                  Kết thúc lớp
                </Button>
              )}
            </div>
          )}
        </>
      </ClassTab>
      <ClassTab active={tab === 'students'}>
        <section className={layout.roster + ' min-w-0 space-y-4'} aria-label="Học sinh trong lớp">
          <ClassStudentsSection
            transfer={startTransfer}
            individual={c.teachingFormat === 'individual'}
            classId={c.id}
            students={studentsInClass}
            availableStudents={allStudents}
            onSaved={refresh}
            studentInfo={(row) => {
              const person = d.list.find((p) => p.id === row.student_id);
              if (!person) return row.students?.name || 'Học sinh đã xóa';
              const hold = holds.find((h) => h.student === person.id);
              const since = enroll(d, c.id, person)?.start;
              return (
                <div className="grid gap-1 text-primary">
                  {pupil(person.id, person.name)}
                  {since && <small className="text-muted-foreground">Từ {date(since)}</small>}
                  <small>{linkOJ(person.id, person.username || '')}</small>
                  {hold && <small>Tạm dừng đến {date(hold.expected)}</small>}
                </div>
              );
            }}
          >
            {({ enrollment, roster }) => (
              <>
                <details className={layout.fold}>
                  <summary>Thêm học sinh vào lớp</summary>
                  {enrollment}
                </details>
                {roster}
              </>
            )}
          </ClassStudentsSection>
          {!!holds.length && (
            <section className={layout.card}>
              <h2>Đang tạm dừng</h2>
              {holds.map((e) => (
                <p key={e.id}>
                  {pupil(e.student, student(d, e.student))} · Dự kiến trở lại {date(e.expected)}
                </p>
              ))}
            </section>
          )}
        </section>
      </ClassTab>
      <ClassTab active={['schedule', 'attendance'].includes(tab)}>
        <>
          <ClassScheduleSection
            extend={slots=>open({kind:'extend',room:c.id,batch:slots.map(s=>({weekday:s.dayOfWeek,start:s.start_time,finish:s.end_time}))})}
            key={filter.key}
            classId={c.id}
            sessions={classSessions}
            onSaved={refresh}
            renderList={({ batch, select, actions: rowActions }) => (
              <section className={layout.card} aria-label="Lịch và điểm danh">
                <div className={css.row}>
                  <h2>Lịch và điểm danh</h2>
                  {batch}
                </div>
                <div role="group" aria-label="Lọc trạng thái buổi học" className="flex flex-wrap gap-2">
                  {filters.map((f) => (
                    <button
                      key={f.key}
                      aria-pressed={filter.key === f.key}
                      className={layout.filter}
                      onClick={() => {remember(f.key);window.history.replaceState(null, '', scheduleUrl + '&status=' + f.key)}}
                    >
                      {f.title} <span className="ml-1 text-xs tabular-nums opacity-80">{f.rows.length}</span>
                    </button>
                  ))}
                </div>
                <div className="divide-y">
                  {!filter.rows.length && (
                    <p className="py-5 text-center text-muted-foreground">Không có buổi học phù hợp.</p>
                  )}
                  {filter.rows.map((s) => {
                    const href = back + '&session=' + s.id;
                    const status =
                      s.status === 'cancelled'
                        ? 'Đã hủy'
                        : s.locked
                          ? 'Đã chốt'
                          : s.missing
                            ? 'Thiếu điểm danh'
                            : s.status === 'completed'
                              ? 'Đã học'
                              : 'Sắp tới';
                    const tone =
                      s.locked || s.status === 'cancelled'
                        ? 'bg-muted text-muted-foreground'
                        : s.missing
                          ? 'bg-amber-500/10 text-amber-800 dark:text-amber-300'
                          : s.status === 'completed'
                            ? 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-300'
                            : 'bg-primary/10 text-primary';
                    return (
                      <div
                        key={s.id}
                        className={
                          'grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-2 py-3 sm:grid-cols-[minmax(0,1fr)_auto_8rem] ' +
                          (s === current ? 'rounded-xl bg-primary/5' : '')
                        }
                      >
                        <div className="col-span-2 min-w-0 [overflow-wrap:anywhere] sm:col-span-1">
                          <div className="flex flex-wrap gap-x-3 gap-y-1">
                            {select(s.id)}
                            <Link href={href} aria-current={s === current ? 'page' : undefined}>
                              {s.status === 'cancelled' ? 'Buổi đã hủy' : 'Buổi ' + (live.indexOf(s) + 1)}
                            </Link>
                            <Link href={href} className="tabular-nums !text-foreground !font-medium">
                              {when(s)}
                            </Link>
                          </div>
                          <small>
                            {teacher(d, s.tutor)} · Phí trung tâm {money(s.rate)}
                          </small>
                          {s.content && <p className="text-sm text-muted-foreground">{s.content}</p>}
                        </div>
                        <span className={'w-fit rounded-full px-2.5 py-1 text-xs font-medium ' + tone}>
                          {status}
                        </span>
                        <div className="flex flex-wrap justify-end gap-2">
                          {!!s.groups.length && <button className="text-primary font-medium" onClick={()=>show({kind:'detail',s})}>Xem {s.groups.length} contest</button>}
                          {s.status === 'scheduled' && !s.locked ? (
                            <DropdownMenu>
                              <DropdownMenuTrigger className="inline-flex items-center gap-2 rounded-full border bg-background px-3 py-1.5 text-sm font-medium">
                                Thao tác <ChevronDown size={15} />
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end" className="w-44">
                                {movable(d, s) && (
                                  <DropdownMenuItem onClick={()=>show({kind:'move',s})}>Sửa lịch</DropdownMenuItem>
                                )}
                                {active && (
                                  <DropdownMenuItem onClick={()=>show({kind:'assign',s})}>{s.groups.length?'Quản lý bài giao':'Giao bài'}</DropdownMenuItem>
                                )}
                                {rowActions(s.id)}
                              </DropdownMenuContent>
                            </DropdownMenu>
                          ) : active && !s.groups.length && s.status === 'scheduled' && (
                            <button onClick={()=>show({kind:'assign',s})}>Giao bài</button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          >
            {({ composer, history }) => (
              <>
                <details className={layout.fold}>
                  <summary>Xếp lịch học</summary>
                  {composer}
                </details>
                {history}
              </>
            )}
          </ClassScheduleSection>
        </>
      </ClassTab>
      <ClassTab active={tab === 'program'}>
        <>
          <div id="program-editor">{program}</div>
          <CourseProgress key={classInfo.program_revision+'-'+generation} room={c.id} expanded onFinished={refresh} />
          <section className={layout.card}>
            <div className={css.row}>
              <h2>Nội dung từng buổi · {classProgramLabel(c.program, 'Chưa gắn chương trình')}</h2>
            </div>
            <Table
              headers="Buổi|Nội dung|Trạng thái"
              rows={live.map((s) => [
                <Link key={s.id} href={lessonPage(s)}>
                  {date(s.day)}
                </Link>,
                s.published?.content || s.content,
                s.status === 'completed' ? 'Đã học' : 'Dự kiến',
              ])}
            />
          </section>
        </>
      </ClassTab>
      <ClassTab active={tab === 'oj'}>
        <>
          <ClassAccess key={c.id+generation} classId={c.id} />
          <section className={layout.card}>
            <h2>Contest của lớp</h2>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => setContest('other')}>Contest khác của lớp</Button>
              <Button onClick={() => setContest('assign')}>Giao bài cho lớp</Button>
            </div>
            <Table
              headers="Ngày|Nhóm|Contest"
              rows={[
                ...live.flatMap((s) =>
                  s.groups.map((g) => [
                    <Link key={s.id} href={lessonPage(s)}>
                      {date(s.day)}
                    </Link>,
                    g.category === 'homework' ? 'BTVN' : 'Trên lớp',
                    <ContestLink key={g.contest_id} contestId={g.contest_id} judge={d.judge} />,
                  ]),
                ),
                ...[...new Set(d.other?.filter((x) => x.room === c.id).map((x) => x.contest_id))].map(
                  (id) => ['—', 'Khác', <ContestLink key={id} contestId={id} judge={d.judge} />],
                ),
              ]}
            />
          </section>
        </>
      </ClassTab>
      <ClassTab active={tab === 'reviews'}>
        <>
          <section className={layout.card}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2>Nhận xét học sinh</h2>
              <form className="flex flex-wrap items-center gap-2" action={classPage(c.id)}>
                <input type="hidden" name="tab" value="reviews" />
                <label>
                  Tháng{' '}
                  <input
                    className="rounded-lg border bg-background px-2 py-1"
                    type="month"
                    name="month"
                    required
                    key={month}
                    defaultValue={month}
                  />
                </label>
                <Button type="submit">Xem tháng</Button>
              </form>
              <Link href={'/admin/learning?month=' + month + '#monthly'}>Nhận xét các lớp →</Link>
            </div>
          </section>
          <AdminClassReviews className={c.name} refresh={refresh} key={c.id + month} classId={c.id} month={month} />
          <details className={layout.fold}>
            <summary>Lịch sử nhận xét · Tất cả các kỳ ({reviews.length})</summary>
            <div className={layout.card}>
              <Table
                headers="Ngày|Học sinh|Nội dung|Tiếp theo|Trạng thái"
                rows={reviews.map((r) => [
                  date(r.day),
                  pupil(r.student, student(d, r.student)),
                  r.summary || r.done,
                  r.next,
                  r.period === 'month' && r.id && r.month
                    ? <MonthReviewButton label={r.status === 'published' ? 'Đã công bố' : 'Bản nháp'} refresh={refresh}
                        target={{id:r.id, room:c.id, className:c.name, student:r.student, name:student(d,r.student), month:r.month}}/>
                    : r.status === 'published' ? 'Đã công bố' : 'Nháp',
                ])}
              />
            </div>
          </details>
        </>
      </ClassTab>
      <ClassTab active={tab === 'finance'}>
        <section className={layout.card}>
          <Link href={'/admin/billing?view=items&room=' + c.id}>Buổi đã chốt và điều chỉnh</Link>
          <Table
            headers="Kỳ|Học sinh|Học phí|Còn nợ"
            rows={payments.map((x) => [x.period, student(d, x.student), money(x.amount), money(x.balance)])}
          />
          <Table
            headers="Buổi|Gia sư thực dạy|Học phí|Thù lao|Kỳ"
            rows={done.map((s) => [
              <Link key={s.id} href={lessonPage(s)}>
                {date(s.day)}
              </Link>,
              teacher(d, s.tutor),
              money(lessonPay(d, s).tuition),
              money(lessonPay(d, s).net),
              s.period || 'Tạm tính',
            ])}
          />
        </section>
      </ClassTab>
      <ClassTab active={tab === 'history'}>
        <>
          {history}
          {!!previous.length && (
            <section className={layout.card}>
              <h2>Các đợt học đã kết thúc</h2>
              <Table
                headers="Học sinh|Bắt đầu|Kết thúc|Học phí mỗi buổi|Thay đổi|Lý do"
                rows={previous.map((e) => [
                  pupil(e.student, student(d, e.student)),
                  date(e.start),
                  date(e.finish),
                  money(e.fee),
                  titles[e.kind],
                  e.reason,
                ])}
              />
            </section>
          )}
          <ClassAccess key={generation} classId={c.id} history />
          <section className={layout.card}>
            <h2>Hoạt động giảng dạy</h2>
            <Timeline events={d.events.filter((e) => e.room === c.id)} />
          </section>
        </>
      </ClassTab>
    </div>
  );
}

export function TeachingAdmin({ page, id }: { page: 'classes' | 'tutors'; id?: string }) {
  const [d, set] = useState<State>(),
    [a, open] = useState<Action>(),
    [version, refresh] = useState(0),
    [detailVersion, refreshDetail] = useState(0),
    [error, fail] = useState(''),
    [message, notify] = useState('');
  const params = useSearchParams(),
    rawTab =
      params.get('tab') || (page === 'tutors' && params.get('view') === 'accounts' ? 'account' : 'overview'),
    tab =
      page === 'tutors'
        ? tutorTab(rawTab)
        : ![
              'overview',
              'students',
              'schedule',
              'attendance',
              'program',
              'reviews',
              'oj',
              'finance',
              'history',
            ].includes(rawTab)
          ? 'overview'
          : rawTab;
  useEffect(() => {
    let live = true;
    post<State>({ op: 'read' }, 'teaching')
      .then((d) => {
        if (live) {
          set(d);
          fail('');
        }
      })
      .catch((e) => {
        if (live) fail(e.message);
      });
    return () => {
      live = false;
    };
  }, [version]);
  const c = d?.classes.find((x) => x.id === id),
    t = d?.tutors.find((x) => x.id === id);
  return (
    <div className={id || page === 'classes' ? 'min-w-0' : css.root}>
      {error && (
        <p role="alert">
          {error} <button onClick={() => refresh((v) => v + 1)}>Tải lại</button>
        </p>
      )}
      {message && <p role="status">{message}</p>}
      {d && !d.judge && <small>Chưa kết nối kết quả CSATOJ.</small>}
      {!d ? (
        !error && <p>Đang tải dữ liệu…</p>
      ) : page === 'classes' ? (
        c ? (
          <ClassDetail classId={c.id} key={c.id+':'+detailVersion} onChange={() => refresh((n) => n + 1)}>
            {(tools) => (
              <Classroom tools={tools} d={d} open={open} tab={tab} c={c} sid={params.get('session') || ''} />
            )}
          </ClassDetail>
        ) : id ? (
          <p>Không tìm thấy lớp.</p>
        ) : (
          <ClassDirectory d={d} open={open} />
        )
      ) : t ? (
        <TutorDetail key={t.id} reload={() => refresh((n) => n + 1)} d={d} t={t} open={open} tab={tab} />
      ) : id ? (
        <p>Không tìm thấy gia sư.</p>
      ) : (
        <Tutors d={d} open={open} reload={() => refresh((n) => n + 1)} />
      )}
      {a && d && (
        <div className={css.root}>
          <TeachingForm
            d={d}
            a={a}
            close={() => open(undefined)}
            saved={(msg) => {
              refreshDetail((v) => v + 1);
              notify(msg);
              open(undefined);
              refresh((x) => x + 1);
            }}
          />
        </div>
      )}
    </div>
  );
}
