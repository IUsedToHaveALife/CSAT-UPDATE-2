import type {Work} from './companion';
import type {ParentLearningData} from './parent-learning';

export type FamilyChild=Pick<ParentLearningData,'invoices'|'provisional'>&{
 tuition?:import('./tuition').Tuition;student_id:string;name:string;classes:string[];oj:boolean;
 upcoming:{name:string;date:string;time:string}|null;
 attendance:{total:number;present:number};
 review:{summary:string;month:string}|null;
 lessons:{id:string;date:string;start:string;end:string;name:string;state:'attended'|'absent'|'scheduled'|'completed'}[];
 events:{kind:'review'|'absence';id:string;at:string;name:string;period:string|null;position:number|null}[];
};
export type FamilyData={month:string;today:string;calendar:string;seen:string[];children:FamilyChild[]};
export type Notice={key:string;kind:'review'|'absence'|'homework'|'growth'|'tuition';child:string;title:string;detail:string;href:string;time:number};
export function homeworkSummary(work:Work[],now:number){
 let total=0,left=0,retry=0,uncertain=false;
 const reminders=[];
 for(const w of work){
   if(w.start>now||w.due<now-30*86400000)continue;
   const pending=w.tasks.some(t=>t.state==='unknown'||t.state==='pending');
   const missed=w.tasks.flatMap((t,i)=>t.state==='missing'||t.state==='retry'?[i+1]:[]);
   const toFix=w.tasks.filter(t=>t.state==='retry').length;
   if(w.due>=now){
     retry+=toFix;
     total+=w.tasks.filter(t=>t.state!=='exempt').length;
     left+=missed.length;
     uncertain ||= pending;
   }
   if(missed.length)reminders.push({batch:w.key,due:w.due,start:w.start,overdue:w.due<now,missed,toFix});
 }
 return {total,left,retry,uncertain,reminders};
}

export function homeworkLabel(left:number,retry:number){
 return [left>retry?(left-retry)+' bài chưa nộp':'',retry?retry+' bài cần sửa':''].filter(Boolean).join(' · ')||'Đã hoàn thành';
}

export function fees(children:Pick<FamilyChild,'invoices'|'provisional'>[]){
 const result={charged:0,paid:0,due:0,credit:0,estimate:0,unknown:0};
 for(const c of children){
   for(const item of c.invoices){
     const amount=Number(item.amount),balance=Number(item.balance);
     result.charged+=amount;
     result.paid+=amount-balance;
     result.due+=Math.max(0,balance);
     result.credit+=Math.max(0,-balance);
   }
   for(const row of c.provisional){
     result.estimate+=Number(row.amount??0);
     result.unknown+=Number(row.unknown);
   }
 }
 return result;
}

export function calendarRows(children:FamilyChild[]){
 return children.flatMap((child,i)=>child.lessons.map(l=>({...l,student:child.name,index:i})))
   .sort((a,b)=>a.date.localeCompare(b.date)||a.start.localeCompare(b.start)||a.index-b.index);
}
export function shiftMonth(month:string,delta:number){
 const date=new Date(month+'-01T00:00:00Z');
 date.setUTCMonth(date.getUTCMonth()+delta);
 return date.toISOString().slice(0,7);
}

export function addCalendarDays(day:string,offset:number){
 return new Date(Date.parse(day+'T00:00:00Z')+offset*86400000).toISOString().slice(0,10);
}
export function weekOf(day:string){
 const weekday=(new Date(day+'T00:00:00Z').getUTCDay()+6)%7;
 return Array.from({length:7},(_,i)=>addCalendarDays(day,i-weekday));
}
