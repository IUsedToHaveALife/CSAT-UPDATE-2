// Credit a standalone retry only if it belongs to one active assignment.
export type Assignment={start:number;due:number;late:boolean;contests:number[];exempt:number[];optional:number[]};
type Submission={problem_id:number;contest_id:number|null;submitted_at:string;submission_id:number};
export function homeworkLedger<T extends Submission>(batches:Assignment[],catalog:Map<number,number[]>,attempts:T[],now:number){
 const sources=new Map<number,{batch:Assignment;contest:number}[]>();
 const rows=new Map<Assignment,Map<number,T[]>>();
 for(const batch of batches){
   rows.set(batch,new Map());
   for(const contest of new Set(batch.contests)){
     for(const id of new Set(catalog.get(contest))){
       if(batch.exempt.includes(id))continue;
       const set=sources.get(id)??[];
       set.push({batch,contest});sources.set(id,set);
     }
   }
 }
 for(const s of attempts){
   const at=Date.parse(s.submitted_at);
   if(!Number.isFinite(at)||at>now)continue;
   const eligible=(sources.get(s.problem_id)??[]).filter(({batch,contest})=>
     at>=batch.start&&(at<=batch.due||batch.late)&&(s.contest_id===null||s.contest_id===contest));
   if(eligible.length!==1)continue;
   const {batch,contest}=eligible[0],result=rows.get(batch)!;
   const list=result.get(contest)??[];
   list.push(s);result.set(contest,list);
 }
 for(const group of rows.values())for(const list of group.values())
   list.sort((a,b)=>Date.parse(a.submitted_at)-Date.parse(b.submitted_at)||a.submission_id-b.submission_id);
 return rows;
}
