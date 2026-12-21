'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, FilePenLine, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { MonthlyRow } from '@/lib/learning';
import {monthlyQuality} from '@/lib/month-quality';
import { createMonthDraft, existingMonth, monthRows, pendingAfter, reviewUrl, reviewMatch } from '@/lib/month-queue';

const labels={missing:'Chưa viết',draft:'Bản nháp',published:'Đã gửi'};
type Props={classId:string;month:string;rows:MonthlyRow[];filter:string;replace:(rows:MonthlyRow[])=>void;lock:(active:boolean)=>void};

export function ClassReviewQueue({classId,month,rows,filter,replace,lock}:Props) {
  const [progress,setProgress]=useState('');
  const [notice,setNotice]=useState('');
  const [issues,setIssues]=useState<Record<string,string>>({});
  const [style,setStyle]=useState<Record<string,string>>({});
  const [matches,setMatches]=useState<Record<string,string>>({});
  const [stopping,setStopping]=useState(false);
  const operation=useRef<AbortController|null>(null);
  const stop=useRef(false);
  useEffect(()=>()=>operation.current?.abort(),[]);
  const missing=rows.filter(row=>row.actionable && row.status==='missing' && !row.review_id);
  const sent=rows.filter(row=>row.status==='published').length;
  const drafts=rows.filter(row=>row.status==='draft').length;
  const next=pendingAfter(rows);
  const visible=rows.filter(row=>filter==='all'||row.status===filter);
  const busy=!!progress;
  async function run(create:boolean) {
    if(operation.current)return;
    const controller=new AbortController();
    const {signal}=controller;
    operation.current=controller;
    stop.current=false;
    setStopping(false);lock(true);setNotice('');setIssues({});setMatches({});setStyle({});
    setProgress('Đang kiểm tra danh sách…');
    const errors:Record<string,string>={};
    const guidance:Record<string,string>={};
    const warnings:Record<string,string>={};
    const texts=new Map<string,string>();
    let count=0;
    try {
      const current=await monthRows(classId,month,signal);
      if(signal.aborted)return;
      replace([...current]);
      const targets=current.filter(row=>row.actionable && row.status==='missing' && !row.review_id);
      if(create)for(const [index,row] of targets.entries()){
        if(stop.current || signal.aborted)break;
        setProgress('Đang soạn cho '+row.student_name+' · '+(index+1)+'/'+targets.length);
        try {
          const {review,created}=await createMonthDraft(row,month,signal);
          if(signal.aborted)return;
          if(!review.review_status)throw Error('Chưa xác nhận được trạng thái bản nháp.');
          if(created)count++;
          if(review.general_assessment)texts.set(row.student_id,review.general_assessment);
          current[current.indexOf(row)]={...row,status:review.review_status,review_id:review.review_id};
          replace([...current]);
        } catch(error) {
          if(signal.aborted)return;
          errors[row.student_id]=error instanceof Error?error.message:'Chưa tạo được bản nháp.';
          setIssues({...errors});
        }
      }
      const latest=await monthRows(classId,month,signal);
      if(signal.aborted)return;
      replace(latest);
      const available=latest.filter(r=>r.actionable && r.status!=='missing');
      for(const [i,row] of available.entries()){
        if(signal.aborted || stop.current)break;
        setProgress('Đang so sánh nhận xét · '+(i+1)+'/'+available.length);
        if(!texts.has(row.student_id)){
          try{
            const review=await existingMonth(row,month,signal);
            if(review?.general_assessment)texts.set(row.student_id,review.general_assessment);
          }catch{
            if(signal.aborted)return;
            errors[row.student_id]='Không đọc được nội dung để so sánh.';
          }
        }
        const text=texts.get(row.student_id);
        if(!text)continue;
        const report=monthlyQuality(text);
        const concern=report.blocks[0]||report.hints.find(h=>!h.startsWith('Nếu có thêm'));
        if(concern)guidance[row.student_id]=concern;
        for(const other of available.slice(0,i)){
          const match=reviewMatch(text,texts.get(other.student_id)??'');
          if(!match)continue;
          warnings[row.student_id]??=match+' với '+other.student_name;
          warnings[other.student_id]??=match+' với '+row.student_name;
        }
      }
      if(signal.aborted)return;
      setIssues(errors);setMatches(warnings);setStyle(guidance);
      const summary=create?'Đã tạo '+count+' bản nháp. Chưa gửi cho phụ huynh. ':'';
      const duplicates=Object.keys(warnings).length;
      const failed=Object.keys(errors).length;
      setNotice(summary+(stop.current?'Đã dừng.':duplicates?duplicates+' nhận xét có nội dung gần giống nhau.':
        texts.size<2?'Chưa đủ hai đoạn văn để so sánh.':'Không phát hiện đoạn văn trùng trong '+texts.size+' nhận xét đã kiểm tra.')+
        (Object.keys(guidance).length?' Có '+Object.keys(guidance).length+' nhận xét nên xem lại cách viết.':'')+
        (failed?' Có '+failed+' trường hợp cần kiểm tra.':''));
    }catch{
      if(!signal.aborted)setNotice('Không tải được danh sách mới nhất. Hãy tải lại trước khi tiếp tục.');
    }finally{
      if(!signal.aborted){operation.current=null;setProgress('');lock(false);setStopping(false);}
    }
  }
  if(!rows.length)return <p className="rounded-xl border border-dashed p-6 text-sm">Chưa có học sinh với buổi học trong tháng đã chọn.</p>;
  return <>
    <section className="space-y-4 rounded-2xl border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="text-lg font-bold">{sent}/{rows.length} đã gửi</h2>
          <p className="text-sm text-muted-foreground">{drafts} bản nháp · {rows.length-sent-drafts} chưa viết</p></div>
        {next && !busy && <Link href={reviewUrl(next,month)} className="csat-btn break-words text-sm">Tiếp tục với {next.student_name} →</Link>}
      </div>
      <progress aria-label="Tiến độ gửi nhận xét" className="block h-2 w-full accent-primary" value={sent} max={rows.length}/>
      <div className="flex flex-wrap gap-2">
        {busy?<Button variant="outline" disabled={stopping} onClick={()=>{stop.current=true;setStopping(true);}}>{stopping?'Đang dừng…':'Dừng sau học sinh này'}</Button>:<>
          {!!missing.length && <Button onClick={()=>run(true)}><Sparkles/> Tạo nháp AI cho {missing.length} học sinh</Button>}
          {drafts+sent>=2 && <Button variant="outline" onClick={()=>run(false)}>Kiểm tra trùng lặp</Button>}
        </>}
      </div>
      {busy?<p role="status" className="text-sm font-medium">{progress} · Giữ trang này mở.</p>:
        notice?<p role="status" className="text-sm">{notice}</p>:
        !!missing.length && <p className="text-sm text-muted-foreground">AI chỉ soạn cho học sinh chưa có nhận xét trong lớp. Bạn duyệt và gửi từng bản.</p>}
    </section>
    <div className="divide-y rounded-xl border bg-card">
      {visible.map(row=><article key={row.student_id} className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
          <strong>{row.student_name}</strong>
          <p className="mt-1 flex items-center gap-1 text-sm text-muted-foreground">
            {row.status==='published'?<CheckCircle2 className="size-4 text-emerald-600"/>:row.status==='draft'?<FilePenLine className="size-4 text-primary"/>:null}
            {labels[row.status]}</p>
          {!row.actionable && <p className="text-sm text-amber-800">Cần quản trị viên kiểm tra quyền nhận xét.</p>}
          {issues[row.student_id] && <p className="text-sm text-destructive">{issues[row.student_id]}</p>}
          {matches[row.student_id] && <p className="text-sm text-amber-800">{matches[row.student_id]}. Hãy kiểm tra lại.</p>}
          {style[row.student_id] && <p className="text-sm text-muted-foreground">{style[row.student_id]}</p>}
        </div>
        {row.actionable && !busy && <Link href={reviewUrl(row,month)} className="inline-flex min-h-11 items-center text-sm font-semibold text-primary underline underline-offset-4">
          {row.status==='published'?'Xem nhận xét':row.status==='draft'?'Duyệt bản nháp':'Viết nhận xét'}</Link>}
      </article>)}
      {!visible.length && <p className="p-4 text-sm">Không có học sinh ở trạng thái này.</p>}
    </div>
  </>;
}
