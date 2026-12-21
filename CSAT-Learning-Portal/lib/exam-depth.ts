import {z} from 'zod';
import type {Evidence} from './oj-mastery';
import type {Exam} from './learning-progress';
import type {ExamGoal} from './exam-settings';

const round=(v:number)=>Math.round(v*100)/100;
const sum=(a:number[])=>a.reduce((n,x)=>n+x,0);
const median=(a:number[])=>{
 const values=[...a].sort((a,b)=>a-b),m=Math.floor(a.length/2);
 return values.length?round((values[m]+values[Math.floor((values.length-1)/2)])/2):null;
};

// Ordered stages share the reading time. Each later stage builds on the preceding one.
export const practice=[
 {topic:'A03',codes:['examqa1'],name:'Chọn số lớn hơn',method:'So sánh hai giá trị',cost:'O(1)',
  stages:['So sánh hai số dương','Xử lý số âm và hai số bằng nhau','Kiểm tra biên ±10⁹'],minutes:[7,5,6],hours:[1,1,2]},
 {topic:'A04',codes:['examqa2'],name:'Cộng cả dãy',method:'Duyệt và cộng dồn',cost:'O(n)',
  stages:['Cộng dãy số dương','Cộng đúng cả số âm và số 0','Dùng kiểu đủ lớn cho tổng'],minutes:[10,8,12],hours:[1,2,3]},
 {topic:'A05',codes:['examqa3'],name:'Khoảng cách lớn nhất',method:'Tìm cực trị trong một lượt duyệt',cost:'O(n)',
  stages:['Tìm hiệu lớn nhất trên dãy ngắn','Khởi tạo cực trị khi toàn số âm','Duyệt hết dãy và kiểm tra biên'],minutes:[12,12,18],hours:[2,2,4]}
];
export const bank=[
 {format:'specialized',points:[3,4,3]}, {format:'competition',points:[4,6,10]}
];
const weights=[.3,.3,.4];
const limits=['Số dương ≤ 100','|aᵢ| ≤ 100','|aᵢ| ≤ 10⁹'];
const text=z.string().trim().min(1).max(160);
const stageSchema=z.strictObject({name:text,limit:text,weight:z.number().int().positive().max(100),
  minutes:z.number().int().positive().max(480),hours:z.number().positive().max(100),level:z.enum(['Cơ bản','Vận dụng','Nâng cao'])});
export const examBank=z.array(z.strictObject({
 school:text,source:text,version:text,format:z.enum(['specialized','competition']),
 tasks:z.array(z.strictObject({topic:z.string().regex(/^[A-D]\d{2}$/),points:z.number().positive(),target:z.number().int().positive(),
   name:text,method:text,cost:text,codes:z.array(z.string().regex(/^[a-zA-Z0-9_]{1,64}$/)).min(1).max(100),
   stages:z.array(stageSchema).min(1).max(32).refine(s=>sum(s.map(t=>t.weight))===100)
 })).min(1).max(30)
}).refine(s=>{
 const codes=s.tasks.flatMap(t=>t.codes);
 return new Set(codes).size===codes.length;
})).max(200);
export type Bank=z.infer<typeof examBank>;
function template(body:Exam){
 const spec=bank.find(b=>b.format===body.format);
 if(!spec||body.source!=='Đề giả lập CSAT'||body.version!=='Mẫu 01')return;
 return practice.map((task,i)=>({...task,target:800,points:spec.points[i],
   stages:task.stages.map((name,j)=>({name,minutes:task.minutes[j],hours:task.hours[j],weight:Math.round(weights[j]*100),
     level:['Cơ bản','Vận dụng','Nâng cao'][j],limit:limits[j]+(i===0?' · 2 số':j===2?' · n ≤ 1000':' · n ≤ 10')}))}));
}
export function breakdown(body:Exam,rows:Evidence[],priors:(number|null)[],library:Bank=[]){
 const matches=library.filter(r=>r.format===body.format&&r.school===body.school&&r.source===body.source&&r.version===body.version);
 if(matches.length>1)return;
 const tasks=matches[0]?.tasks??template(body);
 if(!tasks||body.parts.length!==tasks.length||
    !body.parts.every((p,i)=>p.code===tasks[i].topic&&p.points===tasks[i].points&&p.target===tasks[i].target&&!p.requires?.length))return;
 return tasks.map((task,i)=>{
   const prior=priors[i],relevant=rows.filter(r=>r.difficulty===task.target&&r.tags.includes(task.topic));
   const mapped=relevant.filter(r=>r.exam&&task.codes.includes(r.exam.code)&&r.exam.groups.length===task.stages.length&&
      r.exam.groups.every((g,j)=>g.batch===j+1&&g.possible===task.stages[j].weight));
   const solo=mapped.filter(r=>r.help==='solo');
   const stages=task.stages.map(({name,limit,weight,minutes,hours,level},j)=>{
     const groups=solo.map(r=>r.exam!.groups[j]);
     const ratio=sum(groups.map(g=>g.earned/g.possible));
     // Four topic-equivalent observations regularize small samples.
     const p=prior===null?null:(4*prior+ratio)/(4+groups.length);
     const times=groups.flatMap(g=>g.seconds&&g.seconds>=60&&g.earned===g.possible?[g.seconds/60]:[]);
     const points=body.parts[i].points*weight/100;
     return {name,batch:j+1,points,p,minutes,hours,level,measured:times.length>=3?median(times):null,
       limit,samples:groups.length,
       observed:mapped.map(r=>r.exam!.groups[j]).map(g=>({earned:g.earned,possible:g.possible,verdict:g.verdict,seconds:g.seconds}))};
   });
   return {name:task.name,code:task.codes.find(c=>!mapped.some(r=>r.exam?.code===c&&r.solved))??task.codes[0],topic:task.topic,method:task.method,cost:task.cost,stages,
      count:relevant.length,solved:relevant.filter(r=>r.solved).length,
      estimate:stages.some(s=>s.p===null)?null:sum(stages.map(s=>s.p!*s.points))};
 });
}
type Parts=NonNullable<ReturnType<typeof breakdown>>;
export function diagnose(rows:Evidence[]){
 const count=(test:(r:Evidence)=>boolean)=>rows.filter(test).length;
 const errors=(v:string)=>count(r=>!!r.exam?.errors.includes(v));
 const solved=count(r=>r.solved),fixed=count(r=>r.solved&&r.wrong>0),wrong=count(r=>r.wrong>0);
 const grouped=rows.filter(r=>r.exam?.groups.length);
 const partial=grouped.filter(r=>r.exam!.groups.some(g=>g.earned>0)&&r.exam!.groups.some(g=>g.earned<g.possible));
 const solo=rows.filter(r=>r.help==='solo');
 const times=solo.flatMap(r=>r.solved&&r.seconds&&r.seconds>=60?[r.seconds/60]:[]);
 const slow=partial.filter(r=>r.exam!.groups.some(g=>['TLE','T'].includes(g.verdict))).length;
 const findings:string[]=[];
 const debugging=rows.flatMap(r=>r.exam?.debug!==undefined?[r.exam.debug/60]:[]);
 const visits=rows.flatMap(r=>r.exam?.longest?[r.exam.longest/60]:[]);
 const switches=sum(rows.map(r=>r.exam?.switches??0));
 const debugNote=debugging.length>=3?' Thời gian sửa trung vị '+median(debugging)?.toLocaleString('vi')+' phút trên '+debugging.length+' bài.':'';
 const strategy=visits.length?'Ghi nhận '+switches+' lần chuyển bài trong cuộc thi. Lượt làm đã kết thúc dài nhất '+round(Math.max(...visits))+' phút.':'Cần nhật ký chuyển bài trong đề thi thử để đánh giá thứ tự làm bài.';
 if(slow)findings.push(slow+' bài đạt một phần và quá thời gian. Kiểm tra độ phức tạp trước khi sửa code.');
 if(errors('WA'))findings.push(errors('WA')+' bài từng sai kết quả. Thử số âm, số 0 và giá trị biên để xác định nguyên nhân.');
 if(errors('CE'))findings.push(errors('CE')+' bài gặp lỗi biên dịch. Kiểm tra cú pháp và kiểu dữ liệu.');
 if(errors('RTE'))findings.push(errors('RTE')+' bài lỗi khi chạy. Kiểm tra chỉ số mảng và phép chia.');
 const assisted=count(r=>r.solved&&!!r.help&&r.help!=='solo');
 if(assisted)findings.push(assisted+' bài đúng có hỗ trợ. Cho làm lại một biến thể độc lập.');
 return {count:rows.length,solved,grouped:grouped.length,findings,
   skills:[
    ['Nhận diện dạng bài',solo.length?solo.filter(r=>r.solved).length+'/'+solo.length+' bài tự làm đúng. Cần bài mới để kiểm tra khả năng nhận diện.':'Chưa xác nhận được mức hỗ trợ.'],
    ['Tư duy thuật toán',grouped.length?partial.length+'/'+grouped.length+' bài có điểm một phần. Xem cách giải trước khi kết luận.':'Chưa có nhóm test để đối chiếu cách giải.'],
    ['Cài đặt',(solved-fixed)+'/'+rows.length+' bài đúng ngay lần đầu trong kỳ.'],
    ['Sửa lỗi',wrong?fixed+'/'+wrong+' bài từng sai đã được sửa đúng.'+debugNote:'Chưa có lần sửa lỗi để đánh giá.'],
    ['Tốc độ',times.length>=3?'Trung vị '+median(times)+' phút trên '+times.length+' bài tự làm đúng.':'Chưa đủ ba bài tự làm đúng có đo thời gian.'],
    ['Chiến thuật thi',strategy]
   ]};
}

// Only consider the next reachable stage in each chain, with a shared budget.
function order(parts:Parts,budget:number,study:boolean){
 const index=parts.map(()=>0),steps=[];
 let used=0;
 for(;;){
   const choices=parts.flatMap((part,i)=>{
     while(study&&part.stages[index[i]]?.p===1)index[i]++;
     const j=index[i],s=part.stages[j];
     if(!s||s.p===null)return [];
     const previous=j?part.stages[j-1].measured:0;
     const cost=study?s.hours:s.measured!==null&&previous!==null&&s.measured>previous?
       Math.ceil(s.measured-previous):s.minutes;
     if(cost+used>budget)return [];
     const value=s.points*(study?1-s.p:s.p);

     return [{i,j,name:s.name,task:part.name,code:part.code,cost,value,rate:value/cost}];
   }).sort((a,b)=>b.rate-a.rate||a.i-b.i);
   if(!choices.length)break;
   const best=choices[0];
   index[best.i]++;
   steps.push({...best,start:used,end:used+best.cost,value:round(best.value)});
   used+=best.cost;
 }
 return steps;
}

export function plan(parts:Parts,goal:ExamGoal,days:number){
 const budget=Math.min(6,Math.floor(Math.max(days,0)*3/7));
 const review=Math.ceil(goal.minutes*.1);
 return {budget,study:order(parts,budget,true),timing:order(parts,goal.minutes-review,false),review};
}

// Fixed seed for reproducible sensitivity analysis. Shared draw within each problem.
export function scenarios(parts:Parts,goal:ExamGoal,factor:number,target:number|null,w=goal.trials.length/10,trial=sum(goal.trials.map(t=>t.score))/10){
 let seed=773;
 const rand=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296};
 const scores=[];
 for(let k=0;k<4000;k++){
   const form=(rand()-.5)*.2,pressure=(rand()-.5)*.2;
   const pace=Math.min(1,factor*(.9+.2*rand()));
   const score=sum(parts.map(part=>{
     const draw=rand(),difficulty=(rand()-.5)*.16;
     return sum(part.stages.map(s=>(rand()<.65?draw:rand())<s.p!+form+pressure+difficulty?s.points:0));
   }))*pace*(1-w)+trial;
   const change=goal.format==='specialized'?((rand()-.5)*2-(rand()-.5)*2)/goal.weight:0;
   scores.push({score:round(score),need:target===null?null:round(Math.max(0,target+change))});
 }
 scores.sort((a,b)=>(a.score-(a.need??0))-(b.score-(b.need??0)));
 return [scores[800],scores[2000],scores[3200]];
}
