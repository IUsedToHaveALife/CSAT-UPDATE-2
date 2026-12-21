// Local PGlite adapter. Call only from the serialized DB queue, after admin authentication.
const fs=require('node:fs');
const {createHash}=require('node:crypto');
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const fail=message=>{throw Object.assign(new Error(message),{public:true})};
const query=async(db,sql,args=[])=>(await db.query(sql,args)).rows;
function access(db,cfg,origin,checkpoint) {
 if(origin!=='https://127.0.0.1:19766')throw Error('Local judge required');
 let latest=null, pending=true, checked=null, lastHash='', lastWarning='';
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
   const rows=await query(tx,`select d.*,b.target::int id,b.label,b.binding,b.legacy
     from csat_internal.oj_directory d left join csat_internal.oj_bindings b using(owner,kind)
     order by kind,name,owner`);
   const edges=await query(tx,'select * from csat_internal.oj_edges where person is not null order by org,person,role');
   return {rows,edges,version:hash([rows,edges])};
 }
 async function log(tx,actor,event,detail){
   await tx.query('insert into csat_internal.oj_access_log(actor,event,detail) values($1,$2,$3)',[actor,event,JSON.stringify(detail)]);
 }
 // PGlite is rebuilt when the demo server restarts. Bind checkpoints to this
 // disposable judge only. Never restore effective rights from a checkpoint.
 async function persist(){
   if(!checkpoint)return;
   const payload=JSON.stringify({instance:cfg.instance,
     bindings:await query(db,'select * from csat_internal.oj_bindings'),
     secondary:await query(db,'select * from csat_internal.oj_co_teachers'),
     events:await query(db,'select * from csat_internal.oj_access_log order by seq desc limit 300')});
   const signature=require('node:crypto').createHmac('sha256',cfg.manage).update(payload).digest('hex');
   fs.writeFileSync(checkpoint+'.new',JSON.stringify({payload,signature}),{mode:0o600});
   fs.renameSync(checkpoint+'.new',checkpoint);
 }
 async function init(actor){
   await db.exec('reset role');
   if(checkpoint&&fs.existsSync(checkpoint)){
     const {payload,signature}=JSON.parse(fs.readFileSync(checkpoint,'utf8'));
     if(require('node:crypto').createHmac('sha256',cfg.manage).update(payload).digest('hex')!==signature)
       throw Error('Invalid local checkpoint');
     const saved=JSON.parse(payload);
     if(saved.instance!==cfg.instance)throw Error('Wrong judge');
     await db.transaction(async tx=>{
       for(const b of saved.bindings){
         if(b.instance!==cfg.instance)throw Error('Wrong binding');
         await tx.query('insert into csat_internal.oj_bindings select * from jsonb_populate_record(null::csat_internal.oj_bindings,$1)',[JSON.stringify(b)]);
         if(b.kind==='class')await tx.query('insert into oj_class_organizations(class_id,organization_id,updated_by) values($1,$2,$3)',[b.owner,b.target,b.actor]);
       }
       for(const e of saved.secondary)await tx.query('insert into csat_internal.oj_co_teachers values($1,$2)',[e.class_id,e.tutor_id]);
       for(const e of saved.events.reverse())await tx.query('insert into csat_internal.oj_access_log(recorded_at,actor,event,detail) values($1,$2,$3,$4)',[e.recorded_at,e.actor,e.event,JSON.stringify(e.detail)]);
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
 async function tick(force=false,actor=null){
   await db.exec('reset role');
   const s=await snapshot();
   if(!force&&!pending&&s.version===lastHash&&Date.now()-checked<18000)return;
   try {
     const {revision}=await call({op:'status'});
     const rows=s.rows.filter(x=>x.id).map(({kind,owner,id,binding,legacy,active})=>({kind,owner,id,binding,legacy,active}));
     const next=await call({op:'sync',revision,actor:actor||'portal',rows,edges:s.edges.map(e=>[e.org,e.person])});
     if(next.revision!==revision+1||Object.keys(next.result).length!==rows.length)throw Error('Stale');
     await db.transaction(async tx=>{
       if((await snapshot(tx)).version!==s.version)throw Error('Stale');
       for(const row of rows){
         const item=next.result[row.owner];
         if(!item||(!item.issue&&item.id!==row.id))throw Error('Identity mismatch');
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
       if(pending||hash([next.result,next.warnings,next.history[0]])!==lastWarning)
         await log(tx,actor,'sync',{revision:next.revision,warnings:next.warnings,issues:rows.filter(r=>next.result[r.owner].issue).map(r=>[r.owner,next.result[r.owner].issue]),changes:next.history[0]});
     });
     latest=next;pending=false;checked=Date.now();lastHash=(await snapshot()).version;lastWarning=hash([next.result,next.warnings,next.history[0]]);
   }catch(e){
     if(!pending||!checked)await log(db,actor,'retry',{message:'Chưa xác nhận được từ OJ'});
     pending=true; console.warn('OJ access pending',e.code||e.message.slice(0,65));
   }
 }
 async function admin(input,actor){
   await db.exec('reset role');
   const s=await snapshot(),row=s.rows.find(r=>r.owner===input.owner);
   const {op,owner,label,version}=input;
   if(!['read','sync','preview','bind','unlink','secondary'].includes(op))fail('Thao tác không hợp lệ.');
   if(!['read','sync'].includes(op)){
     if(!row||s.version!==version)fail('Dữ liệu đã thay đổi. Tải lại trước khi lưu.');
     let account;
     if(op==='preview'||op==='bind'){
       if(!row.active||typeof label!=='string'||!/^[-.a-zA-Z0-9_]{1,150}$/.test(label))fail('Kiểm tra trạng thái hồ sơ và tên đăng nhập hoặc mã tổ chức.');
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
     pending=true;
     await persist();
   }
   if(op!=='read'||!latest)await tick(true,actor);
   const fresh=await snapshot();
   return {...fresh,checked,pending:pending||fresh.version!==lastHash||Date.now()-checked>60000,
     result:latest?.result||{},effective:latest?.effective||[],warnings:latest?.warnings||[],history:latest?.history||[],
     log:await query(db,"select * from csat_internal.oj_access_log order by seq desc limit 30")};
 }
 return {init,tick,admin};
}
module.exports={access};
