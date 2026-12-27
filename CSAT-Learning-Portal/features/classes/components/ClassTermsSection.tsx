'use client';


import { useRef, useState, type FormEvent } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Combobox } from '@/components/ui/combobox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useAlert, useConfirm } from '@/components/ui/use-dialog';
import { formatVND } from '@/lib/format';
import { getVietnamDate } from '@/lib/calendar';
import { changeClass } from '../client';
import type { ClassDetailInfo, TutorOption } from '../use-class-detail';

type Props = { transfer?: React.ReactNode; classInfo: ClassDetailInfo; tutors: TutorOption[]; onSaved: () => Promise<void> };

export function ClassTermsSection({ transfer, classInfo, tutors, onSaved }: Props) {
  const [mode, setMode] = useState<'tutor' | 'fee' | null>(null);
  const [newTutorId, setNewTutorId] = useState('');
  const [fee, setFee] = useState('');
  const [effectiveDate, setEffectiveDate] = useState(getVietnamDate);
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const trigger = useRef<HTMLElement | null>(null);
  const { alert, AlertDialog } = useAlert();
  const { confirm, ConfirmDialog } = useConfirm();
  const currentTutor = classInfo.tutors?.name || 'Chưa phân công';

  function open(next: 'tutor' | 'fee', button: HTMLElement) {
    trigger.current = button;
    setMode(next); setNewTutorId(''); setFee(String(classInfo.csat_fee_per_session ?? 0));
    setEffectiveDate(getVietnamDate()); setNotes('');
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (busyRef.current || !mode || (mode === 'tutor' && !newTutorId)) return;
    const amount = Number(fee);
    if (mode === 'fee' && (!fee.trim() || !Number.isFinite(amount) || amount < 0)) return;
    busyRef.current = true; setBusy(true);
    try {
      const title = mode === 'tutor'
        ? `Đổi sang gia sư "${tutors.find(tutor => tutor.tutor_id === newTutorId)?.name || ''}"?`
        : `Cập nhật phí CSAT sang ${formatVND(amount)}?`;
      if (!await confirm({ title, description: `Hiệu lực từ ${effectiveDate}. Chỉ các buổi chưa dạy từ ngày này được cập nhật; các buổi đã dạy và chứng từ được giữ nguyên.`, confirmText: 'Xác nhận' })) return;
      if (mode === 'tutor') {
        await changeClass('change_tutor', classInfo.class_id, { new_tutor_id: newTutorId, effective_date: effectiveDate, notes: notes || undefined });
      } else {
        await changeClass('update_csat_fee', classInfo.class_id, { new_csat_fee: amount, effective_date: effectiveDate, notes: notes || undefined });
      }
      setMode(null);
      await onSaved();
    } catch (error) {
      await alert({ title: 'Lỗi', description: error instanceof Error ? error.message : 'Chưa cập nhật được điều kiện lớp.', variant: 'error' });
    } finally { busyRef.current = false; setBusy(false); }
  }

  return <>
    <Card className="border-t-4 border-t-red-500">
      <CardHeader><CardTitle className="flex items-center gap-2 text-red-700 dark:text-red-300"><AlertTriangle className="w-5 h-5" />Điều Chỉnh Lớp Học</CardTitle>
        </CardHeader>
      <CardContent>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2 p-4 bg-amber-500/10 rounded-lg border border-amber-500/20">
            <h3 className="font-semibold text-amber-800 dark:text-amber-300">Đổi Gia Sư Dạy Lớp</h3>
            <p className="text-xs text-amber-700 dark:text-amber-400">Gia sư hiện tại: <strong>{currentTutor}</strong></p>
            {transfer ?? <Button variant="outline" disabled={busy} className="w-full border-amber-500/30 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20" onClick={event => open('tutor', event.currentTarget)}>Chọn Gia Sư Mới...</Button>}
          </div>
          <div className="space-y-2 p-4 bg-emerald-500/10 rounded-lg border border-emerald-500/20">
            <h3 className="font-semibold text-emerald-800 dark:text-emerald-300">Điều chỉnh phí trung tâm</h3>
            <p className="text-xs text-emerald-700 dark:text-emerald-400">Định mức hiện tại: <strong>{formatVND(classInfo.csat_fee_per_session ?? 0)} / buổi</strong></p>
            <Button variant="outline" disabled={busy} className="w-full border-emerald-500/30 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20" onClick={event => open('fee', event.currentTarget)}>Thay đổi phí trung tâm</Button>
          </div>
        </div>
        <div className="mt-4 bg-secondary/50 border border-border rounded-lg p-4 text-sm text-foreground">
          <h3 className="font-semibold mb-2 flex items-center gap-2"><AlertTriangle className="w-4 h-4 text-amber-500" />Lưu ý khi sửa đổi</h3>
          <p>Áp dụng theo ngày học; giữ nguyên buổi đã học và chứng từ đã chốt.</p>
        </div>
      </CardContent>
    </Card>
    <AlertDialog /><ConfirmDialog />
    <Dialog open={mode !== null} onOpenChange={open => { if (!open && !busyRef.current) setMode(null); }}>
      <DialogContent finalFocus={trigger} showCloseButton={!busy}>
        <DialogHeader>
          <DialogTitle className={mode === 'tutor' ? 'text-amber-700' : 'text-emerald-700 dark:text-emerald-400'}>
            {mode === 'tutor' ? 'Đổi Gia Sư Dạy Lớp' : 'Điều chỉnh phí trung tâm'}
          </DialogTitle>
          <DialogDescription>{mode === 'tutor' ? `Gia sư hiện tại: ${currentTutor}.` : `Định mức hiện tại: ${formatVND(classInfo.csat_fee_per_session ?? 0)} / buổi.`} Thay đổi được ghi vào lịch sử.</DialogDescription>
        </DialogHeader>
        <form onSubmit={save} className="space-y-4 py-4"><fieldset disabled={busy} className="space-y-4">
          {mode === 'tutor' ? <div>
            <p className="text-sm font-medium">Gia Sư Mới</p>
            <Combobox disabled={busy} options={tutors.filter(tutor => tutor.tutor_id !== classInfo.tutor_id).map(tutor => ({ value: tutor.tutor_id, label: tutor.name }))}
              value={newTutorId} onValueChange={setNewTutorId} placeholder="Chọn gia sư..." searchPlaceholder="Tìm gia sư..." />
          </div> : <div>
            <label htmlFor="class-new-csat-fee" className="text-sm font-medium">Phí trung tâm mới (đồng/buổi)</label>
            <Input id="class-new-csat-fee" type="number" min="0" step="0.01" value={fee} onChange={event => setFee(event.target.value)} required />
          </div>}
          <div><label htmlFor="class-terms-date" className="text-sm font-medium">Ngày Hiệu Lực</label>
            <Input id="class-terms-date" type="date" min={getVietnamDate()} value={effectiveDate} onChange={event => setEffectiveDate(event.target.value)} required />
            <p className="text-xs text-muted-foreground mt-1">Áp dụng cho các buổi chưa dạy từ ngày này trở đi.</p></div>
          <div><label htmlFor="class-terms-notes" className="text-sm font-medium">Ghi Chú (tuỳ chọn)</label>
            <Input id="class-terms-notes" value={notes} onChange={event => setNotes(event.target.value)} placeholder={mode === 'tutor' ? 'Lý do đổi gia sư...' : 'Lý do điều chỉnh phí...'} /></div>
          <DialogFooter className="pt-2">
            <Button type="button" variant="outline" onClick={() => setMode(null)}>Hủy</Button>
            <Button type="submit" disabled={busy || (mode === 'tutor' && !newTutorId)} className={mode === 'tutor' ? 'bg-amber-600 hover:bg-amber-700 text-white' : 'bg-emerald-600 hover:bg-emerald-700 text-white'}>
              {busy ? 'Đang xử lý...' : mode === 'tutor' ? 'Xác Nhận Đổi Gia Sư' : 'Xác nhận đổi phí trung tâm'}
            </Button>
          </DialogFooter>
        </fieldset></form>
      </DialogContent>
    </Dialog>
  </>;
}
