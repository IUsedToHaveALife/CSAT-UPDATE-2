'use client';
import { useState, useEffect } from 'react';
import { post } from '@/features/students/components/studentModel';
import { type State, type Session } from './teachingModel';
export type Rules = {
  absence: number;
  attendance: number;
  minimum: number;
  homework: number;
  decline: number;
  hold: number;
  ending: number;
  due: number;
  target: number;
  requireHomework: boolean;
  requireReview: boolean;
};
export type Alert = {
  key: string;
  fingerprint: string;
  type: string;
  group: 'student' | 'teacher';
  level: string;
  room: string;
  student?: string;
  tutor: string;
  day: string;
  session?: string;
  evidence?: string[];
  reviewIds?: string[];
  title: string;
  detail: string;
};
export type Follow = {
  alert: Alert;
  owner: string;
  due: string;
  reason: string;
  status: 'watch' | 'done';
  revision: number;
  stamp: string;
};
export type Desk = State & {
  alerts: Alert[];
  rules: Record<string, Rules>;
  overrides: Record<string, boolean>;
  cases: Record<string, Follow>;
};
export const currentDay = () =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
export const send = <T>(data: object) => post<T>(data, 'coordination');
export function useDesk(month: string, revision = 0) {
  const [result, set] = useState<{ month: string; data: Desk; version: number }>(),
    [error, fail] = useState(''),
    [version, refresh] = useState(0),
    [notice, notify] = useState('');
  useEffect(() => {
    let live = true;
    fail('');
    send<Desk>({ op: 'read', month })
      .then((d) => {
        if (live) {
          set({ month, data: d, version });
          fail('');
        }
      })
      .catch((e) => {
        if (live) fail(e.message);
      });
    return () => {
      live = false;
    };
  }, [month, version, revision]);
  function reload(message = '') {
    notify(message);
    refresh((n) => n + 1);
  }
  const data = result?.month === month ? result.data : undefined;
  return { data, error, reload, notice, loading: !error && (!data || result?.version !== version) };
}
export const dayText = (s: Session) =>
  s.day.split('-').reverse().join('/') + ' · ' + s.start + '–' + s.finish;
export const movable = (d: State, s: Session) =>
  !s.locked &&
  s.status === 'scheduled' &&
  (s.day > d.day || (s.day === d.day && s.start > d.time)) &&
  !d.attendance.some((a) => a.session === s.id);
export const states = {
  plan: 'Sắp học',
  done: 'Hoàn thành',
  late: 'Thiếu điểm danh',
  conflict: 'Xung đột',
  cancel: 'Đã hủy',
};
export function stateOf(d: Desk, s: Session) {
  if (s.status === 'cancelled') return 'cancel';
  if (
    !s.tutor ||
    d.sessions.some(
      (a) =>
        a.id !== s.id &&
        a.status !== 'cancelled' &&
        a.day === s.day &&
        s.start < a.finish &&
        a.start < s.finish &&
        (a.room === s.room || a.tutor === s.tutor || a.roster.some((p) => s.roster.includes(p))),
    )
  )
    return 'conflict';
  if (s.missing) return 'late';
  return s.status === 'completed' ? 'done' : 'plan';
}
