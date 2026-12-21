// Local-only adapter: one serialized PGlite queue shared with assignment and account changes.
const fs=require('node:fs');
const {createHmac}=require('node:crypto');
const query=async(db,sql,args=[])=>(await db.query(sql,args)).rows;
function reject(message,status=409){throw Object.assign(new Error(message),{public:true,status})}
function lessons(db,cfg,origin,checkpoint,as,value){
 if(origin!=='https://127.0.0.1:19766')throw Error('Local judge required');
 const sign=data=>createHmac('sha256',cfg.manage).update(JSON.stringify(data)).digest('hex');
 const file=checkpoint+'.lessons';
 let saved={};
 async function restore(){
   if(!fs.existsSync(file))return;
   const {links,signature}=JSON.parse(fs.readFileSync(file,'utf8'));
   if(sign(links)!==signature)throw Error('Invalid lesson checkpoint');
   await db.exec('reset role');
   await db.transaction(async tx=>{
     for(const item of Object.values(links)){
       if(item.session){
         await tx.query(`insert into oj_session_contests(session_id,contest_ids,revision,updated_by) values($1,$2,$3,$4)
           on conflict(session_id) do update set contest_ids=$2,revision=$3,updated_by=$4`,[item.session,item.ids,item.rev,item.actor]);
         await tx.query('delete from csat_internal.oj_contest_groups where session_id=$1',[item.session]);
         for(const g of item.groups)await tx.query('insert into csat_internal.oj_contest_groups values($1,$2,$3)',[item.session,g.contest_id,g.category]);
       }else{
         await tx.query('delete from csat_internal.other_contests where class_id=$1',[item.classId]);
         await tx.query('insert into csat_internal.other_versions values($1,$2) on conflict(class_id) do update set revision=$2',[item.classId,item.rev]);
         await tx.query('insert into csat_internal.other_contests select * from jsonb_populate_recordset(null::csat_internal.other_contests,$1)',[JSON.stringify(item.other)]);
         await tx.query('insert into csat_internal.other_members select * from jsonb_populate_recordset(null::csat_internal.other_members,$1)',[JSON.stringify(item.members)]);
       }
     }
   });
   saved=links;
 }
 async function persist(item){
   await db.exec('reset role');
   if(!item.session){
     item.other=await query(db,'select * from csat_internal.other_contests where class_id=$1',[item.classId]);
     item.members=await query(db,'select m.* from csat_internal.other_members m join csat_internal.other_contests c using(link_id) where class_id=$1',[item.classId]);
   }
   saved[item.session||item.classId]=item;
   fs.writeFileSync(file+'.new',JSON.stringify({links:saved,signature:sign(saved)}),{mode:0o600});
   fs.renameSync(file+'.new',file);
 }
 async function oj(payload){
   const r=await fetch(origin+'/api/csat/v2/connections/catalog/',{method:'POST',redirect:'error',signal:AbortSignal.timeout(12000),
     headers:{'Content-Type':'application/json','X-CSAT-OJ-Instance':cfg.instance,'X-CSAT-Portal-Key':cfg.manage},
     body:JSON.stringify(payload)});
   if(r.status===403)reject('Quyền quản trị, danh sách học sinh hoặc cuộc thi đã thay đổi. Hãy đồng bộ lại với OJ.',403);
   const raw=await r.json();
   if(r.status===422)reject('Kiểm tra lại cấu hình cuộc thi, điểm và giới hạn lượt nộp.',422);
   if(r.status===409)reject('Mã cuộc thi đã tồn tại hoặc dữ liệu vừa thay đổi.');
   if(!r.ok||raw.instance_id!==cfg.instance||raw.api_version!=='csat-portal-v2'||!raw.data)reject('OJ chưa xác nhận. Hãy tải lại danh sách.',503);
   if(raw.data.error)reject(raw.data.error,422);
   return raw.data;
 }
 async function handle(input){
   const {op,classId,session,category,version,choices}=input;
   await as(db,'tutor');
   const tutorId=await value(db,'select current_tutor_id()');
   const actor=await value(db,'select auth.uid()');
   if(!tutorId||!actor)reject('Không có quyền gia sư.',403);
   // This local adapter derives the actor from the authenticated fixture, never the request.
   await db.exec('reset role');
   const classes=await query(db,`select d.owner id,d.name,b.target::int org from csat_internal.oj_directory d
     join csat_internal.oj_edges e on e.org=d.owner and e.role='primary'
     left join csat_internal.oj_bindings b on b.owner=d.owner and b.kind='class' and b.instance=$2
     where e.person=$1 and d.active and d.kind='class' order by d.name`,[tutorId,cfg.instance]);
   const lessons=await query(db,`select s.class_id,s.session_id,s.date::text as "day",left(s.start_time::text,5) as "time",left(s.end_time::text,5) as finish,s.status,
     coalesce(cardinality(m.contest_ids),0) total from sessions s left join oj_session_contests m using(session_id)
     where s.class_id=any($1::uuid[]) and s.status<>'cancelled'
     order by (s.date >= (now() at time zone 'Asia/Ho_Chi_Minh')::date) desc,
     case when s.date >= (now() at time zone 'Asia/Ho_Chi_Minh')::date then s.date end asc,s.date desc,s.start_time`,[classes.map(c=>c.id)]);
   if(op==='schedule')return {classes,lessons};
   const room=classes.find(c=>c.id===classId);
   const lesson=lessons.find(s=>s.session_id===session&&s.class_id===classId);
   if(!room||(!lesson&&session!==null))reject('Buổi học không thuộc lớp đang phụ trách.',403);
   if(op==='attendance'&&lesson){
     await as(db,'tutor');
     const roster=await value(db,'select session_attendance_roster($1)',[session]);
     return {roster,lesson:{session_id:session,class_id:classId,classes:{name:room.name},date:lesson.day,status:lesson.status}};
   }
   if(!room.org)reject('Lớp chưa liên kết với tổ chức trên OJ. Vui lòng liên hệ quản trị viên.');
   const [teacher]=await query(db,`select b.target::int id from csat_internal.oj_bindings b join csat_internal.oj_directory d using(owner,kind)
     where b.owner=$1 and b.kind='tutor' and b.instance=$2 and d.active`,[tutorId,cfg.instance]);
   if(!teacher)reject('Gia sư chưa liên kết tài khoản OJ đang hoạt động.',403);
   await as(db,'tutor');
   const ws=await value(db,"select oj_grants_workspace($1,'')",[classId]);
   const current=ws.sessions.find(s=>s.session_id===session);
   if(session&&!current)reject('Buổi học nằm ngoài danh sách có thể chỉnh sửa.');
   const other=category==='other';
   if(!other&&(!session||!['homework','classwork'].includes(category)))reject('Mục giao bài không hợp lệ.',422);
   await db.exec('reset role');
   const roster=await query(db,`select st.name,st.student_id,a.profile_id::int id,a.grant_revision revision
     from students st left join student_oj_accounts a on st.student_id=a.student_id and a.state='active' and a.instance_id=$3
     where st.is_deleted is not true and
      (case when $2::uuid is null then exists(select from class_students cs where cs.class_id=$1 and cs.student_id=st.student_id and cs.status='active')
       else exists(select from csat_internal.session_roster($2) r where r.student_id=st.student_id) end)
     order by st.student_id`,[classId,other?null:session,cfg.instance]);
   const students=roster.filter(s=>s.id).map(({id,revision})=>({id,revision}));
   const missing=roster.filter(s=>!s.id).map(s=>s.name);
   const scope={tutor:teacher.id,target:room.org,orgs:classes.map(c=>c.org).filter(Boolean),students};
   const ids=other?ws.other_ids:current.contest_ids;
   const rev=other?ws.other_revision:current.revision;
   const groups=current?.contest_groups||[];
   const used=await query(db,`select unnest(m.contest_ids)::int id,s.date::text as "day" from sessions s join oj_session_contests m using(session_id)
     where s.class_id=$1 and s.status<>'cancelled' order by s.date desc`,[classId]);
   const signature=sign([scope,roster,classId,session,category,current,ws.other_ids,ws.other_revision,used]);
   if(!['builder','catalog','create','assign','remove'].includes(op))reject('Thao tác không hợp lệ.',422);
   if(op==='builder'){
     const payload=await oj({...scope,mode:'builder',category});
     if(!Array.isArray(payload.templates)||!Array.isArray(payload.bank))reject('Chưa có kho mẫu.',503);
     return {...payload,versionCatalog:signature,missing,lesson};
   }
   if(op==='catalog'){
     const result=await oj(scope);
     return {...result,lesson,room,missing,version:signature,used,other:ws.other_ids,current};
   }
   if(!['assign','remove','create'].includes(op)||signature!==version)reject('Dữ liệu đã thay đổi. Tải lại trước khi lưu.');
   if(op!=='create'&&(!Array.isArray(choices)||!choices.length||choices.length>20||choices.some(x=>!Number.isSafeInteger(x?.id)||x.id<=0)
       ||new Set(choices.map(x=>x.id)).size!==choices.length))reject('Lựa chọn không hợp lệ.',422);
   let next,labels;
   if(op==='create'){
     if(ids.length>=(other?1000:20))reject('Đã đạt giới hạn cuộc thi của mục này.');
     if(missing.length&&input.confirmMissing!==true)reject('Cần xác nhận danh sách chưa liên kết.');
     const assignAs=input.assignAs;
     if(other?assignAs!=='other':!['classwork','homework'].includes(assignAs))reject('Mục giao bài không hợp lệ.',422);
     const answer=await oj({...scope,mode:'create',category,assignAs,owner:other?classId:session,draft:input.draft});
     if(!Number.isSafeInteger(answer.created)||ids.includes(answer.created))reject('Hãy tải lại danh sách để đối soát.');
     next=[...ids,answer.created];
     labels=[...groups,{contest_id:answer.created,category:assignAs}];
   }else if(op==='assign'){
     if(!students.length)reject('Chưa có học sinh liên kết OJ để nhận bài.');
     if(missing.length&&input.confirmMissing!==true)reject('Cần xác nhận học sinh chưa liên kết.');
     if(choices.some(c=>ids.includes(c.id))||ids.length+choices.length>(other?1000:20))reject('Cuộc thi bị trùng hoặc vượt giới hạn.');
     const first=await oj(scope);
     const picked=choices.map(x=>first.items.find(i=>i.id===x.id&&i.version===x.version));
     if(picked.some(i=>!i||i.reason))reject('Cuộc thi đã thay đổi hoặc không còn phù hợp.');
     if(picked.some(i=>i.scope==='copy')&&input.confirmCopy!==true)reject('Cần xác nhận tạo bản sao riêng.');
     if(picked.some(i=>i.state==='ended'||used.some(u=>u.id===i.id)||ws.other_ids.includes(i.id))&&input.confirmRepeat!==true)
       reject('Cần xác nhận cuộc thi đã giao hoặc đã kết thúc.');
     const verified=await oj({...scope,selected:Object.fromEntries(picked.map(i=>[i.id,i.version]))});
     const added=picked.map(i=>verified.items.find(x=>x.source===i.id)?.id);
     if(added.some(i=>!Number.isSafeInteger(i)||ids.includes(i)))reject('Không xác nhận được cuộc thi.');
     next=[...ids,...added];
     labels=[...groups,...added.map(contest_id=>({contest_id,category}))];
   }else{
     await oj(scope);
     const remove=choices.map(x=>x.id);
     if(!remove.every(id=>ids.includes(id)))reject('Không tìm thấy liên kết cần gỡ.');
     labels=groups.filter(g=>!remove.includes(g.contest_id)||g.category!==category);
     next=ids.filter(id=>!remove.includes(id)||(!other&&labels.some(g=>g.contest_id===id)));
   }
   await as(db,'tutor');
   if(other)await value(db,'select oj_save_other_contests($1,$2,$3)',[classId,next,rev]);
   else await value(db,'select oj_save_session_groups($1,$2,$3,$4)',[session,next,rev,JSON.stringify(labels)]);
   await persist({session:other?null:session,classId,ids:next,groups:labels,rev:rev+1,actor});
   return {ok:true};
 }
 return {handle,restore};
}
module.exports={lessons};
