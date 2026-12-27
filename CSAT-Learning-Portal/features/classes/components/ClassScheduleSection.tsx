'use client';

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { Trash2 } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Combobox } from '@/components/ui/combobox';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useAlert, useConfirm } from '@/components/ui/use-dialog';
import { ScheduleDialog, type ScheduleChoice } from './CalendarDesk';
import { SessionReconciliation } from '@/features/attendance/SessionReconciliation';
import { createClient } from '@/lib/supabase/client';
import { formatVND } from '@/lib/format';
import type { Session } from '@/types/database';
import { BatchScheduleEditor } from './BatchScheduleEditor';
import { changeClass, type SessionSpec } from '../client';

import { postBusiness } from '@/lib/business-client';
import { post } from '@/features/students/components/studentModel';
import type {Impact} from './teachingModel';
import { weekLabel, type Slot, type Week } from '@/lib/class-week';
type Config = Slot & { id: number };
type Reference = { revision: number; slots: Week };
const endpoint = '/api/learning/class-week';
import { TutorSessionList } from './TutorSessionList';

export type ScheduleTools = {
  batch: ReactNode;
  select: (id:string)=>ReactNode;
  actions: (id:string)=>ReactNode;
};
type Props = {
  setupOnly?: boolean;
  renderList?: (tools:ScheduleTools)=>ReactNode;
  contestCounts?: Map<string, number>;
  classId: string;
  extend?: (slots:Config[])=>void;
  scope?: 'admin' | 'tutor';
  sessions: Session[];
  onSaved: () => Promise<void>;
  children: (parts: { composer: ReactNode; history: ReactNode }) => ReactNode;
};
const weekdays = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];

export function ClassScheduleSection({ extend, setupOnly, renderList, classId, sessions, contestCounts, onSaved, children, scope = 'admin' }: Props) {
  const [plan,preview]=useState<{input:object;impact:Impact}>();
  const [choice,choose]=useState<ScheduleChoice>();
  const local=process.env.NEXT_PUBLIC_CSAT_LOCAL_LESSONS==='1';
  const [week, setWeek] = useState<(Reference & {room: string}) | null>();
  const current = week?.room === classId ? week : undefined;
  const [flexible, setFlexible] = useState(false);
  useEffect(() => {
    let active = true;
    postBusiness<Reference>(endpoint, {room: classId}).then(result => {
      if (active) setWeek({...result, room: classId});
    }).catch(() => { if (active) setWeek(null); });
    return () => { active = false; };
  }, [classId]);
  const [sessionDate, setSessionDate] = useState('');
  const [startTime, setStartTime] = useState('18:00');
  const [endTime, setEndTime] = useState('20:00');
  const [mode, setMode] = useState<'reference' | 'fixed' | 'edit' | 'bulk' | 'cancel' | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const chosen = sessions.filter(s => selected.includes(s.session_id) && s.status === 'scheduled' && !s.billing_period);
  const [rangeStart, setRangeStart] = useState('');
  const [rangeEnd, setRangeEnd] = useState('');
  const [anchor, setAnchor] = useState<Session | null>(null);
  const [edit, setEdit] = useState<SessionSpec>({ date: '', start_time: '', end_time: '' });
  const [configs, setConfigs] = useState<Config[]>([{ id: 1, dayOfWeek: 1, start_time: '18:00', end_time: '20:00' }]);
  const nextConfigId = useRef(2);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const trigger = useRef<HTMLElement | null>(null);
  const read = useRef<AbortController | null>(null);
  const mounted = useRef(true);
  const { alert, AlertDialog } = useAlert();
  const { confirm, ConfirmDialog } = useConfirm();

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; read.current?.abort(); };
  }, []);

  async function perform(work: () => Promise<void>) {
    if (busyRef.current) return;
    busyRef.current = true; setBusy(true);
    try { await work(); }
    catch (error) { if (mounted.current) await alert({ title: 'Lỗi', description: error instanceof Error ? error.message : 'Chưa cập nhật được lịch.', variant: 'error' }); }
    finally { busyRef.current = false; if (mounted.current) setBusy(false); }
  }

  function open(next: 'reference' | 'fixed' | 'edit' | 'bulk' | 'cancel', button: HTMLElement, session?: Session) {
    preview(undefined);trigger.current = button; setCancelReason('');
    if(local&&session&&(next==='bulk'||next==='cancel')){
      choose({tool:'cancel',id:session.session_id,matching:next==='bulk'});return;
    }
    if(extend&&next==='fixed'){
      extend((current?.slots??[]).map((s,id)=>({...s,id})));return;
    }
    setMode(next); setAnchor(session ?? null);
    if (next === 'fixed' || next === 'reference') {
      setRangeStart(''); setRangeEnd('');
      setFlexible(next === 'reference' && current?.slots?.length === 0);
      const rows = current?.slots?.length ? current.slots : [{dayOfWeek: 1, start_time: '18:00', end_time: '20:00'}];
      setConfigs(rows.map(row => ({ ...row, id: nextConfigId.current++ })));
    }
    if (session) {
      setRangeStart(session.date); setRangeEnd(session.date);
      setEdit({ date: session.date, start_time: session.start_time.slice(0, 5), end_time: session.end_time.slice(0, 5) });
    }
  }

  function createSingle(event: FormEvent) {
    event.preventDefault();
    if (!sessionDate || !startTime || !endTime) return;
    void perform(async () => {
      await changeClass('add_sessions', classId, { sessions: [{ date: sessionDate, start_time: startTime, end_time: endTime }] }, scope);
      if (!mounted.current) return;
      setSessionDate(''); await onSaved();
    });
  }

  function saveDialog(event: FormEvent) {
    event.preventDefault();
    void perform(async () => {
      const slots = configs.map(({ dayOfWeek, start_time, end_time }) => ({ dayOfWeek, start_time, end_time }));
      if (mode === 'reference' && current) {
        const saved = await postBusiness<Reference>(endpoint, {
          room: classId, revision: current.revision, slots: flexible ? [] : slots,
        });
        if (mounted.current) setWeek({...saved, room: classId});
      } else if (mode === 'fixed') {
        if(local){
          if(!plan){
            const input={kind:'extend',room:classId,date:rangeStart,until:rangeEnd,reason:'Gia sư tạo buổi hàng loạt',
              slots:slots.map(s=>({weekday:s.dayOfWeek,start:s.start_time,finish:s.end_time}))};
            const impact=await post<Impact>({op:'preview',input},'lesson-history');
            preview({input,impact});
            return;
          }
          await post({op:'confirm',input:plan.input,token:plan.impact.token},'lesson-history');
          preview(undefined);
        }else await changeClass('extend', classId, {
          start_date: rangeStart, end_date: rangeEnd,
          schedule_configs: slots,
        }, scope);
      } else if (mode === 'edit' && anchor) {
        await changeClass('edit_session', classId, { session_id: anchor.session_id, ...edit });
      } else if (mode === 'cancel' && anchor) {
        await changeClass('cancel_sessions', classId, { session_ids: [anchor.session_id], reason: cancelReason.trim() }, scope);
      } else if (mode === 'bulk' && anchor) {
        const controller = new AbortController(); read.current = controller;
        const { data, error } = await createClient().from('sessions').select('session_id,date')
          .eq('class_id', classId).eq('start_time', anchor.start_time).eq('end_time', anchor.end_time)
          .gte('date', rangeStart).lte('date', rangeEnd).eq('status', 'scheduled').is('billing_period', null)
          .abortSignal(controller.signal);
        if (!mounted.current || controller.signal.aborted) return;
        if (error) throw new Error('Chưa đọc được các buổi phù hợp. Vui lòng thử lại.');
        // Calendar dates are compared in UTC solely to determine weekdays, without host timezone shifts.
        const weekday = new Date(`${anchor.date}T00:00:00Z`).getUTCDay();
        const matches = (data ?? []).filter(row => new Date(`${row.date}T00:00:00Z`).getUTCDay() === weekday);
        if (!matches.length) { await alert({ title: 'Không tìm thấy buổi học', description: 'Không có buổi chưa học, chưa chốt phù hợp khoảng ngày và khung giờ.', variant: 'warning' }); return; }
        if (!await confirm({ title: `Hủy ${matches.length} buổi học?`, description: <span className="block max-h-60 overflow-y-auto">{matches.map(row => <span key={row.session_id} className="block">{row.date} · {anchor.start_time.slice(0,5)}–{anchor.end_time.slice(0,5)}</span>)}</span>, confirmText: 'Hủy lịch', variant: 'destructive' })) return;
        await changeClass('cancel_sessions', classId, { session_ids: matches.map(row => row.session_id), reason: cancelReason.trim() }, scope);
      } else return;
      if (!mounted.current) return;
      setMode(null); await onSaved();
    });
  }

  function updateConfig(id: number, patch: Partial<Omit<Config, 'id'>>) {
    setConfigs(rows => rows.map(row => row.id === id ? { ...row, ...patch } : row));
  }

  const composer = <Card className="border-t-4 border-t-amber-500">
    <CardHeader><CardTitle>Quản lý lịch học</CardTitle>
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium">Lịch học cố định</span>
        <Button type="button" size="sm" variant="ghost" disabled={busy || !current}
          onClick={event => open('reference', event.currentTarget)}>{current?.slots ? 'Chỉnh sửa' : 'Thiết lập'}</Button>
      </div>
      <CardDescription>{current ? weekLabel(current.slots) : week === null ? 'Không tải được lịch cố định.' : 'Đang tải…'}</CardDescription>
    </CardHeader>
    <CardContent><form onSubmit={createSingle} className="space-y-4"><fieldset disabled={busy} className="space-y-4">
      <div><label htmlFor="single-session-date" className="text-sm font-medium">Ngày Học</label><Input id="single-session-date" type="date" value={sessionDate} onChange={event => setSessionDate(event.target.value)} required /></div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="w-full"><label htmlFor="single-session-start" className="text-sm font-medium">Bắt Đầu</label><Input id="single-session-start" type="time" value={startTime} onChange={event => setStartTime(event.target.value)} required /></div>
        <div className="w-full"><label htmlFor="single-session-end" className="text-sm font-medium">Kết Thúc</label><Input id="single-session-end" type="time" value={endTime} onChange={event => setEndTime(event.target.value)} required /></div>
      </div>
      <div className="flex flex-col gap-2"><Button type="submit" variant="secondary" className="w-full" disabled={busy}>{busy ? 'Đang xử lý...' : 'Tạo buổi lẻ'}</Button>
        <small>Buổi lẻ áp dụng cho cả lớp và tính học phí theo quy định của lớp.</small>
        <Button type="button" variant="outline" className="w-full" onClick={event => open('fixed', event.currentTarget)}>Tạo buổi hàng loạt</Button></div>
    </fieldset></form></CardContent>
  </Card>;

  const byId = new Map(sessions.map(s=>[s.session_id,s]));
  const batch=local?<Button size="sm" variant="outline" disabled={!chosen.length}
    onClick={()=>choose({tool:'move',id:chosen[0].session_id,ids:chosen.map(s=>s.session_id)})}>Sửa các buổi đã chọn ({chosen.length})</Button>:<BatchScheduleEditor classId={classId} sessions={chosen} onSaved={async () => {setSelected([]); await onSaved();}} />;
  function select(id:string) {
    const session=byId.get(id);
    if(!session || session.status!=='scheduled' || session.billing_period) return null;
    return <input type="checkbox" className="mr-2 align-middle"
            aria-label={'Chọn buổi ' + session.date + ' ' + session.start_time} checked={selected.includes(session.session_id)}
            onChange={event => setSelected(event.target.checked ? [...selected,session.session_id] : selected.filter(id=>id!==session.session_id))} />;
  }
  function actions(id:string) {
    const session=byId.get(id);
    if(!session || session.status!=='scheduled' || session.billing_period) return null;
    if (renderList) {
      function launch(mode:'bulk'|'cancel', item:HTMLElement) {
        const button = document.getElementById(item.closest('[role=menu]')?.getAttribute('aria-labelledby') || '');
        open(mode, button || item, session);
      }
      return <>
        <DropdownMenuItem disabled={busy} onClick={e=>launch('bulk',e.currentTarget)}>Hủy theo lịch</DropdownMenuItem>
        <DropdownMenuItem disabled={busy} variant="destructive" onClick={e=>launch('cancel',e.currentTarget)}>Hủy lẻ</DropdownMenuItem>
      </>;
    }
    return <>
            {scope === 'admin' && <Button variant="outline" size="sm" disabled={busy} onClick={event => open('edit', event.currentTarget, session)}>Sửa</Button>}
            <Button variant="outline" size="sm" disabled={busy} onClick={event => open('bulk', event.currentTarget, session)}>Hủy theo lịch</Button>
            <Button variant="destructive" size="sm" disabled={busy} onClick={event => open('cancel', event.currentTarget, session)}>Hủy lẻ</Button>
    </>;
  }

  const history = scope === 'tutor'
    ? <TutorSessionList classId={classId} sessions={sessions} counts={contestCounts} busy={busy} open={open} />
    : renderList ? renderList({batch,select,actions}) : <Card>
    <CardHeader><CardTitle>Lịch Sử Buổi Học</CardTitle>
      {batch}
    </CardHeader>
    <CardContent><Table>
      <TableHeader><TableRow><TableHead>Ngày</TableHead><TableHead>Thời Gian</TableHead><TableHead>Phí trung tâm/buổi</TableHead><TableHead>Trạng Thái</TableHead><TableHead className="text-right">Thao tác</TableHead></TableRow></TableHeader>
      <TableBody>{sessions.map(session => <TableRow key={session.session_id}>
        <TableCell>
          {select(session.session_id)}
          {session.date}
          {session.planned_content && <p className="max-w-64 whitespace-normal break-words text-xs text-muted-foreground">{session.planned_content}</p>}
        </TableCell><TableCell>{session.start_time.slice(0, 5)} - {session.end_time.slice(0, 5)}</TableCell>
        <TableCell className="text-xs text-muted-foreground">{session.csat_fee_snapshot != null ? formatVND(session.csat_fee_snapshot) : '—'}</TableCell>
        <TableCell>{session.status === 'completed' ? <span className="text-green-500 font-medium">Đã dạy</span> : session.status === 'cancelled' ? <span className="block max-w-56 whitespace-normal break-words text-destructive">
          Đã hủy{session.cancelled_at && ' · ' + new Date(session.cancelled_at).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})}
          {session.cancellation_reason && <span className="block text-xs">{session.cancellation_reason}</span>}
        </span> : <span className="text-blue-500 font-medium">Sắp tới</span>}</TableCell>
        <TableCell className="text-right space-x-2">
          {scope === 'admin' && !session.billing_period && session.status !== 'cancelled' && <SessionReconciliation chargeUnexcused={session.charge_unexcused} classId={classId} sessionId={session.session_id} onSaved={() => { void onSaved(); }} />}
          {actions(session.session_id)}
        </TableCell>
      </TableRow>)}{sessions.length === 0 && <TableRow><TableCell colSpan={5} className="text-center py-4 text-muted-foreground">Chưa có buổi học nào</TableCell></TableRow>}</TableBody>
    </Table></CardContent>
  </Card>;

  return <>
    {choice&&<ScheduleDialog choice={choice} tutor={scope==='tutor'} room={classId}
      close={()=>choose(undefined)} saved={()=>{choose(undefined);setSelected([]);void onSaved()}}/>}
    {setupOnly ? <button type="button" className="text-left text-sm font-medium text-primary hover:underline" disabled={!current || busy}
      onClick={event=>open('reference',event.currentTarget)}>Lịch cố định · {weekLabel(current?.slots)} →</button> : children({ composer, history })}<AlertDialog /><ConfirmDialog />
    <Dialog open={mode !== null} onOpenChange={open => { if (!open && !busyRef.current) setMode(null); }}>
      <DialogContent overlayClassName="z-[1000]" className={mode === 'fixed' || mode === 'reference' ? 'z-[1001] max-h-[90dvh] overflow-y-auto sm:max-w-2xl' : 'z-[1001]'} finalFocus={trigger} showCloseButton={!busy}>
        <DialogHeader><DialogTitle>{mode === 'reference' ? 'Lịch học cố định' : mode === 'fixed' ? 'Tạo buổi hàng loạt' : mode === 'edit' ? 'Sửa Lịch Học (Đổi buổi)' : mode === 'cancel' ? 'Hủy buổi học' : 'Hủy các buổi cùng lịch'}</DialogTitle>
          <DialogDescription>{mode === 'reference' ? 'Dùng để gợi ý khi tạo hàng loạt. Lưu lịch không tạo hay thay đổi buổi học.' : mode === 'cancel' && anchor ? anchor.date + ' · ' + anchor.start_time.slice(0, 5) + '–' + anchor.end_time.slice(0, 5) : mode === 'bulk' ? 'Hủy các buổi cùng thứ và giờ trong khoảng đã chọn.' : scope === 'tutor' && mode === 'fixed' ? 'Mỗi đợt tối đa 93 ngày; tự kiểm tra trùng lịch.' : 'Tự kiểm tra trùng lịch trước khi lưu.'}</DialogDescription></DialogHeader>
        <form onSubmit={saveDialog} className={scope === 'admin' ? 'space-y-4' : 'space-y-4 py-4 max-h-[70vh] overflow-y-auto pr-2'}>
          {plan&&<div className="space-y-2">
            <strong>{plan.impact.items.length} buổi dự kiến</strong>
            {plan.impact.items.map(s=><p key={s.day+s.start}>{s.day} · {s.start}–{s.finish}</p>)}
            {plan.impact.blocked.map(text=><p key={text} role="alert">{text}</p>)}
            <Button type="button" variant="outline" onClick={()=>preview(undefined)}>Chỉnh lại</Button>
          </div>}
          <fieldset disabled={busy||!!plan} hidden={!!plan} className="space-y-4">
          {(mode === 'cancel' || mode === 'bulk') && <label className="block text-sm">Lý do hủy
            <Input required maxLength={500} value={cancelReason} onChange={event => setCancelReason(event.target.value)} />
          </label>}
          {mode === 'reference' ? <label className="flex gap-2 items-center text-sm">
            <input type="checkbox" checked={flexible} onChange={e => setFlexible(e.target.checked)} />
            Lớp không có lịch cố định
          </label> : mode === 'cancel' ? null : mode === 'edit' ? <>
            <div><label htmlFor="edit-session-date" className="text-sm font-medium">Ngày Học</label><Input id="edit-session-date" type="date" value={edit.date} onChange={event => setEdit({ ...edit, date: event.target.value })} required /></div>
            <div className="flex gap-4">
              <div className="w-full"><label htmlFor="edit-session-start" className="text-sm font-medium">Bắt Đầu</label><Input id="edit-session-start" type="time" value={edit.start_time} onChange={event => setEdit({ ...edit, start_time: event.target.value })} required /></div>
              <div className="w-full"><label htmlFor="edit-session-end" className="text-sm font-medium">Kết Thúc</label><Input id="edit-session-end" type="time" value={edit.end_time} onChange={event => setEdit({ ...edit, end_time: event.target.value })} required /></div>
            </div>
          </> : <div className="grid grid-cols-2 gap-4">
            <div><label htmlFor="schedule-range-start" className="text-sm font-medium">Từ ngày</label><Input id="schedule-range-start" type="date" value={rangeStart} onChange={event => setRangeStart(event.target.value)} required /></div>
            <div><label htmlFor="schedule-range-end" className="text-sm font-medium">Đến ngày</label><Input id="schedule-range-end" type="date" min={rangeStart || undefined} value={rangeEnd} onChange={event => setRangeEnd(event.target.value)} required /></div>
          </div>}
          {(mode === 'fixed' || (mode === 'reference' && !flexible)) && <div className="space-y-3 pt-4 border-t">
            <div className="flex justify-between items-center gap-2"><h3 className="font-semibold text-sm">Cấu hình lịch tuần</h3>
              <Button type="button" variant="secondary" size="sm" disabled={configs.length >= 21 && (mode === 'reference' || scope === 'tutor')} onClick={() => setConfigs(rows => [...rows, { id: nextConfigId.current++, dayOfWeek: 1, start_time: '18:00', end_time: '20:00' }])}>+ Thêm Lịch</Button></div>
            {configs.map((config, index) => <div key={config.id} className="grid min-w-0 gap-3 rounded-md bg-secondary/50 p-3 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end">
              <div className="min-w-0"><p className="text-xs font-medium">Thứ (lịch {index + 1})</p>
                <Combobox disabled={busy} options={[1, 2, 3, 4, 5, 6, 0].map(day => ({ value: String(day), label: weekdays[day] }))} value={String(config.dayOfWeek)} onValueChange={value => { if (value) updateConfig(config.id, { dayOfWeek: Number(value) }); }} placeholder="Chọn" searchPlaceholder="Tìm..." /></div>
              <div className="min-w-0"><label htmlFor={`config-start-${config.id}`} className="text-xs font-medium">Bắt Đầu</label><Input id={`config-start-${config.id}`} type="time" value={config.start_time} onChange={event => updateConfig(config.id, { start_time: event.target.value })} required /></div>
              <div className="min-w-0"><label htmlFor={`config-end-${config.id}`} className="text-xs font-medium">Kết Thúc</label><Input id={`config-end-${config.id}`} type="time" value={config.end_time} onChange={event => updateConfig(config.id, { end_time: event.target.value })} required /></div>
              <Button type="button" variant="ghost" size="icon" aria-label={`Bỏ lịch ${index + 1}`} onClick={() => setConfigs(rows => rows.filter(row => row.id !== config.id))}><Trash2 className="h-4 w-4" /></Button>
            </div>)}
          </div>}
          <DialogFooter className="pt-4"><Button type="button" variant="outline" onClick={() => setMode(null)}>Hủy</Button>
            <Button type="submit" variant={mode === 'bulk' || mode === 'cancel' ? 'destructive' : 'default'} disabled={busy||!!plan?.impact.blocked.length || ((mode === 'bulk' || mode === 'cancel') && !cancelReason.trim()) || ((mode === 'fixed' || (mode === 'reference' && !flexible)) && configs.length === 0)}>
              {busy ? 'Đang xử lý...' : mode === 'reference' ? 'Lưu lịch' : mode === 'fixed' ? (local&&!plan?'Xem trước':'Xác nhận tạo buổi') : mode === 'edit' ? 'Cập nhật' : mode === 'cancel' ? 'Xác nhận hủy buổi' : 'Hủy lịch phù hợp'}
            </Button></DialogFooter>
        </fieldset></form>
      </DialogContent>
    </Dialog>
  </>;
}
