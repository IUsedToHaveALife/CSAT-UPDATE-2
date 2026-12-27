'use client';
import Link from 'next/link';
import { AdminClassReviews } from '@/components/learning/AdminClassReviews';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { localContestUrl } from '@/components/oj/ContestControls';
import { SessionReconciliation } from '@/features/attendance/SessionReconciliation';
import { date, money } from '@/features/students/components/studentModel';
import css from '@/features/students/components/StudentAdmin.module.css';
import layout from './Classroom.module.css';
import { Table, Timeline, stamp, when } from './TeachingTable';
import { movable } from './deskModel';
import { type State, type Session, roster, lessonPay, teacher, roomName, result, classPage } from './teachingModel';

const pupil = (id: string, name: string) => <Link href={'/admin/students/' + id}>{name}</Link>;
export type LessonPopup = { kind: 'move' | 'assign' | 'detail'; s: Session };
export function Lesson({ d, s, reload, show }: { d: State; s: Session; reload: () => void; show:(value:LessonPopup)=>void }) {
  const [reviews,openReviews]=useState(false);
  const list = roster(d, s);
  const pay = lessonPay(d, s);
  const ended = s.status === 'cancelled';
  return (
    <section className={layout.card}>
      <p className="font-medium">Gia sư · {teacher(d, s.tutor)}</p>
      <p>
        {ended
          ? 'Đã hủy · ' + (s.cancellation || '')
          : s.missing
            ? 'Thiếu điểm danh'
            : s.status === 'completed'
              ? 'Hoàn thành'
              : 'Đã xếp lịch'}{' '}
      </p>
      {s.locked && (
        <p className={css.warn}>
          Đã chốt kỳ {s.period}.{' '}
          <Link href={'/admin/billing?view=items&room=' + s.room + '&session=' + s.id}>
            Điều chỉnh buổi đã chốt
          </Link>
        </p>
      )}
      <div className={css.row}>
        {movable(d,s) && <Button variant="outline" onClick={()=>show({kind:'move',s})}>Sửa lịch</Button>}
        {!ended && s.over && !s.locked && (
          <SessionReconciliation
            key={s.id}
            classId={s.room}
            sessionId={s.id}
            onSaved={reload}
            chargeUnexcused={s.charge}
            lesson={{
              title: when(s),
              active: d.classes.some((c) => c.id === s.room && c.status === 'active'),
            }}
          />
        )}
        {!ended && <Button variant="ghost" onClick={()=>show({kind:'assign',s})}>Giao theo lộ trình</Button>}
      </div>
      <p>
        {s.published?.title || s.published?.content || s.content ? (
          <>
            Nội dung · {s.published?.title} {s.published?.content || s.content}
          </>
        ) : null}
      </p>
      {!ended && (
        <>
          <Table
            headers="Học sinh|Điểm danh|Trên lớp|BTVN|Học phí|Ghi chú"
            rows={list.map((p) => {
              const a = d.attendance.find((a) => a.student === p.id && a.session === s.id);
              return [
                pupil(p.id, p.name),
                !p.status
                  ? 'Chưa ghi'
                  : p.status === 'attended'
                    ? 'Có mặt'
                    : p.absence === 'excused'
                      ? 'Vắng có phép'
                      : p.absence === 'unexcused'
                        ? 'Vắng không phép'
                        : 'Vắng',
                result(d, s, p.id, 'classwork'),
                result(d, s, p.id, 'homework'),
                a ? money(a.billable ? a.fee : 0) : '—',
                p.notes,
              ];
            })}
          />
          <small>Số bài đạt AC trên tổng số bài. Dấu — khi thiếu dữ liệu hoặc chưa có contest.</small>
          {s.groups.map((g) => (
            <p key={g.category + g.contest_id}>
              {g.category === 'classwork' ? 'Trên lớp' : 'BTVN'} ·{' '}
              <ContestLink contestId={g.contest_id} judge={d.judge} />
            </p>
          ))}
          {s.status === 'completed' && (
            <p>
              {s.missing ? 'Tạm tính · ' : ''}Học phí {money(pay.tuition)} · Thù lao {money(pay.net)} · Đơn
              giá CSAT {money(s.rate)}
            </p>
          )}
          <details onToggle={e=>{if(e.currentTarget.open)openReviews(true)}}>
            <summary>Nhận xét học sinh</summary>
            {reviews&&<AdminClassReviews className={roomName(d,s.room)} refresh={reload} classId={s.room} month={s.day.slice(0,7)}/>}
            <Link href={classPage(s.room) + '?tab=reviews&month='+s.day.slice(0,7)}>Xem lịch sử nhận xét của lớp</Link>
          </details>
        </>
      )}
      <details>
        <summary>Lịch sử chỉnh sửa</summary>
        <Timeline
          events={d.events.filter((a) => a.detail?.session === s.id || a.detail.ids?.includes(s.id))}
        />
        {d.history
          .filter((a) => a.session === s.id || a.id === s.id)
          .map((a, i) => (
            <p key={i}>
              {stamp(a.stamp)} · {a.operation === 'INSERT' ? 'Tạo mới' : 'Cập nhật'}{' '}
              {a.entity === 'sessions' ? 'buổi học' : 'điểm danh'}
            </p>
          ))}
      </details>
    </section>
  );
}
export function ContestLink({ contestId, judge }: { contestId: number; judge: State['judge'] }) {
  const code = judge?.keys?.[contestId];
  const name = judge?.names[contestId] || 'Contest #' + contestId;
  if (!code) return <span>{name} · Chưa có liên kết OJ</span>;
  return (
    <a href={localContestUrl(code) + '/ranking/'} target="_blank" rel="noopener noreferrer">
      {name} · Xem trên OJ ↗
    </a>
  );
}
