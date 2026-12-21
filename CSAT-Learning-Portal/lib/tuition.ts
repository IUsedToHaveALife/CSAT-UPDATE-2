export type FeeLine={
 date:string;time:string;status:'attended'|'absent'|null;absence:'excused'|'unexcused'|'unknown'|null;
 fee:number|null;amount:number|null;delta?:number|null;billable:boolean
};
export type Invoice={payment_id:string;period:string;month:string|null;class_name:string|null;
 balance:number;amount:number;due:string|null;issued:string|null;lines:FeeLine[]};
export type Tuition={
 today:string;invoices:Invoice[];
 provisional:{month:string;class_name:string;amount:number|null;unknown:number;lines:FeeLine[]}[];
 events:{id:string;payment_id:string;at:string;kind:'receipt'|'refund'|'adjustment'|'reversal';amount:number}[];
};
export type Account={student_id:string;name:string;tuition:Tuition};
export const feeMoney=(v:number)=>v.toLocaleString('vi-VN',{maximumFractionDigits:2})+' ₫';
export const feeDate=(d:string)=>d.split('-').reverse().join('/');
const day=86400000;
export function feePeriod(a:Account,month:string){
 const {invoices,provisional}=a.tuition;
 return {...a,invoices:invoices.filter(i=>!month||i.month===month),
  provisional:provisional.filter(i=>!month||i.month===month),
  older:month?invoices.reduce((sum,i)=>sum+(i.month&&i.month<month?Math.max(i.balance,0):0),0):0};
}
export function feeState(line:FeeLine){
 if(!line.status)return 'Chờ điểm danh';
 if(line.amount===null)return 'Chờ đơn giá';
 if(line.status==='absent'){
   if(line.absence==='excused')return 'Nghỉ có phép';
   if(line.absence==='unexcused')return line.billable?'Nghỉ không phép · tính phí theo lớp':'Nghỉ không phép · không thu';
   return 'Vắng · không thu';
 }
 return line.fee===0?'Có mặt · miễn phí':'Có mặt';
}
export function dueStatus(due:string,today:string){
 const days=(Date.parse(due)-Date.parse(today))/day;
 return days<0?'Quá hạn':days===0?'Đến hạn hôm nay':days<=3?'Sắp đến hạn':'Hạn đóng';
}
export function tuitionMessages(accounts:Account[]){
 const groups=new Map<string,{title:string;time:number;parts:string[];ids:string[];amount:number}>();
 for(const {name,student_id,tuition:{today,invoices,events}} of accounts){
   const start=Date.parse(today+'T00:00:00+07:00')-29*day;
   function add(title:string,time:number,id:string,amount:number,info:string,groupDate?:string){
     const key=title+'|'+(groupDate??Math.floor((time+25200000)/day));
     const g=groups.get(key)??{title,time,parts:[],ids:[],amount:0};
     g.parts.push(name+' · '+info+' · '+feeMoney(amount));
     g.amount+=amount;g.ids.push(student_id+'|'+id);g.time=Math.max(g.time,time);
     groups.set(key,g);
   }
   for(const i of invoices){
     const label=i.period==='Legacy'?'Kỳ cũ':i.period;
     const info=(i.class_name||'Học phí')+' · '+label;
     const issued=Date.parse(i.issued??'');
     if(i.balance>0&&i.due&&dueStatus(i.due,today)!=='Hạn đóng'){
       const stage=dueStatus(i.due,today);
       const date=Date.parse(i.due+'T00:00:00+07:00')+day*(stage==='Quá hạn'?1:stage==='Sắp đến hạn'?-3:0);
       add(stage+' · '+feeDate(i.due),Math.max(date,issued||0),[i.payment_id,stage,i.due,i.balance].join('|'),i.balance,label,i.due);
     }else if(issued>=start&&i.amount>0&&i.balance>0){
       add('Đã chốt học phí',issued,'close'+i.payment_id,i.amount,info);
     }
   }
   for(const e of events){
     const i=invoices.find(x=>x.payment_id===e.payment_id);
     if(!i||Date.parse(e.at)<start)continue;
     const title={receipt:'Đã nhận học phí',refund:'Đã hoàn học phí',adjustment:'Điều chỉnh học phí',reversal:'Điều chỉnh giao dịch'}[e.kind];
     add(title,Date.parse(e.at),e.id,e.kind==='refund'?-e.amount:e.amount,i.class_name||i.period);
   }
 }
 return [...groups.values()].sort((a,b)=>b.time-a.time).map(g=>({
   id:g.ids.sort().join(';'),time:g.time,title:g.title+(g.parts.length>1?' · '+feeMoney(g.amount):''),detail:g.parts.join(' / ')
 }));
}
