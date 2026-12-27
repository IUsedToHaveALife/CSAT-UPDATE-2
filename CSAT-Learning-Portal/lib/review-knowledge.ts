import 'server-only';
import { readdirSync, readFileSync, lstatSync } from 'node:fs';
import { join } from 'node:path';
import catalog from './learning-curriculum-20260922.json';
import { normalizeReviewSearch, type ReviewScope } from '@/lib/student-reviews';

function words(text: string) {
  return normalizeReviewSearch(text).match(/[a-z0-9]{2,}/g) ?? [];
}

// BM25 on the approved Portal curriculum. Free-text queries never leave this module.
const curriculum = catalog.flatMap(program => program.stages.flatMap(stage => stage.lessons.map(lesson => {
  const counts = new Map<string,number>();
  const tokens = words([lesson.title, lesson.title, lesson.description].join(' '));
  for (const term of tokens) counts.set(term,(counts.get(term) ?? 0)+1);
  return {counts, length: tokens.length, label: lesson.code + ' · ' + lesson.title + ' — ' + lesson.description};
})));
// Only reviewed Markdown is placed here. Never index uploads, symlinks or student records.
function centreDocuments() {
  const dir=join(process.cwd(),'review-knowledge');
  const docs: typeof curriculum=[];
  try {
    if(lstatSync(dir).isSymbolicLink())return docs;
    for(const file of readdirSync(dir).sort().filter(n=>/^[\p{L}\p{N} _.()-]+\.md$/iu.test(n)).slice(0,64)){
      try {
        const path=join(dir,file), stat=lstatSync(path);
        if(!stat.isFile()||stat.size>128*1024)continue;
        const text=readFileSync(path,'utf8').replace(/\r/g,'');
        const title=text.match(/^# (.+)$/m)?.[1]?.trim()||file.slice(0,-3);
        const sections=text.split(/^### /m);
        for(const section of (sections.length>1?sections.slice(1):[text]).slice(0,80)){
          const [heading,...rest]=section.trim().split('\n');
          const label=[title,heading,rest.join(' ').trim()].filter(Boolean).join(' · ').slice(0,780);
          if(!heading||/@|https?:|(?:\d[ .+-]*){8}/i.test(label))continue;
          const tokens=words(heading+' '+heading+' '+label);
          const counts=new Map<string,number>();
          for(const term of tokens)counts.set(term,(counts.get(term)??0)+1);
          docs.push({counts,length:tokens.length,label});
        }
      } catch { continue; }
    }
  } catch { /* Keep the built-in curriculum available if the directory is absent. */ }
  return docs;
}

// Only fixed vocabulary leaves the Portal. Past text is evidence of a prior observation,
// never an assertion that the same condition still holds today.
export function historyTopics(row:Record<string,unknown>) {
  const fields={summary_done:'Đã làm được',summary_blocker:'Khó khăn',summary_next:'Dặn dò',
    general_assessment:'Nhận xét chung',learning_attitude:'Thái độ',logical_thinking:'Tư duy'};
  const concepts=['vòng lặp','điều kiện dừng','rẽ nhánh','mảng','chỉ số','xâu','chuỗi','số nguyên',
    'tràn số','đệ quy','sắp xếp','tìm kiếm','đồ thị','quy hoạch động','kiểm thử','trường hợp biên',
    'đọc đề','tự kiểm tra','bài về nhà','buổi đã nghỉ','thời gian','độ phức tạp','Python','C++',
    ...catalog.flatMap(p=>p.stages.flatMap(s=>s.lessons.map(l=>l.title)))];
  return Object.entries(fields).flatMap(([field,label])=>{
    const value=row[field];
    if(typeof value!=='string')return [];
    const text=' '+normalizeReviewSearch(value).replace(/[^a-z0-9+]+/g,' ')+' ';
    const matched=concepts.filter(t=>text.includes(' '+normalizeReviewSearch(t)+' ')).slice(0,4);
    return matched.length?[label+' kỳ trước có nhắc đến '+matched.join(', ')]:[];
  });
}

export function reviewReferences(query: string) {
const documents=[...curriculum,...centreDocuments()];
const avg = documents.reduce((sum, doc) => sum + doc.length,0) / documents.length;
const freq = new Map<string,number>();
for (const doc of documents) for (const term of doc.counts.keys()) freq.set(term,(freq.get(term) ?? 0)+1);

  const terms = new Set(words(query.slice(0,4000)));
  const ranked = documents.map(doc => {
    let score=0;
    for(const [term, tf] of doc.counts) if(terms.has(term)) {
      const df=freq.get(term)!;
      score += Math.log(1+(documents.length-df+0.5)/(df+0.5))*tf*2.5/(tf+1.5*(0.25+0.75*doc.length/avg));
    }
    return {score,label:doc.label};
  }).sort((a,b)=>b.score-a.score);
  return ranked.filter(doc=>doc.score>0 && doc.score>=0.35*ranked[0].score).slice(0,2).map(doc=>doc.label);
}

export const shiftDay = (day:string, n:number) => new Date(Date.parse(day) + n*86400000).toISOString().slice(0,10);
export function reviewRange(scope:ReviewScope & {month:string}, today:string) {
  const start = scope.period_start ?? scope.month+'-01';
  const monthEnd = shiftDay(shiftDay(start,31).slice(0,7)+'-01',-1);
  const last = scope.review_period==='month' ? monthEnd : shiftDay(start,scope.review_period==='week'?6:0);
  const end = last>today ? today : last;
  const days = 1+(Date.parse(end)-Date.parse(start))/86400000;
  const previousEnd = shiftDay(start,-1);
  const previousStart = scope.review_period==='month' ? previousEnd.slice(0,7)+'-01' : shiftDay(start,-days);
  return { start, end, previousStart, previousEnd, days };
}

export type AttendanceEvidence = {present:number; absent:number; groupPresent:number; groupTotal:number; current?:string};
export function attendanceFacts(data:AttendanceEvidence, session:boolean) {
  const facts:string[]=[], guidance:string[]=[];
  if(data.current)facts.push(data.current==='attended'?'Có mặt trong buổi này.':'Vắng trong buổi này.');
  const total=data.present+data.absent;
  if(total) facts.push('Có mặt '+data.present+'/'+total+(session?' buổi gần nhất đã điểm danh.':' buổi đã điểm danh trong kỳ.'));
  if(data.absent)guidance.push('Nếu con vắng, đề nghị xem lại bài đã nghỉ trước khi làm bài mới. Không suy đoán lý do.');
  if(data.groupTotal>=5)facts.push('Tỉ lệ có mặt của lớp trong cùng các buổi là '+Math.round(100*data.groupPresent/data.groupTotal)+'%.');
  return {facts,guidance};
}

export type ReviewEvidence={facts:string[]; references:string[]; guidance:string[]; history:string[]};
export function reviewPrompt(evidence:ReviewEvidence) {
  return [
    'Viết nháp nhận xét tiếng Việt cho phụ huynh. Gọi học sinh là con. Không nêu danh tính, không xưng thầy cô.',
    'Trả JSON gồm summary_done, summary_blocker, summary_next (tối đa 240 ký tự mỗi ý) và general_assessment (nhận xét chung tối đa 3 câu, 720 ký tự). Không lặp nguyên ba ý. Chỉ dùng dữ liệu kỳ trước để so sánh khi có căn cứ.',
    'Một việc con làm được, một khó khăn và một việc cụ thể trước buổi tới. Thiếu minh chứng thì để trống ý đó.',
    'Không suy ra năng lực từ điểm danh, không kết luận tiến bộ từ số lượt, không lấy mục tiêu hoặc tài liệu làm thành tích.',
    'Dữ kiện hiện tại', ...evidence.facts,
    'Mức đã ghi nhận trước đây, chỉ để đối chiếu', ...evidence.history,
    'Tài liệu tham khảo của trung tâm', ...evidence.references,
    'Hướng dẫn viết', ...evidence.guidance,
  ].join('\n');
}
