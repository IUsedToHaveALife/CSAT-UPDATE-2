import curriculum from './learning-curriculum-20260922.json';

export const subjects: Record<string,string> = Object.fromEntries(
 curriculum.flatMap(p=>p.stages.flatMap(s=>s.lessons.map(l=>[l.code,l.title])))
);
// Extra OJ topic outside the Portal's 43-lesson catalog.
subjects.C13='Xử lý xâu bằng thuật toán băm';
export const difficulties=[800,1000,1200,1500,1800,2000];
export const targetLabels: Record<number,string> = {
  800:'Cơ bản', 1000:'Vận dụng', 1200:'Nâng cao', 1500:'Chuyên sâu',
  1800:'Thành thạo', 2000:'Thành thạo mở rộng',
};
export const levels={help:'Cần hỗ trợ',growing:'Đang củng cố',solid:'Đã vững',master:'Thành thạo'};
export type Level=keyof typeof levels;
export const verdicts={...levels,unknown:'Chưa đủ dữ liệu'};
export const marks={0:'Cần hướng dẫn',50:'Làm được một phần',80:'Tự làm được',100:'Vận dụng nâng cao'};
export type Mark=keyof typeof marks;
export interface Part {code:string;target:number;points:number;requires?:string[];name?:string}
export type PartCheck={status:'ready'|'practice'|'unknown';weak:string[];effort:number};
export type ExamEvidence={credited:number|null;unknown:number;total:number;checks?:PartCheck[];mastered?:number;requirements?:number};
export interface Exam {library_id?:string;school:string;exam:string;year:number;version:string;source:string;parts:Part[];note:string;
 format?:'specialized'|'competition';due?:string;weight?:number;other?:number;cutoff?:number;benchmark?:string;rules?:string}
type Entry={class_id:string;class_name:string;ref:string;published:boolean;revision:number;recorded_at:string};
export type ExamEntry=Entry & {kind:'exam';body:Exam & ExamEvidence;
 history:{month:string;credited:number|null;unknown:number;note:string}[]|null};
export type Topic=Entry & {kind:'topic';raised?:{from:number;date:string;achievement:Level|null};body:{taught:boolean;target:number;position?:number}};
export type Assessment=Entry & {kind:'assessment';body:{level:Level|'unknown'|null;mark?:Mark|null;reason:string;topic_revision:number};
 history:{at:string;actor:string;level:Level|'unknown'|null;mark?:Mark|null;reason:string;published:boolean}[]|null};
export type ProgressEntry=ExamEntry|Topic|Assessment;
export type NextLesson={date:string;start_time:string;title:string|null;class_name:string};
export type LearningContext={grade:number;months:number;standard:number|null;peer:{
 tier:1|2;week:string;label:'outstanding'|'strong'|'similar'|'support'|'progress'|'above'|'near'|'practice'
}|null};
export type PathNote={tier:1|2|3|4;title:string;detail:string};
export type PeerReport={grade?:number;months?:number;notes:PathNote[];extra?:PathNote};
export type LearningAssessment={
 peer?:PeerReport;
 shadow?:{items:LearningAssessment['items'];topics:Record<string,Suggestion>;source:'rules'|'gemini';reliable:boolean;history:boolean;count:number;recent:number};
 examRefs?:string[];
 exams?:import('./companion-local').ExamCard[];
 family?:NonNullable<Awaited<ReturnType<typeof import('./companion-local').familyUpdate>>>['view'];
 model?:import('./student-model').ModelReport;
 items:{code:string;title:string;detail:string}[];
 source:'gemini'|'rules'|'sample';
 topics:Record<string,Suggestion>;
 asOf:string;
};
export type Progress={entries:ProgressEntry[];next_lesson:NextLesson|null;assessment?:LearningAssessment};
export type Suggestion={needsTarget?:boolean;signal?:'strong'|'weak'|null;probability?:number;level:Level|null;score:number|null;count:number;solved:number;recent:number;previous:number;timed:number;independent:number;advanced:number;passed:number};
