'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import type { Class, ClassChangeLog, ClassStudent, Session, Student, Tutor } from '@/types/database';

export type ClassDetailInfo = Omit<Class, 'tutors'> & { tutors: { name: string } | null };
export type ClassRosterRow = Omit<ClassStudent, 'students'> & { students: { name: string } | null };
export type StudentOption = Pick<Student, 'student_id' | 'name'>;
export type TutorOption = Pick<Tutor, 'tutor_id' | 'name'>;
type Detail = {
  classId: string;
  classInfo: ClassDetailInfo;
  studentsInClass: ClassRosterRow[];
  allStudents: StudentOption[];
  allTutors: TutorOption[];
  classSessions: Session[];
  changeLogs: ClassChangeLog[];
};

export function useClassDetail(classId: string) {
  const [snapshot, setSnapshot] = useState<Detail | null>(null);
  const [failure, setFailure] = useState<{ classId: string; message: string } | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const request = useRef<AbortController | null>(null);
  const activeClass = useRef<string | null>(null);

  const refresh = useCallback(async () => {
    if (activeClass.current !== classId) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setRefreshing(true);
    const supabase = createClient();
    try {
      const [cls, roster, students, tutors, sessions, history] = await Promise.all([
        supabase.from('class_current_state').select('*, tutors(name)').eq('class_id', classId).abortSignal(controller.signal).single(),
        supabase.from('class_students_current').select('*, students(name)').eq('class_id', classId).abortSignal(controller.signal),
        supabase.from('students').select('student_id,name').not('is_deleted', 'is', true).order('name').abortSignal(controller.signal),
        supabase.from('tutors').select('tutor_id,name').eq('status', 'active').not('is_deleted', 'is', true).order('name').abortSignal(controller.signal),
        supabase.from('sessions').select('*').eq('class_id', classId).order('date', { ascending: false }).abortSignal(controller.signal),
        supabase.rpc('admin_class_history', { p_class_id: classId }).abortSignal(controller.signal),
      ]);
      if (controller.signal.aborted) return;
      const failed = [cls, roster, students, tutors, sessions, history].some(result => result.error);
      if (failed || !cls.data) throw new Error('Chưa tải đủ dữ liệu lớp. Vui lòng thử lại.');
      setSnapshot({
        classId, classInfo: cls.data as ClassDetailInfo,
        studentsInClass: (roster.data ?? []) as ClassRosterRow[],
        allStudents: (students.data ?? []) as StudentOption[], allTutors: (tutors.data ?? []) as TutorOption[],
        classSessions: (sessions.data ?? []) as Session[], changeLogs: (history.data ?? []) as ClassChangeLog[],
      });
      setFailure(null);
    } catch (error) {
      if (!controller.signal.aborted) setFailure({ classId, message: error instanceof Error ? error.message : 'Chưa tải được dữ liệu lớp.' });
    } finally {
      if (!controller.signal.aborted) setRefreshing(false);
    }
  }, [classId]);

  useEffect(() => {
    activeClass.current = classId;
    void refresh();
    return () => { activeClass.current = null; request.current?.abort(); };
  }, [classId, refresh]);

  // Keep a complete snapshot on background refresh; never render the previous route.
  const data = snapshot?.classId === classId ? snapshot : null;
  const error = failure?.classId === classId ? failure.message : '';
  return { data, error, loading: !data && !error, refreshing, refresh };
}
