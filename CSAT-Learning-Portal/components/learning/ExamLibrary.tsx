'use client';
import {useConfirm} from '@/components/ui/use-dialog';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import type { Exam, ExamEntry } from '@/lib/learning-progress';
export type SharedExam={id:string;shared:boolean;body:Omit<Exam,'note'|'other'|'due'>};
export function ExamLibrary({query,exam,choose}:{query:string;exam?:ExamEntry;choose:(e?:SharedExam)=>void}){
 const {confirm,ConfirmDialog}=useConfirm();
 const [library,setLibrary]=useState<{admin:boolean;items:SharedExam[]}>();
 const [message,setMessage]=useState('');
 const [waiting,setWaiting]=useState(false);
 async function act(action:string,ref?:string){
  setWaiting(true);setMessage('');
  try{
   const response=await fetch('/api/learning/exams/library',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({...Object.fromEntries(new URLSearchParams(query)),action,ref})});
   if(!response.ok)throw Error();
   setLibrary(await response.json());
   if(action==='retire'){choose();setMessage('Đã ngừng dùng phiên bản.');}
   else if(action!=='list')setMessage('Đã lưu mẫu đề vào kho.');
  }catch{setLibrary(undefined);setMessage('Không thể cập nhật kho đề. Hãy tải lại để kiểm tra quyền và phiên bản.');}
  finally{setWaiting(false);}
 }
 return <details className="rounded-lg border p-4 space-y-2" onToggle={e=>{if(e.currentTarget.open&&!library)void act('list');}}>
  <ConfirmDialog/>
  <summary className="cursor-pointer font-semibold">Kho phiên bản đã duyệt</summary>
  <p>Chỉ chia sẻ đề công khai và thang điểm. Kiểm tra tên phần và nguồn để tránh đưa thông tin riêng vào kho.</p>
  {library&&exam?.published&&!exam.body.library_id&&<div className="flex flex-wrap gap-2">
   <Button type="button" disabled={waiting} onClick={()=>void act('share',exam.ref)}>Lưu mẫu cho lớp</Button>
   {library.admin&&<Button type="button" disabled={waiting} onClick={()=>void act('global',exam.ref)}>Lưu mẫu toàn trung tâm</Button>}
  </div>}
  {library?.items.length===0&&<p>Chưa có phiên bản dùng chung.</p>}
  {library?.items.map(item=><div key={item.id} className="border-t py-2 space-y-2">
   <strong>{item.body.school} · {item.body.exam} {item.body.year} · {item.body.version}</strong>
   <p>{item.shared?'Toàn trung tâm':'Trong lớp'} · {item.body.source}</p>
   <div className="flex flex-wrap gap-2">
    {!exam&&<Button type="button" disabled={waiting} onClick={()=>choose(item)}>Dùng phiên bản</Button>}
    {(!item.shared||library.admin)&&<Button type="button" variant="outline" disabled={waiting} onClick={async()=>{
     if(await confirm({title:'Ngừng dùng',description:'Ngừng dùng đề và ẩn các báo cáo liên kết với phiên bản này khỏi trang phụ huynh?',confirmText:'Ngừng dùng',variant:'destructive'}))void act('retire',item.id);
    }}>Ngừng dùng</Button>}
   </div>
  </div>)}
  <p role="status">{waiting?'Đang đọc kho đề…':message}</p>
 </details>;
}
