'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useConfirm } from '@/components/ui/use-dialog';
import { emptyLearningBody, type LearningRecord, type LearningWorkspace } from '@/lib/learning';

type Props = { classId: string; sessionId: string; month: string };
const fields = [
  {key: 'title', label: 'Tên nội dung buổi học', maxLength: 200},
  {key: 'content', label: 'Nội dung đã học', maxLength: 5000},
  {key: 'continuation', label: 'Học tiếp', maxLength: 2000},
] as const;

export function SessionContent({classId, sessionId, month}: Props) {
  const [record,setRecord] = useState<LearningRecord | null>();
  const [form,setForm] = useState({title:'', content:'', continuation:''});
  const [error,setError] = useState('');
  const [notice,setNotice] = useState('');
  const [retry,setRetry] = useState(0);
  const [saving,setSaving] = useState(false);
  const {confirm, ConfirmDialog} = useConfirm();

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({class_id:classId, month});
    fetch('/api/learning?'+params, {signal:controller.signal, cache:'no-store'}).then(async response => {
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      const workspace: LearningWorkspace = data;
      if (workspace.class.class_id !== classId || !workspace.sessions.some(s => s.session_id === sessionId && s.status !== 'cancelled'))
        throw new Error('Buổi học không còn trong lịch lớp.');
      if (controller.signal.aborted) return;
      const current = workspace.records.find(r => r.kind === 'session' && r.session_id === sessionId);
      const {title,content,continuation} = current?.draft ?? emptyLearningBody();
      setForm({title,content,continuation});
      setRecord(current ?? null);
    }).catch(e => { if (!controller.signal.aborted) setError(e.message); });
    return () => controller.abort();
  }, [classId,sessionId,month,retry]);

  async function save(publish: boolean) {
    if (saving || record === undefined) return;
    if (publish && !await confirm({title:'Công bố nội dung buổi học?',description:'Bản này sẽ thay thế nội dung đã công bố cho phụ huynh.',confirmText:'Công bố',cancelText:'Xem lại'})) return;
    setSaving(true); setNotice(''); setError('');
    try {
      const response = await fetch('/api/learning', {
        method:'POST', headers:{'Content-Type':'application/json'},
        body:JSON.stringify({class_id:classId,kind:'session',session_id:sessionId,student_id:null,
          expected_revision:record?.revision ?? 0,publish,body:{...emptyLearningBody(),...form}}),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setRecord(data);
      setNotice(publish ? 'Đã công bố nội dung buổi học.' : 'Đã lưu nháp.');
    } catch(e) { setError(e instanceof Error ? e.message : 'Chưa lưu được nội dung.'); }
    finally { setSaving(false); }
  }

  return <section className="space-y-4 rounded-2xl border bg-card p-4 sm:p-6">
    <ConfirmDialog/>
    {error && <p role="alert" className="text-destructive">{error}</p>}
    {record === undefined ? (error
      ? <Button variant="outline" onClick={() => {setError('');setRetry(n => n+1);}}>Thử lại</Button>
      : <p role="status">Đang tải nội dung…</p>) :
      <fieldset disabled={saving} className="min-w-0 space-y-4">
        {record?.published_at && <p className="text-sm text-muted-foreground">Công bố lần cuối ngày {new Date(record.published_at).toLocaleDateString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})}. Lưu nháp sẽ giữ nguyên bản đã công bố.</p>}
        {fields.map(({key,label,maxLength}) => {
          const Control = key === 'title' ? Input : Textarea;
          return <label key={key} className="block space-y-2 text-sm font-medium">
            <span>{label}</span>
            <Control maxLength={maxLength} value={form[key]} onChange={e => { setNotice(''); setForm({...form,[key]:e.target.value}); }}/>
          </label>;
        })}
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="outline" onClick={() => void save(false)}>Lưu nháp</Button>
          <Button disabled={!form.title.trim()} onClick={() => void save(true)}>Công bố</Button>
          {notice && <p role="status" className="text-sm">{notice}</p>}
        </div>
      </fieldset>}
  </section>;
}
