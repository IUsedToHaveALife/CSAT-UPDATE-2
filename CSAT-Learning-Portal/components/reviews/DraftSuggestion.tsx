'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { browserModel, reviewFacts, suggestLocalReview } from '@/lib/review-suggestions';
import { SUMMARY_FIELDS, type ReviewSummary, type ReviewScope, type ReviewTagInput } from '@/lib/student-reviews';
import type { ReviewEvidence } from '@/lib/review-knowledge';

type Props = {
  tags: ReviewTagInput[];
  general: string;
  scope: ReviewScope & ReviewSummary & { month_year: string };
  studentId: string;
  classId: string;
  apply: (patch: Partial<ReviewSummary & { general_assessment: string }>) => void;
};

export function DraftSuggestion({ tags, general, apply, scope, studentId, classId }: Props) {
  const [busy, setBusy] = useState(false);
  const [useOJ,setOJ]=useState(false), [useGemini,setGemini]=useState(false);
  const [error,setError]=useState('');
  const [period,setPeriod]=useState<{signature:string; evidence:ReviewEvidence; summary?:ReviewSummary & {general_assessment?:string}; note:string}|null>(null);
  const [draft, setDraft] = useState<{ signature: string; text: string; ai: boolean } | null>(null);
  const facts = reviewFacts(tags);
  const signature = JSON.stringify(facts);
  const current = draft?.signature === signature ? draft : null;
  const periodSignature=JSON.stringify([signature,useOJ,useGemini,studentId,classId,scope.month_year,scope.period_start,scope.session_id,scope.review_period]);
  const result=period?.signature===periodSignature?period:null;
  async function generatePeriod() {
    setBusy(true); setError(''); setPeriod(null);
    try {
      const response=await fetch('/api/tutor/reviews/suggest',{method:'POST',cache:'no-store',
        headers:{'Content-Type':'application/json'},body:JSON.stringify({
          class_id:classId,student_id:studentId,month:scope.month_year,review_period:scope.review_period,
          period_start:scope.period_start,session_id:scope.session_id,use_oj:useOJ,use_gemini:useGemini,
          tags:tags.filter(tag=>tag.level).map(({tag_id,level})=>({tag_id,level})),
        })});
      const body=await response.json();
      if(!response.ok)throw new Error(body.error || 'Chưa đọc được dữ liệu trong kỳ.');
      setPeriod({...body,signature:periodSignature});
    } catch(reason){setError(reason instanceof Error?reason.message:'Chưa đọc được dữ liệu trong kỳ.');}
    finally{setBusy(false);}
  }
  const combined = [general.trim(), current?.text].filter(Boolean).join('\n');
  async function generate() {
    setBusy(true);
    try {
      const result = await suggestLocalReview(tags, browserModel());
      setDraft(result && { ...result, signature });
    } finally {
      setBusy(false);
    }
  }
  return <><details className="space-y-3 rounded-lg border p-3 text-sm">
    <summary className="cursor-pointer font-semibold">Gợi ý theo kỳ và tài liệu tham khảo</summary>
    <p className="text-xs leading-5">Đối chiếu điểm danh, các mức đã ghi nhận và chủ đề buổi học với giáo trình của trung tâm. Gia sư kiểm tra trước khi thêm vào bản nháp.</p>
    <label className="flex items-start gap-2"><input type="checkbox" disabled={busy} checked={useOJ} onChange={event=>setOJ(event.target.checked)}/>Đọc thêm kết quả CSATOJ theo quyền hiện tại</label>
    <label className="flex items-start gap-2"><input type="checkbox" disabled={busy} checked={useGemini} onChange={event=>setGemini(event.target.checked)}/>Dùng Gemini để gợi ý ba ý tóm tắt và nhận xét chung</label>
    {useGemini && <p className="text-xs leading-5">Nếu trung tâm đã bật Gemini, hệ thống gửi số liệu tổng hợp, tên thẻ, mức đánh giá và tài liệu đã duyệt cùng chủ đề rút từ nhận xét đã công bố. Tên học sinh, tên lớp, ghi chú và nội dung gia sư viết được giữ tại Portal.</p>}
    <Button type="button" variant="outline" disabled={busy} onClick={generatePeriod}>{busy?'Đang đối chiếu…':'Đối chiếu dữ liệu'}</Button>
    {error && <p role="alert" className="text-destructive">{error}</p>}
    {result && <div className="space-y-3 [overflow-wrap:anywhere]" role="status">
      {result.note && <p>{result.note}</p>}
      {([['facts','Dữ kiện'],['history','Đối chiếu nhận xét trước'],['references','Tham khảo giáo trình'],['guidance','Hướng dẫn viết']] as const).map(([key,title])=>
        result.evidence[key].length>0 && <div key={key}><strong>{title}</strong><ul className="list-disc pl-5">{result.evidence[key].map((line,i)=><li key={i}>{line}</li>)}</ul></div>)}
      {result.summary && <div className="space-y-3"><strong>Bản nháp Gemini</strong>
        {(Object.keys(SUMMARY_FIELDS) as (keyof ReviewSummary)[]).map(field=>
          result.summary?.[field] && <div key={field}><p className="font-medium">{SUMMARY_FIELDS[field]}</p><p>{result.summary[field]}</p>
            <Button type="button" variant="outline" disabled={!!scope[field].trim()} onClick={()=>apply({[field]:result.summary?.[field]})}>{scope[field].trim()?'Đã có nội dung':'Thêm ý này vào nháp'}</Button>
          </div>)}
        {result.summary.general_assessment && <div>
          <p className="font-medium">Nhận xét chung</p><p>{result.summary.general_assessment}</p>
          <Button type="button" variant="outline" disabled={!!general.trim()}
            onClick={()=>apply({general_assessment:result.summary?.general_assessment})}>
            {general.trim()?'Đã có nội dung':'Thêm nhận xét chung vào nháp'}
          </Button>
        </div>}
      </div>}
      <Button type="button" variant="outline" disabled={general.length+result.evidence.facts.join(' ').length+1>3000}
        onClick={()=>{apply({general_assessment:[general.trim(),result.evidence.facts.join(' ')].filter(Boolean).join('\n')});setPeriod(null);}}>Thêm dữ kiện vào nháp</Button>
    </div>}
  </details>
  <details className="rounded-lg border p-3 text-sm">
    <summary className="cursor-pointer font-semibold">Gợi ý bản nháp trên thiết bị</summary>
    <p className="my-3 text-xs leading-5">Chỉ dùng tên thẻ và mức gia sư đã chọn. Nếu thiết bị chưa có AI, bạn sẽ nhận được bản tổng hợp theo mẫu. Hãy kiểm tra trước khi thêm vào đánh giá chung.</p>
    {!facts.length ? <p className="text-xs text-muted-foreground">Chọn thẻ kiến thức hoặc kỹ năng, mức độ và điền minh chứng để tạo gợi ý.</p>
      : <Button type="button" variant="outline" disabled={busy} onClick={generate}>{busy ? 'Đang soạn…' : 'Tạo gợi ý'}</Button>}
    {current && <div className="mt-3 space-y-3" role="status">
      <strong>{current.ai ? 'Bản nháp do AI gợi ý' : 'Bản nháp theo mẫu'}</strong>
      <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{current.text}</p>
      {combined.length > 3000 && <p>Đánh giá chung sẽ vượt 3.000 ký tự. Hãy rút gọn trước khi thêm.</p>}
      <Button type="button" variant="outline" disabled={busy || combined.length > 3000} onClick={() => {
        apply({ general_assessment: combined });
        setDraft(null);
      }}>Thêm vào đánh giá chung</Button>
    </div>}
  </details></>;
}
