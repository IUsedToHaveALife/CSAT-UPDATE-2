import type {ParentLearningData} from './parent-learning';

export type FeedbackLabel={tone:'good'|'note'|'watch';text:string};
import type {Period} from './growth';
type Session=Pick<ParentLearningData['attendance'][number],'status'|'session_status'|'absence_reason'|'date'|'start_time'> & {session_id?:string;class_name?:string};

export function attendanceLabels(sessions:Session[],periods?:Period[],makeups:string[]=[]):FeedbackLabel[]{
 const [past,current]=periods??[];
 const currentRoom=new Map(current?.lessons?.map(l=>[l.id,l.room]));
 const byRoom=new Map<string,Session[]>();
 for(const s of sessions){
   if(s.session_status==='cancelled'||s.session_status==='scheduled')continue;
   const key=currentRoom.get(s.session_id??'')??s.class_name??'';
   const group=byRoom.get(key)??[];group.push(s);byRoom.set(key,group);
 }
 const all:FeedbackLabel[]=[];
 for(const [room,list] of byRoom){
   const labels=roomLabels(list);
   const before=past?.lessons?.filter(l=>l.room===room)??[],now=current?.lessons?.filter(l=>l.room===room)??[];
   const rate=(items:typeof now)=>items.filter(l=>l.status==='attended').length/items.length;
   if(before.length>=4&&now.length>=4&&[...before,...now].every(l=>!!l.status)&&rate(now)-rate(before)>=.2-1e-9)
     labels.unshift({tone:'good',text:'Chuyên cần hơn cùng kỳ tháng trước'});
   const absent=list.filter(l=>l.session_status==='completed'&&l.status==='absent');
   if(absent.length>=2&&absent.every(l=>l.session_id&&makeups.includes(l.session_id))){
     const frequency=labels.findIndex(l=>l.text.startsWith('Vắng '));
     if(frequency>=0)labels.splice(frequency,1);
     labels.unshift({tone:'good',text:'Đã học bù đủ các buổi nghỉ'});
   }
   for(const l of labels)all.push({...l,text:byRoom.size>1?list[0].class_name+' · '+l.text:l.text});
 }
 return all.sort((a,b)=>Number(b.tone==='watch')-Number(a.tone==='watch')).slice(0,3);
}
function roomLabels(sessions:Session[]):FeedbackLabel[]{
 const rows=sessions.filter(s=>s.session_status!=='cancelled'&&s.session_status!=='scheduled')
   .sort((a,b)=>b.date.localeCompare(a.date)||b.start_time.localeCompare(a.start_time));
 const present=rows.filter(s=>s.status==='attended').length;
 const missed=rows.filter(s=>s.status==='absent');
 if(!present&&!missed.length)return [];
 if(present===rows.length)return [{tone:'good',text:present===1?'Có mặt 1/1 buổi đã ghi nhận':'Đi học đầy đủ'}];
 const labels:FeedbackLabel[]=[];
 // An unrecorded lesson breaks a streak without counting as an absence.
 const latest=rows[0].status;
 let streak=0;
 while(streak<rows.length&&rows[streak].status===latest)streak++;
 if(latest==='absent'&&streak>=2)labels.push({tone:'watch',text:'Vắng '+streak+' buổi liên tiếp'});
 else if(missed.length>=2)labels.push({tone:'watch',text:'Vắng nhiều buổi trong tháng'});
 if(missed.some(s=>s.absence_reason==='unexcused'))labels.push({tone:'watch',text:'Có buổi vắng không phép'});
 else if(missed.length&&missed.every(s=>s.absence_reason==='excused'))labels.push({tone:'note',text:missed.length===1?'Nghỉ có phép':'Các buổi vắng đều có phép'});
 if(latest==='attended'&&rows[streak]?.status==='absent'){
   labels.push({tone:'good',text:streak>=2?'Có mặt '+streak+' buổi liền sau khi nghỉ':'Đã đi học lại sau buổi vắng'});
 }else if(latest==='absent'&&streak===1&&labels.length===0){
   labels.push({tone:'note',text:'Vắng buổi gần nhất'});
 }
 return labels.slice(0,3);
}
