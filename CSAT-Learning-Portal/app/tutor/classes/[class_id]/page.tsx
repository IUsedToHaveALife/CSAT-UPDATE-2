'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button, buttonVariants } from '@/components/ui/button';
import { createClient } from '@/lib/supabase/client';
import { MonthlyQueue } from '@/components/learning/MonthlyQueue';
import { LessonCatalog } from '@/components/oj/LessonCatalog';
import { classProgramLabel } from '@/lib/class-programs';
import { ClassScheduleSection } from '@/features/classes/components/ClassScheduleSection';
import { TutorNewStudent } from '@/features/classes/components/TutorNewStudent';
import { formatVND } from '@/lib/format';
import type { Class, Session, Student } from '@/types/database';

const action = buttonVariants({ variant: 'outline', className: 'min-h-11 text-foreground no-underline' });
type Links = {
  sessions: { session_id: string; contest_ids: number[] }[];
  students: { student_id: string; username: string | null; state: string | null }[];
};
type Roster = { tuition_fee_per_session: number; students: Pick<Student, 'student_id' | 'name' | 'parent_number' | 'parent_link' | 'student_contact'> | null };
type Detail = { classInfo: Class; students: Roster[]; sessions: Session[] };

export default function TutorClassDetailPage() {
  const { class_id: classId } = useParams<{ class_id: string }>();
  const query = useSearchParams();
  const reviews = query.get('tab') === 'reviews';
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
  const { classInfo } = data;
  const base = '/tutor/classes/' + classId;
  return <div className="space-y-6 [&_button]:min-h-11">
    <Link className="inline-flex min-h-11 items-center text-sm text-foreground underline" href={reviews ? base : '/tutor/classes'}>
      {reviews ? 'Về lớp học' : 'Về danh sách lớp'}
    </Link>
    <header>
      <h1 className="break-words text-2xl font-bold">{classInfo.name}</h1>
      <p className="mt-2 text-sm">Phí trung tâm / buổi: {formatVND(classInfo.csat_fee_per_session)}</p>
      {classInfo.end_date && <p className="mt-1 text-sm">Thời hạn: {classInfo.start_date} – {classInfo.end_date}</p>}
    </header>
    {error && <div role="alert" className="space-y-2 text-destructive"><p>{error}</p><Button disabled={loading} onClick={() => void load()}>Tải lại</Button></div>}
    <nav className="flex flex-wrap gap-3" aria-label="Quản lý lớp">
      <Link className={action} href={base+'/knowledge'}>Kiến thức của lớp</Link>
      <Link className={action} href={reviews ? base+'#sessions' : '#sessions'}>Nội dung buổi học</Link>
      <Link className={action} href={base+'?tab=reviews'} aria-current={reviews?'page':undefined}>Nhận xét tháng</Link>
      <Link className={action} href={'/tutor/payments?classId='+classId}>Thu học phí</Link>
    </nav>
    {reviews ? <MonthlyQueue key={classId} classId={classId} initialMonth={query.get('month') ?? undefined}/>
      : <ClassActivities key={classId} classId={classId} data={data} load={load}/>}
  </div>;
}

function ClassActivities({classId,data,load}: {classId:string; data:Detail; load:()=>Promise<void>}) {
  const [links,setLinks] = useState<Links | null>();
  const [other,setOther] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/oj/links?class='+classId, {signal:controller.signal, cache:'no-store'})
      .then(async r => {
        if (!r.ok) throw new Error();
        const result = await r.json();
        if (!controller.signal.aborted) setLinks(result);
      }).catch(() => { if (!controller.signal.aborted) setLinks(null); });
    return () => controller.abort();
  }, [classId,data.students]);

  const roster = <Card id="students" className="min-w-0 scroll-mt-24">
    <CardHeader className="flex flex-wrap items-start justify-between gap-3">
      <CardTitle>Học sinh trong lớp ({data.students.length})</CardTitle>
      <TutorNewStudent classId={classId} disabled={data.classInfo.status !== 'active'} onSaved={load}/>
    </CardHeader>
    <CardContent className="space-y-3">
      {data.students.map(({ students: student, tuition_fee_per_session }) => {
        if (!student) return null;
        const account = links?.students.find(s => s.student_id === student.student_id);
        const profile = `/tutor/students/${student.student_id}?fromClass=${classId}`;
        return <article key={student.student_id} className="space-y-2 rounded-lg border p-3 [overflow-wrap:anywhere]">
          <h2 className="font-semibold"><Link className="underline underline-offset-4" href={profile}>{student.name}</Link></h2>
          <p>Liên hệ: {student.student_contact || student.parent_number || student.parent_link || 'Chưa có'}</p>
          {student.student_contact && (student.parent_number || student.parent_link) && <p>Phụ huynh: {student.parent_number || student.parent_link}</p>}
          <p>Học phí / buổi: {formatVND(tuition_fee_per_session)}</p>
          <div className="flex flex-wrap items-center justify-between gap-x-3">
            <Link className="inline-flex min-h-11 items-center text-foreground underline" href={`/tutor/classes/${classId}/students/${student.student_id}/review`}>Nhận xét</Link>
            <span className="text-xs text-muted-foreground">CSATOJ · {links === undefined ? 'Đang tải…' : !links ? 'Chưa tải được' : account?.state === 'active' ? account.username : 'Chưa liên kết'}</span>
          </div>
          <Link className={action} aria-label={'Hồ sơ học tập · '+student.name} href={`/tutor/classes/${classId}/students/${student.student_id}/learning`}>Hồ sơ học tập →</Link>
        </article>;
      })}
      {!data.students.length && <p className="text-sm text-muted-foreground">Chưa có học sinh.</p>}
    </CardContent>
  </Card>;

  return <ClassScheduleSection classId={classId} sessions={data.sessions} scope="tutor" onSaved={load}
    contestCounts={new Map(links?.sessions.map(s => [s.session_id, s.contest_ids.length]))}>
    {({ composer, history }) => <>
      <section className="rounded-xl border bg-card p-4">
        <h2 className="font-bold">Chương trình: {classProgramLabel(data.classInfo.program_code, 'Chưa phân loại')}</h2>
      </section>
      <div className="grid items-start gap-6 lg:grid-cols-2">{roster}{composer}</div>
      <div id="sessions" className="scroll-mt-24">{history}</div>
      {process.env.NEXT_PUBLIC_CSAT_LOCAL_LESSONS === '1' && <details className="rounded-2xl border bg-card p-4" onToggle={e => { if (e.currentTarget.open) setOther(true); }}>
        <summary className="cursor-pointer text-sm font-semibold">Giao cuộc thi riêng cho lớp</summary>
        {other && <div className="mt-4"><LessonCatalog classId={classId} session={null}/></div>}
      </details>}
    </>}
  </ClassScheduleSection>;
}
