'use client';

import { useState, type FormEvent } from 'react';
import { Edit } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Dialog, DialogTrigger, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from '@/components/ui/dialog';

type Props = {
  currentName: string;
  onSave: (name: string) => Promise<boolean>;
};

export function RenameClassDialog({ currentName, onSave }: Props) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);

  function changeOpen(next: boolean) {
    if (saving) return;
    if (next) setDraft(currentName);
    setOpen(next);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || !draft.trim()) return;
    setSaving(true);
    try {
      if (await onSave(draft.trim())) setOpen(false);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger
        className="flex items-center gap-1 text-xs text-muted-foreground hover:text-primary border border-border hover:border-primary/40 rounded-md px-2 py-1 transition-colors"
        title="Đổi tên lớp"
      >
        <Edit className="w-3 h-3" /> Đổi tên
      </DialogTrigger>
      <DialogContent className="sm:max-w-[420px]" showCloseButton={!saving}>
        <DialogHeader>
          <DialogTitle>Đổi Tên Lớp</DialogTitle>
          <DialogDescription>
            Tên lớp hiện tại: <strong>{currentName}</strong>.
            Thay đổi sẽ có hiệu lực ngay và được ghi lại vào lịch sử điều chỉnh.
          </DialogDescription>
        </DialogHeader>
        <form className="grid gap-4" onSubmit={submit}>
          <div className="space-y-2 py-2">
            <label htmlFor="new-class-name" className="text-sm font-medium text-foreground">Tên lớp mới</label>
            <Input id="new-class-name" value={draft} onChange={event => setDraft(event.target.value)}
              placeholder="Nhập tên lớp mới..." autoFocus readOnly={saving} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => changeOpen(false)} disabled={saving}>Hủy</Button>
            <Button type="submit" disabled={saving || !draft.trim()}>
              {saving ? 'Đang lưu...' : 'Xác nhận đổi tên'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
