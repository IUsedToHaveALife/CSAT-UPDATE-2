import { postBusiness } from '@/lib/business-client';

export type SessionSpec = { date: string; start_time: string; end_time: string };
type ClassChanges = {
  enroll: { student_id: string; tuition_fee_per_session: number };
  drop_student: { student_id: string; student_name?: string };
  add_sessions: { sessions: SessionSpec[] };
  cancel_sessions: { session_ids: string[]; reason: string };
  edit_sessions: { session_ids: string[]; start_time?: string; end_time?: string; planned_content?: string };
  extend: { start_date: string; end_date: string; schedule_configs: { dayOfWeek: number; start_time: string; end_time: string }[] };
  edit_session: SessionSpec & { session_id: string };
  change_tutor: { new_tutor_id: string; effective_date: string; notes?: string };
  update_csat_fee: { new_csat_fee: number; effective_date: string; notes?: string };
  update_student_fee: { student_id: string; new_fee: number; effective_date: string; student_name?: string };
  rename_class: { new_name: string };
  verify_attendance_fee: { session_id: string; student_id: string; fee: number; reason: string };
  verify_session_roster: { session_id: string; student_ids: string[]; reason: string };
};

export function changeClass<A extends keyof ClassChanges>(action: A, classId: string, data: ClassChanges[A], scope: 'admin' | 'tutor' = 'admin') {
  return postBusiness<{ message?: string }>('/api/'+scope+'/classes', { action, class_id: classId, ...data });
}

type SessionChange =
  | { action: 'add_sessions'; sessions: SessionSpec[] }
  | { action: 'cancel_sessions'; session_ids: string[]; reason: string };

export function changeTutorSessions(classId: string, change: SessionChange) {
  return postBusiness('/api/tutor/classes', { class_id: classId, ...change });
}
