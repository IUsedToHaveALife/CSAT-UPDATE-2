'use client';

import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Edit, Trash2 } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Combobox } from '@/components/ui/combobox';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useAlert, useConfirm } from '@/components/ui/use-dialog';
import { formatVND } from '@/lib/format';
import { getVietnamDate } from '@/lib/calendar';
import { changeClass } from '../client';
import type { ClassRosterRow, StudentOption } from '../use-class-detail';

type Props = {
  studentInfo?: (student:ClassRosterRow)=>ReactNode;
  transfer?: (id:string,action?:'enroll'|'leave'|'transfer')=>void;
  individual?: boolean;
  classId: string;
  students: ClassRosterRow[];
  availableStudents: StudentOption[];
  onSaved: () => Promise<void>;
  children: (parts: { enrollment: ReactNode; roster: ReactNode }) => ReactNode;
};

export function ClassStudentsSection({ transfer, individual, studentInfo, classId, students, availableStudents, onSaved, children }: Props) {
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [tuitionFee, setTuitionFee] = useState('100000');
  const [filter, setFilter] = useState('active');
  const [editing, setEditing] = useState<ClassRosterRow | null>(null);
  const [newFee, setNewFee] = useState('');
  const [effectiveDate, setEffectiveDate] = useState(getVietnamDate);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const editTrigger = useRef<HTMLElement | null>(null);
  const { alert, AlertDialog } = useAlert();
  const { confirm, ConfirmDialog } = useConfirm();

  async function perform(work: () => Promise<void>) {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try { await work(); }
    catch (error) { await alert({ title: 'Lỗi', description: error instanceof Error ? error.message : 'Chưa lưu được thay đổi.', variant: 'error' }); }
    finally { busyRef.current = false; setBusy(false); }
  }

  function assign(event: FormEvent) {
    event.preventDefault();
    if(transfer)return transfer(selectedStudentId,'enroll');
    const fee = Number(tuitionFee);
    if (!selectedStudentId || !tuitionFee.trim() || !Number.isFinite(fee) || fee < 0) return;
    void perform(async () => {
      await changeClass('enroll', classId, { student_id: selectedStudentId, tuition_fee_per_session: fee });
      setSelectedStudentId(''); setTuitionFee('100000');
      await onSaved();
    });
  }

  function drop(student: ClassRosterRow) {
    if(transfer)return transfer(student.student_id,'leave');
    void perform(async () => {
      if (!await confirm({
        title: 'Dừng học sinh này?',
        description: 'Chỉ dừng học trong lớp này. Hồ sơ, điểm danh và học phí đã phát sinh được giữ nguyên.',
        confirmText: 'Dừng học', variant: 'destructive',
      })) return;
      await changeClass('drop_student', classId, { student_id: student.student_id, student_name: student.students?.name });
      await onSaved();
    });
  }

  function updateFee(event: FormEvent) {
    event.preventDefault();
    if (!editing) return;
    const fee = Number(newFee);
    if (!newFee.trim() || !Number.isFinite(fee) || fee < 0) return;
    const student = editing;
    void perform(async () => {
      if (!await confirm({
        title: `Cập nhật học phí cho ${student.students?.name || 'học sinh'}?`,
        description: `Mức ${formatVND(fee)} áp dụng theo ngày học từ ${effectiveDate}. Điểm danh và chứng từ đã lưu không bị tính lại.`,
        confirmText: 'Xác nhận',
      })) return;
      await changeClass('update_student_fee', classId, {
        student_id: student.student_id, new_fee: fee, effective_date: effectiveDate, student_name: student.students?.name,
      });
      setEditing(null);
      await onSaved();
    });
  }

  const shown = students.filter(student => filter === 'all' || student.status === filter);
  const enrollment = individual && students.some(s => s.status === 'active')
    ? <p className="text-sm text-muted-foreground">Lớp 1–1 đã có học sinh.</p>
    : <Card>
    <CardHeader><CardTitle>Thêm học sinh vào lớp</CardTitle></CardHeader>
    <CardContent>
      <form onSubmit={assign} className="space-y-4">
        <fieldset disabled={busy} className="space-y-4">
          <Combobox disabled={busy} options={availableStudents.filter(student => !students.some(row => row.student_id === student.student_id && row.status === 'active'))
            .map(student => ({ value: student.student_id, label: student.name }))}
            value={selectedStudentId} onValueChange={setSelectedStudentId} placeholder="Chọn học sinh..." searchPlaceholder="Tìm học sinh..." />
          {!transfer&&<div><label htmlFor="enrollment-fee" className="text-sm font-medium">Học phí / Buổi (VND)</label>
            <Input id="enrollment-fee" type="number" value={tuitionFee} onChange={event => setTuitionFee(event.target.value)} min="0" step="0.01" required /></div>}
          <Button type="submit" className="w-full" disabled={busy || !selectedStudentId}>{busy ? 'Đang xử lý...' : 'Thêm Học Sinh'}</Button>
        </fieldset>
      </form>
    </CardContent>
  </Card>;

  const roster = <Card>
    <CardHeader className="flex flex-wrap flex-row items-center justify-between gap-3 pb-2">
      <CardTitle>Danh Sách Học Sinh Trong Lớp ({shown.length})</CardTitle>
      <div className="w-[180px]"><Combobox options={[{ value: 'active', label: 'Đang học' }, { value: 'dropped', label: 'Đã nghỉ' }, { value: 'all', label: 'Tất cả' }]}
        value={filter} onValueChange={value => setFilter(value || 'active')} placeholder="Lọc trạng thái" searchPlaceholder="Tìm..." /></div>
    </CardHeader>
    <CardContent className="min-w-0"><Table>
      <TableHeader><TableRow>{!studentInfo&&<TableHead>Mã HS</TableHead>}<TableHead>Tên Học Sinh</TableHead><TableHead>Học Phí / Buổi</TableHead><TableHead>Trạng Thái</TableHead><TableHead className="text-right">Thao tác</TableHead></TableRow></TableHeader>
      <TableBody>{shown.map(student => <TableRow key={student.student_id}>
        {!studentInfo&&<TableCell className="font-mono text-xs">{student.student_id.split('-')[0]}</TableCell>}
        <TableCell className="font-medium">{studentInfo ? studentInfo(student) : student.students?.name || 'Học sinh đã xóa'}</TableCell>
        <TableCell>{formatVND(student.tuition_fee_per_session)}</TableCell>
        <TableCell>{student.status === 'active'
          ? <span className="px-2 py-1 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 text-xs rounded-sm font-semibold border border-emerald-500/20">Đang học</span>
          : <span className="px-2 py-1 bg-secondary text-muted-foreground text-xs rounded-sm font-semibold border border-border">Đã nghỉ</span>}</TableCell>
        <TableCell className="text-right">{student.status === 'active' && <div className="flex items-center justify-end gap-2">
           {transfer && <button type="button" className="text-sm text-primary hover:underline" onClick={()=>transfer(student.student_id)}>Chuyển lớp</button>}
          <Button variant="ghost" size="sm" disabled={busy} className="text-primary hover:text-primary hover:bg-primary/10" onClick={event => {
            editTrigger.current = event.currentTarget; setEditing(student); setNewFee(String(student.tuition_fee_per_session)); setEffectiveDate(getVietnamDate());
          }}><Edit className="w-4 h-4 mr-1" />Sửa phí</Button>
          <Button variant="ghost" size="sm" disabled={busy} onClick={() => drop(student)} className="text-amber-600 hover:text-amber-700 hover:bg-amber-500/10 dark:text-amber-400"><Trash2 className="w-4 h-4 mr-1" />Dừng học</Button>
        </div>}</TableCell>
      </TableRow>)}{shown.length === 0 && <TableRow><TableCell colSpan={studentInfo?4:5} className="text-center py-4">Lớp chưa có học sinh phù hợp bộ lọc</TableCell></TableRow>}</TableBody>
    </Table></CardContent>
  </Card>;

  return <>
    {children({ enrollment, roster })}
    <AlertDialog /><ConfirmDialog />
    <Dialog open={!!editing} onOpenChange={open => { if (!open && !busyRef.current) setEditing(null); }}>
      <DialogContent finalFocus={editTrigger} showCloseButton={!busy}>
        <DialogHeader><DialogTitle>Sửa Học Phí Học Sinh</DialogTitle><DialogDescription>
          Cập nhật học phí cho <strong>{editing?.students?.name}</strong> theo ngày học từ ngày hiệu lực. Điểm danh và chứng từ đã lưu được giữ nguyên.
        </DialogDescription></DialogHeader>
        <form onSubmit={updateFee} className="space-y-4 py-4"><fieldset disabled={busy} className="space-y-4">
          <div><label htmlFor="student-new-fee" className="text-sm font-medium">Học Phí Mới (VNĐ / Buổi)</label>
            <Input id="student-new-fee" type="number" value={newFee} onChange={event => setNewFee(event.target.value)} min="0" step="0.01" required /></div>
          <div><label htmlFor="student-fee-date" className="text-sm font-medium">Ngày Hiệu Lực</label>
            <Input id="student-fee-date" type="date" min={getVietnamDate()} value={effectiveDate} onChange={event => setEffectiveDate(event.target.value)} required /></div>
          <DialogFooter className="pt-4"><Button type="button" variant="outline" onClick={() => setEditing(null)}>Hủy</Button>
            <Button type="submit" disabled={busy}>{busy ? 'Đang lưu...' : 'Lưu Thay Đổi'}</Button></DialogFooter>
        </fieldset></form>
      </DialogContent>
    </Dialog>
  </>;
}
