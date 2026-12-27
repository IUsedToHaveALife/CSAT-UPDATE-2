import { difficulties, subjects } from './learning-progress';

export {targetLabels} from './learning-progress';
export const targetHints: Record<number,string> = {
  800:'Giải bài áp dụng trực tiếp.',
  1000:'Tự giải bài có thay đổi điều kiện.',
  1200:'Kết hợp nhiều kiến thức để giải bài.',
  1500:'Tìm cách giải phù hợp khi có nhiều ràng buộc.',
  1800:'Tối ưu cách giải cho dữ liệu lớn.',
  2000:'Tối ưu cả thời gian lẫn bộ nhớ và chứng minh cách làm.',
};
export type TargetTask={date?:string;category?:string;id:number;level:number;topics:string[];name:string};
export type Recommendation={target:number;base:number;count:number;examples:Record<number,string>};
export type Suggestions={program:string;partial:boolean;topics:Record<string,Recommendation>};

// Rows are class programs, columns are curriculum parts A, B, C, D.
// A custom class without a graded syllabus starts at direct application.
const defaults: Record<string,number[]>={
  A1:[800,800,800,800], A2:[800,800,800,800], A1B:[1000,800,800,800], A2B:[1000,800,800,800],
  A:[800,800,800,800], AB:[1000,800,800,800], B:[1200,1000,800,800],
  AC:[1000,1000,800,800], BC:[1500,1200,1000,800], ABC:[1200,1000,800,800],
  C:[1500,1200,1000,800], E:[1800,1500,1200,1000], PREVOI:[2000,1800,1500,1500],
  K:[800,800,800,800],
};

export function recommendTopics(program:string,tasks:TargetTask[]){
  const unique=new Map<number,TargetTask|null>();
  for(const t of tasks){
    if(!Number.isSafeInteger(t.id)||t.id<=0||!difficulties.includes(t.level))continue;
    const prev=unique.get(t.id);
    // Conflicting tags or ratings during a read should not change a target.
    if(prev===null)continue;
    if(prev&&(prev.level!==t.level||[...prev.topics].sort().join()!==[...t.topics].sort().join())){
      unique.set(t.id,null);continue;
    }
    unique.set(t.id,t);
  }
  const table=Object.hasOwn(defaults,program)?defaults[program]:defaults.K;
  const result:Record<string,Recommendation>={};
  for(const ref of Object.keys(subjects)){
    const base=table['ABCD'.indexOf(ref[0])]??800;
    const samples=[...unique.values()].filter((t):t is TargetTask=>!!t&&t.topics.includes(ref));
    const examples:Record<number,string>={};
    for(const t of samples)examples[t.level]??=t.name;
    const count=samples.length;
    const median=samples.sort((a,b)=>a.level-b.level)[Math.floor((count-1)/2)];
    const index=difficulties.indexOf(base);
    const step=count>=3?Math.sign(median.level-base):0;
    result[ref]={target:difficulties[index+step],base,count,examples};
  }
  return result;
}
