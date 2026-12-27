'use client';

import { useState } from 'react';
import { ProfileAccess } from '@/components/oj/Access';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  BookOpen,
  CalendarDays,
  ChevronRight,
  ClipboardList,
  Clock3,
  UserPlus,
  Users,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { AccountRemovalActions } from '@/components/admin/AccountRemovalActions';
import { TutorProfileEditor } from '@/components/tutors/TutorProfileEditor';
import { TutorChanges } from '@/features/tutors/TutorChanges';
import { date, money } from '@/features/students/components/studentModel';
import { slotLabel, weekLabel } from '@/lib/class-week';
import { available } from '@/lib/tutor-week';
import { Table, Timeline, when } from './TeachingTable';
import {
  type State,
  type Tutor,
  type Open,
  type Class,
  type Session,
  active,
  activity,
  acceptance,
  tutorSections,
  teachingSections,
  classPage,
  tutorPage,
  lessonPage,
  loadTutor,
  tutorEvents,
  tutorWeek,
  pupilInClasses,
  weekdays,
  roomName,
  stats,
} from './teachingModel';
import layout from './Classroom.module.css';
import css from './TutorDetail.module.css';

type Load = ReturnType<typeof loadTutor>;
const hours = (value: number) => value.toLocaleString('vi-VN');
const range = (week: { start: string; end: string }) => date(week.start) + ' – ' + date(week.end);
const classLink = (c: Class) => (
  <Link key={c.id} href={classPage(c.id)}>
    {c.name}
  </Link>
);

function Classes({ d, r, compact = false }: { d: State; r: Load; compact?: boolean }) {
  const current = (compact ? r.rooms.slice(0, 3) : r.rooms).map((c) => {
    const term = d.terms.find((a) => a.room === c.id && a.day <= d.day);
    return [classLink(c), c.classType, date(term?.day || ''), date(c.finish), term?.reason];
  });
  const others = compact
    ? []
    : d.terms.filter(
        (a) =>
          a.tutor === r.t.id &&
          !(
            r.rooms.some((c) => c.id === a.room) &&
            d.terms.find((x) => x.room === a.room && x.day <= d.day) === a
          ),
      );
  return (
    <>
      <section className={layout.card}>
        <div className={css.title}>
          <h2>Lớp đang phụ trách</h2>
          {compact && (
            <Link href={tutorPage(r.t.id) + '?tab=classes'}>
              Xem tất cả <ChevronRight size={15} className="inline" />
            </Link>
          )}
        </div>
        {current.length ? (
          <Table
            headers={
              compact ? 'Lớp|Loại lớp|Phân công từ|Hạn lớp' : 'Lớp|Loại lớp|Phân công từ|Hạn lớp|Lý do'
            }
            rows={compact ? current.map((row) => row.slice(0, 4)) : current}
          />
        ) : (
          <p>Chưa phụ trách lớp nào.</p>
        )}
      </section>
      {!!others.length && (
        <section className={layout.card}>
          <h2>Các đợt phân công khác</h2>
          <Table
            headers="Lớp|Loại lớp|Phân công từ|Hạn lớp|Trạng thái|Lý do"
            rows={others.map((a) => {
              const c = d.classes.find((c) => c.id === a.room);
              return [
                c && classLink(c),
                c?.classType,
                date(a.day),
                date(c?.finish || ''),
                a.day > d.day ? 'Sắp nhận' : 'Đã kết thúc',
                a.reason,
              ];
            })}
          />
        </section>
      )}
    </>
  );
}

function Schedule({ d, r }: { d: State; r: Load }) {
  const [day, setDay] = useState(d.day);
  const selected = day && day !== d.day ? tutorWeek(r.all, day) : r;
  const free = available(r.t.card.slots, r.t.busy);
  return (
    <>
      <section className={layout.card}>
        <div className={css.title}>
          <h2>Buổi học thực tế</h2>
          <label className="flex flex-wrap items-center gap-2">
            Tuần chứa ngày
            <input
              className="max-w-full rounded-lg border bg-background px-3 py-2"
              type="date"
              value={day}
              onChange={(e) => setDay(e.target.value)}
            />
          </label>
        </div>
        <p role="status">
          {range(selected)} · {selected.week.length} buổi · {hours(selected.hours)} giờ
        </p>
        {selected.week.length ? (
          <Table
            headers="Buổi học|Lớp"
            rows={selected.week.map((s) => [
              <Link key={s.id} href={lessonPage(s)}>
                {when(s)}
              </Link>,
              roomName(d, s.room),
            ])}
          />
        ) : (
          <p>Không có buổi học trong tuần này.</p>
        )}
      </section>
      <section className={layout.card}>
        <h2>Lịch cố định theo tuần</h2>
        <Table
          headers="Khung giờ|Lớp"
          rows={r.rooms
            .flatMap((c) =>
              c.fixedWeek?.length
                ? c.fixedWeek.map((slot) => ({
                    order: (slot.dayOfWeek || 7) + slot.start_time,
                    label: slotLabel(slot),
                    c,
                  }))
                : [{ order: '9', label: weekLabel(c.fixedWeek), c }],
            )
            .sort((a, b) => a.order.localeCompare(b.order))
            .map((row) => [row.label, classLink(row.c)])}
        />
        <details>
          <summary className="cursor-pointer font-semibold">Ca rảnh hiện tại ({free.length})</summary>
          <ul className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(135px,1fr))] gap-2">
            {free.map((s) => (
              <li key={s.weekday + s.start}>
                {weekdays[s.weekday]} · {s.start}–{s.finish}
              </li>
            ))}
          </ul>
          {!free.length && <p>Không có ca rảnh.</p>}
        </details>
      </section>
    </>
  );
}

function Quality({ d, r, compact = false }: { d: State; r: Load; compact?: boolean }) {
  const query = useSearchParams();
  const url = tutorPage(r.t.id) + '?tab=quality';
  const groups = [
    { key: 'attendance', label: 'Buổi thiếu điểm danh', count: r.missing.length },
    { key: 'homework', label: 'Buổi chưa gắn BTVN', count: r.tasks.length },
    { key: 'reviews', label: 'Học sinh chưa có nhận xét công bố', count: r.reviews.length },
  ];
  const filter = !compact && groups.find((g) => g.key === query.get('task'))?.key;
  const rooms = new Set([
    ...r.rooms.map((c) => c.id),
    ...r.missing.map((s) => s.room),
    ...r.tasks.map((s) => s.room),
  ]);
  function lessons(sessions: Session[]) {
    return (
      <div>
        {sessions.map((s) => (
          <Link key={s.id} href={lessonPage(s)} className="block py-1">
            {when(s)}
          </Link>
        ))}
      </div>
    );
  }
  return (
    <>
      <section className={layout.card}>
        <div className={css.title}>
          <h2>Việc cần kiểm tra</h2>
          {compact ? (
            <Link href={url}>
              Xem chi tiết <ChevronRight size={15} className="inline" />
            </Link>
          ) : (
            filter && <Link href={url}>Xem tất cả</Link>
          )}
        </div>
        <small>30 ngày gần đây · {r.recent.length} buổi đã qua</small>
        <div className={css.tasks}>
          {groups.map((g) => (
            <Link
              key={g.key}
              href={url + '&task=' + g.key}
              aria-current={filter === g.key ? 'page' : undefined}
            >
              <span>{g.label}</span>
              <strong>{g.count}</strong>
            </Link>
          ))}
        </div>
      </section>
      {!compact && filter !== 'reviews' && (
        <section className={layout.card}>
          <h2>Buổi học theo lớp</h2>
          <small>
            Tiến độ tính trên toàn bộ buổi của lớp. Các việc cần kiểm tra chỉ tính buổi của gia sư trong 30
            ngày gần đây.
          </small>
          <Table
            headers={[
              'Lớp',
              'Tiến độ lớp',
              ...(filter !== 'homework' ? ['Thiếu điểm danh'] : []),
              ...(filter !== 'attendance' ? ['Chưa gắn BTVN'] : []),
            ].join('|')}
            rows={d.classes
              .filter((c) => rooms.has(c.id))
              .flatMap((c) => {
                const missing = r.missing.filter((s) => s.room === c.id);
                const tasks = r.tasks.filter((s) => s.room === c.id);
                if ((filter === 'attendance' && !missing.length) || (filter === 'homework' && !tasks.length))
                  return [];
                const { done, live } = stats(d, c);
                return [
                  [
                    <div key={c.id}>
                      {classLink(c)}
                      {!r.rooms.includes(c) && <small className="block">Không còn phụ trách</small>}
                    </div>,
                    done.length + '/' + live.length,
                    ...(filter !== 'homework' ? [missing.length ? lessons(missing) : '—'] : []),
                    ...(filter !== 'attendance' ? [tasks.length ? lessons(tasks) : '—'] : []),
                  ],
                ];
              })}
          />
        </section>
      )}
      {!compact && (!filter || filter === 'reviews') && (
        <section className={layout.card}>
          <h2>Học sinh chưa có nhận xét công bố</h2>
          {r.reviews.length ? (
            r.reviews.map((p) => (
              <Link key={p.id} href={'/admin/students/' + p.id + '?tab=reviews'}>
                {p.name} · Kiểm tra nhận xét
              </Link>
            ))
          ) : (
            <p>Không có học sinh cần kiểm tra.</p>
          )}
        </section>
      )}
    </>
  );
}

export function TutorDetail({
  d,
  t,
  open,
  tab,
  reload,
}: {
  d: State;
  t: Tutor;
  open: Open;
  tab: string;
  reload: () => void;
}) {
  const router = useRouter();
  const [oj,showOJ]=useState(false);
  const r = loadTutor(d, t, d.day);
  const base = tutorPage(t.id);
  const teaching = Object.hasOwn(teachingSections, tab);
  const net = t.salary.reduce((sum, a) => sum + a.net, 0);
  const metrics = [
    { label: 'Lớp đang dạy', value: r.rooms.length, icon: BookOpen, key: 'classes' },
    { label: 'Học sinh', value: r.pupils.length, icon: Users, key: 'students' },
    { label: 'Giờ tuần này', value: hours(r.hours), icon: Clock3, key: 'schedule', hint: range(r) },
    {
      label: 'Việc cần kiểm tra',
      value: r.pending,
      icon: ClipboardList,
      key: 'quality',
      hint: '30 ngày gần đây',
    },
  ];
  function nav(items: Record<string, string>, current: string, label: string) {
    return (
      <nav aria-label={label}>
        {Object.entries(items).map(([key, title]) => (
          <button
            key={key}
            aria-pressed={current === key}
            onClick={() => window.history.pushState(null, '', base + '?tab=' + key)}
          >
            {title}
          </button>
        ))}
      </nav>
    );
  }
  return (
    <div className={layout.page + ' ' + css.detail}>
      {oj && <ProfileAccess owner={t.id} name={t.name} close={()=>showOJ(false)} refresh={reload}/>}
      <div className={css.title}>
        <Link
          href="/admin/tutors"
          className="inline-flex items-center gap-1 text-muted-foreground hover:text-primary"
        >
          <ArrowLeft size={16} /> Gia sư
        </Link>
      </div>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="mr-1 text-3xl font-bold tracking-tight normal-case!">{t.name}</h1>
            <span
              className={
                active(t) ? 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-300' : 'bg-secondary'
              }
            >
              {activity(t)}
            </span>
            <span className="bg-secondary">
              {t.card.accepting == null ? 'Chưa khai báo nhận lớp' : acceptance(t)}
            </span>
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
            <span>{t.email || 'Chưa có email'}</span>
            <span>{t.card.phone || 'Chưa có số điện thoại'}</span>
            <button type="button" className="font-semibold text-primary hover:underline" onClick={()=>showOJ(true)}>
              {t.username
                ? 'CSATOJ · ' + t.username
                : d.judge
                  ? 'Liên kết CSATOJ'
                  : 'Kiểm tra kết nối CSATOJ'}
            </button>
          </div>
        </div>
        <Button disabled={!active(t)} onClick={() => open({ kind: 'transfer', tutor: t.id })}>
          <UserPlus />
          Phân công
        </Button>
      </header>
      <div className={css.metrics}>
        {metrics.map(({ key, label, icon: Icon, value, hint }) => (
          <Link key={key} href={base + '?tab=' + key}>
            <span>
              <Icon size={16} />
              {label}
            </span>
            <strong>{value}</strong>
            {hint && <small>{hint}</small>}
          </Link>
        ))}
      </div>
      {nav(tutorSections, teaching ? 'classes' : tab, 'Mục chính')}
      {teaching && nav(teachingSections, tab, 'Giảng dạy')}
      {tab === 'overview' && (
        <>
          <Quality d={d} r={r} compact />
          <Classes d={d} r={r} compact />
          <div className={css.title}>
            <div>
              {t.university && <span>{t.university} · </span>}
              {r.all.filter((s) => s.status === 'completed').length} buổi đã dạy
            </div>
            <Link className="font-semibold text-primary" href={base + '?tab=pay'}>
              Thù lao đã chốt · {money(net)}
            </Link>
          </div>
        </>
      )}
      {tab === 'classes' && <Classes d={d} r={r} />}
      {tab === 'students' && (
        <section className={layout.card}>
          <h2>Học sinh đang học</h2>
          <small>
            Số buổi vắng và nhận xét tính theo các lớp hiện tại của học sinh, kể cả trước khi bàn giao.
          </small>
          <Table
            headers="Học sinh|Lớp|Vắng trong 30 ngày|Nhận xét công bố gần nhất"
            rows={r.pupils.map((p) => {
              const { classes, absences, review } = pupilInClasses(d, r.rooms, p);
              return [
                <Link key={p.id} href={'/admin/students/' + p.id}>
                  {p.name}
                </Link>,
                <div key="rooms" className="grid gap-1">
                  {classes.map(classLink)}
                </div>,
                absences,
                review ? (
                  <Link key="review" href={'/admin/students/' + p.id + '?tab=reviews'}>
                    {review.summary || review.done || date(review.day)}
                  </Link>
                ) : (
                  'Chưa công bố'
                ),
              ];
            })}
          />
        </section>
      )}
      {tab === 'schedule' && <Schedule d={d} r={r} />}
      {tab === 'quality' && <Quality d={d} r={r} />}
      {tab === 'profile' && (
        <div className="grid min-w-0 gap-5">
          <TutorProfileEditor
            tutorId={t.id}
            admin={{
              name: t.name,
              email: t.email,
              phone: t.card.phone,
              edit: () => open({ kind: 'card', tutor: t.id }),
              refresh: reload,
            }}
          />
          <details className={layout.fold}>
            <summary>Tài khoản đăng nhập</summary>
            <p className="my-3">
              {t.email || 'Chưa có email'} ·{' '}
              {t.connected ? 'Đã liên kết tài khoản' : 'Chưa liên kết tài khoản'}
            </p>
            <AccountRemovalActions
              kind="tutor"
              id={t.id}
              name={t.name}
              onComplete={() => router.push('/admin/tutors')}
            />
          </details>
        </div>
      )}

      {tab === 'pay' && (
        <>
          <section className={layout.card + ' ' + css.pay}>
            <div className={css.title}>
              <h2>Thù lao đã chốt</h2>
              <strong>{money(net)}</strong>
            </div>
            <Table
              headers="Kỳ|Số buổi|Học phí|Phí CSAT|Thù lao"
              rows={t.salary.map((a) => [
                a.period,
                a.sessions,
                money(a.tuition),
                money(a.csat),
                money(a.net),
              ])}
            />
          </section>
          <section className={layout.card + ' ' + css.pay}>
            <h2>Thanh toán</h2>
            <Table
              headers="Kỳ|Ngày|Số tiền"
              rows={d.payouts
                .filter((a) => a.tutor === t.id)
                .map((a) => [a.period, date(a.day), money(a.amount)])}
            />
          </section>
          <section className={layout.card + ' ' + css.pay}>
            <h2>Lịch sử đơn giá CSAT theo lớp</h2>
            <Table
              headers="Lớp|Ngày áp dụng|Phí mỗi buổi"
              rows={d.rates
                .filter(
                  (a) =>
                    d.terms.some((x) => x.room === a.room && x.tutor === t.id) ||
                    r.all.some((s) => s.room === a.room),
                )
                .map((a) => [roomName(d, a.room), date(a.day), money(a.fee)])}
            />
          </section>
        </>
      )}
      {tab === 'history' && (
        <>
          <TutorChanges tutorId={t.id} />
          <section className={layout.card}>
            <h2>Nhật ký thao tác</h2>
            <Timeline events={tutorEvents(d, t.id)} rooms={d.classes} />
          </section>
        </>
      )}
    </div>
  );
}
