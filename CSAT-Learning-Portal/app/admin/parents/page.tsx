'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { AccountRemovalActions, AccountRemovalRecovery } from '@/components/admin/AccountRemovalActions';
import { ParentIdentityEditor } from '@/components/auth/ParentIdentityEditor';
import { normalizeParentPhone, type ParentStudent } from '@/lib/parents';

interface Account {
  link_details?: { email: string | null; accounts:Record<string,{ username: string; profile_id: number; state: string }> | null };
  revision: number; parent_identity_links: { auth_uid: string; state: string; revision: number } | null;
  parent_id: string; display_name: string; phone: string; active: boolean;
  parent_student_links: Array<{ student_id: string; students: StudentInfo | null }>;
}
type StudentInfo = {
  name:string;
  date_of_birth?:string|null;
  class_students?:{status:string;classes:{name:string;status:string}|null}[];
};
type Student = ParentStudent & StudentInfo & {
  parent_number?: string | null;
  parent_student_links?: {parent_id:string}|{parent_id:string}[]|null;
};
function describe(child:StudentInfo) {
  const classes=child.class_students?.filter(c=>c.status==='active'&&c.classes?.status==='active').map(c=>c.classes?.name);
  return [child.name,child.date_of_birth,classes?.join(', ')||'Chưa xếp lớp'].filter(Boolean).join(' · ');
}
function otherFamily(child:Student, current?:string) {
  const links=child.parent_student_links;
  const owner=Array.isArray(links)?links[0]:links;
  return Boolean(owner && owner.parent_id!==current);
}
type Editor = { parentId?: string; revision?: number; name: string; phone: string; active: boolean; students: Student[] };

async function send(body: object) {
  const res = await fetch('/api/admin/parents', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Chưa thực hiện được yêu cầu.');
  return data;
}

export default function ParentAccountsPage() {
  const [parents, setParents] = useState<Account[]>([]);
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);
  const [version, setVersion] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [editor, setEditor] = useState<Editor | null>(null);
  const [studentQuery, setStudentQuery] = useState('');
  const [results, setResults] = useState<Student[]>([]);
  const [studentError, setStudentError] = useState('');
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch('/api/admin/parents?' + new URLSearchParams({ q: query, page: String(page) }), { signal: controller.signal, cache: 'no-store' });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        setParents(data.parents); setTotal(data.total);
      } catch (err) { if (!controller.signal.aborted) setError(err instanceof Error ? err.message : 'Không tải được hồ sơ.'); }
      finally { if (!controller.signal.aborted) setLoading(false); }
    }, 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query, page, version]);

  const isEditing = editor !== null;
  useEffect(() => {
    if (!isEditing) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSearching(true); setStudentError('');
      try {
        const res = await fetch('/api/admin/parents?' + new URLSearchParams({ view: 'students', q: studentQuery }), { signal: controller.signal, cache: 'no-store' });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        setResults(data.students);
      } catch (err) { if (!controller.signal.aborted) setStudentError(err instanceof Error ? err.message : 'Không tải được học sinh.'); }
      finally { if (!controller.signal.aborted) setSearching(false); }
    }, 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [studentQuery, isEditing]);

  function openEditor(account?: Account) {
    setError(''); setNotice(''); setStudentQuery(''); setResults([]);
    setEditor(account ? { parentId: account.parent_id, revision: account.revision, name: account.display_name, phone: account.phone, active: account.active,
      students: account.parent_student_links.map(link => ({ ...link.students, student_id: link.student_id, name: link.students?.name || 'Học sinh không còn hiển thị' })) }
      : { name: '', phone: '', active: true, students: [] });
  }

  async function change(account:Account, student?:Account['parent_student_links'][number]){
    if(busy)return;
    setBusy(true);setError('');setNotice('');
    try{
      let action;
      if(student){
        const phone=normalizeParentPhone(prompt('Số điện thoại của phụ huynh nhận liên kết')||'');
        if(!phone)return;
        const res=await fetch('/api/admin/parents?q='+phone,{cache:'no-store'});
        if(!res.ok)throw Error('Không tìm được phụ huynh.');
        const target:Account|undefined=(await res.json()).parents.find((x:Account)=>x.phone===phone);
        if(!target||!target.active||target.parent_id===account.parent_id)throw Error('Chọn một phụ huynh khác đang hoạt động.');
        if(!confirm('Đã xác minh người giám hộ? Chuyển riêng '+(student.students?describe(student.students):'học sinh')+' từ '+account.display_name+' sang '+target.display_name+' ('+phone+')?'))return;
        action={action:'move',student:student.student_id,target:target.parent_id,targetRevision:target.revision};
      }else{
        const name=prompt('Họ tên học sinh mới. Nếu đã có hồ sơ, chọn Chỉnh sửa để thêm con.')?.trim();
        if(!name)return;
        const birth=prompt('Ngày sinh (YYYY-MM-DD)');
        if(!birth||!confirm('Đã xác minh '+name+' ('+birth+') là con của '+account.display_name+' ('+account.phone+')?'))return;
        action={action:'newChild',name,birth};
      }
      const reason=prompt('Ghi lý do và căn cứ xác minh')?.trim();if(!reason)return;
      const result=await send({...action,reason,parentId:account.parent_id,revision:account.revision});
      setNotice(result.message);setEditor(null);setVersion(v=>v+1);
    }catch(e){setError(e instanceof Error?e.message:'Chưa lưu được thay đổi.')}finally{setBusy(false)}
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!editor || busy) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const names=editor.students.map(describe).join('\n')||'Không còn học sinh. Quyền xem sẽ bị khóa.';
      if(!confirm('Xác nhận danh sách đầy đủ của '+editor.name+' ('+editor.phone+') sau khi lưu?\n'+names))return;
      const reason=prompt('Lý do thay đổi và căn cứ xác minh')?.trim();if(!reason)return;
      const data = await send({ reason,action: editor.parentId ? 'update' : 'create', parentId: editor.parentId,
        revision: editor.revision, name: editor.name, phone: editor.phone, active: editor.active, studentIds: editor.students.map(s => s.student_id) });
      setNotice(data.message);
      setEditor(null); setVersion(v => v + 1);
    } catch (err) { setError(err instanceof Error ? err.message : 'Chưa lưu được hồ sơ.'); }
    finally { setBusy(false); }
  }

  return <div className="space-y-6 max-w-6xl mx-auto">
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div><h1 className="font-heading text-2xl font-bold">Hồ sơ phụ huynh</h1><a className="ml-4 text-sm underline" href="/admin/parents/provisioning">Đối soát liên hệ</a><a className="mt-3 inline-block text-sm text-primary underline" href="/admin/parents/import">Nhập hồ sơ từ danh sách học sinh</a>
        <p className="text-sm text-muted-foreground mt-1">Tìm theo số điện thoại để thêm con vào gia đình đã có. Phụ huynh tự đăng nhập Google và nhập số đã đăng ký.</p></div>
      <Button disabled={busy} onClick={() => openEditor()}>Đăng ký phụ huynh</Button>
    </div>
    <AccountRemovalRecovery kind="parent" onComplete={() => setVersion(v => v + 1)} />
    {error && <p role="alert" className="rounded-lg border border-destructive p-4 text-destructive">{error}</p>}
    {notice && <p role="status" className="rounded-lg border p-4">{notice}</p>}
    {editor && <form onSubmit={save} className="csat-card p-5 space-y-5">
      <h2 className="font-bold text-lg">{editor.parentId ? 'Chỉnh sửa quyền truy cập' : 'Đăng ký số điện thoại'}</h2>
      <fieldset disabled={busy} className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2"><Label htmlFor="parent-name">Tên phụ huynh</Label><Input id="parent-name" required maxLength={150} value={editor.name} onChange={e => setEditor({ ...editor, name: e.target.value })} /></div>
          <div className="space-y-2"><Label htmlFor="parent-phone">Số di động tra cứu</Label><Input id="parent-phone" type="tel" required maxLength={30} value={editor.phone} onChange={e => setEditor({ ...editor, phone: e.target.value })} placeholder="0912 345 678" />
            {editor.parentId && <p className="text-xs text-muted-foreground">Đổi số ảnh hưởng tất cả các con và khóa quyền Google đến khi xác minh lại.</p>}</div>
        </div>
        {editor.parentId && <label className="flex gap-3 items-center"><input type="checkbox" checked={editor.active} onChange={e => setEditor({ ...editor, active: e.target.checked })} />Cho phép truy cập</label>}
        <div className="space-y-3">
          <Label htmlFor="student-search">Học sinh được phép xem ({editor.students.length})</Label>
          <p className="text-sm text-muted-foreground">Kiểm tra tên, ngày sinh và người liên hệ trước khi liên kết. Chọn tất cả các con của phụ huynh. Để gỡ một con, bỏ chọn riêng học sinh đó.</p>
          <div className="flex flex-wrap gap-2">{editor.students.map(child => <Button key={child.student_id} type="button" variant="outline" aria-label={'Bỏ liên kết ' + child.name}
            onClick={() => setEditor({ ...editor, students: editor.students.filter(s => s.student_id !== child.student_id) })}>{child.name} ×</Button>)}</div>
          <Input id="student-search" placeholder="Tìm theo tên hoặc số điện thoại phụ huynh" value={studentQuery} onChange={e => setStudentQuery(e.target.value)} />
          {studentError && <p role="alert" className="text-destructive text-sm">{studentError}</p>}
          {searching ? <p role="status" className="text-sm">Đang tìm học sinh…</p> : <ul className="max-h-64 overflow-y-auto border rounded-lg divide-y">
            {results.map(child => <li key={child.student_id}><label className="flex items-start gap-3 p-3 cursor-pointer">
              <input type="checkbox" className="mt-1" disabled={otherFamily(child,editor.parentId)} checked={editor.students.some(s => s.student_id === child.student_id)}

                onChange={e => setEditor({ ...editor, students: e.target.checked ? [...editor.students, child] : editor.students.filter(s => s.student_id !== child.student_id) })} />
              <span><span className="font-medium">{describe(child)}</span><span className="block text-xs text-muted-foreground">SĐT liên hệ: {child.parent_number || 'Chưa có'}</span>
                {otherFamily(child,editor.parentId)&&<span className="block text-xs text-destructive">Đã có phụ huynh. Hãy chuyển liên kết từ hồ sơ hiện tại.</span>}</span>
            </label></li>)}
            {!results.length && <li className="p-3 text-sm">Không tìm thấy học sinh.</li>}
          </ul>}
          <p className="text-xs text-muted-foreground">Hiển thị tối đa 20 kết quả. Nhập thêm để thu hẹp tìm kiếm.</p>
        </div>
        <div className="flex flex-wrap gap-3"><Button type="submit" disabled={!editor.parentId && !editor.students.length}>{busy ? 'Đang lưu…' : 'Lưu hồ sơ'}</Button><Button type="button" variant="outline" onClick={() => setEditor(null)}>Hủy</Button></div>
      </fieldset>
    </form>}
    <div className="space-y-2"><Label htmlFor="account-search">Tìm hồ sơ</Label><Input id="account-search" placeholder="Tên hoặc số điện thoại tra cứu" value={query} onChange={e => { setQuery(e.target.value); setPage(0); setLoading(true); }} /></div>
    {loading ? <p role="status">Đang tải hồ sơ…</p> : <div className="grid gap-4 md:grid-cols-2">
      {parents.map(account => <section key={account.parent_id} className="csat-card p-5 space-y-3">
        <h2 className="font-bold">{account.display_name}</h2><p>{account.phone} · {account.active ? 'Đang hoạt động' : 'Đã khóa'}</p>
        <p className="text-sm text-muted-foreground">Học sinh: {account.parent_student_links.map(l => l.students?.name || 'Không còn hiển thị').join(', ') || 'Chưa liên kết'}</p>
        <p className="break-all text-sm">Google: {account.link_details?.email || 'Chưa liên kết'}</p>
        {account.parent_student_links.map(link=><div className="flex items-center flex-wrap gap-2 text-sm" key={link.student_id}>
          <span>{link.students?.name} · OJ {account.link_details?.accounts?.[link.student_id]?.username||'chưa liên kết'}</span>
          <button className="underline" disabled={busy} onClick={()=>change(account,link)}>Chuyển phụ huynh</button>
        </div>)}
        <a href="/admin/oj" className="text-sm underline">Quản lý OJ</a>
        <Button disabled={busy||!account.active} onClick={()=>change(account)}>Tạo hồ sơ con mới</Button>
        <ParentIdentityEditor parentId={account.parent_id} identity={account.parent_identity_links} onSaved={() => setVersion(v => v + 1)}/><div className="flex flex-wrap gap-3"><Button variant="outline" disabled={busy} onClick={() => openEditor(account)}>Chỉnh sửa / Thêm con đã có hồ sơ</Button>
          <AccountRemovalActions kind="parent" id={account.parent_id} name={account.display_name} revision={account.revision} onComplete={() => { setEditor(null); setVersion(v => v + 1); }} />
        </div>
      </section>)}
      {!parents.length && <p>Chưa có hồ sơ phù hợp.</p>}
    </div>}
    <div className="flex flex-wrap items-center gap-3"><Button variant="outline" disabled={loading || page === 0} onClick={() => { setLoading(true); setPage(p => p - 1); }}>Trang trước</Button>
      <span className="text-sm">Trang {page + 1} · {total} hồ sơ</span><Button variant="outline" disabled={loading || (page + 1) * 25 >= total} onClick={() => { setLoading(true); setPage(p => p + 1); }}>Trang sau</Button></div>
  </div>;
}
