const assert=require('node:assert/strict');
async function verify({db,desk,teaching,studentAdmin,as,id,value}){
 const day=await value(db,"select (now() at time zone 'Asia/Ho_Chi_Minh')::date::text");
 const after=n=>new Date(Date.parse(day)+n*86400000).toISOString().slice(0,10);
 const room=id(31),month=day.slice(0,7),reason='Đối chiếu trên dữ liệu thử';
 const query=async(sql,args=[])=>{await db.exec('reset role');return value(db,sql,args)};
 async function submit(service,input,tutor=false){
   input={reason,...input};
   const send=(op,token)=>service.handle({op,input:structuredClone(input),month,token},tutor);
   const v=await send('preview');
   assert.deepEqual(v.blocked,[]);
   assert.ok(v.token);
   await assert.rejects(send('confirm','stale'));
   await send('confirm',v.token);
   console.log('OK',input.kind,tutor?'tutor':'admin');
   return v;
 }
 const view=await desk.handle({op:'read',room,month},true);
 assert.ok(view.sessions.every(s=>s.room===room&&!('rate' in s)));
 assert.ok(view.sessions.every(s=>!s.roster.length));
 const move={kind:'move',id:id(47),scope:'selected',ids:[id(47),id(60)],setTime:true,start:'09:00',finish:'10:30',content:'Lịch mới'};
 await assert.rejects(desk.handle({op:'preview',input:move,month},true));
 await assert.rejects(desk.handle({op:'preview',input:{...move,ids:[id(47),id(48)]},month}));
 await submit(desk,move);
 assert.equal(await query("select count(*)::int from sessions where planned_content='Lịch mới' and start_time='09:00'"),2);
 const makeup={kind:'makeup',id:id(45),people:[id(12)],day:after(5),start:'13:00',finish:'14:30',content:'Buổi bù',rate:1,fees:{[id(12)]:1}};
 for(const kind of ['makeup','join'])for(const op of ['preview','confirm'])
   await assert.rejects(desk.handle({op,month,input:{...makeup,kind,reason},token:'stale'},true));
 await submit(desk,{kind:'cancel',id:id(47),scope:'matching',from:day,to:after(10)},true);
 assert.equal(await query("select count(*)::int from sessions where class_id=$1 and status='cancelled'",[room]),2);
 await submit(desk,{kind:'cancel',id:id(48),scope:'one'});
 const mark={kind:'mark',room,session:id(46),marks:[{session_id:id(46),student_id:id(12),status:'attended',notes:'Bài mẫu'}]};
 await assert.rejects(teaching.handle({op:'preview',input:{...mark,reason,room:id(30)}}));
 await submit(teaching,mark);
 for(const tutor of [true,false]){
   const date=after(tutor?10:11),weekday=new Date(date).getUTCDay();
   await submit(teaching,{kind:'extend',room,date,until:date,slots:[{weekday,start:'10:15',finish:'11:15'}]},tutor);
   assert.equal(await query("select count(*)::int from sessions where class_id=$1 and date=$2 and start_time='10:15'",[room,date]),1);
 }
 const info=async()=>value(db,"select lesson_content($1,jsonb_build_object('sid',$2::uuid))",[room,id(46)]);
 await as(db,'tutor');
 const {seq,revision,course}=await info();
 const content={seq,revision,course,mode:'outside',items:{},topics:[],reason};
 const lesson=()=>value(db,"select pg_temp.portal_lesson($1,$2,$3)",[room,id(46),JSON.stringify(content)]);
 await lesson();
 assert.equal((await info()).mode,'outside');
 await assert.rejects(lesson());
 assert.equal(await query('select notes from session_attendance where session_id=$1',[id(46)]),'Bài mẫu');
 console.log('OK lesson');
 const family=await query("select jsonb_build_object('mode','link','parentId',parent_id,'revision',revision,'phone',phone) from parent_accounts limit 1");
 const data={op:'profile',fields:{name:'Học sinh thử',date_of_birth:'2015-01-25'},family:{...family,reason}};
 const {student}=await studentAdmin.handle(data);
 assert.equal(await query('select parent_id from parent_student_links where student_id=$1',[student]),family.parentId);
 await assert.rejects(studentAdmin.handle(data),/đã có/);
 console.log('OK create');
 for(const kind of ['enroll','leave']){
   const source=kind==='enroll'?null:await query("select enrollment_id from class_enrollments where student_id=$1 and class_id=$2 and left_on is null",[student,room]);
   const input={kind,student,date:day,reason,source,target:kind==='enroll'?room:null,fee:75000};
   const {token}=await studentAdmin.handle({op:'preview',input});
   await assert.rejects(studentAdmin.handle({op:'change',input,confirm:'stale'}));
   await studentAdmin.handle({op:'change',input,confirm:token});
   assert.equal(await query("select count(*)::int from class_enrollments where student_id=$1 and class_id=$2 and left_on is null",[student,room]),kind==='enroll'?1:0);
   console.log('OK',kind);
 }
}
module.exports={verify};
