'use client';
import { AttendancePreview } from './AttendancePreview';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { createClient } from '@/lib/supabase/client';
import { changeClass } from '@/features/classes/client';
import { AbsenceSelect } from './AbsenceSelect';
import { buildAttendanceForm, buildAttendancePayload, type AttendanceForm, type AttendanceStudent } from './form';
import { post } from '@/features/students/components/studentModel';

type Marks = ReturnType<typeof buildAttendancePayload>;
type Preview = { marks: Marks; token?: string; reason: string };
type Row = AttendanceStudent & { fee: string; included: boolean };
export function SessionReconciliation({ classId, sessionId, onSaved, chargeUnexcused, lesson, embedded = false, onBusy }: {
 embedded?: boolean; onBusy?: (busy: boolean) => void;
 classId: string; sessionId: string; chargeUnexcused?: boolean; onSaved: () => void;
 lesson?: { title: string; active: boolean };
}) {
 const [preview, setPreview] = useState<Preview>();
 const [note, setNote] = useState('');
 const local=process.env.NEXT_PUBLIC_CSAT_LOCAL_LESSONS==='1';
 const startWithVerification = !lesson;
 const [verify, setVerify] = useState(startWithVerification);
 const [open,setOpen]=useState(embedded), [rows,setRows]=useState<Row[]>([]), [form,setForm]=useState<AttendanceForm>({});
 const [reason,setReason]=useState(''), [confirmed,setConfirmed]=useState(false), [busy,setBusy]=useState(false), [loading,setLoading]=useState(false);
 const [message,setMessage]=useState(''), [error,setError]=useState('');
 const lock=useRef(false);
 useEffect(()=>{
  if(!open)return;
  let active=true;setLoading(true);setError('');setMessage('');setReason('');setConfirmed(false);setRows([]);setForm({});
  setPreview(undefined);setNote('Đối chiếu điểm danh');setVerify(startWithVerification);
  const client=createClient();
  void Promise.all([
   client.rpc('session_attendance_roster',{p_session_id:sessionId}),
   client.from('class_students').select('student_id, students(student_id,name)').eq('class_id',classId),
  ]).then(([result,members])=>{
   if(!active)return;
   if(result.error || members.error || !result.data || !members.data)throw new Error('Không tải đủ dữ liệu xác minh. Đóng và mở lại để thử lại.');
   const built=buildAttendanceForm([...members.data,...result.data.roster],result.data.attendance);
   const rosterIds=new Set<string>(result.data.roster.map((r: {students: AttendanceStudent})=>r.students.student_id));
   setRows(built.students.map(st=>({...st,included:rosterIds.has(st.student_id),fee:String(result.data.attendance.find((a: {student_id:string})=>a.student_id===st.student_id)?.tuition_fee_snapshot ?? '')})));
   setForm(built.attendance);
  }).catch(e=>{if(active)setError(e.message);}).finally(()=>{if(active)setLoading(false);});
  return ()=>{active=false;};
 },[open,classId,sessionId,startWithVerification]);
 async function perform(work:()=>Promise<unknown>,success:string){
  if(lock.current)return;lock.current=true;onBusy?.(true);setBusy(true);setError('');setMessage('');
  try{await work();setMessage(success);}catch(e){setError(e instanceof Error?e.message:'Chưa lưu được dữ liệu.');}
  finally{lock.current=false;onBusy?.(false);setBusy(false);}
 }
 const included = rows.filter(row => row.included);
 const full = included.length > 0 && included.every(row => form[row.student_id]?.status);
 const input = (marks: Marks, reason: string) => ({kind:'mark',room:classId,session:sessionId,reason,marks});
 async function review() {
   const marks = buildAttendancePayload(sessionId,included,form);
   if (local) {
     for (const mark of marks) {
       if (mark.status === 'absent') mark.absence_reason ??= 'unknown';
     }
     const result = await post<{token:string;blocked:string[]}>({op:'preview',input:input(marks,note)},'teaching');
     if (result.blocked.length) throw Error(result.blocked.join(' '));
     setPreview({marks,reason:note,token:result.token});
   } else setPreview({marks,reason:''});
 }
 async function save() {
   if(local&&!preview?.token)throw Error('Cần xem trước khi lưu.');
   if (preview?.token) {
     await post({op:'confirm',input:input(preview.marks,preview.reason),token:preview.token},'teaching');
   } else {
     const attendanceData = preview?.marks ?? buildAttendancePayload(sessionId,included,form);
     const response = await fetch('/api/attendance',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({sessionId,attendanceData})});
     const data = await response.json();
     if (!response.ok) throw Error(data.error || 'Chưa lưu được điểm danh.');
   }
   setPreview(undefined);
 }
 const saveMarks = () => perform(save,'Đã lưu điểm danh. Học sinh chưa xác nhận được giữ nguyên.');
 const body = <>
    {preview ? <div className="min-w-0 space-y-3">
      <h3 className="font-semibold">Xác nhận điểm danh · {preview.marks.length}/{included.length} học sinh</h3>
      {preview.reason && <p className="text-sm text-muted-foreground">{preview.reason}</p>}
      <AttendancePreview marks={preview.marks} students={included}/>
      {!full && <p className="text-sm">Học sinh chưa xác nhận được giữ nguyên.</p>}
      <div data-admin-actions className="flex flex-wrap justify-end gap-2">
        <Button variant="outline" disabled={busy} onClick={()=>{setPreview(undefined);setError('');}}>Chỉnh lại</Button>
        <Button disabled={busy} onClick={saveMarks}>Xác nhận</Button>
      </div>
    </div> : <>
    {loading?<p role="status">Đang tải dữ liệu…</p>:<fieldset disabled={busy || rows.length===0} className="space-y-4 min-w-0">
     {lesson && <button type="button" aria-expanded={verify} className="flex w-full items-center justify-between rounded-xl bg-muted px-3 py-3 text-left text-sm font-semibold" onClick={()=>setVerify(!verify)}>
       Xác minh danh sách và đơn giá <span aria-hidden>{verify?'−':'+'}</span>
     </button>}
     {verify && <>
     <label className="block space-y-1">Căn cứ xác minh
      <Input value={reason} onChange={e=>setReason(e.target.value)} placeholder="Nguồn đối chiếu, ngày và nội dung đã xác nhận" />
     </label>
     <p className="text-sm text-muted-foreground">Đối chiếu danh sách và đơn giá với sổ lớp. Xác minh không tự thay đổi trạng thái có mặt hay vắng.</p>
     </>}
     {!included.length && !verify && <p className="text-sm">Mở phần xác minh để chọn học sinh của buổi học.</p>}
     {(verify ? rows : included).map(row=><div key={row.student_id} className="min-w-0 rounded-xl border p-3 space-y-3">
      {verify ? <>
      <label className="flex gap-2"><input type="checkbox" checked={row.included} onChange={e=>{setConfirmed(false);setRows(prev=>prev.map(r=>r.student_id===row.student_id?{...r,included:e.target.checked}:r));}} />{row.name}</label>
      <div className="flex flex-wrap items-center gap-2">
       <label className="flex max-w-full flex-col gap-1 text-sm">Đơn giá (đ)
       <Input aria-label={'Đơn giá '+row.name} type="number" min="0" step="0.01" className="w-36 max-w-full" value={row.fee} onChange={e=>setRows(prev=>prev.map(r=>r.student_id===row.student_id?{...r,fee:e.target.value}:r))} />
       </label>
       <Button variant="outline" className="self-end" disabled={!row.included || !reason.trim() || row.fee.trim()==='' || !Number.isFinite(Number(row.fee)) || Number(row.fee)<0} onClick={()=>void perform(()=>changeClass('verify_attendance_fee',classId,{session_id:sessionId,student_id:row.student_id,fee:Number(row.fee),reason}),'Đã xác minh đơn giá cho '+row.name+'. Trạng thái điểm danh được giữ nguyên.')}>Xác minh phí</Button>
      </div>
      </> : <b>{row.name}</b>}
      <div className="flex flex-wrap items-center gap-2">
       <select aria-label={'Điểm danh '+row.name} className="max-w-full rounded-md border bg-background p-2" value={form[row.student_id]?.status || ''} disabled={!row.included} onChange={e=>setForm(prev=>({...prev,[row.student_id]:{...prev[row.student_id],status:(e.target.value || null) as 'attended'|'absent'|null}}))}>
        <option value="">Chưa xác nhận</option><option value="attended">Có mặt</option><option value="absent">Vắng mặt</option>
       </select>
       {row.included && form[row.student_id]?.status==='absent' && <AbsenceSelect name={row.name} charge={chargeUnexcused}
        value={form[row.student_id].absence_reason} onChange={value=>setForm(prev=>({...prev,[row.student_id]:{...prev[row.student_id],absence_reason:value}}))}/>}
       {lesson && row.included && <Input className="min-w-0 flex-1 basis-44" aria-label={'Ghi chú '+row.name} placeholder="Ghi chú (tùy chọn)"
         value={form[row.student_id]?.notes || ''} onChange={e=>setForm(prev=>({...prev,[row.student_id]:{...prev[row.student_id],notes:e.target.value}}))}/>}

      </div>
     </div>)}
     {verify && <>
     <label className="flex gap-2 text-sm"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)} />Tôi đã đối chiếu đầy đủ danh sách học sinh của buổi học này.</label>
     <div className="flex flex-wrap gap-2">
      <Button variant="outline" disabled={!confirmed || !reason.trim() || !rows.some(r=>r.included)} onClick={()=>void perform(()=>changeClass('verify_session_roster',classId,{session_id:sessionId,student_ids:rows.filter(r=>r.included).map(r=>r.student_id),reason}),'Đã lưu xác minh danh sách. Hãy hoàn tất điểm danh trước khi chốt sổ.')}>Lưu xác minh danh sách</Button>
     </div>
     </>}
     {local && <label className="block space-y-1 text-sm">Lý do điều chỉnh
       <Input maxLength={500} value={note} onChange={e=>setNote(e.target.value)}/>
     </label>}
     <div data-admin-actions className="flex flex-wrap items-center justify-between gap-3">
       {local||lesson ? <>
         <small className="text-muted-foreground">{included.filter(r=>form[r.student_id]?.status).length}/{included.length} học sinh đã chọn trạng thái</small>
         <Button disabled={!included.length || (local && !note.trim())} onClick={()=>void perform(review,'')}>Xem trước</Button>
       </> : <Button onClick={saveMarks}>Lưu điểm danh đã chọn</Button>}
     </div>
    </fieldset>}</>}
    {error && <p role="alert" className="text-destructive">{error}</p>}
    {message && <p role="status">{message}</p>}
 </>;
 if (embedded) return <div className="space-y-4">{body}</div>;
 return <>
  <Button variant="outline" size="sm" onClick={()=>setOpen(true)}>{lesson?'Điểm danh và đối soát':'Đối soát điểm danh'}</Button>
  <Dialog open={open} onOpenChange={value=>{if(!lock.current){setOpen(value);if(!value)onSaved();}}}>
   <DialogContent overlayClassName="z-[1010]" className="z-[1011] sm:max-w-2xl max-h-[85vh] overflow-y-auto [overflow-wrap:anywhere]">
    <DialogHeader>
     <DialogTitle>{lesson?'Điểm danh và đối soát':'Đối soát buổi học chưa chốt'}</DialogTitle>
     <DialogDescription>{lesson ? lesson.title : 'Xác minh danh sách và đơn giá bằng sổ lớp hoặc thỏa thuận đã lưu.'}</DialogDescription>
    </DialogHeader>
    {body}
   </DialogContent>
  </Dialog>
 </>;
}
