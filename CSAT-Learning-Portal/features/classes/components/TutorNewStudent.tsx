'use client';
import { useRef, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { postBusiness } from '@/lib/business-client';

export function TutorNewStudent({ classId, disabled, onSaved }: { classId: string; disabled?: boolean; onSaved: () => Promise<void> }) {
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const [name, setName] = useState(''), [birth, setBirth] = useState(''), [contact, setContact] = useState('');
  const [parentName, setParentName] = useState(''), [phone, setPhone] = useState(''), [fee, setFee] = useState('100000');
  const inFlight = useRef(false), trigger = useRef<HTMLButtonElement | null>(null);
  async function save(event: FormEvent) {
    event.preventDefault(); if (inFlight.current) return;
    inFlight.current = true; setBusy(true); setError('');
    try {
      await postBusiness('/api/tutor/classes', { action: 'create_student', class_id: classId,
        student: { name: name.trim(), date_of_birth: birth || null, student_contact: contact.trim() || null,
          parent_name: parentName.trim() || null, parent_number: phone.trim() || null },
        tuition_fee_per_session: Number(fee),
      });
      setOpen(false); setName(''); setBirth(''); setContact(''); setParentName(''); setPhone(''); setFee('100000');
      await onSaved();
    } catch (e) { setError(e instanceof Error ? e.message : 'Chưa thêm được học sinh.'); }
    finally { inFlight.current = false; setBusy(false); }
  }
  return <><Button ref={trigger} className="min-h-11" disabled={disabled} onClick={() => { setError(''); setOpen(true); }}>Thêm học sinh mới</Button>
    <Dialog open={open} onOpenChange={value => { if (!inFlight.current) setOpen(value); }}>
      <DialogContent finalFocus={trigger} showCloseButton={!busy}>
        <DialogHeader><DialogTitle>Thêm học sinh mới</DialogTitle><DialogDescription>Tạo hồ sơ và thêm vào lớp này.</DialogDescription></DialogHeader>
        <form onSubmit={save} className="max-h-[70vh] overflow-y-auto"><fieldset disabled={busy} className="space-y-4 p-1 [&_button]:min-h-11">
          <label className="block space-y-2 text-sm">Tên học sinh<Input required minLength={2} maxLength={200} value={name} onChange={e => setName(e.target.value)}/></label>
          <label className="block space-y-2 text-sm">Ngày sinh<Input type="date" value={birth} onChange={e => setBirth(e.target.value)}/></label>
          <label className="block space-y-2 text-sm">Liên hệ học sinh<Input maxLength={2000} value={contact} onChange={e => setContact(e.target.value)}/></label>
          <label className="block space-y-2 text-sm">Tên phụ huynh<Input required={!!phone.trim()} maxLength={150} value={parentName} onChange={e => setParentName(e.target.value)}/></label>
          <label className="block space-y-2 text-sm">Số điện thoại phụ huynh<Input type="tel" maxLength={20} value={phone} onChange={e => setPhone(e.target.value)}/></label>
          <label className="block space-y-2 text-sm">Học phí / buổi (VND)<Input type="number" required min="0" max="99999999.99" step="0.01" value={fee} onChange={e => setFee(e.target.value)}/></label>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <DialogFooter><Button type="button" variant="outline" onClick={() => setOpen(false)}>Hủy</Button><Button type="submit" disabled={busy}>{busy ? 'Đang lưu…' : 'Tạo và thêm vào lớp'}</Button></DialogFooter>
        </fieldset></form>
      </DialogContent>
    </Dialog>
  </>;
}
