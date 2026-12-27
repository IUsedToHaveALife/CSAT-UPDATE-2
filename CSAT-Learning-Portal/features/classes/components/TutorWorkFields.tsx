import { useState } from 'react';
import { available, selected, templates, touches } from '@/lib/tutor-week';
import { CalendarDays, LockKeyhole } from 'lucide-react';
import css from '@/features/students/components/StudentAdmin.module.css';
import { weekdays, tutorChoices, type Slot } from './teachingModel';
import type { TutorWork } from '@/lib/tutor-profile';

export function initialWork(card: Partial<TutorWork> = {}): TutorWork {
  return {
    skills: card.skills || '',
    programs: card.programs || '',
    accepting: card.accepting ?? null,
    slots: card.slots ?? templates,
  };
}
export function TutorWorkFields({
  filtering = false,
  busy = [],
  work,
  onChange,
}: {
  filtering?: boolean;
  busy?: Slot[];
  work: TutorWork;
  onChange: (next: TutorWork) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const free = available(work.slots, busy);
  const set = (slots: Slot[]) => onChange({ ...work, slots });
  function cell(slot: Slot) {
    const conflict = busy.find((b) => touches(slot, b));
    const active = selected(free, slot);
    const label = slot.weekday ? 'Thứ ' + (slot.weekday + 1) : 'Chủ nhật';
    const time = slot.start + '–' + slot.finish;
    const status = filtering
      ? active
        ? 'Đã chọn'
        : 'Chưa chọn'
      : conflict
        ? 'Có lớp ' + conflict.start + '–' + conflict.finish
        : active
          ? 'Rảnh'
          : 'Bận';
    return (
      <button
        key={slot.weekday + time}
        type="button"
        aria-label={label + ' ' + time + ', ' + status}
        aria-pressed={active}
        title={status}
        disabled={!!conflict}
        onClick={() => set(templates.filter((s) => (s === slot ? !active : selected(work.slots, s))))}
      >
        {conflict && <LockKeyhole size={12} aria-hidden />}
        {slot.start < '12:00' ? (
          time
        ) : (
          <>
            <span>{label}</span>
            <abbr>{weekdays[slot.weekday]}</abbr>
          </>
        )}
      </button>
    );
  }
  return (
    <>
      {tutorChoices.map(({ key, label, options }) => (
        <div className={css.tutorGroup} key={key} role="group" aria-label={label}>
          <b>{label}</b>
          <div className={css.tutorOptions}>
            {options.map((option) => (
              <label key={option}>
                <input
                  type="checkbox"
                  name={key}
                  value={option}
                  checked={work[key].split(', ').includes(option)}
                  onChange={(e) =>
                    onChange({
                      ...work,
                      [key]: options
                        .filter((o) => (o === option ? e.target.checked : work[key].split(', ').includes(o)))
                        .join(', '),
                    })
                  }
                />
                {option}
              </label>
            ))}
          </div>
        </div>
      ))}
      {!filtering && (
        <label className={css.tutorAccept}>
          <input
            name="accepting"
            type="checkbox"
            checked={work.accepting === true}
            onChange={(e) => onChange({ ...work, accepting: e.target.checked })}
          />{' '}
          Có thể nhận thêm lớp
        </label>
      )}
      {!filtering && <button type="button" className={css.scheduleToggle}
        aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        <CalendarDays size={17} aria-hidden />
        Lịch rảnh · {free.length}/{templates.length} ca
        <span aria-hidden>{expanded ? '−' : '+'}</span>
      </button>}
      <div className={css.tutorSchedule}>
        <b>
          <CalendarDays size={17} aria-hidden /> {filtering ? 'Ca cần dạy' : 'Lịch rảnh hằng tuần'}
        </b>
        {filtering ? (
          <small>{free.length ? free.length + ' ca đã chọn' : 'Không giới hạn giờ'} · Giờ Việt Nam</small>
        ) : (
          <>
            <small>
              {free.length}/{templates.length} ca rảnh · Giờ Việt Nam
            </small>
            <div className={css.weekHint}>
              <span>Rảnh</span>
              <span>Bận</span>
              <span>
                <LockKeyhole size={12} aria-hidden /> Có lớp
              </span>
            </div>
          </>
        )}
        {['Ca chiều', 'Ca chiều tối', 'Ca tối'].map((label, i) => {
          const row = templates.slice(i * 7, i * 7 + 7);
          return (
            <div key={label} role="group" aria-label={label}>
              <b>{label}</b> · {row[0].start}–{row[0].finish}
              <div className={css.weekRow}>{row.map(cell)}</div>
            </div>
          );
        })}
        <div role="group" aria-label="Sáng Chủ nhật">
          <b>Sáng Chủ nhật</b>
          <div className={css.weekRow}>{templates.slice(21).map(cell)}</div>
        </div>
        {!filtering && (
          <div className={css.weekActions}>
            <button type="button" onClick={() => set([])}>
              Bận tất cả
            </button>
            <button type="button" onClick={() => set(templates)}>
              Rảnh ngoài giờ dạy
            </button>
          </div>
        )}
      </div>
    </>
  );
}
export function Slots({ slots, set }: { slots: Slot[]; set: (s: Slot[]) => void }) {
  return (
    <div className={css.stack}>
      {slots.map((s, i) => {
        const change = (fields: Partial<Slot>) =>
          set(slots.map((a, j) => (i === j ? { ...a, ...fields } : a)));
        return (
          <div className={css.row} key={i}>
            <select
              aria-label="Thứ"
              value={s.weekday}
              onChange={(e) => change({ weekday: Number(e.target.value) })}
            >
              {weekdays.map((name, n) => (
                <option key={n} value={n}>
                  {name}
                </option>
              ))}
            </select>
            <input
              aria-label="Bắt đầu"
              type="time"
              value={s.start}
              required
              onChange={(e) => change({ start: e.target.value })}
            />
            <input
              aria-label="Kết thúc"
              type="time"
              value={s.finish}
              required
              onChange={(e) => change({ finish: e.target.value })}
            />
            <button type="button" onClick={() => set(slots.filter((_, j) => j !== i))}>
              Bỏ
            </button>
          </div>
        );
      })}
      <div>
        <button
          type="button"
          onClick={() => set([...slots, { weekday: 1, start: '19:00', finish: '20:30' }])}
        >
          + Khung giờ
        </button>
      </div>
    </div>
  );
}
