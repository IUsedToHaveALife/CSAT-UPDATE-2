'use client';

import {useEffect, useState} from 'react';

const tabs = {student:'Học sinh',tutor:'Gia sư',class:'Lớp học'};
type Kind = keyof typeof tabs;
type Row = {owner:string; name:string; kind:Kind; active:boolean; id:number|null; label:string|null};
type Account = {id:number; label:string; name:string; issue:string};
type Edge = {org:string; person:string; role:string};
type Snapshot = {
 rows:Row[]; edges:Edge[]; version:string; checked:number; pending:boolean;
 effective:[number,number,string][]; result:Record<string,Account>; warnings:[number,number,string,string?][];
 history:{at:string;actor:string;changes:[string,number,number,string][]}[];
 log:{seq:number;recorded_at:string;actor:string;event:string;detail:{name:string;before?:string;after?:string;reason:string;add?:boolean;tutor?:string}}[];
};
const roles:Record<string,string>={admins:'Quản trị viên',members:'Thành viên',authors:'Tác giả',curators:'Biên tập đề',testers:'Thử đề',view_contest_scoreboard:'Xem bảng điểm',private_contestants:'Được mời riêng'};
const issues:Record<string,string>={
 group:'Thiếu nhóm Giáo viên tổ chức',privileged:'Tài khoản có quyền đặc biệt',locked:'Tài khoản bị khóa',
 inactive:'Hồ sơ không hoạt động',missing:'Ngoài phạm vi quản lý',open:'Tổ chức đang mở hoặc có mã tự gia nhập',
 revoked:'OJ đã thu hồi quyền đọc. Cần xác minh lại.'
};
const field='w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900';
const btn='rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800 hover:bg-slate-100 disabled:opacity-50';
const primary='rounded-lg bg-teal-800 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-900 disabled:opacity-50';
const card='min-w-0 rounded-2xl border border-slate-200 bg-white p-5';
async function request(body:object) {
 const res=await fetch('/api/local/oj-access',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 if(!res.headers.get('content-type')?.includes('application/json'))throw Error('Chỉ dùng trên máy thử CSAT UPDATE 2.');
 const data=await res.json();
 if(!res.ok)throw Error(data.error||'Cần phiên quản trị trên máy thử.');
 return data;
}
const stamp=(date:string|number)=>new Date(date).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'});
export default function Access(){
 const [data,setData]=useState<Snapshot>(),[kind,setKind]=useState<Kind>('class'),[selected,select]=useState('');
 const [label,setLabel]=useState(''),[reason,setReason]=useState(''),[search,filter]=useState('');
 const [preview,setPreview]=useState<Account>(),[busy,setBusy]=useState(false),[message,notify]=useState('');
 const [co,setCo]=useState('');
 useEffect(()=>{
   let live=true;
   request({op:'read'}).then(s=>{if(live)setData(s)}).catch(e=>{if(live)notify(e.message)});
   return ()=>{live=false};
 },[]);
 const rows=data?.rows||[], list=rows.filter(x=>x.kind===kind&&[x.name,x.label].join(' ').toLowerCase().includes(search.toLowerCase()));
 const row=list.find(x=>x.owner===selected)??list[0];
 const name=(id:string)=>rows.find(x=>x.owner===id)?.name||id;
 const org=(id:number)=>rows.find(x=>x.kind==='class'&&x.id===id)?.name||'Tổ chức #'+id;
 const person=(id:number)=>rows.find(x=>x.kind!=='class'&&x.id===id)?.label||'Hồ sơ #'+id;
 const status=(r:Row)=>!r.active?issues.inactive:!r.id?'Chưa liên kết':data?.pending?'Chờ đối soát':issues[data?.result[r.owner]?.issue||'']||'Đã liên kết';
 function permission(e:Edge){
   if(!data||data.pending)return 'Chưa xác nhận';
   const orgId=rows.find(r=>r.owner===e.org)?.id;
   const personId=rows.find(r=>r.owner===e.person)?.id;
   if(!orgId||!personId)return 'Chưa đủ liên kết';
   if(data.effective.some(([o,p,f])=>o===orgId&&personId===p&&f===(e.role==='student'?'members':'admins')))
     return e.role==='student'?'Đã là thành viên':'Đã có quyền quản trị';
   return 'Chưa cấp quyền';
 }
 const edges=data?.edges.filter(e=>e.org===row?.owner||e.person===row?.owner)||[];
 function reset(){setPreview(undefined);setLabel('');setReason('');notify('');setCo('')}
 async function run(op:string,extra:object={}){
   if(busy)return;
   if(op==='unlink'&&!window.confirm('Gỡ liên kết và thu hồi các quyền do Portal cấp cho '+row.name+'?'))return;
   setBusy(true);notify('');
   try{
     const next=await request({op,owner:row?.owner,version:data?.version,label:label.trim(),reason,id:preview?.id,issue:preview?.issue,...extra});
     if(op==='preview'){setPreview(next.account);return}
     setData(next);reset();
     notify(next.pending?'Chưa xác nhận được quyền. Hệ thống sẽ thử lại.':'Đã đối soát. Xem trạng thái từng hồ sơ bên dưới.');
   }catch(e){notify(e instanceof Error?e.message:'Không thể kết nối.');setPreview(undefined)}
   finally{setBusy(false)}
 }
 return <main className="mx-auto max-w-6xl space-y-5 pb-10 text-slate-900">
  <header className="flex flex-wrap items-center justify-between gap-3">
   <div><p className="text-xs font-semibold uppercase tracking-widest text-teal-800">CSAT UPDATE 2 · Máy thử</p>
   <h1 className="mt-1 text-2xl font-bold">Quản lý kết nối CSATOJ</h1>
   <p className="mt-1 text-sm text-slate-600">{data?.checked?'Đối soát gần nhất lúc '+stamp(data.checked):'Chưa có xác nhận từ OJ'}</p></div>
   <button className={primary} disabled={busy} onClick={()=>run('sync')}>Đồng bộ ngay</button>
  </header>
  {(message||data?.pending)&&<p role="status" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-950">{message||'Đang chờ OJ xác nhận. Quyền cũ có thể chưa được thu hồi.'}</p>}
  <nav className="grid grid-cols-3 gap-2">{(Object.keys(tabs) as Kind[]).map(k=>{
    const all=rows.filter(r=>r.kind===k);
    return <button key={k} disabled={busy} aria-pressed={kind===k} className={'rounded-xl border p-3 text-left text-sm '+(kind===k?'border-teal-700 bg-teal-50 text-teal-900':'bg-white')} onClick={()=>{setKind(k);filter('');select('');reset()}}>
      {tabs[k]}<strong className="mt-1 block text-xl">{all.filter(r=>r.id).length} / {all.length}</strong></button>
   })}</nav>
  <div className="grid items-start gap-4 lg:grid-cols-[minmax(260px,2fr)_3fr]">
   <section className={card}><input aria-label="Tìm hồ sơ" className={field} placeholder="Tìm theo tên, username hoặc mã lớp" value={search} disabled={busy} onChange={e=>{filter(e.target.value);reset()}}/>
    <div className="mt-3 max-h-96 overflow-auto">{list.map(x=><button key={x.owner} disabled={busy} className={'block w-full rounded-lg p-3 text-left '+(x.owner===row?.owner?'bg-slate-100':'hover:bg-slate-50')} onClick={()=>{select(x.owner);reset()}}>
    <strong>{x.name}</strong><span className="block break-all text-sm text-slate-600">{x.label&&x.label+' · '}{status(x)}</span></button>)}</div>
    {!list.length&&data&&<p className="p-3">Không có hồ sơ phù hợp.</p>}
   </section>
   {row&&<fieldset disabled={busy} className={card+' space-y-4'}>
    <h2 className="text-lg font-bold">{row.name}</h2>
    <p className="break-words text-sm">{row.label&&row.label+' · '}{status(row)}</p>
    <div className="space-y-1 text-sm"><strong>Phân công và ghi danh hiện tại</strong>
     {edges.map(e=>{
       const link=rows.find(r=>r.owner===(kind==='class'?e.person:e.org));
       return <p key={e.org+e.person+e.role}>{link?.name} · {e.role==='student'?'Thành viên':e.role==='primary'?'Phụ trách chính':'Đồng phụ trách'} · {link&&status(link)} · <strong>{permission(e)}</strong></p>
     })}{!edges.length&&<p>Chưa có phân công hoặc ghi danh.</p>}
    </div>
    <label className="block text-sm">{kind==='class'?'Mã tổ chức trên OJ (slug)':'Username trên OJ'}
      <input className={field} value={label} onChange={e=>{setLabel(e.target.value);setPreview(undefined)}}/></label>
    <button className={btn} disabled={!label.trim()||!row.active} onClick={()=>run('preview')}>Kiểm tra</button>
    {preview&&<p className="break-words rounded-lg bg-teal-50 p-3 text-sm">{preview.label} · #{preview.id} {preview.name} · {issues[preview.issue]||'Đủ điều kiện liên kết'}
     {preview.issue==='group'&&' · Chưa cấp quyền quản trị.'}</p>}
    <label className="block text-sm">Lý do thay đổi<input maxLength={300} className={field} value={reason} onChange={e=>setReason(e.target.value)}/></label>
    <div className="flex flex-wrap gap-2">{preview&&['','group'].includes(preview.issue)&&<button className={primary} disabled={!reason.trim()} onClick={()=>run('bind')}>{row.id?'Xác nhận thay liên kết':'Xác nhận liên kết'}</button>}
    {row.id&&<button className={btn+' text-red-800'} disabled={!reason.trim()} onClick={()=>run('unlink')}>Gỡ liên kết</button>}</div>
    {kind==='class'&&<div className="space-y-2 border-t pt-4"><strong>Gia sư đồng phụ trách</strong>
     <p className="text-sm">Chỉ dùng cho người cùng quản trị lớp. Dạy thay một buổi không cấp quyền này.</p>
     <select aria-label="Gia sư đồng phụ trách" className={field} value={co} onChange={e=>setCo(e.target.value)}><option value="">Chọn gia sư</option>
     {rows.filter(x=>x.kind==='tutor').map(x=><option key={x.owner} value={x.owner}>{x.name}</option>)}</select>
     {co&&<button className={btn} disabled={!reason.trim()} onClick={()=>run('secondary',{tutor:co,add:!edges.some(e=>e.role==='secondary'&&e.person===co)})}>{edges.some(e=>e.role==='secondary'&&e.person===co)?'Gỡ đồng phụ trách':'Thêm đồng phụ trách'}</button>}
    </div>}
   </fieldset>}
  </div>
  {!!data?.warnings.length&&<section className={card}><h2 className="font-bold">Quyền ngoài Portal cần kiểm tra</h2>{data.warnings.map(([o,p,f,c],i)=><p key={i}>{org(o)} · {person(p)} · {roles[f]||f} {c}</p>)}</section>}
  <section className={card+' space-y-2 text-sm'}><h2 className="font-bold">Nhật ký cấp và thu hồi quyền</h2>
   {data?.history.map(h=><div key={h.at}>{stamp(h.at)} · {h.actor==='lease'?'Hết thời gian xác nhận':h.actor==='oj'?'OJ':h.actor==='portal'?'Tự động':'Quản trị viên'}
   {h.changes.map(([sign,o,p,f],i)=><p key={i}>{sign==='+'?'Cấp':'Thu hồi'} quyền {f==='admins'?'quản trị':'thành viên'} · {org(o)} · {person(p)}</p>)}</div>)}
   {data?.log.filter(x=>x.detail.reason).map(x=><p key={x.seq}>{stamp(x.recorded_at)} · {x.detail.name} · {x.event==='secondary'?(x.detail.add?'Thêm ':'Gỡ ')+name(x.detail.tutor||''):(x.detail.before||'Chưa liên kết')+' → '+(x.detail.after||'Đã gỡ')} · {x.detail.reason}</p>)}
  </section>
 </main>
}
