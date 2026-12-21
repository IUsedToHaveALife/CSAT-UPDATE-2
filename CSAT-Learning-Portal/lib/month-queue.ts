import type {MonthlyRow} from './learning';
import type {StudentReview} from './student-reviews';

export function pendingAfter(rows: MonthlyRow[], studentId?: string) {
  const index = rows.findIndex(row => row.student_id === studentId);
  const ordered = index < 0 ? rows : [...rows.slice(index+1), ...rows.slice(0,index)];
  return ordered.find(row => row.actionable && row.status !== 'published');
}

export function reviewUrl(row: MonthlyRow, month: string) {
  return '/tutor/classes/'+row.class_id+'/students/'+row.student_id+'/review?month='+month;
}

export async function monthRows(classId:string, month:string, signal?:AbortSignal):Promise<MonthlyRow[]> {
  const params = new URLSearchParams({class_id:classId,month});
  const response = await fetch('/api/learning?'+params,{cache:'no-store',signal});
  const data = await response.json();
  if (!response.ok || data.class?.class_id!==classId || !Array.isArray(data.queue))
    throw Error(data.error || 'Không tải được danh sách lớp.');
  return data.queue.filter((r:MonthlyRow)=>r.class_id===classId);
}

export async function existingMonth(row:MonthlyRow,month:string,signal:AbortSignal) {
  const params=new URLSearchParams({class_id:row.class_id,student_id:row.student_id,month,review_period:'month'});
  const response=await fetch('/api/tutor/reviews?'+params,{cache:'no-store',signal});
  const data=await response.json();
  if (!response.ok || !Array.isArray(data.reviews)) throw Error(data.error || 'Chưa kiểm tra được nhận xét.');
  return (data.reviews as StudentReview[]).find(r=>r.class_id===row.class_id && r.student_id===row.student_id &&
    r.month_year===month && r.review_period==='month');
}

export async function createMonthDraft(row:MonthlyRow,month:string,signal:AbortSignal) {
  if (!row.actionable || row.status!=='missing' || row.review_id) throw Error('Học sinh đã có nhận xét hoặc cần kiểm tra quyền.');
  const previous=await existingMonth(row,month,signal);
  if(previous) return {review:previous,created:false};
  const base={class_id:row.class_id,student_id:row.student_id,review_period:'month',period_start:null,session_id:null,tags:[]};
  const headers={'Content-Type':'application/json'};
  const suggestion=await fetch('/api/tutor/reviews/suggest',{method:'POST',signal,headers,
    body:JSON.stringify({...base,month,action:'suggest',notes:'',use_oj:true,use_gemini:false})});
  const result=await suggestion.json();
  if(!suggestion.ok || !result.text?.trim()) throw Error(result.error || 'AI chưa tạo được bản nháp.');
  signal.throwIfAborted();
  // A new ID and null version make this insert-only even if another tab saved during inference.
  const review_id=crypto.randomUUID();
  const response=await fetch('/api/tutor/reviews',{method:'POST',headers,signal,
    body:JSON.stringify({...base,review_id,month_year:month,review_status:'draft',expected_updated_at:null,
      general_assessment:result.text,review_context:'',learning_attitude:'',logical_thinking:'',
      summary_done:'',summary_blocker:'',summary_next:''})});
  const saved=await response.json();
  if(!response.ok || saved.review?.review_status!=='draft' || saved.review.review_id!==review_id)
    throw Error(saved.error || 'Chưa xác nhận được bản nháp. Hãy tải lại danh sách.');
  return {review:saved.review as StudentReview,created:true};
}

// Only strip standalone statistics. Keep mixed sentences such as "Con có mặt 2/3 buổi và tự tìm lỗi".
function prose(text:string) {
  const statistic=/^(?:(?:trên oj,? )?con (?:đã )?(?:có mặt (?:\d+\s*\/\s*\d+|đầy đủ trong \d+) buổi(?: đã điểm danh)?|chưa tham gia buổi nào trong \d+ buổi đã điểm danh|(?:làm đúng|nộp) \d+\s*\/\s*\d+ bài(?: tập)?(?: về nhà| trên lớp| trong phần luyện tập trên lớp)?(?: của lớp)?(?: trên oj)?(?: trong (?:tháng|kỳ) này)?|nộp đủ bài về nhà của lớp)|hệ thống chưa ghi nhận bài nào đúng trong \d+ bài về nhà của lớp)$/iu;
  return text.normalize('NFC').toLowerCase().split(/[.!?…\n]+/).map(s=>s.trim().replace(/\s+/g,' '))
    .filter(s=>s&&!statistic.test(s)).join(' ').match(/[\p{L}\p{N}]+/gu)??[];
}

export function reviewMatch(a:string,b:string) {
  const x=prose(a),y=prose(b);
  if(!x.length||!y.length)return null;
  if(x.join(' ')===y.join(' '))return 'Trùng phần lời';
  if(Math.min(x.length,y.length)<9)return null;
  const phrases=(list:string[])=>list.slice(8).map((_,i)=>list.slice(i,i+9).join(' '));
  const shared=new Set(phrases(x));
  if(phrases(y).some(phrase=>shared.has(phrase)))return 'Chung một cụm từ dài';
  const pairs=(list:string[])=>new Set(list.slice(1).map((word,i)=>list[i]+' '+word));
  const left=pairs(x),right=pairs(y);
  let common=0;
  for(const item of left)if(right.has(item))common++;
  return 2*common/(left.size+right.size)>=0.8?'Lời nhận xét gần giống nhau':null;
}

export function similarReviews(a:string,b:string) {
  return reviewMatch(a,b)!==null;
}
