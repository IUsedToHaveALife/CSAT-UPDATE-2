// Local-only Supabase HTTP adapter. Real Portal SQL functions and Next.js routes.
const fs=require('node:fs'),path=require('node:path'),https=require('node:https'),http=require('node:http');
const {randomUUID,createHash}=require('node:crypto');
const local=path.resolve('.local'),root=fs.realpathSync(path.resolve('../CSAT-Learning-Portal'));
const cfg=JSON.parse(fs.readFileSync(path.join(local,'csat-qa.json')));
const host='127.0.0.1',port=3116,origin='http://'+host+':'+port;
const api='http://127.0.0.1:53668',oj='https://127.0.0.1:19766';
if (fs.readdirSync(root).some(p=>p.startsWith('.env')&&p!=='.env.example')) throw Error('Requires isolated checkout');
process.chdir(root);
Object.assign(process.env,{NODE_ENV:'development',NEXT_PUBLIC_CSAT_LOCAL_LESSONS:'1',NEXT_PUBLIC_SUPABASE_URL:api,NEXT_PUBLIC_SUPABASE_ANON_KEY:'synthetic-anon',
 SUPABASE_SERVICE_ROLE_KEY:'synthetic-service',APP_ORIGIN:origin,CSAT_OJ_ENABLED:'true',CSAT_OJ_ORIGIN:oj,
 CSAT_OJ_READ_KEY:cfg.read,CSAT_OJ_MANAGE_KEY:cfg.manage,CSAT_OJ_INSTANCE_ID:cfg.instance,CSAT_OJ_MASTERY_ENABLED:'true',
 CSAT_SHADOW_LOCAL_DIR:path.join(local,'assessment-history'),
 CSAT_OJ_SYNC_ENABLED:'true',CSAT_WEEKLY_TARGETS_ENABLED:'true',CSAT_PEER_ENABLED:'true',CSAT_WEEKLY_GEMINI_ENABLED:'false',CSAT_OJ_DETAILS_ENABLED:'true',CONSULTATIONS_EMAIL_ENABLED:'false',CONSULTATIONS_ENABLED:'false',NEXT_TELEMETRY_DISABLED:'1',
 GEMINI_API_KEY:'',GEMINI_MODEL:''});
const monthModel=path.join(local,'month-ai','model.gguf');
if(fs.existsSync(monthModel))process.env.CSAT_LOCAL_REVIEW_KEY=randomUUID();
let worker, generating=false;
async function generateMonth(req,res){
 if(!process.env.CSAT_LOCAL_REVIEW_KEY || req.headers.authorization!=='Bearer '+process.env.CSAT_LOCAL_REVIEW_KEY)return send(res,{},403);
 let prompt='';
 for await(const chunk of req.setEncoding('utf8')){prompt+=chunk;if(prompt.length>6400)return send(res,{},413)}
 if(generating)return send(res,{},429);
 generating=true;
 try{
   if(!worker?.connected)worker=require('node:child_process').fork(path.join(__dirname,'month-model.mjs'),[monthModel],{windowsHide:true});
   const child=worker;
   const text=await new Promise(resolve=>{
     const finish=value=>{
       clearTimeout(timer);
       child.off('exit',failed);child.off('error',failed);child.off('message',finish);
       resolve(value);
     };
     const failed=()=>finish('');
     const timer=setTimeout(()=>{child.kill();failed()},55000);
     child.once('exit',failed);child.once('error',failed);child.once('message',finish);
     child.send(prompt);
   });
   send(res,{text},text?200:503);
 }catch{send(res,{},503)}finally{generating=false}
}
const {portalDB,parent,as,id,value}=require(root+'/database/tests/portal-upgrade-helper.cjs');
const user={id:id(80),aud:'authenticated',role:'authenticated',app_metadata:{role:'parent',provider:'google'},user_metadata:{name:'Phụ huynh minh họa'}};
const adminUser={...user,id:id(1),app_metadata:{role:'admin'},user_metadata:{name:'Quản trị mẫu'}};
const tutor={...user,id:id(2),app_metadata:{role:'tutor',provider:'google'},user_metadata:{name:'Gia sư mẫu'}};
const sessions=require('./portal-sessions.cjs').sessions(local,origin,{parent:user,tutor,admin:adminUser});
async function service(db){
 await db.exec('reset role');
 await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({role:'service_role'})]);
 await db.exec('set role service_role');
}
const accessState=path.join(local,'oj-access-'+createHash('sha256').update(cfg.instance+fs.readFileSync(path.join(local,'grant.tmp'),'utf8')).digest('hex').slice(0,24)+'.json');
async function setup(){
 const db=await portalDB('20261109_38',undefined,{skipLegacyOJ:true});
 await db.exec('reset role;truncate learning_history,csat_internal.curriculum_migration_snapshots,learning_records');
 const dir=path.join(root,'database/migrations');
 for(const f of fs.readdirSync(dir).filter(n=>n>='20261109_39'&&n.endsWith('.sql')).sort())
   await db.exec(fs.readFileSync(path.join(dir,f),'utf8'));
 await db.query("update classes set end_date=current_date+90, name='Lớp mẫu CSATOJ' where class_id=$1",[id(30)]);
 await db.query("update students set name='Minh Anh (hồ sơ thử nghiệm)' where student_id=$1",[id(10)]);
 // Keep the historic June records. Add two completed lessons for this week's linked contests.
 for(const [session,offset] of [[43,2],[44,1]]){
   await db.query("insert into sessions(session_id,class_id,date,start_time,end_time,status,csat_fee_snapshot,tutor_id_snapshot) values ($1,$2,(now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date-$3::int,'18:00','19:00','completed',30000,$4)",[id(session),id(30),offset,id(20)]);
   await db.query("insert into session_attendance(attendance_id,session_id,student_id,status,tuition_fee_snapshot) values ($1,$2,$3,'attended',100000)",[id(session+12),id(session),id(10)]);
 }
 const multi=process.env.CSAT_QA_FAMILY!=='0';
 process.env.CSAT_QA_FAMILY=multi?'1':'0';
 if(multi){
   await db.query("update students set name='Minh Anh' where student_id=$1",[id(10)]);
   await db.query("update classes set name='Luyện thi chuyên Tin' where class_id=$1",[id(30)]);
   await db.query("insert into students(student_id,name,date_of_birth) values($1,'Đức Anh','2015-05-12')",[id(12)]);
   await db.query("insert into classes(class_id,tutor_id,name,start_date,end_date,csat_fee_per_session) values($1,$2,'C++ nhập môn',current_date-12,current_date+90,30000)",[id(31),id(20)]);
   await db.query("insert into class_tutor_history(class_id,tutor_id,effective_from,source,reason) values($1,$2,current_date-12,'baseline','Lớp mẫu')",[id(31),id(20)]);
   await db.query("insert into student_fee_history(class_id,student_id,effective_from,fee,source,reason,actor_id) values($1,$2,current_date-12,90000,'change','Học phí mẫu',$3)",[id(31),id(12),id(1)]);
   await db.query("insert into class_students(class_id,student_id,tuition_fee_per_session,status) values($1,$2,90000,'active')",[id(31),id(12)]);
   await db.query("insert into class_enrollments(class_id,student_id,joined_on,source,actor_id) values($1,$2,current_date-12,'enrollment',$3)",[id(31),id(12),id(1)]);
   for(const [n,offset] of [[45,-8],[46,-4],[47,2],[48,1],[49,8],[60,9]]){
     const done=offset<0;
     await db.query("insert into sessions(session_id,class_id,date,start_time,end_time,status,csat_fee_snapshot,tutor_id_snapshot) values ($1,$2,(now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date+$3::int,'19:00','20:30',$4,$5,$6)",[id(n),id(n===48||n===49?30:31),offset,done?'completed':'scheduled',done?30000:null,done?id(20):null]);
     if(done)await db.query("insert into session_attendance(attendance_id,session_id,student_id,status,tuition_fee_snapshot) values ($1,$2,$3,$4,90000)",[id(n+12),id(n),id(12),n===45?'absent':'attended']);
   }
 }
 await as(db);
 const pid=await value(db,'select admin_save_parent(null,$1,$2,$3,true,null)',['Phụ huynh mẫu','0912345678',id(10)]);
 if(multi)await value(db,"select admin_save_family($1,'Phụ huynh mẫu','0912345678',$2,true,(select revision from parent_accounts where parent_id=$1),'Đã đối chiếu hồ sơ hai anh em trong bản thử')",[pid,[id(10),id(12)]]);
 if(!fs.existsSync(accessState)){
 const code=fs.readFileSync(path.join(local,'grant.tmp'),'utf8').trim(), reqid=createHash('sha256').update(code).digest('hex');
 const file=path.join(local,'exchange.json');
 const prior=fs.existsSync(file)?JSON.parse(fs.readFileSync(file)):null;
 const request_id=prior?.digest===reqid?prior.request_id:randomUUID();
 fs.writeFileSync(file,JSON.stringify({digest:reqid,request_id}));
 await value(db,'select oj_begin_exchange($1,$2,$3,0,$4,$5)',[id(10),cfg.instance,request_id,reqid,'Kiểm thử cục bộ']);
 const resp=await fetch(oj+'/api/csat/v2/connections/exchange/',{method:'POST',headers:{'X-CSAT-OJ-Instance':cfg.instance,
   'X-CSAT-Portal-Key':cfg.manage,'Content-Type':'application/json'},body:JSON.stringify({code,request_id})});
 if(!resp.ok)throw Error('exchange '+resp.status);
 const {data:{account,grant}}=await resp.json();
 console.log('Grant',account.profile_id,grant.revision);
 await service(db);
 await value(db,'select oj_finish_exchange($1,$2,$3,$4,$5)',[request_id,account.profile_id,grant.id,grant.revision,account.username]);
 }
 await as(db,'tutor');
 for(const [session,ids] of [[43,[501,502,503]],[44,[504,505,500]]]){
   const groups=ids.map(contest_id=>({contest_id,category:contest_id===500?'homework':'classwork'}));
   await value(db,"select oj_save_session_groups($1,$2,0,$3)",[id(session),ids,JSON.stringify(groups)]);
 }
 await value(db,"select oj_save_other_contests($1,$2,0)",[id(30),[506]]);
 await value(db,"select record_learning_progress($1,null,'topic','A03',0,true,$2)",[id(30),{target:800,taught:true}]);
 for(const ref of ['A04','A05'])
   await value(db,"select record_learning_progress($1,null,'topic',$2,0,true,$3)",[id(30),ref,{target:800,taught:true}]);
 if(multi){

   for(const [ref,taught] of [['A01',true],['A02',true],['A03',false]]){
     await value(db,"select record_learning_progress($1,null,'topic',$2,0,true,$3)",[id(31),ref,{target:800,taught}]);
   }
   for(const [ref,level,mark,reason] of [
     ['A01','solid',80,'Con nhập được hai số và in đúng kết quả.'],
     ['A02','growing',50,'Con cần kiểm tra thứ tự nhập trước khi tính.']
   ])await value(db,"select record_learning_progress($1,$2,'assessment',$3,0,true,$4)",[id(31),id(12),ref,{topic_revision:1,level,mark,reason}]);
   for(const [n,room,done,blocker,next] of [
     [10,30,'Con đã biết dùng điều kiện để chọn số lớn hơn và tự sửa được một bài.','Con còn bỏ sót trường hợp hai số bằng nhau.','Thử thêm hai số âm và hai số bằng nhau trước khi nộp.'],
     [12,31,'Con đã tự nhập hai số và in được tổng bằng C++.','Con đôi lúc nhầm thứ tự nhập và xuất.','Luyện đọc dữ liệu rồi in kết quả theo đúng mẫu.']
   ]){
     await value(db,`select save_student_review($1,$2,$3,null,to_char(now() AT TIME ZONE 'Asia/Ho_Chi_Minh','YYYY-MM'),'','','','','published','[]','month',null,null,$4,$5,$6)`,
       [id(700+n),id(n),id(room),done,blocker,next]);
   }
 }
 await require('./exams.cjs').seed(db,value,id);
 if(multi&&process.env.CSAT_QA_TUITION==='1'){
   await as(db);
   for(const n of [45,46,43])await value(db,'select manage_class($1,$2,$3,$4)',['verify_session_roster',id(n===43?30:31),JSON.stringify({session_id:id(n),student_ids:[id(n===43?10:12)],reason:'Đối chiếu danh sách học phí mẫu'}),randomUUID()]);
   const preview=await value(db,"select billing_report((now() at time zone 'Asia/Ho_Chi_Minh')::date-8,(now() at time zone 'Asia/Ho_Chi_Minh')::date-2,null)");
   await value(db,"select close_billing_with_deadline((now() at time zone 'Asia/Ho_Chi_Minh')::date-8,(now() at time zone 'Asia/Ho_Chi_Minh')::date-2,'Kỳ mẫu',$1,$2,'{}',(now() at time zone 'Asia/Ho_Chi_Minh')::date+3)",[preview.previewToken,id(9123)]);
 }
 await parent(db);await value(db,"select claim_parent_phone('0912345678')");
 console.log('parent', (await value(db,'select parent_access()')).state);
 return db;
}
const tutorMethods={
 peer_profile:['p_student','p_class','p_change'],
 tutor_publication:['p_class','p_student','p_action','p_version','p_payload'],
 student_detail:['p_student_id'],
 session_attendance_roster:['p_session_id'],take_attendance_safe:['p_session_id','p_attendance_data'],
 save_learning_record:['p_class_id','p_kind','p_student_id','p_session_id','p_expected_revision','p_body','p_publish'],
 record_learning_progress:['p_class','p_student','p_kind','p_ref','p_revision','p_publish','p_body'],
 manage_class:['p_action','p_class_id','p_data','p_request_id'],
 tutor_create_class_student:['p_class_id','p_data','p_fee','p_request_id'],
 save_student_review:['p_review_id','p_student_id','p_class_id','p_expected_updated_at','p_month_year',
   'p_context','p_general','p_attitude','p_logical','p_status','p_tags','p_review_period','p_period_start',
   'p_session_id','p_summary_done','p_summary_blocker','p_summary_next'],
 tutor_month_summary:['p_start_date','p_end_date'],tutor_payment_accounts:[],tutor_billing_history:['p_period'],learning_month_queue:['p_month'],learning_workspace:['p_class_id','p_month'],current_tutor_id:[],oj_grants_workspace:['p_class','p_search'],oj_save_session_groups:['p_id','p_values','p_revision','p_groups'],oj_save_other_contests:['p_class','p_values','p_revision'],oj_session_roster:['p_session']};
const adminMethods={
 path_benchmarks:['p_version','p_levels'],
 admin_finance_summary:[],admin_class_history:['p_class_id'],admin_parent_link_details:['p_parents'],
 billing_report:['p_start_date','p_end_date','p_period'],get_unique_billing_periods:[]
};
const methods={...adminMethods,...tutorMethods,
 learning_context:['p_student','p_class'],peer_report:['p_student','p_class'],oj_peer_batch:['p_week','p_instance','p_measure'],
 oj_weekly_targets:['p_class','p_week','p_run'],oj_sync_claim:['p_instance'],oj_sync_finish:['p_lease','p_as_of','p_result'],oj_insight_selection:['p_fingerprint','p_codes'],
 parent_tuition:['p_student'],parent_growth:['p_student'],parent_mark_read:['p_keys'],parent_family_board:['p_month'],parent_family:[],parent_access:[],parent_contest_lessons:['p_student'],parent_portal:['p_student_id','p_month','p_review_page'],learning_progress_view:['p_student','p_class'],
 oj_account_context:['p_student','p_session','p_actor'],oj_request_slot:['p_instance','p_manage','p_retry'],
 oj_invalidate_account:['p_student','p_revision'],oj_practice_context:['p_student','p_actor','p_until']
};
const send=(res,data,status=200)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data))};
async function main(){
 const family=require('./family.cjs').configure(local,root,cfg,id);
 const proxy=https.createServer({key:fs.readFileSync(path.join(local,'local.key')),cert:fs.readFileSync(path.join(local,'local.crt'))},(req,res)=>{
   if(!req.url.startsWith('/api/csat/v2/'))return send(res,{},404);
   const upstream=http.request({host,port:19765,path:req.url,method:req.method,headers:{...req.headers,host:'127.0.0.1:19765'}},r=>{
     console.log(req.method,req.url.split('?')[0],r.statusCode);res.writeHead(r.statusCode,r.headers);r.pipe(res);
   });upstream.on('error',()=>send(res,{},502));req.pipe(upstream);
 });
 await new Promise(resolve=>proxy.listen(19766,host,resolve));
 const db=await setup();
 const access=require(root+'/scripts/local/oj-access.cjs').access(db,cfg,oj,accessState);
 await access.init(id(1));
 // Older QA checkpoints registered the 16 simulated peers as real judge accounts.
 // Exclude those exact synthetic pairs before OJ sync in this disposable database.
 await db.exec('reset role');
 for(let n=610;n<=625;n++)await db.query("delete from csat_internal.oj_bindings where owner=$1 and kind='student' and target=$2 and instance=$3",[id(n),300000+n,cfg.instance]);
 // A fresh, synthetic family fixture needs primary teaching + organization links.
 if(!fs.existsSync(accessState)&&process.env.CSAT_QA_FAMILY==='1'){
   const fixture=[[30,'qa-luyen-thi'],[31,'qa-cpp'],[20,'giasu_a']];
   for(const [n,label] of fixture){
     const owner=id(n),{version}=await access.admin({op:'read'},id(1));
     const {account}=await access.admin({op:'preview',owner,label,version},id(1));
     await access.admin({op:'bind',owner,label,version,id:account.id,issue:account.issue,reason:'Phân công mẫu trên máy thử'},id(1));
   }
 }
 await access.tick(true);
 const catalog=require(root+'/scripts/local/lesson-catalog.cjs').lessons(db,cfg,oj,accessState,as,value);
 await catalog.restore();
 if(process.env.CSAT_QA_FAMILY==='1'){
   await require('./peer-fixture.cjs').seed(db,id,cfg.instance);
   await access.tick(true);
   await parent(db);
   const peer=await value(db,'select peer_report($1,null)',[id(10)]);
   if(!peer)throw Error('Missing synthetic weekly comparison');
   console.log('Peer fixture ready');
 }
 let queue=Promise.resolve();
 let running=false;
 setInterval(()=>{
   if(running)return;
   running=true;
   queue=queue.then(()=>access.tick()).catch(e=>console.warn('access',e.code)).finally(()=>{running=false});
 },4000).unref();
 http.createServer(async(req,res)=>{
   if(req.url==='/month-model'&&req.method==='POST')return generateMonth(req,res);
   if(req.headers.origin===origin){
     res.setHeader('Access-Control-Allow-Origin',origin);
     res.setHeader('Access-Control-Allow-Headers','authorization,apikey,x-client-info,content-type,accept-profile,content-profile,prefer,x-supabase-api-version');
     res.setHeader('Access-Control-Allow-Methods','GET,POST,OPTIONS');
     if(req.method==='OPTIONS'){res.writeHead(204);return res.end()}
   }
   const session=sessions.bearer(req);
   const admin=session?.role==='admin',staff=session?.role==='tutor';
   if(req.url==='/auth/v1/user')return session?send(res,session.user):send(res,{},401);
   const url=new URL(req.url,api);
   if((staff||admin)&&['GET','HEAD'].includes(req.method)&&url.pathname.startsWith('/rest/v1/')){
     const tables={
       tutors:'select tutor_id,name,email,status from tutors where tutor_id=current_tutor_id()',
       tutor_public_profiles:'select * from tutor_public_profiles where tutor_id=current_tutor_id()',
       class_current_state:'select * from class_current_state where tutor_id=current_tutor_id()',
       students:`select distinct s.student_id,s.name from students s
         join class_students_current m using(student_id) join class_current_state c using(class_id)
         where m.status='active' and c.tutor_id=current_tutor_id() and s.is_deleted is not true`,
       // PostgreSQL JSON keeps the microseconds used to detect concurrent draft edits.
       student_reviews:`select to_jsonb(r) as review from student_reviews r
         join class_students_current m using(class_id,student_id)
         join class_current_state c using(class_id)
         join students s using(student_id)
         where c.tutor_id=current_tutor_id() and m.status='active' and s.is_deleted is not true
           and r.class_id=$1 and r.student_id=$2
           and ($3::text is null or r.month_year=$3)
           and ($4::text is null or r.review_period=$4)
           and ($5::date is null or r.period_start=$5)
           and ($6::uuid is null or r.session_id=$6)
         order by r.updated_at desc,r.review_id limit 30`,
       class_students_current:"select m.class_id,m.student_id,m.status,m.tuition_fee_per_session,jsonb_build_object('student_id',s.student_id,'name',s.name,'parent_number',s.parent_number,'parent_link',s.parent_link,'student_contact',s.student_contact) students from class_students_current m join students s using(student_id) join class_current_state c on c.class_id=m.class_id where c.tutor_id=current_tutor_id()",
       attendance_current:'select a.session_id,a.student_id,a.status from attendance_current a join sessions s using(session_id) join class_current_state c on c.class_id=s.class_id where c.tutor_id=current_tutor_id()',
       learning_records:"select r.session_id,r.class_id,r.kind,r.published from learning_records r join class_current_state c using(class_id) where c.tutor_id=current_tutor_id() and r.kind='session'",
       sessions:"select s.*,jsonb_build_object('class_id',c.class_id,'name',c.name) classes from sessions s join class_current_state c using(class_id) where c.tutor_id=current_tutor_id()",
       announcements:'select * from announcements order by created_at desc limit 5'
     };
     if(admin)Object.assign(tables,{
       learning_templates:'select * from learning_templates order by program,version desc',
       learning_defaults:'select program,template_id from learning_defaults',
       parent_portal_settings:'select * from parent_portal_settings',
       tutor_public_profiles:'select tutor_id,introduction from tutor_public_profiles',
       review_email_outbox:`select outbox_id,month,kind,recipient,status,attempts,error_code,accepted_at,next_attempt_at,email_reconciliations from review_email_outbox o left join lateral (select coalesce(jsonb_agg(jsonb_build_object('outcome',e.outcome,'note',e.note,'created_at',e.created_at)),'[]') as email_reconciliations from email_reconciliations e where e.review_outbox_id=o.outbox_id) r on true order by o.created_at desc limit 100`,
       class_current_state:"select c.*,jsonb_build_object('name',t.name) tutors from class_current_state c left join tutors t using(tutor_id)",
       class_students_current:"select m.*,jsonb_build_object('name',s.name) students from class_students_current m join students s using(student_id)",
       tutors:`select t.*,array(select jsonb_build_object('class_id',c.class_id,'name',c.name,'status',c.status,'end_date',c.end_date,
         'class_students',array(select jsonb_build_object('student_id',m.student_id,'status',m.status,'students',jsonb_build_object('name',s.name))
         from class_students_current m join students s using(student_id) where m.class_id=c.class_id))
         from class_current_state c where c.tutor_id=t.tutor_id) classes from tutors t where t.is_deleted is not true`,
       consultation_requests:`select request_id,data,created_at,status,revision,updated_at,
         array(select jsonb_build_object('old_status',h.old_status,'new_status',h.new_status,'revision',h.revision,'created_at',h.created_at)
           from consultation_status_history h where h.request_id=r.request_id) consultation_status_history from consultation_requests r`,
       billing_periods:'select period_id,label from billing_periods',
       parent_accounts:`select p.parent_id,p.display_name,p.phone,p.active,p.revision,
         array(select jsonb_build_object('auth_uid',i.auth_uid,'state',i.state,'revision',i.revision)
           from parent_identity_links i where i.parent_id=p.parent_id) parent_identity_links,
         array(select jsonb_build_object('student_id',s.student_id,'students',jsonb_build_object('name',s.name,'date_of_birth',s.date_of_birth,
           'class_students',array(select jsonb_build_object('status',m.status,'classes',jsonb_build_object('name',c.name,'status',c.status))
             from class_students_current m join class_current_state c using(class_id) where m.student_id=s.student_id)))
           from parent_student_links l join students s using(student_id) where l.parent_id=p.parent_id) parent_student_links
         from parent_accounts p`,
       students:'select * from students where is_deleted is not true',
       attendance_current:'select a.session_id,a.student_id,a.status from attendance_current a join sessions s using(session_id) join class_current_state c on c.class_id=s.class_id where c.tutor_id=current_tutor_id()',
       learning_records:"select r.session_id,r.class_id,r.kind,r.published from learning_records r join class_current_state c using(class_id) where c.tutor_id=current_tutor_id() and r.kind='session'",
       sessions:"select s.*,jsonb_build_object('class_id',c.class_id,'name',c.name,'tutor_id',c.tutor_id,'tutors',jsonb_build_object('name',t.name,'auth_uid',t.auth_uid)) classes from sessions s join class_current_state c using(class_id) left join tutors t using(tutor_id)"
     });
     const name=url.pathname.slice(9);
     if(!Object.hasOwn(tables,name))return send(res,{},404);
     queue=queue.then(async()=>{
       await as(db,session.role);
       let rows;
       if(name==='student_reviews'){
         if(!staff)return send(res,{},403);
         const filters=['class_id','student_id','month_year','review_period','period_start','session_id'].map(key=>{
           const param=url.searchParams.get(key);
           return param?.startsWith('eq.')?param.slice(3):null;
         });
         if(!filters[0]||!filters[1])return send(res,{},400);
         rows=(await db.query(tables[name],filters)).rows.map(row=>row.review);
       }else rows=(await db.query(tables[name])).rows;
       for(const row of rows)for(const k of ['date','start_date','end_date']){
         if(row[k] instanceof Date)row[k]=row[k].toISOString().slice(0,10);
       }
       for(const [k,v] of url.searchParams){
         if(k==='billing_period'&&v==='is.null')rows=rows.filter(r=>r.billing_period==null);
         if(['class_id','session_id','start_time','end_time','date','status','period_id','student_id','tutor_id'].includes(k)&&v.startsWith('eq.'))rows=rows.filter(r=>r[k]===v.slice(3));
         if(['name','display_name','phone'].includes(k)&&v.startsWith('ilike.'))rows=rows.filter(r=>String(r[k]||'').toLowerCase().includes(v.slice(6).replaceAll('%','').toLowerCase()));
         if(['session_id','class_id'].includes(k)&&v.startsWith('in.'))rows=rows.filter(r=>v.slice(4,-1).split(',').includes(r[k]));
         if(k==='review_status'&&v.startsWith('eq.'))rows=rows.filter(r=>r[k]===v.slice(3));
         if(['date','end_date'].includes(k)&&/^(gte|lte)\./.test(v))rows=rows.filter(r=>v.startsWith('gte.')?r[k]>=v.slice(4):r[k]<=v.slice(4));
       }
       if(name==='sessions')rows.sort((a,b)=>url.searchParams.get('order')==='date.desc'?String(b.date).localeCompare(String(a.date)):a.start_time.localeCompare(b.start_time));
       res.setHeader('Content-Range',rows.length?'0-'+(rows.length-1)+'/'+rows.length:'*/0');
       send(res,req.headers.accept?.includes('vnd.pgrst.object')?rows[0]??null:rows);
     }).catch(e=>{console.warn(name,e.message);send(res,{},403)});
     return;
   }
   const method=url.pathname.split('/').pop();
   if(!Object.hasOwn(methods,method)||req.method!=='POST')return send(res,{},404);
   let buf='';for await(const chunk of req)buf+=chunk;
   queue=queue.then(async()=>{
     const input=JSON.parse(buf||'{}'),args=methods[method].map(k=>input[k]??null);
     if(method==='path_benchmarks'&&args[1]!==null)args[1]=JSON.stringify(args[1]);
     if(['peer_profile','oj_peer_batch'].includes(method)&&args[2]!==null)args[2]=JSON.stringify(args[2]);
     if(['oj_weekly_targets','oj_sync_finish'].includes(method)&&args[2]!==null)args[2]=JSON.stringify(args[2]);
     if(Object.hasOwn(adminMethods,method)||admin&&['learning_month_queue','learning_workspace','oj_grants_workspace','oj_session_roster'].includes(method)){
       if(!admin)return send(res,{},403);
       await as(db,'admin');
       if(method==='get_unique_billing_periods')return send(res,(await db.query('select * from get_unique_billing_periods()')).rows);
     }else if(Object.hasOwn(tutorMethods,method)||(staff&&['learning_progress_view','peer_report','learning_context'].includes(method))){
       if(!staff)return send(res,{},403);
       if(method==='save_learning_record'&&args[1]!=='session')return send(res,{},403);
       if(method==='manage_class'&&!['add_sessions','cancel_sessions','extend'].includes(args[0]))return send(res,{},403);
       if(method==='tutor_publication')args[4]=JSON.stringify(args[4]);
       if(method==='take_attendance_safe')args[1]=JSON.stringify(args[1]);
       if(method==='save_student_review')args[10]=JSON.stringify(input.p_tags);
       if(method==='oj_save_session_groups')args[3]=JSON.stringify(args[3]);
       await as(db,'tutor');
     }else if(method.startsWith('oj_')){
       if(req.headers.apikey!=='synthetic-service')return send(res,{},403);
       await service(db);
     }else{
       if(session?.role!=='parent')return send(res,{},403);
       await parent(db);
     }
     const result=await value(db,'select '+method+'('+args.map((_,i)=>'$'+(i+1)).join(',')+')',args);
     if(method==='oj_sync_finish'){
       await db.exec('reset role');
       const check=await value(db,"select jsonb_build_object('as_of',as_of,'result',result) from csat_internal.oj_sync where lease=$1",[args[0]]);
       fs.writeFileSync(path.join(local,'sync-check.json'),JSON.stringify(check));
     }
     console.log(method,'ok');send(res,result);
   }).catch(e=>{console.error(method,e.code,e.message.slice(0,130));send(res,{code:e.code,message:['40001','42501','22023','23514'].includes(e.code)?e.message:undefined},403)});
 }).listen(53668,host);
 const app=require(root+'/node_modules/next')({dev:true,webpack:true,dir:root,hostname:host,port});
 await app.prepare();
 const handle=app.getRequestHandler();
 sessions.install();
 http.createServer(async(req,res)=>{
   if(req.headers.host!==host+':'+port)return send(res,{},403);
   const session=sessions.resolve(req);
   if(await sessions.handle(req,res,session))return;
   const route=req.url.split('?')[0];
   const isAdmin=session?.role==='admin';
   if(route==='/api/local/oj-access'){
     if(!isAdmin||req.method!=='POST'||req.headers.origin!==origin||req.headers['content-type']!=='application/json')return send(res,{},403);
     let body='';for await(const chunk of req){body+=chunk;if(body.length>4096)return send(res,{},413)}
     queue=queue.then(async()=>send(res,await access.admin(JSON.parse(body),id(1))))
       .catch(e=>{console.warn('access',e.code||e.message.slice(0,50));send(res,{error:e.public?e.message:'Không thể xác nhận với OJ. Hãy kiểm tra lại.'},e.public?409:503)});
     return;
   }
   const hasTutor=session?.role==='tutor';
   if(route==='/api/local/lesson-contests'){
     if(!hasTutor||req.method!=='POST'||req.headers.origin!==origin||req.headers['content-type']!=='application/json')return send(res,{},403);
     let body='';for await(const chunk of req){body+=chunk;if(body.length>131072)return send(res,{},413)}
     queue=queue.then(async()=>send(res,await catalog.handle(JSON.parse(body))))
       .catch(e=>{console.warn('catalog',e.code,e.message.slice(0,100));send(res,{error:e.public?e.message:'Chưa xác nhận được dữ liệu. Hãy tải lại trước khi thử lại.'},e.status||503)});
     return;
   }
   const canPost=req.method==='POST'&&req.headers.origin===origin&&(
     isAdmin&&route==='/api/admin/path-benchmarks'&&req.headers['content-type']?.split(';')[0]==='application/json'||
     session?.role==='parent'&&route==='/api/parents/family'||
     hasTutor&&['/api/tutor/reviews','/api/tutor/reviews/suggest','/api/tutor/classes','/api/learning','/api/learning/progress','/api/tutor/publication','/api/learning/exams','/api/attendance'].includes(route)&&req.headers['content-type']?.split(';')[0]==='application/json'
   );
   if(!['GET','HEAD'].includes(req.method)&&!canPost)return send(res,{},403);
   req.headers.cookie=session?.cookie||'';
   return handle(req,res);
 }).listen(port,host,()=>{console.log('Ready',origin+'/parents');family.serve()});
}
main().catch(e=>{console.error(e.code,e.message.slice(0,220),e.stack.split('\n').slice(-3));process.exit(1)});
