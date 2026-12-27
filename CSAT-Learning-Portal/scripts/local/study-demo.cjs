// Build reproducible, synthetic course snapshots in a disposable PGlite instance.
const {localPortalDB,as,id,value}=require('../../database/tests/portal-upgrade-helper.cjs');
const {writeFileSync}=require('node:fs');
async function build(){
 const db=await localPortalDB();
 try{
  await as(db);
  const room=id(30);
  const call=input=>value(db,'select class_course($1,$2)',[room,input]);
  const before=await call({action:'read'});
  const course=await call({action:'configure',code:'A1',type:'Thông thường',reason:'Lớp minh họa',revision:before.revision});
  await db.exec('reset role');
  await db.query("update csat_internal.class_courses set started='2026-11-01' where id=$1",[course.id]);
  const state=()=>value(db,'select csat_internal.course_state(h) from csat_internal.class_courses h where id=$1',[course.id]);
  const {items}=await state();
  const lessons=items.map(x=>({module:x.module,num:x.num,title:x.title,goals:x.goals||[]}));
  const snapshots=[];
  for(const [done,exempt,review] of [[16,0,false],[12,0,false],[7,0,false],[12,7,false],[25,0,false],[25,0,true],[0,0,false]]){
   await db.exec('begin');
   const event=(target,action,payload)=>db.query('insert into csat_internal.course_events(course,target,action,payload,actor) values($1,$2,$3,$4,$5)',[course.id,target,action,payload,id(1)]);
   const dates=[];
   for(let i=0;i<(done?12:2);i++){
    const sid=id(9100+i),day='2026-'+(i<6?'11':'12')+'-'+(10+2*(i%6));
    await db.query("insert into sessions(session_id,class_id,date,start_time,end_time,status,csat_fee_snapshot,tutor_id_snapshot) values($1,$2,$3,'07:00','08:00','completed',30000,$4)",[sid,room,day,id(20)]);
    const marks={};
    for(let j=Math.floor(done*i/12);j<Math.floor(done*(i+1)/12);j++){marks[items[j].key]='done';dates.push(day)}
    if(i===11&&done+exempt<25)marks[items[done].key]='started';
    await event('s:'+sid,'record',{mode:Object.keys(marks).length?'teach':'review',items:marks});
   }
   for(const x of items.slice(25-exempt))await event('w:'+x.key,'approve',{reason:'Đã kiểm tra đầu vào'});
   if(review)await event('phase','review',{});
   const {stats}=await state();
   if(stats.d!==done||stats.waived!==exempt||stats.missing)throw Error(JSON.stringify(stats));
   snapshots.push({dates,done,exempt,review,percent:stats.percent,pace:stats.pace});
   await db.exec('rollback');
  }
  writeFileSync(require('node:path').resolve(__dirname,'../../lib/study-demo.json'),JSON.stringify({lessons,snapshots},null,2)+'\n');
 }finally{await db.close()}
}
build();
