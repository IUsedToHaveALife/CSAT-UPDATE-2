'use client';
import { AttendancePreview } from './AttendancePreview';
import { post } from '@/features/students/components/studentModel';
import {LessonContent,type LessonDraft,type Content} from '@/features/attendance/LessonContent';
import Link from 'next/link';
import type { Session } from '@/types/database';
import { LessonCatalog } from '@/components/oj/LessonCatalog';

import { useState, useEffect, useRef, useContext } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { createClient } from '@/lib/supabase/client';
import {ViewOwner} from '@/components/layout/ViewState';
import {Dialog, DialogContent, DialogTitle, DialogDescription} from '@/components/ui/dialog';
import { useAlert, useConfirm } from '@/components/ui/use-dialog';
import { AbsenceSelect } from '@/features/attendance/AbsenceSelect';
import { buildAttendanceForm, buildAttendancePayload, type AttendanceForm, type AttendanceStudent } from '@/features/attendance/form';

const localLessons = process.env.NEXT_PUBLIC_CSAT_LOCAL_LESSONS === '1';

type Focus = Record<string,{distracted:boolean;reason:string}>;
type Draft = { key:string; lesson?:LessonDraft; baseline:string; attendance:AttendanceForm; changes:Focus };
export function TutorSession({classId,sessionId,section:requested,selectSection,onBusy,onBuilding}:{
  classId:string;sessionId:string;section:string|null;selectSection?:(section:string)=>void;
  onBusy?:(value:boolean)=>void;onBuilding?:(value:boolean)=>void;
}) {
  const [openedOJ,setOpenedOJ] = useState(localLessons && requested!=='attendance' && requested!=='review');
  const owner=useContext(ViewOwner);
  const draftKey=JSON.stringify(['attendance-v1',owner,classId,sessionId]);
  const [draft,setDraft]=useState<Draft|null>(null);
  const [storageError,warn]=useState('');
  const {confirm,ConfirmDialog}=useConfirm();
  const stored=useRef<string|null>(null);
  function remember(next:Draft|null){
    setDraft(next);
    try{
      if(localStorage.getItem(draftKey)!==stored.current){
        warn('Bản nháp đã thay đổi ở tab khác. Tải lại trang để xem bản mới nhất.');
        return;
      }
      const raw=next?JSON.stringify(next):null;
      if(raw)localStorage.setItem(draftKey,raw);
      else localStorage.removeItem(draftKey);
      stored.current=raw;
      warn('');
    }catch{warn('Không thể cập nhật bản nháp trên thiết bị này.')}
  }
  async function discard(){
    if(await confirm({title:'Hủy bản nháp điểm danh?',description:'Bỏ các thay đổi chưa lưu của buổi này và khôi phục dữ liệu đã lưu.',confirmText:'Hủy bản nháp',cancelText:'Giữ lại',variant:'destructive'})){
      remember(null);
      markSaved(false);
      setContent(null);
      await fetchData();
    }
  }
  async function checkOwner(){
    const {data}=await supabase.auth.getUser();
    if(!owner||owner!==data.user?.id)throw Error('Tài khoản đã thay đổi. Hãy tải lại trang.');
  }
  const [baseline,setBaseline]=useState('');
  const [focusPrompt,promptFocus]=useState<{student:string;distracted:boolean}>();
  const [reason,explain]=useState('');
  const [ojBusy,setOjBusy]=useState(false);

  const [students, setStudents] = useState<AttendanceStudent[]>([]);
  const [attendance, setAttendance] = useState<AttendanceForm>({});
  const [loading, setLoading] = useState(true);
  const [canFocus,allowFocus]=useState(false);
  const [initialFocus,setInitialFocus]=useState<string[]>([]);
  const [saved,markSaved]=useState(false);
  useEffect(()=>{
    if(saved)window.dispatchEvent(new Event('tutor-session-saved'));
  },[saved]);
  const [content,setContent]=useState<Content|null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [sessionData, setSessionData] = useState<(Session & {classes: {name:string}}) | null>(null);
  const isSubmittingRef = useRef(false);
  const loadSequence = useRef(0);
  const [loadError, setLoadError] = useState('');

  const supabase = createClient();
  const { alert: showAlert, AlertDialog } = useAlert();

  useEffect(()=>{if(requested==='oj')setOpenedOJ(true)},[requested]);
  useEffect(()=>{onBusy?.(ojBusy||submitting)},[ojBusy,submitting,onBusy]);
  const current=draft&&draft.baseline===baseline&&!sessionData?.billing_period?draft:null;
  const displayed=current?.attendance??attendance;
  const focusChanges=current?.changes??{};
  function update(next:AttendanceForm,focus:Focus=focusChanges,lesson=current?.lesson){
    remember({key:draftKey,lesson,baseline,attendance:next,changes:focus});
    markSaved(false);
  }
  async function fetchData() {
    const sequence = ++loadSequence.current;
    setLoading(true); setLoadError(''); setSessionData(null); setStudents([]); setAttendance({});
    try {
      await checkOwner();
      const [sessionResult, rosterResult] = await Promise.all([
        supabase.from('sessions').select('*, classes(name)').eq('session_id', sessionId).eq('class_id', classId).single(),
        supabase.rpc('session_attendance_roster', { p_session_id: sessionId }),
      ]);
      if (sequence !== loadSequence.current) return;
      if (sessionResult.error || !sessionResult.data) throw new Error('Không tải được buổi học hoặc bạn không có quyền truy cập.');
      if (rosterResult.error || !rosterResult.data || rosterResult.data.class_id !== classId)
        throw new Error('Chưa tải đủ danh sách và điểm danh đã lưu. Vui lòng thử lại.');
      try{
        const raw=localStorage.getItem(draftKey);
        const value=raw?JSON.parse(raw):null;
        if(value&&(value.key!==draftKey||!value.attendance||!value.changes))throw Error();
        stored.current=raw;
        setDraft(value);
      }catch{warn('Không đọc được bản nháp trên thiết bị này.')}
      const form = buildAttendanceForm(rosterResult.data.roster, rosterResult.data.attendance);
      allowFocus(rosterResult.data.can_focus===true);
      setInitialFocus(rosterResult.data.focus || []);
      setBaseline(JSON.stringify([form.attendance,rosterResult.data.focus,rosterResult.data.can_focus]));
      setSessionData(sessionResult.data); setStudents(form.students); setAttendance(form.attendance);
    } catch (error) {
      if (sequence === loadSequence.current) setLoadError(error instanceof Error ? error.message : 'Không tải được dữ liệu điểm danh.');
    } finally {
      if (sequence === loadSequence.current) setLoading(false);
    }
  }

  useEffect(() => {
    markSaved(false);void fetchData();
    return () => { loadSequence.current++; };
  }, [classId, sessionId]);

  function handleStatusToggle(studentId: string, status: 'attended' | 'absent') {
    const focus=canFocus&&status==='absent'?{...focusChanges,[studentId]:{distracted:false,reason:'Chuyển sang vắng mặt'}}:focusChanges;
    update({...displayed,[studentId]:{...displayed[studentId],notes:displayed[studentId]?.notes||'',status}},focus);
  }

  function handleNotesChange(studentId:string,notes:string) {
    update({...displayed,[studentId]:{...displayed[studentId],status:displayed[studentId]?.status??null,notes}});
  }

  async function toggleFocus(student:string,distracted:boolean,reason:string) {
    promptFocus(undefined);
    if(sessionData?.billing_period){
      setSubmitting(true);
      try{
        await post({op:'focus',room:classId,sid:sessionId,student,distracted,reason},'lesson-history');
        await fetchData();
      }catch(e){await showAlert({title:'Chưa lưu được',description:(e as Error).message,variant:'error'});}
      finally{setSubmitting(false);}
    }else{
      update(displayed,{...focusChanges,[student]:{distracted,reason}});
      markSaved(false);
    }
  }

  const [preview,review]=useState<{key:string;marks:ReturnType<typeof buildAttendancePayload>}>();
  function previewSave(){
    try{
      review({key:draftKey,marks:buildAttendancePayload(sessionId,students,displayed)});
    }catch(e){void showAlert({title:'Kiểm tra điểm danh',description:(e as Error).message,variant:'error'})}
  }

  async function handleSave() {
    if (!content || isSubmittingRef.current || loading || loadError || !sessionData || sessionData.billing_period || sessionData.status === 'cancelled') return;
    isSubmittingRef.current = true;
    setSubmitting(true);
    try {
      await checkOwner();
      const attData = buildAttendancePayload(sessionId, students, displayed);
      const focus=Object.entries(focusChanges).filter(([id,v])=>v.distracted!==initialFocus.includes(id)).map(([student,v])=>({student,...v}));
      const res = await fetch('/api/attendance', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId, attendanceData: attData, content, focus }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error || 'Chưa lưu được điểm danh. Vui lòng thử lại.');
      }
      remember(null);
      markSaved(true);
      await fetchData();
    } catch (error) {
      await showAlert({ title: 'Lỗi', description: error instanceof Error ? error.message : 'Chưa lưu được điểm danh.', variant: 'error' });
    } finally {
      isSubmittingRef.current = false;
      setSubmitting(false);
    }
  }


  const back = `/tutor/classes/${classId}`;
  const sections = [
    {id:'attendance',label:'Điểm danh'},
    ...(localLessons ? [{id:'oj',label:'CSATOJ'}] : []),
  ];
  const section = sections.find(s => s.id === requested)?.id ?? (localLessons && requested !== 'review' ? 'oj' : 'attendance');
  return (
    <div className="space-y-5">
      <AlertDialog /><ConfirmDialog/>
      {preview?.key===draftKey&&<Dialog open onOpenChange={open=>{if(!open)review(undefined)}}>
        <DialogContent className="max-h-[90dvh] grid-rows-[auto_auto_minmax(0,1fr)_auto]">
          <DialogTitle>Xác nhận điểm danh · {preview.marks.length}/{students.length} học sinh</DialogTitle>
          <DialogDescription>{sessionData?.classes?.name} · Lưu cùng nội dung buổi học. Học sinh chưa xác nhận được giữ nguyên.</DialogDescription>
          <div className="space-y-2 overflow-y-auto"><AttendancePreview marks={preview.marks} students={students}/></div>
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" onClick={()=>review(undefined)}>Chỉnh lại</Button>
            <Button onClick={()=>{review(undefined);void handleSave()}}>Xác nhận</Button>
          </div>
        </DialogContent>
      </Dialog>}
      {focusPrompt&&<Dialog open onOpenChange={open=>{if(!open)promptFocus(undefined)}}>
        <DialogContent>
          <DialogTitle>{focusPrompt.distracted?'Ghi nhận mất tập trung':'Hủy ghi nhận'}</DialogTitle>
          <DialogDescription>Nhập lý do từ 5 đến 500 ký tự.</DialogDescription>
          <textarea className="w-full rounded-lg border p-2" aria-label="Lý do" maxLength={500} value={reason} onChange={e=>explain(e.target.value)}/>
          <Button disabled={reason.trim().length<5} onClick={()=>toggleFocus(focusPrompt.student,focusPrompt.distracted,reason.trim())}>Xác nhận</Button>
        </DialogContent>
      </Dialog>}
      {!selectSection&&<Link href={back} className="inline-flex min-h-11 items-center text-sm underline">Về lớp học</Link>}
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
                if (s.id === 'oj') setOpenedOJ(true);
                if(selectSection)selectSection(s.id);else window.history.replaceState(null, '', '?section='+s.id);
              }}>{s.label}</button>)}
          </nav>
          {localLessons && (openedOJ || section === 'oj') && <div hidden={section !== 'oj'}>
            <LessonCatalog key={sessionId} classId={classId} session={sessionId} onBusy={setOjBusy} onBuilding={onBuilding}/>
          </div>}
      <div hidden={section !== 'attendance'} id={'tracking-'+sessionId} onChange={()=>markSaved(false)} onClick={()=>markSaved(false)}>
      {storageError&&<p role="alert">{storageError}</p>}
      {draft&&<div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span>Bản nháp điểm danh chưa lưu.</span>
        <Button variant="outline" disabled={submitting} onClick={discard}>Hủy bản nháp</Button>
      </div>}
      {draft&&!current&&<p role="alert">Dữ liệu buổi học đã thay đổi. Đang hiển thị điểm danh mới nhất.</p>}
      {saved&&<p role="status" className="mb-3 rounded-xl bg-primary/10 p-3 text-sm font-medium text-primary">Đã lưu điểm danh và nội dung buổi học.</p>}
      <Card className="overflow-visible">
        <CardHeader>
          <CardTitle>Danh sách học sinh</CardTitle>
          {sessionData?.billing_period && <p className="text-sm text-muted-foreground">Buổi đã chốt sổ. Trạng thái hiển thị gồm các đính chính; liên hệ admin để điều chỉnh.</p>}
          <CardDescription>{sessionData?.charge_unexcused ? 'Tính học phí khi có mặt hoặc vắng không phép.' : 'Buổi này chỉ tính học phí khi có mặt.'} Học sinh chưa điểm danh được giữ nguyên.</CardDescription>
        </CardHeader>
        <CardContent>
            <fieldset disabled={submitting||!!draft&&!current} className="space-y-4 min-w-0">
               {students.map(s => {
                 const currentStatus = displayed[s.student_id]?.status;
                 return (
                   <div key={s.student_id} role="group" aria-label={s.name} className="p-2 sm:p-4 border border-border rounded-lg bg-secondary/50 grid grid-cols-1 items-center gap-2 md:grid-cols-[minmax(0,1fr)_12rem_minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_12rem_10rem_minmax(0,1fr)] lg:gap-4">
                      <div className="font-medium text-lg min-w-0 text-foreground">{s.name}
                        {!currentStatus && <p className="text-sm text-muted-foreground font-normal">Chưa điểm danh</p>}
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <Button disabled={!!sessionData.billing_period}
                          type="button"
                          aria-pressed={currentStatus === 'attended'}
                          variant={currentStatus === 'attended' ? 'default' : 'outline'}
                          className={currentStatus === 'attended' ? 'bg-emerald-600 hover:bg-emerald-700 text-white' : ''}
                          onClick={() => handleStatusToggle(s.student_id, 'attended')}
                        >Có mặt</Button>
                        <Button disabled={!!sessionData.billing_period}
                          type="button"
                          aria-pressed={currentStatus === 'absent'}
                          variant={currentStatus === 'absent' ? 'default' : 'outline'}
                          className={currentStatus === 'absent' ? 'bg-destructive hover:bg-destructive/90 text-destructive-foreground' : ''}
                          onClick={() => handleStatusToggle(s.student_id, 'absent')}
                        >Vắng mặt</Button>
                      </div>
                      <div className="min-w-0">
                      {localLessons && canFocus && currentStatus==='attended' && <label className="inline-flex cursor-pointer items-center gap-2 text-sm" title="Cảnh báo khi có ít nhất hai buổi trong 28 ngày">
                        <input type="checkbox" className="size-4 accent-primary" aria-label={'Mất tập trung · '+s.name}
                          checked={focusChanges[s.student_id]?.distracted ?? initialFocus.includes(s.student_id)}
                          onChange={e=>{explain('');promptFocus({student:s.student_id,distracted:e.target.checked})}}/>Mất tập trung
                      </label>}
                      {currentStatus === 'absent' && <fieldset disabled={!!sessionData.billing_period}><AbsenceSelect name={s.name} charge={sessionData.charge_unexcused}
                        value={displayed[s.student_id].absence_reason}
                        onChange={value => update({...displayed, [s.student_id]: {...displayed[s.student_id], absence_reason:value}})} /></fieldset>}
                      </div>
                      <Input
                        aria-label={"Ghi chú của " + s.name}
                        placeholder="Ghi chú (Tùy chọn)"
                        disabled={!!sessionData.billing_period} className="md:col-span-3 lg:col-span-1"
                        value={displayed[s.student_id]?.notes || ''}
                        onChange={(e) => handleNotesChange(s.student_id, e.target.value)}
                      />
                   </div>
                 );
               })}

               {!sessionData.billing_period&&<LessonContent key={sessionId} room={classId} sid={sessionId} draft={current?.lesson} edit={lesson=>update(displayed,focusChanges,lesson)} onChange={setContent}/>}
               <div className="sticky bottom-0 z-10 mt-4 flex flex-col gap-4 border-t bg-card py-2">
                 <Button onClick={localLessons?previewSave:handleSave} disabled={!!sessionData.billing_period || !content || submitting || students.length === 0} className="w-full bg-blue-600 hover:bg-blue-700 min-h-12 h-auto whitespace-normal text-base">
                   {submitting ? 'Đang lưu...' : 'Chốt điểm danh và nội dung'}
                 </Button>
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
