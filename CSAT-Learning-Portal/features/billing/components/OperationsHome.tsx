'use client';
import Link from 'next/link';
import { Suspense, useEffect, useRef, useState } from 'react';
import { CalendarDesk } from '@/features/classes/components/CalendarDesk';
import {
  ArrowUpRight,
  CalendarDays,
  RefreshCw,
  GraduationCap,
  Users,
  BookOpen,
  ChevronRight,
  Plus,
  ClipboardCheck,
} from 'lucide-react';
import { AnnouncementsWidget } from '@/components/admin/dashboard/AnnouncementsWidget';
import { currentDay } from '@/features/classes/components/deskModel';
import { date, money, post } from '@/features/students/components/studentModel';
import css from './Operations.module.css';

type Task = { group: string; type: string; title: string; urgent: boolean; count: number };
type Data = {
  day: string;
  time: string;
  students: number;
  held: number;
  tutors: number;
  rooms: number;
  sessions: {
    id: string;
    name: string;
    teacher: string;
    state: string;
    start: string;
    finish: string;
  }[];
  tasks: Task[];
  finance: {
    due: number;
    paid: number;
    unpaid: number;
    refund: number;
    salary: number;
    periods: string[];
    late: { id: string; name: string; room: string; period: string; due: string; balance: number }[];
  };
};
type Judge = {
  contests: { id: number; session: string; name: string; action: string; room: string; day: string; label: string }[] | null;
  changes: number | null;
  missing?: { id: string; name: string; label: string; day: string }[];
};
const historyLink = (label: string) => '/admin/billing?view=history&period=' + encodeURIComponent(label);
const taskTitles: Record<string, string> = {
  absence: 'Vắng liên tiếp',
  noWork: 'Chưa nộp bài tập',
  review: 'Thiếu nhận xét tháng',
};
export function OperationsHome({ announcements }: { announcements: object[] }) {
  const [session, openSession] = useState('');
  const initialScroll = useRef(true);
  const opener = useRef<HTMLAnchorElement | null>(null);
  const [month, select] = useState(currentDay().slice(0, 7));
  const [group, filter] = useState('');
  const [data, set] = useState<Data>(),
    [oj, judge] = useState<Judge>();
  const [error, warn] = useState(''),
    [version, refresh] = useState(0),
    [busy, loading] = useState(true);
  useEffect(() => {
    const saved = sessionStorage.getItem('ops:filters');
    if (saved) {
      const [m, g] = saved.split('|');
      if (/^\d{4}-\d\d$/.test(m)) select(m);
      filter(g || '');
    }
    function reload() {
      if (!document.hidden) refresh((v) => v + 1);
    }
    window.addEventListener('pageshow', reload);
    document.addEventListener('visibilitychange', reload);
    return () => {
      window.removeEventListener('pageshow', reload);
      document.removeEventListener('visibilitychange', reload);
    };
  }, []);
  useEffect(() => {
    let live = true;
    loading(true);
    warn('');
    post<Data>({ op: 'overview', month }, 'operations')
      .then((d) => {
        if (!live) return;
        set(d);
      })
      .catch((e) => {
        if (live) warn(e.message);
      })
      .finally(() => {
        if (live) loading(false);
      });
    judge(undefined);
    post<Judge>({ op: 'oj', month }, 'operations')
      .then((d) => {
        if (live) judge(d);
      })
      .catch(() => {
        if (live) judge({ contests: null, changes: null });
      });
    return () => {
      live = false;
    };
  }, [month, version]);
  useEffect(() => {
    if (busy || !initialScroll.current || (!data && !error)) return;
    initialScroll.current = false;
    const y = sessionStorage.getItem('ops:scroll');
    sessionStorage.removeItem('ops:scroll');
    const hash = window.location.hash;
    if (hash === '#today' || hash === '#calendar') {
      document.getElementById(hash.slice(1))?.scrollIntoView();
    } else if (y) {
      window.scrollTo(0, Number(y));
    }
  }, [busy, data, error]);
  function switchTo(m: string, g: string) {
    select(m);
    filter(g);
    sessionStorage.setItem('ops:filters', m + '|' + g);
  }
  const f = data?.finance;
  const tasks = data?.tasks.filter((t) => !group || t.group === group) || [];
  const late = f?.late || [];
  const checkOJ =
    oj &&
    (oj.missing?.length || oj.changes ||
      oj.changes === null ||
      oj.contests === null ||
      oj.contests.length);
  return (
    <>
    <div
      className={css.root + ' ' + css.home}
      aria-busy={busy}
      onClickCapture={(e) => {
        const link = (e.target as Element).closest('a');
        if (!link || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        if (link.hash === '#calendar') {
          const id = new URLSearchParams(link.search).get('session');
          if (id) {
            e.preventDefault();
            opener.current = link;
            openSession(id);
          }
        } else if (link.hash !== '#today') {
          sessionStorage.setItem('ops:scroll', String(window.scrollY));
        }
      }}
    >
      <header className={css.row}>
        <div>
          <p className={css.kicker}>Điều hành trung tâm</p>
          <h1>Tổng quan</h1>
        </div>
        <div className={css.actions}>
          {data && (
            <small>
              Hôm nay · {date(data.day)} · {data.time}
            </small>
          )}
          <button className={css.btn} disabled={busy} onClick={() => refresh((v) => v + 1)}>
            <RefreshCw size={15} /> {busy ? 'Đang tải…' : 'Làm mới'}
          </button>
        </div>
      </header>
      {error && (
        <p role="alert" className={css.danger}>
          {error}
        </p>
      )}
      {data && f && (
        <>
          <div className={css.metrics}>
            {[
              {
                label: 'Học sinh đang học',
                value: data.students,
                note: data.held + ' đang tạm dừng',
                icon: GraduationCap,
                url: 'students',
              },
              {
                label: 'Gia sư hoạt động',
                value: data.tutors,
                note: 'Xem phân công',
                icon: Users,
                url: 'tutors',
              },
              {
                label: 'Lớp đang học',
                value: data.rooms,
                note: 'Quản lý lớp',
                icon: BookOpen,
                url: 'classes',
              },
              {
                label: 'Buổi hôm nay',
                value: data.sessions.length,
                note: data.sessions.filter((s) => s.state === 'Đã học').length + ' đã học',
                icon: CalendarDays,
                url: 'dashboard#today',
              },
            ].map(({ label, value, note, icon: Icon, url }) => (
              <a key={url} className={css.metric} href={'/admin/' + url}>
                <Icon size={20} />
                <span>{label}</span>
                <strong>{value}</strong>
                <small>{note}</small>
              </a>
            ))}
          </div>
          <div className={css.row}>
            <div className={css.actions}>
              <h2>Công việc và tài chính</h2>
              <input
                className={css.input}
                type="month"
                value={month}
                aria-label="Tháng theo dõi"
                onChange={(e) => {
                  if (e.target.value) {
                    set(undefined);
                    switchTo(e.target.value, group);
                  }
                }}
              />
            </div>
          </div>
          <div className={css.columns}>
            <section className={css.panel}>
              <div className={css.row}>
                <h2>Việc cần xử lý</h2>
                <select
                  className={css.input}
                  aria-label="Nhóm công việc"
                  value={group}
                  onChange={(e) => switchTo(month, e.target.value)}
                >
                  <option value="">Tất cả</option>
                  <option value="teacher">Gia sư và lớp</option>
                  <option value="student">Học sinh</option>
                  <option value="finance">Học phí</option>
                  <option value="oj">CSATOJ</option>
                </select>
              </div>
              {(!group || group === 'finance') && late.length > 0 && (
                <details>
                  <summary className={css.line}>
                    <b className={css.red}>{late.length}</b> Hóa đơn quá hạn · mọi kỳ{' '}
                    <ChevronRight size={16} />
                  </summary>
                  {late.map((p) => (
                    <a className={css.line} key={p.id} href={'/admin/billing?view=fees&focus='+p.id}>
                      <span>
                        {p.name} · {p.room}
                        <small>
                          {p.period} · Hạn {date(p.due)}
                        </small>
                      </span>
                      <strong>{money(p.balance)}</strong>
                    </a>
                  ))}
                </details>
              )}
              {tasks.map((t) => (
                <a
                  key={t.group + t.type}
                  className={css.line}
                  href={t.type === 'consult' ? '/admin/consultations' : '/admin/quality?' + new URLSearchParams({ month, group: t.group, type: t.type })}
                >
                  <b className={t.urgent ? css.red : css.amber}>{t.count}</b>
                  <span>{taskTitles[t.type] || t.title}</span>
                  <ChevronRight size={17} />
                </a>
              ))}
              {(!group || group === 'oj') && oj && <>
                {(oj.changes === null || oj.contests === null || !!oj.changes) && (
                  <a className={css.line} href="/admin/oj/access?view=audit">
                    <b className={css.amber}>!</b>
                    <span>{oj.changes === null || oj.contests === null
                      ? 'Chưa kiểm tra được CSATOJ. Kiểm tra kết nối'
                      : oj.changes + ' thay đổi quyền cần đối soát'}</span>
                    <ChevronRight size={17} />
                  </a>
                )}
                {oj.missing?.map(p => (
                  <a className={css.line} key={p.id} href={'/admin/oj/access?owner=' + p.id}>
                    <b className={css.amber}>!</b>
                    <span>{p.label} · {date(p.day)} · Liên kết tài khoản cho {p.name}</span>
                    <ChevronRight size={17} />
                  </a>
                ))}
                {oj.contests?.map(c => (
                  <a className={css.line} key={c.session + ':' + c.id}
                    href={'/admin/dashboard?session=' + c.session + '#calendar'}>
                    <b className={css.amber}>!</b>
                    <span>{c.label} · {date(c.day)} · {c.name} · {c.action}</span>
                    <ChevronRight size={17} />
                  </a>
                ))}
              </>}
              {!tasks.length &&
                (!late.length || (!!group && group !== 'finance')) &&
                (!checkOJ || (!!group && group !== 'oj')) && (
                  <p className={css.empty}>Không còn việc trong nhóm này.</p>
                )}
              <a className={css.link} href={'/admin/quality?month=' + month + '&group=watch'}>
                Theo dõi xử lý <ArrowUpRight size={15} />
              </a>
              <div className={css.actions}>
                <Link className={css.btn} href="/admin/classes/new">
                  <Plus size={16} />
                  Tạo lớp
                </Link>
                <a className={css.btn} href="/admin/consultations">
                  <ClipboardCheck size={16} />
                  Đăng ký & tư vấn
                </a>
                <a className={css.btn} href="/admin/reports">Báo cáo</a>
              </div>
            </section>
            <section className={css.panel}>
              <h2>Học phí và lương</h2>
              <small>Các kỳ đã chốt có ngày kết thúc trong tháng</small>
              {f.periods.length ? (
                <>
                  <div className={css.line}>
                    Học phí phải thu <strong>{money(f.due)}</strong>
                  </div>
                  <div className={css.line}>
                    Đã thu <strong>{money(f.paid)}</strong>
                  </div>
                  {f.due > 0 && (
                    <progress aria-label="Tỷ lệ đã thu" max={f.due} value={Math.max(0, f.paid)} />
                  )}
                  <div className={css.line}>
                    Còn phải thu <strong>{money(f.unpaid)}</strong>
                  </div>
                  {f.refund > 0 && (
                    <div className={css.line}>
                      Cần hoàn <strong>{money(f.refund)}</strong>
                    </div>
                  )}
                  <div className={css.line}>
                    Lương chưa chi <strong>{money(f.salary)}</strong>
                  </div>
                  {f.periods.map((p) => (
                    <a className={css.link} key={p} href={historyLink(p)}>
                      {p} ↗
                    </a>
                  ))}
                </>
              ) : (
                <p className={css.empty}>Chưa có kỳ đã chốt trong tháng này.</p>
              )}
              <div className={css.actions}>
                <a className={css.btn} href="/admin/billing?view=fees">Học phí và công nợ</a>
                <a className={css.btn} href="/admin/billing?view=salary">Lương gia sư</a>
              </div>
              <a className={css.primary} href={'/admin/billing?month=' + month}>
                Đối soát và chốt sổ <ChevronRight size={16} />
              </a>
            </section>
          </div>
          <div className={css.columns}>
            <section id="today" className={css.panel + " scroll-mt-20"}>
              <div className={css.row}>
                <h2>Lịch học hôm nay</h2>
                <a className={css.link} href="#calendar">
                  Mở lịch toàn trung tâm ↓
                </a>
              </div>
              {data.sessions.map((s) => (
                <a key={s.id} className={css.line} href={'/admin/dashboard?session=' + s.id + '#calendar'}>
                  <strong>
                    {s.start}
                    <small>{s.finish}</small>
                  </strong>
                  <span>
                    {s.name}
                    <small>
                      {s.teacher}
                    </small>
                  </span>
                  <small>{s.state}</small>
                </a>
              ))}
              {!data.sessions.length && <p className={css.empty}>Hôm nay chưa có buổi học.</p>}
            </section>
            <AnnouncementsWidget initialAnnouncements={announcements} />
          </div>
        </>
      )}
    </div>
    <section id="calendar" aria-label="Lịch học toàn trung tâm" className={css.calendar}>
      <Suspense fallback={<p>Đang tải lịch…</p>}>
        <CalendarDesk
          session={session}
          onDismiss={() => {
            openSession('');
            const link = opener.current;
            opener.current = null;
            if (link) requestAnimationFrame(() => link.focus({ preventScroll: true }));
          }}
          revision={version}
          onChange={() => refresh((v) => v + 1)}
        />
      </Suspense>
    </section>
    </>
  );
}
