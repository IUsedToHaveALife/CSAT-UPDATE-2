'use client';
import { useRef,useState } from 'react';
import { Button } from '@/components/ui/button';
import type { Part } from '@/lib/learning-progress';
import type { Catalog } from '@/lib/exam-catalog';

const field='block min-h-11 w-full rounded-md border bg-background p-2';
const endpoint='/api/learning/exams';
type Selection={school:string;exam:string;year:number;source:string};
type Draft={parts?:Part[];links?:{title:string;uri:string}[];error?:string};
export function ExamCatalog({onUse,onParts}:{onUse:(item:Selection)=>void;onParts:(items:Part[])=>void}){
 const [data,setData]=useState<Catalog>();
 const [params,setParams]=useState({province:'',exam:'',year:'',q:''});
 const [page,setPage]=useState(0);
 const [text,setText]=useState('');
 const [draft,setDraft]=useState<Draft>();
 const [message,setMessage]=useState('');
 const [busy,setBusy]=useState(false);
 const sequence=useRef(0);
 const query=[params.exam||'đề thi Tin học',params.province,params.year,params.q].join(' ').trim();
 async function search(index:number){
  const id=++sequence.current;
  setMessage('Đang tra cứu…');
  try{
   const res=await fetch(endpoint+'?'+new URLSearchParams({...params,page:String(index)}),{cache:'no-store'});
   if(!res.ok)throw Error();
   const info=await res.json();
   if(id===sequence.current){setData(info);setPage(index);setMessage('');}
  }catch{if(id===sequence.current){setData(undefined);setMessage('Không tải được kho đề.');}}
 }
 async function ask(action:'search'|'parts'){
  setBusy(true);setDraft(undefined);
  try{
   const res=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({action,text:action==='search'?query:text})});
   const output=await res.json();
   if(!res.ok&&!output.error)throw Error();
   setDraft(output);
  }catch{setDraft({error:'Không tải được gợi ý. Hãy thử lại sau.'});}
  finally{setBusy(false);}
 }
 return <details className="mb-4 rounded-lg border p-4 text-sm [overflow-wrap:anywhere]" onToggle={e=>{if(e.currentTarget.open&&!data)void search(0);}}>
  <summary className="cursor-pointer font-bold">Tra cứu đề và điểm chuẩn</summary>
  <p className="my-3">Nguồn tham khảo GDG ngày {data?.date??'2026-12-14'}. Kiểm tra năm, trường, nguyện vọng và thang điểm trước khi dùng. Dữ liệu chưa được duyệt cho phụ huynh.</p>
  <form className="grid gap-2 sm:grid-cols-2" onSubmit={e=>{e.preventDefault();void search(0);}}>
   <label>Tỉnh, thành<select className={field} value={params.province} onChange={e=>setParams({...params,province:e.target.value})}>
    <option value="">Tất cả</option>{data?.provinces.map(p=><option key={p}>{p}</option>)}</select></label>
   <label>Loại kỳ thi<select className={field} value={params.exam} onChange={e=>setParams({...params,exam:e.target.value})}>
    <option value="">Tất cả</option>{data?.exams.map(p=><option key={p}>{p}</option>)}</select></label>
   <label>Năm tra cứu<input className={field} type="number" min={2000} max={2099} value={params.year} onChange={e=>setParams({...params,year:e.target.value})}/></label>
   <label>Tên đề hoặc trường<input className={field} maxLength={120} value={params.q} onChange={e=>setParams({...params,q:e.target.value})}/></label>
   <Button type="submit">Tìm trong kho</Button>
   <a className="underline self-center" target="_blank" rel="noreferrer" href={'https://www.google.com/search?q='+encodeURIComponent(query)}>Mở Google</a>
  </form>
  <p role="status">{message}</p>
  {data&&<>
   <details className="my-3"><summary className="cursor-pointer font-bold">{data.scores.length} mốc điểm tham khảo</summary>
    {data.scores.map((r,i)=><p key={i} className="border-t py-2"><a className="underline" target="_blank" rel="noreferrer" href={r.url}>{r.name} · {r.route}</a> · {r.year} {r.nv?'· NV '+r.nv:''} · {r.cutoff} điểm {r.note}</p>)}
   </details>
   <strong>{data.total} đầu mối đề thi</strong>
   {data.records.map(r=><div key={r.id} className="flex flex-wrap justify-between gap-2 border-t py-2">
    <div className="min-w-0 flex-1 basis-60"><a href={r.url} className="underline" target="_blank" rel="noreferrer">{r.title}</a>
     <p>{r.province} · {r.term} · {r.review}</p></div>
    <Button type="button" variant="outline" onClick={()=>{
     onUse({school:r.area||r.province,exam:r.exam,year:Number(r.term.match(/\d{4}/)?.[0]),source:r.url});
     setMessage('Đã điền thông tin từ '+r.id+'. Kiểm tra lại tên trường và thêm thang điểm bên dưới.');
    }}>Dùng đề {r.id}</Button>
   </div>)}
   {data.total>10&&<div className="flex flex-wrap gap-2 items-center">
    <Button type="button" disabled={page===0} variant="outline" onClick={()=>void search(page-1)}>Trang trước</Button>
    {page+1} / {Math.ceil(data.total/10)}
    <Button type="button" disabled={(page+1)*10>=data.total} variant="outline" onClick={()=>void search(page+1)}>Trang sau</Button>
   </div>}
  </>}
  <div className="space-y-3 mt-4 border-t pt-3">
   <p>Chỉ gửi từ khóa hoặc đề thi công khai cho Gemini. Không dán thông tin học sinh.</p>
   <Button type="button" variant="outline" disabled={busy} onClick={()=>void ask('search')}>Tìm nguồn với Gemini</Button>
   {draft?.links?.map((link,i)=><a key={i} className="block underline" href={link.uri} target="_blank" rel="noreferrer">{link.title}</a>)}
   <label className="block">Đề thi và hướng dẫn chấm công khai<textarea rows={4} maxLength={20000} className={field} value={text} disabled={busy} onChange={e=>{setText(e.target.value);setDraft(undefined);}}/></label>
   <Button type="button" disabled={busy||text.trim().length<20} onClick={()=>void ask('parts')}>Gợi ý thang điểm với Gemini</Button>
   <p role="status">{busy?'Đang tạo bản nháp…':draft?.error}</p>
   {draft?.parts&&<><p>Đối chiếu điểm toàn bài và từng phần, tránh tính trùng.</p>
    {draft.parts.map(p=><p key={p.name}>{p.name} · {p.points} điểm · {[p.code,...p.requires??[]].join(', ')||'Chưa gắn kiến thức'} · {p.target}</p>)}
    <Button type="button" onClick={()=>{onParts(draft.parts!);setDraft(undefined);}}>Thay các phần điểm trong bản nháp</Button></>}
  </div>
 </details>;
}
