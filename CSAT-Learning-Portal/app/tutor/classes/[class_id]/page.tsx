'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button, buttonVariants } from '@/components/ui/button';
import { createClient } from '@/lib/supabase/client';
import { MonthlyQueue } from '@/components/learning/MonthlyQueue';
import { LessonCatalog } from '@/components/oj/LessonCatalog';
import { TutorStudentOJ } from '@/features/classes/components/TutorStudentOJ';
import {CourseProgress} from '@/features/classes/components/CourseProgress';
import { ClassProgramEditor } from '@/features/classes/components/ClassProgramEditor';
import { classKind,classProgramLabel } from '@/lib/class-programs';
import { ClassScheduleSection } from '@/features/classes/components/ClassScheduleSection';
import { ContactLink } from '@/components/ContactLink';
import type { Class, Session, Student } from '@/types/database';

const action = buttonVariants({ variant: 'outline', className: 'min-h-11 text-foreground no-underline' });
type Links = {
  sessions: { session_id: string; contest_ids: number[] }[];
  students: { student_id: string; username: string | null; state: string | null }[];
};
type Roster = { students: Pick<Student, 'student_id' | 'name' | 'parent_number' | 'parent_link' | 'parent_opt_out' | 'student_contact'> | null };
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
        supabase.from('class_students_current').select('students(student_id,name,parent_number,parent_link,parent_opt_out,student_contact)').eq('class_id', classId).eq('status', 'active').abortSignal(controller.signal),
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
  useEffect(() => {
    const refresh=()=>{void load()};
    refresh();
    window.addEventListener('tutor-session-saved',refresh);
    return ()=>{request.current?.abort();window.removeEventListener('tutor-session-saved',refresh)};
  }, [load]);
  const data = snapshot?.classId === classId ? snapshot : null;
  const error = failure?.classId === classId ? failure.message : '';
  if (!data) return <div className="space-y-3"><p role={error ? 'alert' : 'status'}>{error || 'Đang tải dữ liệu…'}</p>{error && <Button disabled={loading} onClick={() => void load()}>Thử lại</Button>}</div>;
  const { classInfo } = data;
  const base = '/tutor/classes/' + classId;
  const next=data.sessions.filter(s=>s.status==='scheduled'&&Date.parse(s.date+'T'+s.end_time+'+07:00')>Date.now())
    .sort((a,b)=>(a.date+a.start_time).localeCompare(b.date+b.start_time))[0];
  return <div className="space-y-6 [&_button]:min-h-11">
    <Link className="inline-flex min-h-11 items-center text-sm text-foreground underline" href={reviews ? base : '/tutor/classes'}>
      {reviews ? 'Về lớp học' : 'Về danh sách lớp'}
    </Link>
    <header className="rounded-2xl border bg-card p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
       <div className="min-w-0">
        <p className="mb-1 text-sm font-semibold text-primary">{classKind(classInfo.class_type,classInfo.program_code)||'Chưa chọn loại lớp'}</p>
        <h1 className="text-2xl font-bold [overflow-wrap:anywhere]">{classInfo.name}</h1>
        <p className="mt-1">{classProgramLabel(classInfo.program_code,'Chưa xác nhận chương trình')}</p>
       </div>
       <div className="rounded-xl bg-primary/10 px-4 py-3">
        <p className="text-sm font-medium">Buổi kế tiếp</p>
        {next?<Link className="font-bold text-primary" href={base+'/session/'+next.session_id}>{next.date.split('-').reverse().join('/')} · {next.start_time.slice(0,5)}–{next.end_time.slice(0,5)} →</Link>:<b>Chưa có lịch</b>}
       </div>
      </div>
      <details className="mt-4 border-t pt-3 text-sm">
       <summary className="cursor-pointer font-semibold">Quản lý lớp và chương trình</summary>
       <p className="my-3">{classInfo.start_date} {classInfo.end_date && ' – ' + classInfo.end_date}</p>
       {classInfo.status==='active'&&<>
        <p className="mb-3">Sửa chương trình khi chọn nhầm. Khi lên khóa mới, quản trị viên sẽ lưu lại tiến độ khóa cũ.</p>
        <ClassProgramEditor tutor key={classId+':'+classInfo.program_revision} classId={classId} code={classInfo.program_code} revision={classInfo.program_revision} onSaved={load}/>
       </>}
      </details>
      {!reviews&&classInfo.status==='active'&&<CourseProgress room={classId} key={classId+':progress:'+classInfo.program_revision}/>}
    </header>
    {error && <div role="alert" className="space-y-2 text-destructive"><p>{error}</p><Button disabled={loading} onClick={() => void load()}>Tải lại</Button></div>}
    <nav className="grid grid-cols-2 gap-2 rounded-2xl border bg-card p-2 shadow-sm sm:grid-cols-3" aria-label="Quản lý lớp">
      {[['Kiến thức của lớp',base+'/knowledge'],['Buổi học',base+'#sessions'],['Nhận xét tháng',base+'?tab=reviews']].map(([label,href],i)=>
       <Link key={label} href={href} aria-current={i===(reviews?2:1)?'page':undefined}
        className="grid min-h-12 place-items-center rounded-xl border bg-background px-2 text-center text-sm font-semibold hover:border-blue-500 focus-visible:ring-2 focus-visible:ring-blue-500 aria-[current=page]:border-blue-600 aria-[current=page]:bg-blue-600 aria-[current=page]:!text-white">{label}</Link>)}
    </nav>
    {reviews ? <MonthlyQueue key={classId} classId={classId} initialMonth={query.get('month') ?? undefined}/>
      : <ClassActivities key={classId} classId={classId} data={data} load={load}/>}
  </div>;
}

function ClassActivities({classId,data,load}: {classId:string; data:Detail; load:()=>Promise<void>}) {
  const base='/tutor/classes/'+classId;
  const [links,setLinks] = useState<Links | null>();
  const showContests = useSearchParams().get('contest') === 'other';
  const [other,setOther] = useState(showContests);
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
    </CardHeader>
    <CardContent className="space-y-3">
      {data.students.map(({ students: student }) => {
        if (!student) return null;
        const account = links?.students.find(s => s.student_id === student.student_id);
        const profile = `/tutor/students/${student.student_id}?fromClass=${classId}`;
        return <article key={student.student_id} className="rounded-xl border bg-card p-3 [overflow-wrap:anywhere]">
          <div className="flex flex-wrap items-center justify-between gap-2">
           <div className="min-w-0 flex-1 basis-36">
            <Link className="font-semibold hover:underline" href={profile}>{student.name}</Link>
            <p className={'text-xs '+(links&&account?.state!=='active'?'text-amber-700 dark:text-amber-300':'text-muted-foreground')}>CSATOJ · {links === undefined ? 'Đang tải…' : !links ? 'Chưa tải được' : account?.state === 'active' ? account.username : 'Cần liên kết'}</p>
           </div>
           <Link className="text-sm font-semibold text-primary" href={base+'/students/'+student.student_id+'/review'}>Nhận xét</Link>
           <Link className={action} aria-label={'Hồ sơ học tập · '+student.name} href={profile+'&tab=learning'}>Học tập →</Link>
          </div>
          <details className="mt-2 text-sm">
           <summary className="cursor-pointer text-muted-foreground">Liên hệ và tài khoản</summary>
           <p className="mt-2">Học sinh · {student.student_contact ? <ContactLink value={student.student_contact} /> : 'Chưa có liên hệ'}</p>
           {student.parent_opt_out ? <p>Phụ huynh · Không có nhu cầu liên kết</p> :
             <p>Phụ huynh · {student.parent_number || (!student.parent_link && 'Chưa liên kết')} {student.parent_link && <ContactLink value={student.parent_link} />}</p>}
           {data.classInfo.status==='active' &&<TutorStudentOJ student={student.student_id} name={student.name} classId={classId} onSaved={load}/>}
          </details>
        </article>;
      })}
      {!data.students.length && <p className="text-sm text-muted-foreground">Chưa có học sinh.</p>}
    </CardContent>
  </Card>;

  return <ClassScheduleSection classId={classId} sessions={data.sessions} scope="tutor" onSaved={load}
    contestCounts={new Map(links?.sessions.map(s => [s.session_id, s.contest_ids.length]))}>
    {({ composer, history }) => <>

      <div className="grid items-start gap-6 lg:grid-cols-2">{roster}{composer}</div>
      <div id="sessions" className="scroll-mt-24">{history}</div>
      {process.env.NEXT_PUBLIC_CSAT_LOCAL_LESSONS === '1' && <details id="class-contests" open={showContests} className="scroll-mt-24 rounded-2xl border bg-card p-4" onToggle={e => { if (e.currentTarget.open) setOther(true); }}>
        <summary className="cursor-pointer text-sm font-semibold">Giao cuộc thi riêng cho lớp</summary>
        {other && <div className="mt-4"><LessonCatalog classId={classId} session={null}/></div>}
      </details>}
    </>}
  </ClassScheduleSection>;
}
