import type { ModelReport } from '@/lib/student-model';
import { subjects } from '@/lib/learning-progress';

const fmt=(v:number|null)=>v===null?'—':v.toLocaleString('vi-VN',{maximumFractionDigits:2});
const status={above_expected:'Vượt kỳ vọng',below_expected:'Dưới kỳ vọng',as_expected:'Đúng kỳ vọng'};
const difficulty={easy:'Dễ',medium:'Trung bình',hard:'Khó',very_hard:'Rất khó'};
const metric={attempts:'Số lần nộp',afterBest:'Lượt sau mốc tốt nhất',seconds:'Giây đến điểm tốt nhất',burst:'Tỉ lệ nộp dồn'};
export function ModelSummary({report:r,staff=false}:{report:ModelReport;staff?:boolean}){
 return <details open={staff} className={(staff?'rounded-lg border p-4':'parent-card')+' text-sm [overflow-wrap:anywhere]'}>
  <summary className="cursor-pointer font-bold text-base">Năng lực theo mô hình v2 · {r.n}/{r.total} bài có độ khó
   {r.sufficient&&<> · θ = {fmt(r.theta)}</>}</summary>
  <p className="mt-3">Dữ liệu đến {new Date(r.asOf).toLocaleDateString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})}. Điểm θ phản ánh kết quả so với độ khó của bài. Đây là thang năng lực riêng, không quy đổi sang điểm thi.</p>
  {r.sufficient&&r.ci?<div className="my-3 grid gap-3 sm:grid-cols-2">
   <p><strong>Khoảng tin cậy 95%</strong><br/>{fmt(r.ci[0])} đến {fmt(r.ci[1])} · Sai số chuẩn {fmt(r.se)}</p>
   {r.percentile!==null&&<p><strong>Bách phân vị trong nhóm tham chiếu</strong><br/>{fmt(r.percentile)} / 100</p>}
   {r.improved!==null&&<p>{r.improved?'Có bằng chứng tiến bộ so với 4 tuần trước.':'Chưa đủ bằng chứng để kết luận có tiến bộ sau 4 tuần.'}</p>}
   {staff&&r.greater!==null&&<p>Xác suất năng lực cao hơn đối chứng · {fmt(100*r.greater)}% · {r.better?'Đạt':'Chưa đạt'} ngưỡng 90%</p>}
  </div>:<p className="my-3">Chưa đủ dữ liệu để kết luận. Cần ít nhất 8 bài và sai số chuẩn không quá 0,5. Sai số hiện tại · {fmt(r.se)}</p>}
  {r.topics.length>0&&<><h4 className="font-bold mt-4">Chênh lệch giữa kết quả thực tế và kỳ vọng</h4>
   <p>Đơn vị là điểm phần trăm. Chỉ gắn nhãn khi có ít nhất 5 bài và độ lệch năng lực theo chủ đề vượt ngưỡng tin cậy.</p>
   {r.topics.map(t=><div key={t.code} className="flex flex-wrap gap-2 justify-between border-t py-2">
    <span>{subjects[t.code]??t.code} · {t.n} bài</span>
    <strong>{t.n>=5?(t.delta>0?'+':'')+fmt(t.delta):'Cần thêm bài'}
     {t.label==='strong'?' · Thế mạnh':t.label==='weak'?' · Cần củng cố':''}</strong>
    {staff&&<span>δ = {fmt(t.offset)} · Sai số {fmt(t.se)}</span>}
   </div>)}</>}
  {staff&&<details><summary className="cursor-pointer font-semibold py-3">Đối chiếu từng bài</summary>
   {r.problems.map(p=><details key={p.id} className="border-t py-2">
    <summary className="cursor-pointer">{p.id} · {fmt(p.best)}/{fmt(p.max)} điểm · {p.prediction?'Kỳ vọng '+fmt(p.prediction.expected)+(r.sufficient?' · '+status[p.prediction.label]:''):'Chưa đủ căn cứ về độ khó'}</summary>
    <p>Đạt điểm tốt nhất ở lần {p.firstBest}/{p.metrics.attempts} · {p.metrics.afterBest} lượt sau đó · Nộp dồn {fmt(p.metrics.burst*100)}%</p>
    <p>Mốc tăng điểm · {p.milestones.join(', ')} · Thời gian đến mốc tốt nhất (giây) · {fmt(p.metrics.seconds)}</p>
    {p.difficulty&&<p>Nhóm độ khó · {difficulty[p.difficulty]}</p>}
    <p>Độ khó b = {fmt(p.calibration.b)} · Sai số {fmt(p.calibration.se)} · Nhóm tham chiếu {p.calibration.n} người</p>
    {p.calibration.posterior&&<p>Xác suất đạt trọn điểm · {fmt(100*p.calibration.posterior.p)}%</p>}
    {p.calibration.subtasks?.length?<p>Tỉ lệ qua từng phần · {p.calibration.subtasks.map(q=>fmt(100*q)+'%').join(' · ')}</p>:null}
    {p.ranks.map(g=><p key={g.metric}>{metric[g.metric]} · Bách phân vị {fmt(g.percentile)} · Tỉ số so với trung vị {fmt(g.ratio)}</p>)}
   </details>)}
  </details>}
 </details>;
}
