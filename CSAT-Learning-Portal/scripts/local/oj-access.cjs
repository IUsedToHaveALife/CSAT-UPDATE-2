// Local PGlite adapter. Call only from the serialized DB queue, after admin authentication.
const fs=require('node:fs');
const {createHash}=require('node:crypto');
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const fail=message=>{throw Object.assign(new Error(message),{public:true})};
const query=async(db,sql,args=[])=>(await db.query(sql,args)).rows;
function access(db,cfg,origin,checkpoint,excluded=new Set()) {
 if(origin!=='https://127.0.0.1:19766')throw Error('Local judge required');
 let jobs=[],dirty=false;
 let latest=null, pending=false, checked=null, lastHash='', lastWarning='';
 async function call(data){
   const r=await fetch(origin+'/api/csat/v2/connections/access/',{
     method:'POST',redirect:'error',signal:AbortSignal.timeout(7000),
     headers:{'Content-Type':'application/json','X-CSAT-Portal-Key':cfg.manage,'X-CSAT-OJ-Instance':cfg.instance},
     body:JSON.stringify(data)});
   const raw=await r.json();
   if(!r.ok||raw.instance_id!==cfg.instance||raw.api_version!=='csat-portal-v2'||!raw.data)throw Error('OJ '+r.status);
   return raw.data;
 }
 async function snapshot(tx=db){
   const rows=(await query(tx,`select d.*,b.target::int id,b.label,b.binding,b.legacy
     from csat_internal.oj_directory d left join csat_internal.oj_bindings b using(owner,kind)
     order by kind,name,owner`)).filter(r=>!excluded.has(r.owner));
   const edges=await query(tx,'select * from csat_internal.oj_edges where person is not null order by org,person,role');
   const owners=new Set(rows.map(r=>r.owner));
   return {rows,edges:edges.filter(e=>owners.has(e.org)&&owners.has(e.person)),version:hash([rows,edges])};
 }
 async function log(tx,actor,event,detail){
   dirty=true;
   await tx.query('insert into csat_internal.oj_access_log(actor,event,detail) values($1,$2,$3)',[actor,event,JSON.stringify(detail)]);
 }
 // PGlite is rebuilt when the demo server restarts. Bind checkpoints to this
 // disposable judge only. Never restore effective rights from a checkpoint.
 async function persist(){
   if(!checkpoint)return;
   const payload=JSON.stringify({instance:cfg.instance,jobs,
     bindings:await query(db,'select * from csat_internal.oj_bindings'),
     secondary:await query(db,'select * from csat_internal.oj_co_teachers'),
     events:await query(db,'select * from csat_internal.oj_access_log order by seq desc limit 300')});
   const signature=require('node:crypto').createHmac('sha256',cfg.manage).update(payload).digest('hex');
   fs.writeFileSync(checkpoint+'.new',JSON.stringify({payload,signature}),{mode:0o600});
   fs.renameSync(checkpoint+'.new',checkpoint);
   dirty=false;
 }
 async function init(actor,restoring=false){
   await db.exec('reset role');
   if(checkpoint&&fs.existsSync(checkpoint)){
     const {payload,signature}=JSON.parse(fs.readFileSync(checkpoint,'utf8'));
     if(require('node:crypto').createHmac('sha256',cfg.manage).update(payload).digest('hex')!==signature)
       throw Error('Invalid local checkpoint');
     const saved=JSON.parse(payload);
     if(saved.instance!==cfg.instance)throw Error('Wrong judge');
     if(saved.bindings.some(b=>b.instance!==cfg.instance))throw Error('Wrong binding');
     await db.transaction(async tx=>{
       jobs=saved.jobs||[];
       if(restoring){
         // The signed directory may be newer than the class dump. Keep the original
         // timestamps and identifiers for unchanged links and the full audit history.
         const bindings=await query(tx,'select * from csat_internal.oj_bindings');
         const secondary=await query(tx,'select * from csat_internal.oj_co_teachers');
         const canonical=rows=>JSON.stringify(rows.map(row=>JSON.stringify(row)).sort());
         const [last]=await query(tx,'select coalesce(max(seq),0) seq from csat_internal.oj_access_log');
         const newer=saved.events.filter(e=>BigInt(e.seq)>BigInt(last.seq));
         if(newer.length){
           await tx.query('insert into csat_internal.oj_access_log overriding system value select * from jsonb_populate_recordset(null::csat_internal.oj_access_log,$1)',[JSON.stringify(newer)]);
           await tx.exec("select setval(pg_get_serial_sequence('csat_internal.oj_access_log','seq'),max(seq)) from csat_internal.oj_access_log");
         }
         if(canonical(bindings)===canonical(saved.bindings)&&canonical(secondary)===canonical(saved.secondary))return;
         await tx.exec('delete from csat_internal.oj_bindings; delete from csat_internal.oj_co_teachers; delete from oj_class_organizations');
       }
       for(const b of saved.bindings){
         await tx.query('insert into csat_internal.oj_bindings select * from jsonb_populate_record(null::csat_internal.oj_bindings,$1)',[JSON.stringify(b)]);
         if(b.kind==='class')await tx.query('insert into oj_class_organizations(class_id,organization_id,updated_by) values($1,$2,$3)',[b.owner,b.target,b.actor]);
       }
       for(const e of saved.secondary)await tx.query('insert into csat_internal.oj_co_teachers values($1,$2)',[e.class_id,e.tutor_id]);
       if(!restoring)for(const e of saved.events.reverse())await tx.query('insert into csat_internal.oj_access_log(recorded_at,actor,event,detail) values($1,$2,$3,$4)',[e.recorded_at,e.actor,e.event,JSON.stringify(e.detail)]);
     });
     return;
   }
   await db.query(`insert into csat_internal.oj_bindings(owner,kind,target,label,legacy,actor,instance)
    select student_id,'student',profile_id,username,grant_revision,$1,instance_id from student_oj_accounts
    where instance_id=$2 and state='active' on conflict(owner) do nothing`,[actor,cfg.instance]);
   await db.query(`insert into csat_internal.oj_bindings(owner,kind,target,label,actor,instance)
    select class_id,'class',organization_id,organization_id::text,updated_by,$1 from oj_class_organizations
    on conflict(owner) do nothing`,[cfg.instance]);
   if((await query(db,'select 1 from csat_internal.oj_bindings where instance<>$1',[cfg.instance])).length)throw Error('Instance mismatch');
 }
 async function batch(s,input,actor){
   const {kind,entries,version,reason}=input;
   if(version!==s.version||!['student','tutor'].includes(kind)||!Array.isArray(entries)||!entries.length||entries.length>100)
     fail('Dữ liệu đã đổi hoặc số dòng ngoài khoảng 1–100.');
   const labels=entries.map(e=>typeof e.label==='string'&&/^[-.a-zA-Z0-9_]{1,150}$/.test(e.label)?e.label:'');
   const {accounts}=await call({op:'batch',kind,labels});
   const waiting=new Set((await query(db,"select student_id from oj_connection_operations where state='pending'")).map(x=>x.student_id));
   const results=entries.map(({owner},i)=>{
     const row=s.rows.find(x=>x.owner===owner&&x.kind===kind),account=accounts[i],label=labels[i];
     const error=!row?'Sai mã hồ sơ':!row.active?'Hồ sơ không hoạt động':!label?'Sai username':
       entries.filter(e=>e.owner===owner).length>1?'Lặp mã hồ sơ':
       !account||account.label!==label?'Không tìm thấy trong phạm vi OJ':
       accounts.filter(a=>a?.id===account.id).length>1?'Lặp tài khoản':
       account.issue==='locked'?'Tài khoản bị khóa':account.issue==='group'?'Thiếu nhóm giáo viên':
       account.issue?'Tài khoản không đủ điều kiện':
       row.id===account.id?'Đã liên kết đúng':row.id?'Cần thay liên kết riêng':
       waiting.has(owner)?'Đang chờ mã kết nối':
       s.rows.some(x=>x.kind!=='class'&&x.id===account.id)?'Đã dùng cho hồ sơ khác':'';
     return {owner,label,name:row?.name||owner,account:account?.name,id:account?.id,error};
   });
   const valid=results.filter(x=>!x.error),token=hash([version,kind,results]);
   if(input.op==='checkBatch')return {results,token};
   if(input.token!==token||!valid.length||!reason?.trim()||reason.length>300)fail('Hãy kiểm tra lại danh sách và lý do.');
   await db.transaction(async tx=>{
     if((await snapshot(tx)).version!==version)fail('Dữ liệu đã thay đổi.');
     for(const r of valid){
       if(kind==='student')await tx.query('delete from student_oj_accounts where student_id=$1',[r.owner]);
       await tx.query('insert into csat_internal.oj_bindings(owner,kind,target,label,actor,instance) values($1,$2,$3,$4,$5,$6)',
         [r.owner,kind,r.id,r.label,actor,cfg.instance]);
       await log(tx,actor,'bind',{owner:r.owner,name:r.name,after:r.label,reason});
     }
   });
   pending=true;
   await persist();
   await tick(true,actor);
   return admin({op:'read'},actor);
 }
 async function planOrg(plan){
   if(!plan||plan.mode==='later')return null;
   const {mode,label,name}=plan;
   if(!['new','existing'].includes(mode)||typeof label!=='string'||!/^[a-z0-9][a-z0-9_-]{1,63}$/.test(label))
     fail('Mã tổ chức cần 2–64 ký tự chữ thường, số, gạch dưới hoặc gạch ngang.');
   if(mode==='new'){
     if(typeof name!=='string'||name.trim().length<2||name.trim().length>128)fail('Tên tổ chức cần 2–128 ký tự.');
     return {mode,label,name:name.trim()};
   }
   const {account}=await call({op:'preview',kind:'class',label});
   if(!account||account.issue||(await snapshot()).rows.some(x=>x.kind==='class'&&x.id===account.id))
     fail('Tổ chức không hợp lệ, đang mở hoặc đã gắn với lớp khác.');
   return {mode,label,id:account.id};
 }
 async function schedule(owner,plan,actor,reason,requestId=require('node:crypto').randomUUID()){
   await db.exec('reset role');
   if(!plan||jobs.some(j=>j.owner===owner)||(await snapshot()).rows.some(r=>r.owner===owner&&r.id))return;
   jobs.push({owner,plan,actor,reason,requestId});
   await persist();
 }
 async function processJobs(){
   for(const j of [...jobs]){
     if(j.error)continue;
     const {plan,owner,actor,reason,requestId}=j;
     const s=await snapshot(),row=s.rows.find(x=>x.owner===owner&&x.kind==='class');
     if(!row||row.id){jobs=jobs.filter(x=>x!==j);await persist();continue}
     const {account}=await call({...plan,op:plan.mode==='new'?'create_org':'preview',kind:'class',requestId});
     if(!account||account.issue||account.label!==plan.label||(plan.id&&plan.id!==account.id)||
        s.rows.some(x=>x.kind==='class'&&x.id===account.id)){
       j.error='Mã đã dùng hoặc tổ chức không còn hợp lệ. Chọn mã khác hoặc liên kết lại.';
     }else{
       await db.transaction(async tx=>{
         await tx.query('insert into oj_class_organizations(class_id,organization_id,updated_by) values($1,$2,$3)',[owner,account.id,actor]);
         await tx.query("insert into csat_internal.oj_bindings(owner,kind,target,label,actor,instance) values($1,'class',$2,$3,$4,$5)",[owner,account.id,account.label,actor,cfg.instance]);
         await log(tx,actor,'organization',{owner,name:row.name,after:account.label,reason});
       });
       jobs=jobs.filter(x=>x!==j);
     }
     await persist();
   }
 }
 async function record(actor,event,detail){
   await db.exec('reset role');
   await log(db,actor,event,detail);
   await persist();
 }
 function payload(s){
   return {rows:s.rows.filter(x=>x.id).map(({kind,owner,id,binding,legacy,active})=>({kind,owner,id,binding,legacy,active})),
     edges:s.edges.map(e=>[e.org,e.person])};
 }
 async function compare(input,s,actor){
   const query=payload(s);
   const audit=await call({op:'inspect',...query});
   if(!Array.isArray(audit.changes)||!Array.isArray(audit.actual))fail('Không đọc được quyền thực tế trên OJ.');
   const token=hash([s.version,audit.changes,audit.issues,audit.manual]);
   if(input.op==='inspect')return {...audit,token,version:s.version,time:Date.now()};
   if(input.token!==token||input.version!==s.version)fail('Quyền đã thay đổi. Hãy kiểm tra lại.');
   if(pending||s.version!==lastHash||Date.now()-checked>60000)fail('Đang chờ OJ xác nhận. Vui lòng thử lại.');
   const scope=input.classId==null?null:s.rows.find(r=>r.kind==='class'&&r.owner===input.classId);
   if(input.classId!=null&&!scope?.id)fail('Lớp chưa có tổ chức hoặc nằm ngoài phạm vi.');
   const selected=input.selected,reason=typeof input.reason==='string'?input.reason.trim():'';
   if(!reason||reason.length>300||!Array.isArray(selected)||!selected.length||
     selected.some(key=>!audit.changes.some(([,o,p])=>(!scope||scope.id===o)&&key===o+'-'+p))||new Set(selected).size!==selected.length)
     fail('Chọn đúng các dòng cần xử lý và ghi lý do.');
   const {revision}=await call({op:'status'});
   const {applied}=await call({op:'repair',...query,actor,revision,expected:audit.changes,
     selected:selected.map(key=>key.split('-').map(Number))});
   if(!Array.isArray(applied)||!applied.length)fail('Không có thay đổi được xác nhận.');
   await record(actor,'repair',{reason,changes:applied});
   // Only refresh the selected pairs now. The independent periodic job still
   // reconciles the full directory on its own cadence.
   for(const [sign,o,p,f] of applied){
     latest.effective=latest.effective.filter(([a,b,c])=>!(a===o&&b===p&&c===f));
     if(sign==='+')latest.effective.push([o,p,f]);
   }
   return {applied};
 }
 async function tick(force=false,actor=null){
   await db.exec('reset role');
   if(jobs.some(j=>!j.error)){
     try{await processJobs()}catch{ /* Retry on the next tick without interrupting the other classes. */ }
   }
   const s=await snapshot();
   if(!force&&checked&&!pending&&s.version===lastHash&&Date.now()-checked<18000)return;
   try {
     const {revision}=await call({op:'status'});
     const {rows,edges}=payload(s);
     const next=await call({op:'sync',revision,actor:actor||'portal',rows,edges});
     if(next.revision!==revision+1||Object.keys(next.result).length!==rows.length)throw Error('Stale');
     const previousByOwner=new Map(s.rows.map(row=>[row.owner,row]));
     await db.transaction(async tx=>{
       if((await snapshot(tx)).version!==s.version)throw Error('Stale');
       for(const row of rows){
         const item=next.result[row.owner];
         if(!item||(!item.issue&&item.id!==row.id))throw Error('Identity mismatch');
         const previous=previousByOwner.get(row.owner);
         if(item.label&&previous.label!==item.label)
           await log(tx,null,'rename',{owner:row.owner,name:previous.name,before:previous.label,after:item.label});
         if(item.label)await tx.query('update csat_internal.oj_bindings set label=$1 where owner=$2 and label<>$1',[item.label,row.owner]);
         if(row.kind==='student'){
           if(item.issue){
             await tx.query("update student_oj_accounts set state='unavailable',revision=revision+1 where student_id=$1 and state<>'unavailable'",[row.owner]);
           }else{
             await tx.query(`insert into student_oj_accounts(student_id,instance_id,profile_id,grant_id,grant_revision,username,state)
             values($1,$2,$3,$4,$5,$6,'active') on conflict(student_id) do update set
             username=excluded.username,grant_id=excluded.grant_id,grant_revision=excluded.grant_revision,
             state='active',revision=student_oj_accounts.revision+1,updated_at=now()
             where student_oj_accounts.profile_id=excluded.profile_id and student_oj_accounts.instance_id=excluded.instance_id
             and (student_oj_accounts.state<>'active' or student_oj_accounts.username<>excluded.username
               or student_oj_accounts.grant_revision<>excluded.grant_revision)`,
             [row.owner,cfg.instance,row.id,item.grant.id,item.grant.revision,item.label]);
           }
         }
       }
       if(actor||pending||hash([next.result,next.warnings,next.history[0]])!==lastWarning)
         await log(tx,actor,'sync',{revision:next.revision,warnings:next.warnings,issues:rows.filter(r=>next.result[r.owner].issue).map(r=>[r.owner,next.result[r.owner].issue]),changes:next.history[0]?.at!==latest?.history[0]?.at?next.history[0]?.changes:[],
           state:pending&&checked?'recovered':'ok'});
     });
     latest=next;pending=false;checked=Date.now();lastHash=(await snapshot()).version;lastWarning=hash([next.result,next.warnings,next.history[0]]);
   }catch(e){
     if(!pending||actor)await log(db,actor,'retry',{message:'Chưa xác nhận được từ OJ'});
     pending=true; console.warn('OJ access pending',e.code||e.message.slice(0,65));
   }
   if(dirty)await persist();
 }
 async function admin(input,actor){
   await db.exec('reset role');
   const s=await snapshot(),row=s.rows.find(r=>r.owner===input.owner);
   const {op,owner,label,version}=input;
   if(['inspect','repair'].includes(op)){
     try{return await compare(input,s,actor)}
     catch(e){
       if(op==='repair')await record(actor,'failed',{action:op,message:e.public?e.message:'Chưa xác nhận được kết quả từ OJ.'});
       throw e;
     }
   }
   if(['checkBatch','applyBatch'].includes(op))return batch(s,input,actor);
   if(op==='createOrg'){
     if(row?.kind!=='class'||row.id||version!==s.version||!input.reason?.trim()||input.reason.length>300)fail('Kiểm tra lớp, liên kết và lý do.');
     const plan=await planOrg({mode:'new',label,name:input.name});
     if(jobs.some(j=>j.owner===owner&&!j.error))fail('Đang chờ OJ xử lý.');
     jobs=jobs.filter(j=>j.owner!==owner);
     await schedule(owner,plan,actor,input.reason);
     return admin({op:'sync'},actor);
   }
   if(!['read','sync','preview','bind','unlink','secondary'].includes(op))fail('Thao tác không hợp lệ.');
   if(!['read','sync'].includes(op)){
     if(!row||s.version!==version)fail('Dữ liệu đã thay đổi. Tải lại trước khi lưu.');
     let account;
     if(op==='preview'||op==='bind'){
       if(jobs.some(j=>j.owner===owner&&!j.error))fail('Chờ OJ xác nhận tổ chức đang tạo.');
       if((!row.active&&row.kind!=='class')||typeof label!=='string'||!/^[-.a-zA-Z0-9_]{1,150}$/.test(label))fail('Kiểm tra trạng thái hồ sơ và tên đăng nhập hoặc mã tổ chức.');
       account=(await call({op:'preview',kind:row.kind,label})).account;
       if(!account)fail('Không tìm thấy hoặc chưa được OJ cho phép liên kết.');
       if(s.rows.some(x=>x.owner!==owner&&(x.kind==='class')===(row.kind==='class')&&x.id===account.id))fail('Đã liên kết với hồ sơ khác.');
       if(op==='preview')return {account};
       if(account.id!==input.id||account.label!==label||account.issue!==input.issue||
          !['','group'].includes(account.issue))fail('Điều kiện cấp quyền thay đổi hoặc tài khoản không hợp lệ.');
     }
     const reason=input.reason?.trim();
     if(!reason||reason.length>300)fail('Cần ghi lý do thay đổi.');
     await db.transaction(async tx=>{
       if(s.version!==(await snapshot(tx)).version)fail('Dữ liệu đã thay đổi.');
       if(op==='secondary'){
         if(row.kind!=='class'||!s.rows.some(t=>t.owner===input.tutor&&t.kind==='tutor'&&(!input.add||t.active))
           ||typeof input.add!=='boolean'||(input.add&&!row.active))fail('Phân công không hợp lệ.');
         await tx.query(input.add?'insert into csat_internal.oj_co_teachers values($1,$2) on conflict do nothing':
           'delete from csat_internal.oj_co_teachers where class_id=$1 and tutor_id=$2',[owner,input.tutor]);
       }else{
         if(row.kind==='student'){
           if((await query(tx,"select 1 from oj_connection_operations where student_id=$1 and state='pending'",[owner])).length)fail('Còn mã kết nối đang chờ xử lý.');
           await tx.query('delete from student_oj_accounts where student_id=$1',[owner]);
         }
         if(row.kind==='class'){
           if(account)await tx.query(`insert into oj_class_organizations(class_id,organization_id,updated_by)
             values($1,$2,$3) on conflict(class_id) do update set organization_id=$2,updated_by=$3,revision=oj_class_organizations.revision+1`,[owner,account.id,actor]);
           else await tx.query('delete from oj_class_organizations where class_id=$1',[owner]);
         }
         await tx.query('delete from csat_internal.oj_bindings where owner=$1',[owner]);
         if(account)await tx.query('insert into csat_internal.oj_bindings(owner,kind,target,label,actor,instance) values($1,$2,$3,$4,$5,$6)',
           [owner,row.kind,account.id,label,actor,cfg.instance]);
       }
       await log(tx,actor,op,{owner,name:row.name,before:row.label,after:account?.label,tutor:input.tutor,add:input.add,reason});
     });
     if(row.kind==='class'&&op!=='secondary')jobs=jobs.filter(j=>j.owner!==owner);
     pending=true;
     await persist();
   }
   if(op!=='read')await tick(true,actor);
   const fresh=await snapshot();
   return {...fresh,jobs:jobs.map(j=>({owner:j.owner,label:j.plan.label,error:j.error})),checked,pending:!latest||pending||fresh.version!==lastHash||Date.now()-checked>60000,
     result:latest?.result||{},effective:latest?.effective||[],warnings:latest?.warnings||[],history:latest?.history||[],
     log:await query(db,"select * from csat_internal.oj_access_log order by seq desc limit 300")};
 }
 return {init,tick,admin,schedule,planOrg,record};
}
module.exports={access};
