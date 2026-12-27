import type { ReactNode } from 'react';
import css from '@/features/students/components/StudentAdmin.module.css';
import { date } from '@/features/students/components/studentModel';
import { dayNo, weekdays, type Session, type State } from './teachingModel';
export const stamp = (x: string) => new Date(x).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
export const when = (s: Session) =>
  weekdays[dayNo(s.day)] + ' · ' + date(s.day) + ' · ' + s.start + '–' + s.finish;
export function Table({ headers, rows }: { headers: string; rows: ReactNode[][] }) {
  const labels = headers.split('|');
  return rows.length ? (
    <div className={css.scroll}>
      <table>
        <thead>
          <tr>
            {labels.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((v, j) => (
                <td key={j} data-label={labels[j]}>
                  {v ?? '—'}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <p>Chưa có dữ liệu phù hợp.</p>
  );
}
export function Timeline({ events, rooms }: { events: State['events']; rooms?: State['classes'] }) {
  return (
    <Table
      headers={rooms ? 'Thời điểm|Lớp|Thao tác|Hiệu lực|Ghi chú' : 'Thời điểm|Thao tác|Hiệu lực|Ghi chú'}
      rows={events.map((e) => [
        stamp(e.stamp),
        ...(rooms ? [rooms.find((c) => c.id === e.room)?.name] : []),
        e.kind,
        date(e.detail.date || ''),
        [
          e.detail.reason,
          e.detail.emailChange &&
            'Email: ' +
              (e.detail.emailChange.from || 'Chưa có') +
              ' → ' +
              (e.detail.emailChange.to || 'Chưa có'),
          e.detail.card?.skills,
          e.detail.card?.programs,
        ]
          .filter(Boolean)
          .join(' · '),
      ])}
    />
  );
}
