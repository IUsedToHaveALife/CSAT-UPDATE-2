'use client';

import Link from 'next/link';
import { useState, useEffect } from 'react';
import { ArrowRight, Pencil, Plus } from 'lucide-react';
import { useConfirm } from '@/components/ui/use-dialog';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { postBusiness } from '@/lib/business-client';
import { classProgramLabel, classProgramOptions } from '@/lib/class-programs';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { ProgramCatalog } from './ProgramCatalog';

type Row = { code: string; description: string; revision: number };
const local = process.env.NEXT_PUBLIC_CSAT_LOCAL_LESSONS === '1';
const endpoint = '/api/local/class-settings';
const read = () => postBusiness<{ items: Row[] }>(endpoint, { action: 'directions' });

export function ProgramDirections({ code, onCode }: { code: string; onCode: (code: string) => void }) {
  const [rows, setRows] = useState<Row[]>();
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  const [notice, notify] = useState('');
  const [editing, edit] = useState<Row>();
  const row = rows?.find(item => item.code === code);
  useEffect(() => {
    if (!local) return;
    let current = true;
    read().then(({ items }) => { if (current) setRows(items); })
      .catch(() => { if (current) setFailed(true); });
    return () => { current = false; };
  }, [attempt]);

  function choose(value: string) {
    notify('');
    onCode(value);
  }
  return <div className="grid min-w-0 rounded-2xl border bg-card shadow-sm md:grid-cols-[17rem_minmax(0,1fr)]">
    <aside className="min-w-0 border-b p-3 md:border-r md:border-b-0">
      <select aria-label="Chương trình của lớp" className="min-h-11 w-full rounded-lg border bg-background px-2 text-sm md:hidden"
        value={code} onChange={e => choose(e.target.value)}>
        {classProgramOptions.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}
      </select>
      <div className="hidden space-y-1 md:block">
        {classProgramOptions.map(({ value, label }) => {
          const item = rows?.find(r => r.code === value);
          return <button key={value} aria-pressed={code === value} onClick={() => choose(value)}
            className="flex min-h-14 w-full items-center justify-between gap-1 rounded-xl px-3 py-2 text-left text-sm hover:bg-muted aria-pressed:bg-primary/10 aria-pressed:text-primary">
            <span><b>{label}</b>
              {item && !item.description && <span className="block text-xs text-muted-foreground">Chưa có định hướng</span>}
            </span>
            {code === value && <ArrowRight className="shrink-0" size={16} aria-hidden/>}
          </button>;
        })}
      </div>
    </aside>
    <div className="min-w-0 space-y-3 p-3 text-sm sm:space-y-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-bold md:text-xl"><span className="md:hidden">Lộ trình</span><span className="hidden md:inline">{classProgramLabel(code)}</span></h2>
        <Link href={'/admin/classes?program=' + code} className="inline-flex min-h-10 items-center gap-2 rounded-lg border px-3 font-semibold hover:bg-muted dark:text-blue-300">
          Xem lớp <ArrowRight size={15}/>
        </Link>
      </div>
      <ProgramCatalog key={code} code={code}/>
      {local && <section className="space-y-2 border-t pt-3 sm:space-y-3 sm:pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-bold">Định hướng<span className="hidden sm:inline"> dành cho phụ huynh</span></h3>
          {row && <Button className="min-h-10" onClick={() => { notify(''); edit(row); }}>
            {row.description ? <><Pencil/>Chỉnh sửa</> : <><Plus/>Thêm định hướng</>}
          </Button>}
        </div>
        {notice && <p role="status" className="font-medium text-primary">{notice}</p>}
        {failed || (rows && !row) ? <p role="alert">Chưa tải được định hướng. <button className="font-semibold text-primary" onClick={() => {
          setFailed(false); setRows(undefined); retry(n => n + 1);
        }}>Thử lại</button></p> : !row ? <p role="status">Đang tải định hướng…</p> :
          row.description ? <DirectionText key={code} text={row.description}/> :
          <p className="text-muted-foreground">Chưa có định hướng. Nội dung sau khi lưu sẽ hiện với phụ huynh của mọi lớp thuộc chương trình này.</p>}
      </section>}
      <p className="text-muted-foreground">Để đổi chương trình hoặc xem tiến độ, mở hồ sơ lớp và chọn Học tập.</p>
    </div>
    {editing && <DirectionEditor initial={editing} close={() => edit(undefined)} updated={items => setRows(items)}
      saved={message => { notify(message); edit(undefined); }}/>}
  </div>;
}

function DirectionText({ text }: { text: string }) {
  const [expanded, expand] = useState(false);
  const long = text.length > 340 || text.split('\n').length > 5;
  return <div>
    <p className="leading-6 whitespace-pre-wrap [overflow-wrap:anywhere]">{long && !expanded ? text.split('\n').slice(0, 5).join('\n').slice(0, 340) + '…' : text}</p>
    {long && <button aria-expanded={expanded} onClick={() => expand(!expanded)} className="min-h-10 font-semibold text-primary dark:text-blue-300">{expanded ? 'Thu gọn' : 'Xem đầy đủ'}</button>}
  </div>;
}

function DirectionEditor({ initial, close, updated, saved }: {
  initial: Row; close: () => void; updated: (items: Row[]) => void; saved: (message: string) => void;
}) {
  const { confirm, ConfirmDialog } = useConfirm();
  const [row, setRow] = useState(initial);
  const [text, setText] = useState(row.description);
  const [preview, show] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [conflict, setConflict] = useState<Row>();
  const name = classProgramLabel(row.code);

  async function cancel() {
    if (busy) return;
    if (text === row.description || await confirm({ title: 'Bỏ thay đổi', description: 'Bỏ phần chỉnh sửa chưa lưu?',
      confirmText: 'Bỏ thay đổi', variant: 'destructive' })) close();
  }

  async function save(remove: boolean) {
    if (busy || conflict) return;
    if (remove && !await confirm({ title: 'Xóa định hướng · ' + name,
      description: 'Phụ huynh của mọi lớp thuộc chương trình này sẽ không còn thấy mô tả. Lộ trình và tiến độ lớp được giữ nguyên.',
      confirmText: 'Xóa', variant: 'destructive' })) return;
    setBusy(true); setError('');
    try {
      const { items } = await postBusiness<{ items: Row[] }>(endpoint, {
        action: 'direction', code: row.code, description: remove ? '' : text.trim(), revision: row.revision,
      });
      updated(items);
      saved(remove ? 'Đã xóa định hướng của ' + name + '.' : 'Đã lưu định hướng của ' + name + '.');
    } catch {
      setError('Chưa lưu được định hướng. Vui lòng thử lại.');
      try {
        const { items } = await read();
        const latest = items.find(item => item.code === row.code);
        if (latest && latest.revision !== row.revision) {
          updated(items); setConflict(latest); setError('Định hướng vừa thay đổi. Hãy đối chiếu trước khi lưu.');
        }
      } catch { /* Keep the draft and original revision for retry. */ }
    } finally { setBusy(false); }
  }

  return <Dialog open onOpenChange={open => { if (!open) void cancel(); }}>
    <DialogContent className="sm:max-w-2xl">
      <DialogHeader>
        <DialogTitle>{preview ? 'Xem trước' : 'Định hướng'} · {name}</DialogTitle>
        <DialogDescription>Sau khi lưu, phụ huynh của tất cả lớp thuộc chương trình này sẽ thấy nội dung mới.</DialogDescription>
      </DialogHeader>
      {preview ? <div><h3 className="mb-2 font-bold">Định hướng của lớp</h3>
        <p className="leading-7 whitespace-pre-wrap">{text.trim()}</p></div> :
        <label className="block font-medium">Mô tả hiển thị với phụ huynh
          <Textarea className="mt-2 h-48 [field-sizing:fixed] font-normal" maxLength={4000} value={text}
            disabled={busy} onChange={e => setText(e.target.value)}/>
          <span className="mt-1 block text-right text-xs text-muted-foreground">{text.length} / 4.000 ký tự</span>
        </label>}
      {error && <p role="alert" className="text-destructive">{error}</p>}
      {conflict && <div className="space-y-2 rounded-lg bg-muted p-3">
        <b>Bản hiện tại</b><p className="whitespace-pre-wrap">{conflict.description || 'Chưa có định hướng'}</p>
        <Button variant="outline" onClick={() => { setRow(conflict); setConflict(undefined); setError(''); }}>Tiếp tục với bản nháp</Button>
      </div>}
      <DialogFooter>
        {row.description && !preview && <Button className="mr-auto max-sm:w-full" variant="destructive" disabled={busy || !!conflict} onClick={() => save(true)}>Xóa định hướng</Button>}
        <Button variant="outline" disabled={busy} onClick={cancel}>Hủy</Button>
        <Button variant="outline" disabled={busy || !text.trim()} onClick={() => show(!preview)}>{preview ? 'Chỉnh lại' : 'Xem trước'}</Button>
        <Button aria-label="Lưu định hướng" disabled={busy || !!conflict || !text.trim() || text.trim() === row.description} onClick={() => save(false)}>{busy ? 'Đang lưu…' : <>Lưu<span className="hidden sm:inline"> định hướng</span></>}</Button>
      </DialogFooter>
      <ConfirmDialog/>
    </DialogContent>
  </Dialog>;
}
