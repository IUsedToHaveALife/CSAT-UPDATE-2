'use client';

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Trash2 } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Combobox } from '@/components/ui/combobox';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useAlert, useConfirm } from '@/components/ui/use-dialog';
import { SessionReconciliation } from '@/features/attendance/SessionReconciliation';
import { createClient } from '@/lib/supabase/client';
import { formatVND } from '@/lib/format';
import type { Session } from '@/types/database';
import { BatchScheduleEditor } from './BatchScheduleEditor';
import { changeClass, type SessionSpec } from '../client';

type Config = { id: number; dayOfWeek: number; start_time: string; end_time: string };
import { TutorSessionList } from './TutorSessionList';

type Props = {
  contestCounts?: Map<string, number>;
  classId: string;
  scope?: 'admin' | 'tutor';
  sessions: Session[];
  onSaved: () => Promise<void>;
  children: (parts: { composer: ReactNode; history: ReactNode }) => ReactNode;
};
const weekdays = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];

export function ClassScheduleSection({ classId, sessions, contestCounts, onSaved, children, scope = 'admin' }: Props) {
  const [sessionDate, setSessionDate] = useState('');
  const [startTime, setStartTime] = useState('18:00');
  const [endTime, setEndTime] = useState('20:00');
  const [mode, setMode] = useState<'fixed' | 'edit' | 'bulk' | 'cancel' | null>(null);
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

  function open(next: 'fixed' | 'edit' | 'bulk' | 'cancel', button: HTMLElement, session?: Session) {
    trigger.current = button; setCancelReason('');
    setMode(next); setAnchor(session ?? null);
    if (next === 'fixed') { setRangeStart(''); setRangeEnd(''); }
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
      if (mode === 'fixed') {
        await changeClass('extend', classId, {
          start_date: rangeStart, end_date: rangeEnd,
          schedule_configs: configs.map(({ dayOfWeek, start_time, end_time }) => ({ dayOfWeek, start_time, end_time })),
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
    <CardHeader><CardTitle>Quản lý Lịch Học</CardTitle><CardDescription>Tạo buổi học đơn lẻ hoặc tạo loạt lịch cố định.</CardDescription></CardHeader>
    <CardContent><form onSubmit={createSingle} className="space-y-4"><fieldset disabled={busy} className="space-y-4">
      <div><label htmlFor="single-session-date" className="text-sm font-medium">Ngày Học</label><Input id="single-session-date" type="date" value={sessionDate} onChange={event => setSessionDate(event.target.value)} required /></div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="w-full"><label htmlFor="single-session-start" className="text-sm font-medium">Bắt Đầu</label><Input id="single-session-start" type="time" value={startTime} onChange={event => setStartTime(event.target.value)} required /></div>
        <div className="w-full"><label htmlFor="single-session-end" className="text-sm font-medium">Kết Thúc</label><Input id="single-session-end" type="time" value={endTime} onChange={event => setEndTime(event.target.value)} required /></div>
      </div>
      <div className="flex flex-col gap-2"><Button type="submit" variant="secondary" className="w-full" disabled={busy}>{busy ? 'Đang xử lý...' : 'Tạo Buổi Lẻ'}</Button>
        <Button type="button" variant="outline" className="w-full" onClick={event => open('fixed', event.currentTarget)}>{scope === 'tutor' ? 'Gia hạn / thêm lịch cố định' : 'Thêm Loạt Lịch Cố Định'}</Button></div>
    </fieldset></form></CardContent>
  </Card>;

  const history = scope === 'tutor'
    ? <TutorSessionList classId={classId} sessions={sessions} counts={contestCounts} busy={busy} open={open} />
    : <Card>
    <CardHeader><CardTitle>Lịch Sử Buổi Học</CardTitle>
      {scope === 'admin' && <BatchScheduleEditor classId={classId} sessions={chosen} onSaved={async () => {setSelected([]); await onSaved();}} />}
    </CardHeader>
    <CardContent><Table>
      <TableHeader><TableRow><TableHead>Ngày</TableHead><TableHead>Thời Gian</TableHead><TableHead>Battle Pass CSAT/buổi</TableHead><TableHead>Trạng Thái</TableHead><TableHead className="text-right">Thao tác</TableHead></TableRow></TableHeader>
      <TableBody>{sessions.map(session => <TableRow key={session.session_id}>
        <TableCell>
          {scope === 'admin' && session.status === 'scheduled' && !session.billing_period && <input type="checkbox" className="mr-2 align-middle"
            aria-label={'Chọn buổi ' + session.date + ' ' + session.start_time} checked={selected.includes(session.session_id)}
            onChange={event => setSelected(event.target.checked ? [...selected,session.session_id] : selected.filter(id=>id!==session.session_id))} />}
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
          {session.status === 'scheduled' && !session.billing_period && <>
            {scope === 'admin' && <Button variant="outline" size="sm" disabled={busy} onClick={event => open('edit', event.currentTarget, session)}>Sửa</Button>}
            <Button variant="outline" size="sm" disabled={busy} onClick={event => open('bulk', event.currentTarget, session)}>Cập nhật loạt</Button>
            <Button variant="destructive" size="sm" disabled={busy} onClick={event => open('cancel', event.currentTarget, session)}>Hủy lẻ</Button>
          </>}
        </TableCell>
      </TableRow>)}{sessions.length === 0 && <TableRow><TableCell colSpan={5} className="text-center py-4 text-muted-foreground">Chưa có buổi học nào</TableCell></TableRow>}</TableBody>
    </Table></CardContent>
  </Card>;

  return <>
    {children({ composer, history })}<AlertDialog /><ConfirmDialog />
    <Dialog open={mode !== null} onOpenChange={open => { if (!open && !busyRef.current) setMode(null); }}>
      <DialogContent className={mode === 'fixed' ? 'sm:max-w-2xl' : undefined} finalFocus={trigger} showCloseButton={!busy}>
        <DialogHeader><DialogTitle>{mode === 'fixed' ? 'Thêm Loạt Lịch Cố Định' : mode === 'edit' ? 'Sửa Lịch Học (Đổi buổi)' : mode === 'cancel' ? 'Hủy buổi học' : 'Hủy các buổi cùng lịch'}</DialogTitle>
          <DialogDescription>{mode === 'cancel' && anchor ? anchor.date + ' · ' + anchor.start_time.slice(0, 5) + '–' + anchor.end_time.slice(0, 5) : mode === 'bulk' ? 'Hủy các buổi cùng thứ và giờ trong khoảng đã chọn.' : scope === 'tutor' && mode === 'fixed' ? 'Mỗi đợt tối đa 93 ngày; tự kiểm tra trùng lịch.' : 'Tự kiểm tra trùng lịch trước khi lưu.'}</DialogDescription></DialogHeader>
        <form onSubmit={saveDialog} className="space-y-4 py-4 max-h-[70vh] overflow-y-auto pr-2"><fieldset disabled={busy} className="space-y-4">
          {(mode === 'cancel' || mode === 'bulk') && <label className="block text-sm">Lý do hủy
            <Input required maxLength={500} value={cancelReason} onChange={event => setCancelReason(event.target.value)} />
          </label>}
          {mode === 'cancel' ? null : mode === 'edit' ? <>
            <div><label htmlFor="edit-session-date" className="text-sm font-medium">Ngày Học</label><Input id="edit-session-date" type="date" value={edit.date} onChange={event => setEdit({ ...edit, date: event.target.value })} required /></div>
            <div className="flex gap-4">
              <div className="w-full"><label htmlFor="edit-session-start" className="text-sm font-medium">Bắt Đầu</label><Input id="edit-session-start" type="time" value={edit.start_time} onChange={event => setEdit({ ...edit, start_time: event.target.value })} required /></div>
              <div className="w-full"><label htmlFor="edit-session-end" className="text-sm font-medium">Kết Thúc</label><Input id="edit-session-end" type="time" value={edit.end_time} onChange={event => setEdit({ ...edit, end_time: event.target.value })} required /></div>
            </div>
          </> : <div className="grid grid-cols-2 gap-4">
            <div><label htmlFor="schedule-range-start" className="text-sm font-medium">Từ ngày</label><Input id="schedule-range-start" type="date" value={rangeStart} onChange={event => setRangeStart(event.target.value)} required /></div>
            <div><label htmlFor="schedule-range-end" className="text-sm font-medium">Đến ngày</label><Input id="schedule-range-end" type="date" min={rangeStart || undefined} value={rangeEnd} onChange={event => setRangeEnd(event.target.value)} required /></div>
          </div>}
          {mode === 'fixed' && <div className="space-y-3 pt-4 border-t">
            <div className="flex justify-between items-center gap-2"><h3 className="font-semibold text-sm">Cấu hình lịch tuần</h3>
              <Button type="button" variant="secondary" size="sm" onClick={() => setConfigs(rows => [...rows, { id: nextConfigId.current++, dayOfWeek: 1, start_time: '18:00', end_time: '20:00' }])}>+ Thêm Lịch</Button></div>
            {configs.map((config, index) => <div key={config.id} className="grid grid-cols-2 sm:flex gap-2 items-end bg-secondary/50 p-2 rounded-md">
              <div className="sm:w-1/3"><p className="text-xs font-medium">Thứ (lịch {index + 1})</p>
                <Combobox disabled={busy} options={[1, 2, 3, 4, 5, 6, 0].map(day => ({ value: String(day), label: weekdays[day] }))} value={String(config.dayOfWeek)} onValueChange={value => { if (value) updateConfig(config.id, { dayOfWeek: Number(value) }); }} placeholder="Chọn" searchPlaceholder="Tìm..." /></div>
              <div className="sm:w-1/3"><label htmlFor={`config-start-${config.id}`} className="text-xs font-medium">Bắt Đầu</label><Input id={`config-start-${config.id}`} type="time" value={config.start_time} onChange={event => updateConfig(config.id, { start_time: event.target.value })} required /></div>
              <div className="sm:w-1/3"><label htmlFor={`config-end-${config.id}`} className="text-xs font-medium">Kết Thúc</label><Input id={`config-end-${config.id}`} type="time" value={config.end_time} onChange={event => updateConfig(config.id, { end_time: event.target.value })} required /></div>
              <Button type="button" variant="ghost" size="icon" aria-label={`Bỏ lịch ${index + 1}`} onClick={() => setConfigs(rows => rows.filter(row => row.id !== config.id))}><Trash2 className="h-4 w-4" /></Button>
            </div>)}
          </div>}
          <DialogFooter className="pt-4"><Button type="button" variant="outline" onClick={() => setMode(null)}>Hủy</Button>
            <Button type="submit" variant={mode === 'bulk' || mode === 'cancel' ? 'destructive' : 'default'} disabled={busy || ((mode === 'bulk' || mode === 'cancel') && !cancelReason.trim()) || (mode === 'fixed' && configs.length === 0)}>
              {busy ? 'Đang xử lý...' : mode === 'fixed' ? 'Tạo Lịch Hàng Loạt' : mode === 'edit' ? 'Cập nhật' : mode === 'cancel' ? 'Xác nhận hủy buổi' : 'Hủy lịch phù hợp'}
            </Button></DialogFooter>
        </fieldset></form>
      </DialogContent>
    </Dialog>
  </>;
}
