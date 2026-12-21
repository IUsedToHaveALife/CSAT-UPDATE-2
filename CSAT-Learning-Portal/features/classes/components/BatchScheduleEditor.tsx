'use client';

import { useRef, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type { Session } from '@/types/database';
import { changeClass } from '../client';

type Props = { classId: string; sessions: Session[]; onSaved: () => Promise<void> };

export function BatchScheduleEditor({ classId, sessions, onSaved }: Props) {
  const [open, setOpen] = useState(false);
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [content, setContent] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const invalidTime = !!(start || end) && (!start || !end || start >= end);
  const disabled = busy || !sessions.length || invalidTime || (!start && !content.trim());
  async function save(event: FormEvent) {
    event.preventDefault();
    if (lock.current || disabled) return;
    lock.current = true; setBusy(true); setError('');
    try {
      await changeClass('edit_sessions', classId, {
        session_ids: sessions.map(s => s.session_id),
        ...(start && { start_time: start, end_time: end }),
        ...(content.trim() && { planned_content: content.trim() }),
      });
      setOpen(false);
      await onSaved();
    } catch (e) { setError(e instanceof Error ? e.message : 'Chưa cập nhật được lịch.'); }
    finally { lock.current = false; setBusy(false); }
  }
  return <div>
    <Button size="sm" variant="outline" disabled={!sessions.length} onClick={() => {
      setError(''); setStart(''); setEnd(''); setContent(''); setOpen(true);
    }}>Sửa các buổi đã chọn ({sessions.length})</Button>
    <Dialog open={open} onOpenChange={v => { if (!lock.current) setOpen(v); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Sửa {sessions.length} buổi học</DialogTitle>
          <DialogDescription>Để trống phần muốn giữ nguyên. Nếu có buổi trùng lịch, cả nhóm sẽ giữ nguyên.</DialogDescription>
        </DialogHeader>
        <form onSubmit={save}>
          <fieldset disabled={busy} className="space-y-3 text-sm">
            <div className="grid grid-cols-2 gap-2">
              <label>Bắt đầu<Input type="time" value={start} onChange={e => setStart(e.target.value)} /></label>
              <label>Kết thúc<Input type="time" value={end} onChange={e => setEnd(e.target.value)} /></label>
            </div>
            {invalidTime && <p role="alert">Nhập đủ hai giờ, giờ kết thúc sau giờ bắt đầu.</p>}
            <label className="block">Nội dung dự kiến (nội bộ)
              <textarea className="block min-h-16 w-full rounded-md border bg-background p-2" maxLength={2000} value={content} onChange={e => setContent(e.target.value)} />
            </label>
            <p className="font-medium">Xem trước thay đổi</p>
            <ul className="max-h-52 divide-y overflow-auto rounded-md border">
              {sessions.map(s => <li key={s.session_id} className="break-words p-2">
                <strong>{s.date}</strong> · {s.start_time.slice(0,5)}–{s.end_time.slice(0,5)}
                {start && end && <> → {start}–{end}</>}
                {content.trim() && <p>{s.planned_content || 'Chưa có nội dung'} → {content.trim()}</p>}
              </li>)}
            </ul>
            {error && <p role="alert" className="text-destructive">{error}</p>}
            <DialogFooter><Button type="button" variant="outline" onClick={()=>setOpen(false)}>Đóng</Button>
              <Button disabled={disabled} type="submit">{busy ? 'Đang lưu…' : 'Áp dụng cho các buổi đã chọn'}</Button>
            </DialogFooter>
          </fieldset>
        </form>
      </DialogContent>
    </Dialog>
  </div>;
}
