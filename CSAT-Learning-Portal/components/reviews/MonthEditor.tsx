'use client';

import {useEffect, useRef, useState} from 'react';
import {Loader2, Send, Sparkles, Undo2} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Textarea} from '@/components/ui/textarea';
import {monthlyQuality} from '@/lib/month-quality';
import type {MonthAction} from '@/lib/month-review';

interface Props {
  classId:string;
  studentId:string;
  month:string;
  value:string;
  change:(text:string)=>void;
  send:(advance:boolean)=>void;
  advanceLabel?:string;
  busy:'draft'|'published'|null;
  dirty:boolean;
  saved:boolean;
  published?:boolean;
  retry:()=>void;
  failed:boolean;
}

export function MonthEditor({classId,studentId,month,value,change,send,advanceLabel,busy,dirty,saved,published,retry,failed}:Props) {
  const request=useRef<AbortController|null>(null);
  const [pending,setPending]=useState(false);
  const [undo,setUndo]=useState<string|null>(null);
  const [error,setError]=useState('');
  const [duplicate,setDuplicate]=useState<string|null>(null);
  const {words,hints,blocks}=monthlyQuality(value);
  const [mode,setMode]=useState('');
  const [facts,setFacts]=useState<string[]>([]);
  useEffect(()=>()=>request.current?.abort(),[]);

  function edit(text:string) {
    request.current?.abort();
    setPending(false);
    setUndo(null);
    setFacts([]);setMode('');setDuplicate(null);
    setError('');
    change(text);
  }
  async function assist(action:MonthAction) {
    if(pending || busy==='published')return;
    const controller=new AbortController();
    request.current=controller;
    setPending(true);
    setFacts([]);setMode('');setDuplicate(null);
    setError('');
    try{
      const response=await fetch('/api/tutor/reviews/suggest',{
        method:'POST',signal:controller.signal,headers:{'Content-Type':'application/json'},
        body:JSON.stringify({class_id:classId,student_id:studentId,month,review_period:'month',
          session_id:null,period_start:null,action,notes:value,tags:[],use_oj:true,use_gemini:false}),
      });
      const result=await response.json();
      if(controller.signal.aborted)return;
      setFacts(Array.isArray(result.facts)?result.facts:[]);
      setMode(result.mode||'');
      if(!response.ok || !result.text){
        setError(result.error || 'Chưa tạo được gợi ý. Bạn vẫn có thể viết và gửi nhận xét.');
        return;
      }
      setDuplicate(result.duplicate===undefined?'Chưa đối chiếu được với lớp. Bạn có thể kiểm tra lại ở danh sách tháng.':
        result.duplicate?result.duplicate+' với một nhận xét khác trong lớp. Hãy thêm một quan sát riêng về con.':null);
      setUndo(value);

      change(result.text);
    }catch{
      if(!controller.signal.aborted)setError('Chưa kết nối được với AI. Nội dung bạn viết vẫn được giữ nguyên.');
    }finally{
      if(!controller.signal.aborted)setPending(false);
    }
  }
  const empty=!value.trim();
  return <section className="space-y-4 rounded-2xl border border-foreground/15 bg-card p-4 sm:p-6">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <label htmlFor="monthly-review" className="text-lg font-bold">Nhận xét gửi phụ huynh</label>
      <span role="status" className="text-xs text-muted-foreground">{busy==='draft'?'Đang lưu…':dirty?'Chưa lưu':published?'Đã gửi':saved?'Đã lưu nháp':'Bản nháp'}</span>
    </div>
    <Textarea id="monthly-review" className="min-h-40 resize-y p-4 text-base leading-7 md:text-base"
      maxLength={3000} value={value} disabled={busy==='published'}
      placeholder="Viết một đoạn ngắn hoặc ghi vài ý để AI viết lại. Ví dụ, con đã tự tìm được lỗi nhưng đôi khi quên thử trường hợp đặc biệt."
      onChange={e=>edit(e.target.value)} />
    <div className="flex flex-wrap items-center gap-1">
      <Button variant="secondary" className="min-h-10" disabled={pending||busy==='published'} onClick={()=>assist('suggest')}><Sparkles/> Gợi ý bằng AI</Button>
      <Button variant="ghost" className="min-h-10" disabled={pending||empty||busy==='published'} onClick={()=>assist('rewrite')}>Viết lại</Button>
      <Button variant="ghost" className="min-h-10" disabled={pending||empty||busy==='published'} onClick={()=>assist('shorten')}>Rút gọn</Button>
      {undo!==null && <Button variant="outline" className="min-h-10" disabled={pending||busy==='published'} onClick={()=>edit(undo)}><Undo2/> Hoàn tác</Button>}
    </div>
    {!empty && <div className="space-y-1 text-sm text-muted-foreground">
      {duplicate && <p role="status" className="text-amber-800">{duplicate}</p>}
      {blocks.map(line=><p key={line} className="text-amber-800">{line}</p>)}
      <details>
        <summary className="cursor-pointer">{words} từ · {hints.length?hints.length+' gợi ý biên tập':'Kiểm tra văn phong'}
          {mode==='compact' && undo && ' · Đã giảm '+Math.round(100*(1-value.length/undo.trim().length))+'% số ký tự'}</summary>
        <p className="mt-2">Ưu tiên một đoạn khoảng 40–80 từ. Chỉ nêu điều đã quan sát và tối đa một cách luyện tập.</p>
        {hints.length>0 && <ul className="list-disc pl-5">{hints.map(line=><li key={line}>{line}</li>)}</ul>}
      </details>
    </div>}
    {empty && dirty && saved && !published && <p className="text-sm text-muted-foreground">Bản nháp trống chưa được lưu. Khi mở lại, bạn sẽ thấy nội dung đã lưu trước đó.</p>}
    {pending && <p className="flex items-center gap-2 text-sm" role="status"><Loader2 className="size-4 animate-spin"/> AI đang soạn trên máy. Gõ tiếp để hủy.</p>}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {!pending && (facts.length>0 || (undo!==null && !error)) && <div className="space-y-2 text-sm text-muted-foreground">
      {undo!==null && !error && <p role="status">{mode==='compact'?'Đã rút gọn theo quy tắc biên tập.':mode==='wording'?'Đã diễn đạt lại theo văn phong CSAT.':mode==='evidence'?'Đã ghép bản nháp từ dữ kiện có sẵn.':mode==='ranked'?'AI đã chọn gợi ý luyện tập dựa trên hồ sơ.':'Đã áp dụng gợi ý AI.'} Hãy kiểm tra lại nội dung trước khi gửi.</p>}
      {facts.length>0 && <details><summary className="cursor-pointer">Dữ liệu đối chiếu của gia sư</summary>
        <ul className="mt-2 list-disc space-y-1 pl-5">{facts.map((line,i)=><li className="break-words" key={i}>{line}</li>)}</ul></details>}
    </div>}
    <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
      <details className="min-w-0 text-sm text-muted-foreground">
        <summary className="cursor-pointer">Xem trước</summary>
        <p className="mt-3 whitespace-pre-wrap break-words text-base leading-7 text-foreground">{value.trim()||'Chưa có nhận xét.'}</p>
      </details>
      {failed && dirty && <Button variant="outline" disabled={!!busy||empty} onClick={retry}>Lưu lại</Button>}
      <div className="flex flex-wrap items-center gap-2">
        <Button variant={advanceLabel?'outline':'default'} className="min-h-11 px-4" disabled={pending||!!busy||empty} onClick={()=>send(false)}><Send/> {busy==='published'?'Đang gửi…':'Gửi nhận xét'}</Button>
        {advanceLabel && <Button className="h-auto min-h-11 max-w-full whitespace-normal px-4" disabled={pending||!!busy||empty} onClick={()=>send(true)}>{advanceLabel}</Button>}
      </div>
    </div>
  </section>;
}
