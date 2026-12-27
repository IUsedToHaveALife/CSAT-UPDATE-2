'use client';
import { useState } from 'react';
import Link from 'next/link';
import { MonthReviewDialog } from '@/components/learning/MonthReviewDialog';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { date } from '@/features/students/components/studentModel';
import { type Alert, type Desk, dayText } from './deskModel';
import { type Session, student, teacher, roomName, lessonPage, classPage, assignPage } from './teachingModel';
import { detailText } from './qualityModel';
import { DeskLessonDialog } from './CalendarDesk';
import type { LessonPopup } from './AdminLesson';
import css from './Quality.module.css';
import layout from './Classroom.module.css';

const actions: Record<string, string> = {
  attendance: 'Mở buổi',
  homework: 'Giao BTVN',
  progress: 'Xem tiến độ',
  schedule: 'Xem lịch lớp',
  absence: 'Xem điểm danh',
  low: 'Xem điểm danh',
  hold: 'Xem ghi danh',
  ending: 'Xem ghi danh',
  noWork: 'Xem kết quả',
  decline: 'Xem kết quả',
  support: 'Xem đề nghị',
  review: 'Xem phân công',
};
const reviews = (d: Desk, a: Alert) =>
  d.reviews.filter(
    (r) =>
      r.room === a.room && r.student === a.student && (r.month || r.day.slice(0, 7)) === a.day.slice(0, 7),
  );
export function actionText(d: Desk, a: Alert) {
  if (a.type === 'review') {
    const r = reviews(d, a).find((x) => x.period === 'month');
    if (r) return r.status === 'published' ? 'Xem nhận xét' : 'Xem nháp';
  }
  return actions[a.type] || 'Xem căn cứ';
}
export function Evidence({
  d,
  a,
  reload,
  close,
}: {
  d: Desk;
  a: Alert;
  reload: (note?: string) => void;
  close: () => void;
}) {
  const [popup, show] = useState<LessonPopup>();
  const [review, view] = useState<string>();
  const month = a.day.slice(0, 7);
  const room = d.classes.find((x) => x.id === a.room);
  const who = a.student && student(d, a.student);
  const roster = reviews(d, a);
  const monthly = roster.filter((x) => x.period === 'month');
  const requests = roster.filter((x) => x.status === 'published' && a.reviewIds?.includes(x.id));
  const direct = d.sessions.find(
    (s) => s.id === a.session && s.room === a.room && s.day === a.day && s.status !== 'cancelled',
  );
  const list = d.sessions.filter(
    (s) =>
      s.room === a.room &&
      s.status !== 'cancelled' &&
      (a.type === 'schedule' || (s.day.startsWith(month) && a.evidence?.includes(s.id))),
  );
  const jump = room && (!a.student || d.list.some((p) => p.id === a.student));
  const change = () => reload('Đã lưu thay đổi.');
  const chosen =
    popup ||
    (direct
      ? { s: direct, kind: a.type === 'homework' ? ('assign' as const) : ('detail' as const) }
      : undefined);
  const back = () => (popup ? show(undefined) : close());
  if (jump && chosen)
    return (
      <DeskLessonDialog
        popup={chosen}
        d={d}
        close={back}
        saved={(msg) => {
          back();
          reload(msg);
        }}
        reload={reload}
        onChange={change}
        show={show}
      />
    );
  const target = review
    ? roster.find((x) => x.id === review)
    : a.type === 'review' && monthly.length === 1
      ? monthly[0]
      : a.type === 'support' && requests.length === 1 && requests[0].period === 'month'
        ? requests[0]
        : undefined;
  if (jump && room && a.student && (target || (a.type === 'review' && !monthly.length))) {
    return (
      <MonthReviewDialog
        target={{
          room: room.id,
          className: room.name,
          student: a.student,
          name: who || '',
          month,
          id: target?.id ?? null,
          teacher: teacher(d, a.tutor),
          href: classPage(room.id) + '?tab=reviews&month=' + month,
        }}
        close={(changed) => {
          if (review) view(undefined);
          else close();
          if (changed) change();
        }}
      />
    );
  }
  const enrollment = ['hold', 'ending'].includes(a.type);
  const request = ['support', 'review'].includes(a.type);
  const schedule = a.type === 'schedule';
  const marks = ['absence', 'low'].includes(a.type);
  const missing = (
    <p role="alert">
      Không tìm thấy căn cứ khớp với lớp và kỳ này.{' '}
      <button type="button" className="underline" onClick={() => reload()}>
        Tải lại
      </button>
    </p>
  );
  function session(s: Session) {
    const mark = d.attendance.find((x) => x.session === s.id && x.student === a.student);
    return (
      <div key={s.id} className={css.diff}>
        <Link
          href={lessonPage(s)}
          onClick={(e) => {
            if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
            e.preventDefault();
            show({ s, kind: 'detail' });
          }}
        >
          {marks || schedule || a.type === 'progress' ? 'Mở buổi' : 'Xem kết quả'} · {dayText(s)}
        </Link>
        <span>
          {marks
            ? mark?.status === 'attended'
              ? 'Có mặt'
              : mark?.status === 'absent'
                ? 'Vắng'
                : 'Chưa xác định'
            : teacher(d, s.tutor)}
        </span>
      </div>
    );
  }
  const records = d.enrollments.filter((x) => x.room === a.room && x.student === a.student);
  const links = a.student
    ? '/admin/students/' +
      a.student +
      '?' +
      new URLSearchParams({
        tab: enrollment ? 'classes' : request ? 'reviews' : 'attendance',
        room: a.room,
        from: month + '-01',
        to: a.day,
      })
    : '';
  const related = a.type === 'review' ? monthly : requests;
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v) close();
      }}
    >
      <DialogContent className={layout.popup + ' sm:max-w-xl'}>
        <div className={layout.popupHead}>
          <DialogTitle>{a.title}</DialogTitle>
          <DialogDescription>{[who, room?.name, month].filter(Boolean).join(' · ')}</DialogDescription>
        </div>
        <div className={layout.popupBody}>
          <div className={css.source}>
            <p>{detailText(a)}</p>
            {!jump || a.session ? (
              missing
            ) : request ? (
              related.length ? (
                related.map((r) => (
                  <article key={r.id}>
                    <strong>
                      {date(r.day)} · {r.period === 'month' ? 'Nhận xét tháng' : 'Nhận xét đã công bố'}
                    </strong>
                    <p>{[r.summary, r.done, r.blocker, r.next].filter(Boolean).join(' ')}</p>
                    {r.period === 'month' && (
                      <button type="button" onClick={() => view(r.id)}>
                        Xem nhận xét
                      </button>
                    )}
                  </article>
                ))
              ) : (
                missing
              )
            ) : enrollment ? (
              records.length ? (
                records.map((e) => (
                  <p key={e.id}>
                    Ghi danh từ {date(e.start)} · {e.finish ? 'Kết thúc ' + date(e.finish) : 'Chưa kết thúc'}
                    {e.expected && ' · Học lại dự kiến ' + date(e.expected)}
                  </p>
                ))
              ) : (
                missing
              )
            ) : (
              <>
                {schedule && <strong>Lịch lớp · {month}</strong>}
                {(schedule ? list.filter((s) => s.day.startsWith(month)) : list).map(session)}
                {!list.length && !schedule && a.type !== 'progress' && missing}
                {schedule && !list.some((s) => s.day.startsWith(month)) && (
                  <p>Chưa có buổi trong tháng này.</p>
                )}
              </>
            )}
            {jump && links && <Link href={links}>Xem hồ sơ</Link>}
            {jump && <Link href={classPage(a.room) + '?tab=schedule'}>Mở lịch lớp</Link>}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
export function evidenceHref(a: Alert) {
  if (!a.session) return;
  return a.type === 'homework' ? assignPage(a.room, a.session) : lessonPage({ room: a.room, id: a.session });
}
