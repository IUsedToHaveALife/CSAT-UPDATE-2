'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { difficulties, targetLabels } from '@/lib/learning-progress';

const grades=['1–3','4–5','6–7','8–9','10–12'];
const months=['Dưới 3 tháng','3–5 tháng','6–11 tháng','12–17 tháng','18–23 tháng','Từ 24 tháng'];
type Table={revision:number;levels:(number|null)[][]};

export function PathBenchmarks(){
 const [data,setData]=useState<Table>(),[group,setGroup]=useState(3);
 const [busy,setBusy]=useState(false),[dirty,setDirty]=useState(false);
 const [message,setMessage]=useState('');
 async function sync(save=false){
  setBusy(true);setMessage('');
  try{
   const response=await fetch('/api/admin/path-benchmarks',save?
    {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{cache:'no-store'});
   const body=await response.json();
   if(!response.ok)throw Error(body.error||'Không thể cập nhật lộ trình.');
   setData(body);setDirty(false);setMessage(save?'Đã lưu các mốc tham khảo.':'');
  }catch(e){setMessage(e instanceof Error?e.message:'Không tải được bảng mốc.')}
  finally{setBusy(false)}
 }
 return <details className="rounded-xl border bg-card p-5" onToggle={e=>{
  if(e.currentTarget.open&&!busy&&!data)void sync();
 }}>
  <summary className="cursor-pointer font-bold">Mốc tham khảo theo khối lớp</summary>
  <p className="my-3 text-sm">Bảng ban đầu dùng để minh họa. Các mốc chỉ dùng cho nhận xét, không thay đổi điểm hoặc mục tiêu kiến thức của lớp. Mức sau phải bằng hoặc cao hơn mức trước.</p>
  {data&&<fieldset disabled={busy} className="grid max-w-lg gap-3 text-sm">
   <label className="flex items-center justify-between">Khối lớp
    <select className="rounded-lg border p-2" value={group} onChange={e=>setGroup(Number(e.target.value))}>
     {grades.map((g,i)=><option key={g} value={i}>{g}</option>)}
    </select>
   </label>
   {months.map((month,i)=><label className="flex flex-wrap items-center justify-between gap-2" key={month}>{month}
    <select value={data.levels[i][group]??''} className="max-w-full rounded-lg border p-2" onChange={e=>{
     const levels=data.levels.map(row=>row.slice());
     levels[i][group]=Number(e.target.value)||null;
     setData({...data,levels});setDirty(true);setMessage('');
    }}>
     <option value="">Chưa đặt mốc</option>
     {difficulties.map(n=><option key={n} value={n}>{targetLabels[n]}</option>)}
    </select>
   </label>)}
   <Button type="button" disabled={!dirty||busy} onClick={()=>sync(true)}>Lưu mốc tham khảo</Button>
  </fieldset>}
  <p role="status" className="mt-2 text-sm">{busy?'Đang cập nhật…':message}</p>
 </details>
}
