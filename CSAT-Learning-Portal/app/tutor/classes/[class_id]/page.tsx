'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button, buttonVariants } from '@/components/ui/button';
import { createClient } from '@/lib/supabase/client';
import { ClassProgramEditor } from '@/features/classes/components/ClassProgramEditor';
import { ClassScheduleSection } from '@/features/classes/components/ClassScheduleSection';
import { TutorNewStudent } from '@/features/classes/components/TutorNewStudent';
import { formatVND } from '@/lib/format';
import type { Class, Session, Student } from '@/types/database';

type Roster = { tuition_fee_per_session: number; students: Pick<Student, 'student_id' | 'name' | 'parent_number' | 'parent_link' | 'student_contact'> | null };
type Detail = { classInfo: Class; students: Roster[]; sessions: Session[] };

export default function TutorClassDetailPage() {
  const { class_id: classId } = useParams<{ class_id: string }>();
  const [snapshot, setSnapshot] = useState<(Detail & { classId: string }) | null>(null);
  const [failure, setFailure] = useState<{ classId: string; message: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const request = useRef<AbortController | null>(null);
  const load = useCallback(async () => {
    request.current?.abort();
    const controller = new AbortController(); request.current = controller;
    setLoading(true);
    const supabase = createClient();
    try {
      const tutor = await supabase.rpc('current_tutor_id').abortSignal(controller.signal);
      if (tutor.error || !tutor.data) { if (!controller.signal.aborted) setSnapshot(null); throw new Error('Không có quyền gia sư.'); }
      const [cls, roster, sessions] = await Promise.all([
        supabase.from('class_current_state').select('*').eq('class_id', classId).eq('tutor_id', tutor.data).abortSignal(controller.signal).single(),
        supabase.from('class_students_current').select('tuition_fee_per_session, students(student_id,name,parent_number,parent_link,student_contact)').eq('class_id', classId).eq('status', 'active').abortSignal(controller.signal),
        supabase.from('sessions').select('*').eq('class_id', classId).order('date', { ascending: false }).abortSignal(controller.signal),
      ]);
      if (controller.signal.aborted) return;
      if (cls.error || !cls.data) { setSnapshot(null); throw new Error('Không tìm thấy lớp hoặc quyền phụ trách đã thay đổi.'); }
      if (roster.error || sessions.error) throw new Error('Chưa tải đủ dữ liệu lớp. Vui lòng thử lại.');
      const students: Roster[] = (roster.data ?? []).map(row => ({ ...row, students: Array.isArray(row.students) ? row.students[0] ?? null : row.students }));
      setSnapshot({ classId, classInfo: cls.data as Class, students, sessions: (sessions.data ?? []) as Session[] });
      setFailure(null);
    } catch (e) { if (!controller.signal.aborted) setFailure({ classId, message: e instanceof Error ? e.message : 'Chưa tải được lớp.' }); }
    finally { if (!controller.signal.aborted) setLoading(false); }
  }, [classId]);
  useEffect(() => { void load(); return () => request.current?.abort(); }, [load]);
  const data = snapshot?.classId === classId ? snapshot : null;
  const error = failure?.classId === classId ? failure.message : '';
  if (!data) return <div className="space-y-3"><p role={error ? 'alert' : 'status'}>{error || 'Đang tải dữ liệu…'}</p>{error && <Button disabled={loading} onClick={() => void load()}>Thử lại</Button>}</div>;
  const { classInfo, students, sessions } = data;
  return <div className="space-y-6 [&_button]:min-h-11">
    <Link className="inline-flex min-h-11 items-center text-sm text-foreground underline" href="/tutor/classes">Về danh sách lớp</Link>
    <header><h1 className="text-2xl font-bold">{classInfo.name}</h1><p className="mt-2 text-sm">Phí trung tâm / buổi: {formatVND(classInfo.csat_fee_per_session)}</p>
      {classInfo.end_date && <p className="mt-1 text-sm">Thời hạn: {classInfo.start_date} – {classInfo.end_date}</p>}</header>
    {error && <div role="alert" className="space-y-2 text-destructive"><p>{error}</p><Button disabled={loading} onClick={() => void load()}>Tải lại</Button></div>}
    <nav className="flex flex-wrap gap-3" aria-label="Quản lý lớp">
      <Link className={buttonVariants({ variant: 'outline', className: 'min-h-11 text-foreground no-underline' })} href={`/tutor/classes/${classId}/learning`}>Lộ trình & nội dung buổi</Link>
      <Link className={buttonVariants({ variant: 'outline', className: 'min-h-11 text-foreground no-underline' })} href="/tutor/reviews">Nhận xét tháng</Link>
      <Link className={buttonVariants({ variant: 'outline', className: 'min-h-11 text-foreground no-underline' })} href={`/tutor/payments?classId=${classId}`}>Thu học phí</Link>
    </nav>
    <ClassProgramEditor key={`${classId}:${classInfo.program_revision}`} classId={classId} code={classInfo.program_code} revision={classInfo.program_revision} scope="tutor" onSaved={() => { void load(); }}/>
    <ClassScheduleSection key={classId} classId={classId} sessions={sessions} scope="tutor" onSaved={load}>
      {({ composer, history }) => <><div className="grid items-start gap-6 lg:grid-cols-2"><Card>
        <CardHeader className="flex flex-wrap items-start justify-between gap-3"><CardTitle>Học sinh trong lớp ({students.length})</CardTitle><TutorNewStudent classId={classId} disabled={classInfo.status !== 'active'} onSaved={load}/></CardHeader>
        <CardContent className="space-y-3">{students.map(({ students: student, tuition_fee_per_session }) => student && <article key={student.student_id} className="space-y-2 rounded-lg border p-3">
          <h2 className="font-semibold"><Link className="underline underline-offset-4" href={`/tutor/students/${student.student_id}`}>{student.name}</Link></h2><p className="break-words text-sm">Liên hệ: {student.student_contact || student.parent_number || student.parent_link || 'Chưa có'}</p>
          <p className="text-sm">Học phí / buổi: {formatVND(tuition_fee_per_session)}</p>
          <Link className="inline-flex min-h-11 items-center text-sm text-foreground underline" href={`/tutor/classes/${classId}/students/${student.student_id}/review`}>Nhận xét</Link>
        </article>)}{!students.length && <p className="text-sm text-muted-foreground">Chưa có học sinh.</p>}</CardContent>
      </Card>{composer}</div>{history}</>}
    </ClassScheduleSection>
  </div>;
}
