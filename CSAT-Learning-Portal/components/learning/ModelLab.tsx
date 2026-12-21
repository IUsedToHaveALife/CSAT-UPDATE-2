'use client';
import { useRef,useState } from 'react';
import { studentModel, type ModelReport } from '@/lib/student-model';
import { ModelSummary } from './ModelSummary';
import { Button } from '@/components/ui/button';
export function ModelLab({query,enabled}:{query:string;enabled:boolean}){
 const [report,setReport]=useState<ModelReport>();
 const [message,setMessage]=useState('');
 const sequence=useRef(0);
 async function read(file?:File){
  const request=++sequence.current;
  setReport(undefined);setMessage('Đang kiểm tra dữ liệu…');
  try{
   let result:ModelReport;
   if(file){
    if(file.size>4*1024*1024)throw Error();
    result=studentModel(JSON.parse(await file.text()));
   }else{
    const response=await fetch('/api/learning/model?'+query,{cache:'no-store'});
    if(!response.ok)throw Error();
    result=await response.json();
   }
   if(sequence.current===request){
    setReport(result);setMessage(file?'Kết quả từ tệp cục bộ. Chỉ để đối chiếu, chưa ghi vào hồ sơ.':'Kết quả từ CSATOJ.');
   }
  }catch{
   if(sequence.current===request)setMessage(file?'Kiểm tra dữ liệu v2, thời điểm, điểm số và giới hạn 4 MB.':'Chưa đọc được dữ liệu v2 đầy đủ cho học sinh này.');
  }
 }
 return <details className="my-4 rounded-lg border p-4 text-sm">
  <summary className="cursor-pointer font-bold">Đánh giá năng lực theo công thức v2</summary>
  <p className="my-3">Đọc kết quả đã chấm của từng lần nộp. Tệp JSON được tính ngay trên trình duyệt và không gửi lên máy chủ.</p>
  {enabled&&<Button type="button" onClick={()=>void read()}>Đọc dữ liệu v2 từ CSATOJ</Button>}
  <label className="my-3 block">Mở tệp đánh giá v2 (.json)
   <input className="block w-full py-2" type="file" accept=".json,application/json" onChange={e=>{const file=e.target.files?.[0];if(file)void read(file);e.target.value='';}}/>
  </label>
  <a className="underline" href="/examples/du-lieu-danh-gia-v2.json" download>Tải tệp mẫu với dữ liệu giả</a>
  <p role="status" className="py-2">{message}</p>
  {report&&<ModelSummary report={report} staff/>}
 </details>;
}
