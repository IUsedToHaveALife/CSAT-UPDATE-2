'use client';
import Link from 'next/link';
import { SessionContent } from '@/components/learning/SessionContent';
import type { Session } from '@/types/database';
import { LessonCatalog } from '@/components/oj/LessonCatalog';
import { changeTutorSessions } from '@/features/classes/client';

import { useState, useEffect, useRef } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { createClient } from '@/lib/supabase/client';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useAlert, useConfirm } from '@/components/ui/use-dialog';
import { AbsenceSelect } from '@/features/attendance/AbsenceSelect';
import { buildAttendanceForm, buildAttendancePayload, type AttendanceForm, type AttendanceStudent } from '@/features/attendance/form';

const localLessons = process.env.NEXT_PUBLIC_CSAT_LOCAL_LESSONS === '1';

export default function SessionAttendancePage() {
  const params = useParams() as { class_id: string, session_id: string };
  const query = useSearchParams();
  const [openedContent,setOpenedContent] = useState(query.get('section') === 'content');
  const [openedOJ,setOpenedOJ] = useState(localLessons && !['content','attendance'].includes(query.get('section') ?? ''));
  const classId = params.class_id;
  const sessionId = params.session_id;

  const [students, setStudents] = useState<AttendanceStudent[]>([]);
  const [cancelReason, setCancelReason] = useState('');
  const [attendance, setAttendance] = useState<AttendanceForm>({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [sessionData, setSessionData] = useState<(Session & {classes: {name:string}}) | null>(null);
  const isSubmittingRef = useRef(false);
  const loadSequence = useRef(0);
  const [loadError, setLoadError] = useState('');
  
  const router = useRouter();
  const supabase = createClient();
  const { alert: showAlert, AlertDialog } = useAlert();
  const { confirm, ConfirmDialog } = useConfirm();

  async function fetchData() {
    const sequence = ++loadSequence.current;
    setLoading(true); setLoadError(''); setSessionData(null); setStudents([]); setAttendance({});
    try {
      const [sessionResult, rosterResult] = await Promise.all([
        supabase.from('sessions').select('*, classes(name)').eq('session_id', sessionId).eq('class_id', classId).single(),
        supabase.rpc('session_attendance_roster', { p_session_id: sessionId }),
      ]);
      if (sequence !== loadSequence.current) return;
      if (sessionResult.error || !sessionResult.data) throw new Error('Không tải được buổi học hoặc bạn không có quyền truy cập.');
      if (rosterResult.error || !rosterResult.data || rosterResult.data.class_id !== classId)
        throw new Error('Chưa tải đủ danh sách và điểm danh đã lưu. Vui lòng thử lại.');
      const form = buildAttendanceForm(rosterResult.data.roster, rosterResult.data.attendance);
      setSessionData(sessionResult.data); setStudents(form.students); setAttendance(form.attendance);
    } catch (error) {
      if (sequence === loadSequence.current) setLoadError(error instanceof Error ? error.message : 'Không tải được dữ liệu điểm danh.');
    } finally {
      if (sequence === loadSequence.current) setLoading(false);
    }
  }

  useEffect(() => {
    void fetchData();
    return () => { loadSequence.current++; };
  }, [classId, sessionId]);

  function handleStatusToggle(studentId: string, status: 'attended' | 'absent') {
    setAttendance(prev => ({ ...prev, [studentId]: { ...prev[studentId], notes: prev[studentId]?.notes || '', status } }));
  }

  function handleNotesChange(studentId: string, notes: string) {
    setAttendance(prev => ({ ...prev, [studentId]: { ...prev[studentId], status: prev[studentId]?.status ?? null, notes } }));
  }

  async function handleSave() {
    if (isSubmittingRef.current || loading || loadError || !sessionData || sessionData.billing_period || sessionData.status === 'cancelled') return;
    isSubmittingRef.current = true;
    setSubmitting(true);
    try {
      const attData = buildAttendancePayload(sessionId, students, attendance);
      const res = await fetch('/api/attendance', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId, attendanceData: attData }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error || 'Chưa lưu được điểm danh. Vui lòng thử lại.');
      }
      await showAlert({ title: 'Thành công!', description: 'Đã lưu các học sinh có trạng thái được chọn. Học sinh chưa điểm danh được giữ nguyên.', variant: 'success' });
      setSessionData({...sessionData, status:'completed'});
    } catch (error) {
      await showAlert({ title: 'Lỗi', description: error instanceof Error ? error.message : 'Chưa lưu được điểm danh.', variant: 'error' });
    } finally {
      isSubmittingRef.current = false;
      setSubmitting(false);
    }
  }

  async function handleCancelSession() {
    if (isSubmittingRef.current || loading || loadError || !sessionData || sessionData.billing_period || sessionData.status !== 'scheduled') return;
    const ok = await confirm({
      title: 'Hủy buổi học này?', description: 'Buổi học sẽ được đánh dấu đã hủy và không được tính học phí.',
      confirmText: 'Hủy buổi học', variant: 'destructive',
    });
    if (!ok || isSubmittingRef.current) return;
    isSubmittingRef.current = true;
    setSubmitting(true);
    try {
      await changeTutorSessions(classId,{action:'cancel_sessions',session_ids:[sessionId],reason:cancelReason.trim()});
      await showAlert({ title: 'Thành công', description: 'Đã hủy buổi học.', variant: 'success' });
      router.push(back);
    } catch (error) {
      await showAlert({ title: 'Lỗi khi hủy buổi học', description: error instanceof Error ? error.message : 'Chưa hủy được buổi học.', variant: 'error' });
    } finally {
      isSubmittingRef.current = false;
      setSubmitting(false);
    }
  }

  const back = `/tutor/classes/${classId}`;
  const sections = [
    {id:'attendance',label:'Điểm danh'},
    {id:'content',label:'Nội dung buổi'},
    ...(localLessons ? [{id:'oj',label:'CSATOJ'}] : []),
  ];
  const section = sections.find(s => s.id === query.get('section'))?.id ?? (localLessons ? 'oj' : 'attendance');
  return (
    <div className="space-y-5">
      <AlertDialog />
      <ConfirmDialog />
      <Link href={back} className="inline-flex min-h-11 items-center text-sm underline">Về lớp học</Link>
      {loading ? <p role="status">Đang tải buổi học…</p> : loadError || !sessionData ? (
        <div className="space-y-3"><p role="alert" className="text-destructive">{loadError}</p>
          <Button variant="outline" onClick={() => void fetchData()}>Thử tải lại</Button></div>
      ) : <>
        <header>
          <h1 className="text-2xl font-bold">{sessionData.classes?.name}</h1>
          <p className="mt-1 text-muted-foreground">{sessionData.date.split('-').reverse().join('/')} · {sessionData.start_time.slice(0,5)} – {sessionData.end_time.slice(0,5)}</p>
        </header>
        {sessionData.status === 'cancelled' ? <p role="status">Buổi học này đã bị hủy.</p> : <>
          <nav aria-label="Buổi học" className="flex rounded-2xl border bg-card p-1 sm:w-fit">
            {sections.map(s => <button key={s.id} aria-current={s.id === section ? 'page' : undefined}
              className="min-h-11 flex-auto rounded-xl px-1 text-xs font-semibold hover:bg-accent aria-[current=page]:bg-primary aria-[current=page]:text-primary-foreground sm:px-5 sm:text-sm"
              onClick={() => {
                if (s.id === 'content') setOpenedContent(true);
                if (s.id === 'oj') setOpenedOJ(true);
                window.history.replaceState(null, '', '?section='+s.id);
              }}>{s.label}</button>)}
          </nav>
          {localLessons && (openedOJ || section === 'oj') && <div hidden={section !== 'oj'}>
            <LessonCatalog key={sessionId} classId={classId} session={sessionId}/>
          </div>}
          {(openedContent || section === 'content') && <div hidden={section !== 'content'}>
            <SessionContent key={sessionId} classId={classId} sessionId={sessionId} month={sessionData.date.slice(0,7)}/>
          </div>}
      <div hidden={section !== 'attendance'}>
      <Card>
        <CardHeader>
          <CardTitle>Danh sách học sinh</CardTitle>
          {sessionData?.billing_period && <p className="text-sm text-muted-foreground">Buổi đã chốt sổ. Trạng thái hiển thị gồm các đính chính; liên hệ admin để điều chỉnh.</p>}
          <CardDescription>{sessionData?.charge_unexcused ? 'Tính học phí khi có mặt hoặc vắng không phép.' : 'Buổi này chỉ tính học phí khi có mặt.'} Học sinh chưa điểm danh được giữ nguyên.</CardDescription>
        </CardHeader>
        <CardContent>
            <fieldset disabled={submitting || !!sessionData.billing_period} className="space-y-4 min-w-0">
               {students.map(s => {
                 const currentStatus = attendance[s.student_id]?.status;
                 return (
                   <div key={s.student_id} role="group" aria-label={s.name} className="p-4 border border-border rounded-lg bg-secondary/50 flex flex-col sm:flex-row sm:flex-wrap items-start sm:items-center justify-between gap-4">
                      <div className="font-medium text-lg min-w-0 text-foreground">{s.name}
                        {!currentStatus && <p className="text-sm text-muted-foreground font-normal">Chưa điểm danh</p>}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button 
                          type="button"
                          aria-pressed={currentStatus === 'attended'}
                          variant={currentStatus === 'attended' ? 'default' : 'outline'}
                          className={currentStatus === 'attended' ? 'bg-emerald-600 hover:bg-emerald-700 text-white' : ''}
                          onClick={() => handleStatusToggle(s.student_id, 'attended')}
                        >Có mặt</Button>
                        <Button 
                          type="button"
                          aria-pressed={currentStatus === 'absent'}
                          variant={currentStatus === 'absent' ? 'default' : 'outline'}
                          className={currentStatus === 'absent' ? 'bg-destructive hover:bg-destructive/90 text-destructive-foreground' : ''}
                          onClick={() => handleStatusToggle(s.student_id, 'absent')}
                        >Vắng mặt</Button>
                      </div>
                      {currentStatus === 'absent' && <AbsenceSelect name={s.name} charge={sessionData.charge_unexcused}
                        value={attendance[s.student_id].absence_reason}
                        onChange={value => setAttendance(prev => ({...prev, [s.student_id]: {...prev[s.student_id], absence_reason:value}}))} />}
                      <Input 
                        aria-label={"Ghi chú của " + s.name}
                        placeholder="Ghi chú (Tùy chọn)" 
                        className="max-w-xs"
                        value={attendance[s.student_id]?.notes || ''}
                        onChange={(e) => handleNotesChange(s.student_id, e.target.value)} 
                      />
                   </div>
                 );
               })}

               <div className="pt-6 border-t mt-4 flex flex-col gap-4">
                 <Button onClick={handleSave} disabled={submitting || students.length === 0} className="w-full bg-blue-600 hover:bg-blue-700 h-12 text-lg">
                   {submitting ? 'Đang lưu...' : 'Lưu điểm danh'}
                 </Button>
                 {sessionData.status === 'scheduled' && <details className="text-sm"><summary className="cursor-pointer py-2">Hủy buổi học</summary>
                 <Input maxLength={500} aria-label="Lý do hủy buổi học" placeholder="Lý do hủy buổi học" value={cancelReason} onChange={event=>setCancelReason(event.target.value)} />
                 <Button onClick={handleCancelSession} disabled={submitting || !cancelReason.trim()} variant="destructive" className="mt-2 h-12 px-8">
                   Xác nhận hủy
                 </Button></details>}
               </div>
            </fieldset>
        </CardContent>
      </Card>
      </div>
      </>}
      </>}
    </div>
  );
}
