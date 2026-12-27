import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { date, money } from '@/features/students/components/studentModel';
import { opsLabels, tagsFor, type Report, type Row } from './reportModel';
import css from './Operations.module.css';
import s from './Reports.module.css';

type Select = (label: string, owner?: string) => void;

export function Ranking({ d, tutors, select }: { d: Report; tutors: boolean; select: Select }) {
  const entries = tutors
    ? d.teachers.map((t) => ({ id: t.id, name: t.name, n: t.alerts.length, total: t.sessions }))
    : d.rooms
        .filter((r) => r.behind && r.due !== null)
        .map((r) => ({ id: r.id, name: r.name, n: (r.due ?? 0) - r.sessions, total: r.sessions }));
  const ranked = entries
    .filter((e) => e.n > 0)
    .sort((x, y) => y.n - x.n || x.name.localeCompare(y.name, 'vi'));
  const key = tutors ? 'busy' : 'behind';
  return (
    <>
      <div className={css.row}>
        <h2>{tutors ? 'Việc còn mở theo gia sư' : 'Tiến độ đến ' + date(d.cut)}</h2>
        {ranked.length > 0 && (
          <button className={css.link} onClick={() => select(key)}>
            Xem tất cả ({ranked.length}) →
          </button>
        )}
      </div>
      {!ranked.length ? (
        <p className={s.empty}>
          {tutors
            ? 'Không có gia sư còn việc trong kỳ.'
            : !d.rooms.length
              ? 'Tháng này chưa có lớp.'
              : d.rooms.every((r) => r.target === null)
                ? 'Chưa đặt mục tiêu buổi học cho các lớp.'
                : 'Không còn cảnh báo chậm tiến độ.'}
        </p>
      ) : (
        <div className={s.ranking}>
          {ranked.slice(0, 5).map((r) => (
            <button key={r.id} onClick={() => select(key, r.id)}>
              <span>{r.name}</span>
              <span className={s.track}>
                <i style={{ width: 100 * (tutors ? r.n / ranked[0].n : r.total / (r.total + r.n)) + '%' }} />
              </span>
              <span>
                <b>{tutors ? r.n + ' việc' : 'Thiếu ' + r.n + ' buổi'}</b>
                <small>{tutors ? r.total + ' buổi dạy' : r.total + '/' + (r.total + r.n) + ' buổi'}</small>
              </span>
            </button>
          ))}
        </div>
      )}
      <small>
        {tutors
          ? 'Số việc dùng để phân công, có thể gồm nhiều việc của cùng một lớp.'
          : 'So số buổi đã học với mốc cần đạt đến ngày báo cáo. Chỉ tính cảnh báo còn mở.'}
      </small>
    </>
  );
}

function Receivables({ d }: { d: Report }) {
  const items = d.receivables.map((r) => (
    <Link
      className={s.group}
      key={r.period}
      href={'/admin/billing?view=fees&period=' + encodeURIComponent(r.period)}
    >
      <b>{money(r.balance)}</b>
      <span>
        {d.receivables.length === 1 ? 'Còn phải thu · ' : ''}
        {r.period}
      </span>
      <ChevronRight size={16} />
    </Link>
  ));
  return items.length > 1 ? (
    <details className={s.debt}>
      <summary>Còn phải thu · Chọn kỳ ({items.length})</summary>
      {items}
    </details>
  ) : (
    items
  );
}

export function WorkQueue({
  d,
  tab,
  select,
  month,
}: {
  d: Report;
  tab: number;
  select: Select;
  month: string;
}) {
  const tutors = tab === 3;
  const tutorTags = tutors ? d.teachers.map((teacher) => tagsFor({ teacher })) : [];
  const groups = tutors
    ? ['missing', 'review', 'work', 'late', 'schedule', 'timing'].map((key) => ({
        key,
        label: opsLabels[key],
        n: tutorTags.filter((tags) => tags.includes(key)).length,
      }))
    : [
        { key: 'behind', label: 'Lớp chậm tiến độ', n: d.metrics.behind },
        { key: 'sync', label: opsLabels.sync, n: d.metrics.unsynced },
        { key: 'noGoal', label: opsLabels.noGoal, n: d.rooms.filter((r) => r.target === null).length },
        { key: 'cancelled', label: opsLabels.cancelled, n: d.rooms.filter((r) => r.cancelled).length },
      ];
  const visible = groups.filter((g) => g.n).slice(0, 3);
  const group = (key: string, n: number, label: string) => (
    <button key={key} className={s.group} onClick={() => select(key)}>
      <b>{n}</b>
      <span>{label}</span>
      <ChevronRight size={16} />
    </button>
  );
  if (tab === 1) {
    const refunds = d.cash.filter((e) => !e.salary && e.delta < 0).length;
    return (
      <>
        <h2>Đối chiếu tài chính</h2>
        <p className={s.note}>
          {d.metrics.rate === null
            ? 'Chưa có giá trị hóa đơn để tính tỷ lệ thu.'
            : 'Đã thu ' + d.metrics.rate?.toLocaleString('vi-VN') + '% học phí theo kỳ.'}{' '}
          Số dư tính tại lúc tải.
        </p>
        <Receivables d={d} />
        {!!d.open.length && group('open', d.open.length, 'Buổi chưa chốt')}
        {!!refunds && group('refund', refunds, 'Hoàn học phí')}
        <Link className={css.link} href={'/admin/billing?month=' + month}>
          Mở kỳ tài chính →
        </Link>
      </>
    );
  }
  return (
    <>
      <div className={css.row}>
        <h2>{tutors ? 'Gia sư cần xem' : 'Lớp cần xem'}</h2>
        <Link className={css.link} href={'/admin/quality?month=' + month + (tutors ? '' : '&type=progress')}>
          {tutors ? 'Kiểm soát giảng dạy' : 'Xem tiến độ'} →
        </Link>
      </div>
      <p className={s.note}>
        {tutors
          ? 'Mỗi nhóm đếm một lần cho mỗi gia sư.'
          : d.metrics.unsynced === null
            ? 'Chưa đủ dữ liệu để kiểm tra đồng bộ CSATOJ.'
            : 'Trạng thái đồng bộ CSATOJ phản ánh hiện tại.'}
      </p>
      {visible.map((g) => group(g.key, g.n!, g.label))}
      {!visible.length && <small>Không có nhóm cần lưu ý trong dữ liệu hiện có.</small>}
    </>
  );
}

export function WorkDetails({ row, month }: { row: Row; month: string }) {
  const { room, teacher } = row;
  if (room)
    return (
      <>
        <div>
          {room.target === null
            ? 'Chưa đặt mục tiêu tháng'
            : 'Đã học ' +
              room.sessions +
              ' buổi · Mốc cần đạt ' +
              room.due +
              ' · Mục tiêu tháng ' +
              room.target}
        </div>
        {room.alerts.map((a, i) => (
          <small key={i}>{a}</small>
        ))}
        <Link className={css.link} prefetch={false} href={'/admin/oj/access?owner=' + room.id}>
          Kiểm tra đồng bộ →
        </Link>
      </>
    );
  if (!teacher) return null;
  return (
    <>
      <p>
        Có dữ liệu thời gian cho {teacher.timed}/{teacher.expected} buổi đến hạn.
      </p>
      {teacher.alerts.map((a, i) => (
        <div key={i} className={s.reason}>
          <b>{a.title}</b>
          <span>{[a.room, a.student, a.detail].filter(Boolean).join(' · ')}</span>
          <Link
            className={css.link}
            prefetch={false}
            href={'/admin/classes/' + a.roomId + (a.session ? '?tab=schedule&session=' + a.session : '')}
          >
            {a.session ? 'Mở buổi' : 'Mở lớp'} →
          </Link>
        </div>
      ))}
      <Link className={css.link} href={'/admin/quality?month=' + month + '&tutor=' + teacher.id}>
        Mở công việc →
      </Link>
    </>
  );
}
