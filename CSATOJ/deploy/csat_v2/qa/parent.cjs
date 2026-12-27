// Local-only Supabase HTTP adapter. Real Portal SQL functions and Next.js routes.
const fs=require('node:fs'),path=require('node:path'),https=require('node:https'),http=require('node:http');
const {randomUUID,createHash}=require('node:crypto');
const {needsCheckpoint,snapshot}=require('./checkpoint.cjs');
const verifyWorkflows=process.argv.includes('--verify-workflows');
const local=path.resolve(__dirname,'../../../.local'),root=fs.realpathSync(path.resolve(local,'../../CSAT-Learning-Portal'));
const cfg=JSON.parse(fs.readFileSync(path.join(local,'csat-qa.json')));
const host='127.0.0.1',port=3126,origin='http://'+host+':'+port;
const api='http://127.0.0.1:53678',oj='https://127.0.0.1:19766';
if (fs.readdirSync(root).some(p=>p.startsWith('.env')&&p!=='.env.example')) throw Error('Requires isolated checkout');
process.chdir(root);
// Use only a local QA build to keep Next.js from reloading forms during browser tests.
const retained=process.env.CSAT_PROFILE_TEST==='retained';
const builtFixture=(retained||process.env.CSAT_PROFILE_TEST==='disposable') && process.env.CSAT_QA_BUILT==='1';
// A compiled local UI must never enable production mail.
if(builtFixture)process.env.VERCEL_ENV='development';
Object.assign(process.env,{NODE_ENV:builtFixture?'production':'development',NEXT_PUBLIC_CSAT_LOCAL_LESSONS:'1',NEXT_PUBLIC_SUPABASE_URL:api,NEXT_PUBLIC_SUPABASE_ANON_KEY:'synthetic-anon',
 SUPABASE_SERVICE_ROLE_KEY:randomUUID(),APP_ORIGIN:origin,CSAT_OJ_ENABLED:'true',CSAT_OJ_ORIGIN:oj,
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
const {localPortalDB,parent,as,id,value,upgradeReviewCheckpoint}=require(root+'/database/tests/portal-upgrade-helper.cjs');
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
process.env.CSAT_MINIMUM_FILE=accessState+'.minimum';
// Keep class changes across Node restarts only within this disposable VM.
const classFile=accessState+'.classes';
const signClasses=bytes=>require('node:crypto').createHmac('sha256',cfg.manage).update(accessState).update(bytes).digest();
async function saveClasses(db){
 if(verifyWorkflows||process.env.CSAT_PROFILE_TEST==='disposable')return;
 const bytes=Buffer.from(await (await snapshot(db)).arrayBuffer());
 fs.writeFileSync(classFile+'.tmp',Buffer.concat([signClasses(bytes),bytes]),{mode:0o600});
 fs.renameSync(classFile+'.tmp',classFile);
}
async function setup(){
 if(retained&&(!fs.existsSync(classFile)||!fs.existsSync(accessState)))
   throw Error('Thiếu bản lưu lớp hoặc danh mục OJ của phiên hiện tại.');
 if(!verifyWorkflows&&fs.existsSync(classFile)){
   const raw=fs.readFileSync(classFile),bytes=raw.subarray(32);
   if(!signClasses(bytes).equals(raw.subarray(0,32)))throw Error('Invalid local class checkpoint');
   const {PGlite}=require(root+'/database/tests/node_modules/@electric-sql/pglite');
   const db=new PGlite({loadDataDir:new Blob([bytes])});
   if(!retained)await db.exec('reset role; delete from csat_internal.oj_bindings; delete from csat_internal.oj_co_teachers; delete from csat_internal.oj_access_log; delete from oj_class_organizations');
   return db;
 }
 const db=await localPortalDB();
 await db.query("update classes set end_date=current_date+90, name='Lớp mẫu CSATOJ' where class_id=$1",[id(30)]);
 await db.query("update students set name='Minh Anh (hồ sơ thử nghiệm)' where student_id=$1",[id(10)]);
 // Keep the historic June records. Add two completed lessons for this week's linked contests.
 for(const [session,offset] of [[43,2],[44,1]]){
   await db.query("insert into sessions(session_id,class_id,date,start_time,end_time,status,csat_fee_snapshot,tutor_id_snapshot) values ($1,$2,(now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date-$3::int,'18:00','19:00','completed',30000,$4)",[id(session),id(30),offset,id(20)]);
   await db.query("insert into session_attendance(attendance_id,session_id,student_id,status,tuition_fee_snapshot) values ($1,$2,$3,'attended',100000)",[id(session+12),id(session),id(10)]);
 }
 const multi=verifyWorkflows||process.env.CSAT_QA_FAMILY!=='0';
 process.env.CSAT_QA_FAMILY=multi?'1':'0';
 if(multi){
   await db.query("update students set name='Minh Anh' where student_id=$1",[id(10)]);
   await db.query("update classes set name='Luyện thi chuyên Tin' where class_id=$1",[id(30)]);
   await db.query("insert into students(student_id,name,date_of_birth) values($1,'Đức Anh','2015-05-12')",[id(12)]);
   await db.query("insert into classes(class_id,tutor_id,name,start_date,end_date,csat_fee_per_session) values($1,$2,'C++ nhập môn',current_date-12,current_date+90,30000)",[id(31),id(20)]);
   await db.query("insert into class_fee_history(class_id,effective_from,fee,source,reason) values($1,current_date-12,30000,'baseline','Đơn giá lớp mẫu')",[id(31)]);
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
 if(verifyWorkflows)return db;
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
 tutor_payment_accounts:[],tutor_record_receipt:['p_payment_id','p_request_id','p_expected_balance'],
 tutor_study:['p_student','p_class'],lesson_content:['p_class','p_input'],course_progress:['p_class','p_input'],class_course:['p_class','p_input'],
 peer_profile:['p_student','p_class','p_change'],
 tutor_publication:['p_class','p_student','p_action','p_version','p_payload'],
 student_detail:['p_student_id'],
 session_attendance_roster:['p_session_id'],take_attendance_safe:['p_session_id','p_attendance_data'],
 save_learning_record:['p_class_id','p_kind','p_student_id','p_session_id','p_expected_revision','p_body','p_publish'],
 record_learning_progress:['p_class','p_student','p_kind','p_ref','p_revision','p_publish','p_body'],
 manage_class:['p_action','p_class_id','p_data','p_request_id'],
 save_student_review:['p_review_id','p_student_id','p_class_id','p_expected_updated_at','p_month_year',
   'p_context','p_general','p_attitude','p_logical','p_status','p_tags','p_review_period','p_period_start',
   'p_session_id','p_summary_done','p_summary_blocker','p_summary_next'],
 tutor_month_summary:['p_start_date','p_end_date'],tutor_billing_history:['p_period'],learning_month_queue:['p_month'],learning_workspace:['p_class_id','p_month'],current_tutor_id:[],oj_grants_workspace:['p_class','p_search'],oj_save_session_groups:['p_id','p_values','p_revision','p_groups'],oj_save_other_contests:['p_class','p_values','p_revision'],oj_session_roster:['p_session']};
const familyWrites={
 admin_parent_preference:['p_student','p_revision','p_skip'],
 admin_save_family_contact:['p_parent_id','p_display_name','p_phone','p_students','p_active','p_revision','p_reason','p_link'],
 admin_save_family:['p_parent_id','p_display_name','p_phone','p_students','p_active','p_revision','p_reason'],
 admin_move_child:['p_student','p_from','p_to','p_from_revision','p_to_revision','p_reason'],
 admin_new_child:['p_parent','p_revision','p_name','p_birth','p_reason'],
 admin_transfer_parent:['p_parent_id','p_auth_uid','p_revision','p_reason','p_blocked'],
 admin_import_parent_contacts:['p_rows'],
 admin_start_account_removal:['p_kind','p_id','p_mode','p_request_id','p_revision']
};
const adminMethods={
 ...familyWrites,parent_contact_candidates:[],admin_parent_google_candidates:['p_email'],account_removal_operation:['p_request_id'],
 admin_class_reviews:['p_class_id','p_month'],
 admin_review_followup:['p_action','p_review_id','p_request_id','p_message'],
 reconcile_email:['p_kind','p_id','p_outcome','p_note'],
 admin_learning_settings:['p_action','p_data'],review_email_overview:[],review_email_work:['p_action','p_data'],
 class_candidates:[],class_conflicts:['p_data'],
 create_class_with_learning:['p_data','p_request_id'],

 path_benchmarks:['p_version','p_levels'],admin_program_catalog:['p_code'],admin_class_weeks:['p_rooms'],
 admin_finance_summary:[],admin_class_history:['p_class_id','p_tutor_id'],admin_tutor_salary_history:['p_tutor_id'],admin_save_student:['p_student_id','p_data','p_revision'],admin_parent_link_details:['p_parents'],
 billing_report:['p_start_date','p_end_date','p_period'],get_unique_billing_periods:[]
};
const methods={class_week:['p_room','p_revision','p_slots'],tutor_profile_detail:['p_tutor_id'],save_tutor_profile:['p_tutor_id','p_revision','p_data'],finish_account_removal:['p_request_id'],...adminMethods,...tutorMethods,
 learning_context:['p_student','p_class'],peer_report:['p_student','p_class'],oj_peer_batch:['p_week','p_instance','p_measure'],
 oj_weekly_targets:['p_class','p_week','p_run'],oj_sync_claim:['p_instance'],oj_sync_finish:['p_lease','p_as_of','p_result'],oj_insight_selection:['p_fingerprint','p_codes'],
 parent_class_portal:['p_student','p_room','p_month','p_page'],parent_study:['p_student'],parent_courses:['p_student'],parent_tuition:['p_student'],parent_growth:['p_student'],parent_mark_read:['p_keys'],parent_family_board:['p_month'],parent_family:[],parent_access:[],parent_contest_lessons:['p_student'],parent_portal:['p_student_id','p_month','p_review_page'],learning_progress_view:['p_student','p_class'],
 oj_account_context:['p_student','p_session','p_actor'],oj_request_slot:['p_instance','p_manage','p_retry'],
 oj_invalidate_account:['p_student','p_revision'],oj_practice_context:['p_student','p_actor','p_until']
};
const send=(res,data,status=200)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data))};
async function main(){
 const family=require('./family.cjs').configure(local,root,cfg,id,sessions.parentCookie);
 const proxy=https.createServer({key:fs.readFileSync(path.join(local,'local.key')),cert:fs.readFileSync(path.join(local,'local.crt'))},(req,res)=>{
   if(!req.url.startsWith('/api/csat/v2/'))return send(res,{},404);
   const upstream=http.request({host,port:19765,path:req.url,method:req.method,headers:{...req.headers,host:'127.0.0.1:19765'}},r=>{
     console.log(req.method,req.url.split('?')[0],r.statusCode);res.writeHead(r.statusCode,r.headers);r.pipe(res);
   });upstream.on('error',()=>send(res,{},502));req.pipe(upstream);
 });
 if(!verifyWorkflows)await new Promise(resolve=>proxy.listen(19766,host,resolve));
 const db=await setup();
 await db.exec('reset role');
 if(!await value(db,"select to_regclass('csat_internal.class_courses')"))
   await db.exec(fs.readFileSync(root+'/database/migrations/20261225_68_courses.sql','utf8'));
 if(!await value(db,"select exists(select from csat_internal.schema_migrations where version='20261226_69')"))
   await db.exec(fs.readFileSync(root+'/database/migrations/20261226_69_oj_courses_only.sql','utf8'));
 if(!await value(db,"select exists(select from csat_internal.schema_migrations where version='20261227_70')"))
   await db.exec(fs.readFileSync(root+'/database/migrations/20261227_70_course_progress.sql','utf8'));
 if(!await value(db,"select exists(select from csat_internal.schema_migrations where version='20261228_71')"))
   await db.exec(fs.readFileSync(root+'/database/migrations/20261228_71_attendance_content.sql','utf8'));
 if(!await value(db,"select exists(select from csat_internal.schema_migrations where version='20261229_72')"))
   await db.exec(fs.readFileSync(root+'/database/migrations/20261229_72_oj_lesson_goals.sql','utf8'));
 if(!await value(db,"select exists(select from csat_internal.schema_migrations where version='20261230_73')"))
   await db.exec(fs.readFileSync(root+'/database/migrations/20261230_73_study_report.sql','utf8'));
 if(!await value(db,"select exists(select from csat_internal.schema_migrations where version='20261231_74')"))
   await db.exec(fs.readFileSync(root+'/database/migrations/20261231_74_parent_class_portal.sql','utf8'));
 if(!await value(db,"select exists(select from csat_internal.schema_migrations where version='20270101_75')"))
   await db.exec(fs.readFileSync(root+'/database/migrations/20270101_75_class_tutor_only.sql','utf8'));
 // Fictional peers have no corresponding accounts on the judge.
 const excluded=new Set([id(601),...Array.from({length:16},(_,i)=>id(610+i))]);
 const access=require(root+'/scripts/local/oj-access.cjs').access(db,cfg,oj,verifyWorkflows?null:accessState,excluded);
 await access.init(id(1),retained);
 // A later unlink or replacement in the signed directory supersedes an older class dump.
 if(!verifyWorkflows&&fs.existsSync(classFile))await db.exec(`delete from student_oj_accounts a where not exists
   (select from csat_internal.oj_bindings b where b.kind='student' and b.owner=a.student_id and b.target=a.profile_id)
   and not (a.profile_id between 300610 and 300625 and a.username='qa_peer_'||(a.profile_id-300000)::text)`);
 // Older local checkpoints must never silently lose pending or failed moves.
 await db.exec(`reset role; DO $$ BEGIN
   IF to_regclass('csat_internal.local_transfers') IS NOT NULL THEN
     LOCK TABLE csat_internal.local_transfers IN ACCESS EXCLUSIVE MODE;
     IF EXISTS(SELECT FROM csat_internal.local_transfers) THEN
       RAISE EXCEPTION 'Bản lưu còn lịch chuyển lớp cũ. Cần đối chiếu trước khi nâng cấp.';
     END IF;
     DROP TABLE csat_internal.local_transfers;
   END IF;
 END $$;`);
 const settings=await require(root+'/scripts/local/class-settings.cjs').settings({db,as,value,access,save:saveClasses});
 if(!await value(db,"select exists(select from csat_internal.schema_migrations where version='20270102_76')"))
   await db.exec(fs.readFileSync(root+'/database/migrations/20270102_76_student_status.sql','utf8'));
 if(!await value(db,"select exists(select from csat_internal.schema_migrations where version='20270103_77')"))
   await db.exec(fs.readFileSync(root+'/database/migrations/20270103_77_tutor_no_archive.sql','utf8'));
 if(!await value(db,"select exists(select from csat_internal.schema_migrations where version='20270104_78')"))
   await db.exec(fs.readFileSync(root+'/database/migrations/20270104_78_parent_contact.sql','utf8'));
 if(!await value(db,"select exists(select from csat_internal.schema_migrations where version='20270105_79')"))
   await db.exec(fs.readFileSync(root+'/database/migrations/20270105_79_parent_preference.sql','utf8'));
 if(!await value(db,"select exists(select from csat_internal.schema_migrations where version='20270106_80')"))
   await db.exec(fs.readFileSync(root+'/database/migrations/20270106_80_student_family.sql','utf8'));
 if(!await value(db,"select exists(select from csat_internal.schema_migrations where version='20270107_81')"))
   await db.exec(fs.readFileSync(root+'/database/migrations/20270107_81_admin_only_enrollment.sql','utf8'));
 if(!await value(db,"select exists(select from csat_internal.schema_migrations where version='20270108_82')"))
   await db.exec(fs.readFileSync(root+'/database/migrations/20270108_82_tutor_scope.sql','utf8'));
 if(!await value(db,"select exists(select from csat_internal.schema_migrations where version='20270109_83')"))
   await db.exec(fs.readFileSync(root+'/database/migrations/20270109_83_period_reviews.sql','utf8'));
 if(!await value(db,"select exists(select from csat_internal.schema_migrations where version='20270110_84')"))
   await db.exec(fs.readFileSync(root+'/database/migrations/20270110_84_attendance_focus.sql','utf8'));
 if(!await value(db,"select exists(select from csat_internal.schema_migrations where version='20270111_85')"))
   await db.exec(fs.readFileSync(root+'/database/migrations/20270111_85_tutor_profile.sql','utf8'));
 if(!await value(db,"select exists(select from csat_internal.schema_migrations where version='20270112_86')"))
   await db.exec(fs.readFileSync(root+'/database/migrations/20270112_86_class_week.sql','utf8'));
 if(!await value(db,"select exists(select from csat_internal.schema_migrations where version='20270113_87')"))
   await db.exec(fs.readFileSync(root+'/database/migrations/20270113_87_tutor_week.sql','utf8'));
 if(!await value(db,"select exists(select from csat_internal.schema_migrations where version='20270114_88')"))
   await db.exec(fs.readFileSync(root+'/database/migrations/20270114_88_class_creation.sql','utf8'));
 await upgradeReviewCheckpoint(db);
 if(!await value(db,"select exists(select from csat_internal.schema_migrations where version='20270117_91')"))
   await db.exec(fs.readFileSync(root+'/database/migrations/20270117_91_program_catalog.sql','utf8'));
 if(!await value(db,"select exists(select from csat_internal.schema_migrations where version='20270118_92')"))
   await db.exec(fs.readFileSync(root+'/database/migrations/20270118_92_admin_class_weeks.sql','utf8'));
 if(!await value(db,"select exists(select from csat_internal.schema_migrations where version='20270119_93')"))
   await db.exec(fs.readFileSync(root+'/database/migrations/20270119_93_tutor_receipts.sql','utf8'));
 await db.exec('reset role; create table if not exists csat_internal.local_avatars(path text primary key references public.tutor_avatar_assets(path) on delete cascade,content bytea not null)');
 const catalog=require(root+'/scripts/local/lesson-catalog.cjs').lessons(db,cfg,oj,accessState,as,value);
 const studentAdmin=await require(root+'/scripts/local/student-admin.cjs').students({db,as,value,save:saveClasses,access,actor:id(1),excluded,cfg,oj,
   homeworkSettings:family.homeworkSettings,readTargets:catalog.readTargets});
 const teaching=await require(root+'/scripts/local/teaching.cjs').teaching({db,as,value,students:studentAdmin,access,actor:id(1),save:saveClasses,excluded});
 if(verifyWorkflows){
   access.tick=access.record=async()=>{};
 }else{
 await studentAdmin.due();
 await teaching.due();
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
 }
 if(!verifyWorkflows)await catalog.restore();
 const studio=require(root+'/scripts/local/assignments.cjs').assignments(db,cfg,oj,as,value,catalog,id(1),accessState);
 const desk=await require(root+'/scripts/local/coordination.cjs').desk({db,as,value,teaching,studio,actor:id(1),save:saveClasses,access});
 await db.exec('reset role');
 await db.exec(`create or replace function pg_temp.portal_lesson(room uuid,sid uuid,content jsonb)
 returns jsonb language plpgsql security definer set search_path='' as $$
 declare s public.sessions;
 begin
  select * into s from public.sessions where session_id=sid and class_id=room and status='completed' for update;
  if not found then raise exception 'Buổi chưa hoàn tất.' using errcode='22023'; end if;
  perform csat_internal.save_lesson(s,content);
  return public.course_progress(room,jsonb_build_object('action','read'));
 end $$;
 revoke all on function pg_temp.portal_lesson(uuid,uuid,jsonb) from public;
 grant execute on function pg_temp.portal_lesson(uuid,uuid,jsonb) to authenticated;`);
 if(verifyWorkflows){
   try{await require('./unified.cjs').verify({db,desk,teaching,studentAdmin,as,id,value})}
   finally{await db.close()}
   return;
 }
 const operations=require(root+'/scripts/local/operations.cjs').operations({db,as,value,desk,studio,access,actor:id(1),save:saveClasses});
 const funds=await require(root+'/scripts/local/funds.cjs').funds({db,as,value,actor:id(1),save:saveClasses});
 const journal=await require(root+'/scripts/local/journal.cjs').service({db,as,value,actor:adminUser.id,adminName:adminUser.user_metadata.name,save:saveClasses,funds,desk});
 if(process.env.CSAT_QA_FAMILY==='1'){
   if(!fs.existsSync(classFile))await require('./peer-fixture.cjs').seed(db,id,cfg.instance);
   await access.tick(true);
   await parent(db);
   // The sample family can lose access when an admin moves a child or locks the account.
   const peer=fs.existsSync(classFile)?null:await value(db,'select peer_report($1,null)',[id(10)]);
   if(!peer&&!fs.existsSync(classFile))throw Error('Missing synthetic weekly comparison');
   console.log('Peer fixture ready');
 }
 let queue=Promise.resolve();
 let retrySchedule=true;
 let running=false;
 setInterval(()=>{
   if(running)return;
   running=true;
   queue=queue.then(async()=>{await studentAdmin.due();if(await teaching.due())retrySchedule=true;await access.tick();
     if(retrySchedule){await studio.follow();retrySchedule=false}
     await studio.tick();}).catch(e=>console.warn('access',e.code)).finally(()=>{running=false});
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
   if(['/rest/v1/tutor_avatar_assets','/rest/v1/rpc/claim_tutor_avatar_cleanup'].includes(url.pathname)||url.pathname.startsWith('/storage/v1/object/')){
     queue=queue.then(()=>require(root+'/scripts/local/profile-avatar.cjs').avatar({req,res,url,db,send,service,saveClasses}))
       .catch(e=>{console.warn('avatar',e.code);send(res,{message:'Không xử lý được ảnh.'},422)});
     return;
   }
   // Simulate Supabase Auth only for a synthetic parent already queued for hard removal.
   const authTarget=url.pathname.match(/^\/auth\/v1\/admin\/users\/([0-9a-f-]{36})$/i);
   if(authTarget&&req.headers.authorization==='Bearer '+process.env.SUPABASE_SERVICE_ROLE_KEY&&['GET','DELETE'].includes(req.method)){
     queue=queue.then(async()=>{
       await db.exec('reset role');
       const allowed=await value(db,`select exists(select from csat_internal.account_removal_operations o
         where o.kind='parent' and o.state='pending' and o.auth_targets @>
           jsonb_build_array(jsonb_build_object('uid',$1::text,'role','parent','action','delete')))`,[authTarget[1]]);
       if(!allowed)return send(res,{},403);
       const row=(await db.query('select id,raw_app_meta_data as app_metadata from auth.users where id=$1',[authTarget[1]])).rows[0];
       if(!row)return send(res,{code:'user_not_found'},404);
       if(req.method==='DELETE'){
         if((row.app_metadata?.role??'parent')!=='parent')return send(res,{},403);
         await db.query('delete from auth.users where id=$1',[row.id]);
         await saveClasses(db);
       }
       send(res,row);
     }).catch(()=>send(res,{},503));
     return;
   }
   if(admin&&url.pathname==='/rest/v1/announcements'&&req.method==='POST'&&req.headers.origin===origin){
     let body='';req.setEncoding('utf8');
     for await(const chunk of req){body+=chunk;if(body.length>32768)return send(res,{},413)}
     queue=queue.then(async()=>{
       const [a]=JSON.parse(body);
       if(!a.title?.trim()||!a.content?.trim()||(a.link&&!/^https?:\/\//i.test(a.link)))return send(res,{message:'Kiểm tra tiêu đề, nội dung và liên kết.'},422);
       await as(db,'admin');
       await db.query('insert into announcements(title,content,link) values($1,$2,$3)',[a.title,a.content,a.link||null]);
       await saveClasses(db);send(res,[],201);
     }).catch(()=>send(res,{message:'Không lưu được thông báo.'},422));
     return;
   }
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
       class_students_current:"select m.class_id,m.student_id,m.status,jsonb_build_object('student_id',s.student_id,'name',s.name,'parent_number',case when not s.parent_opt_out then s.parent_number end,'parent_link',case when not s.parent_opt_out then s.parent_link end,'parent_opt_out',s.parent_opt_out,'student_contact',s.student_contact) students from class_students_current m join students s using(student_id) join class_current_state c on c.class_id=m.class_id where c.tutor_id=current_tutor_id()",
       attendance_current:'select a.session_id,a.student_id,a.status from attendance_current a join sessions s using(session_id) join class_current_state c on c.class_id=s.class_id where c.tutor_id=current_tutor_id()',
       learning_records:"select r.session_id,r.class_id,r.kind,r.published from learning_records r join class_current_state c using(class_id) where c.tutor_id=current_tutor_id() and r.kind='session'",
       sessions:"select s.*,jsonb_build_object('class_id',c.class_id,'name',c.name) classes from sessions s join class_current_state c using(class_id) where c.tutor_id=current_tutor_id()",
       announcements:'select * from announcements order by created_at desc limit 5'
     };
     if(admin)Object.assign(tables,{
       parent_portal_settings:'select * from parent_portal_settings',
       tutor_public_profiles:'select * from tutor_public_profiles',
       review_email_outbox:`select outbox_id,month,kind,recipient,status,attempts,error_code,accepted_at,next_attempt_at,email_reconciliations from review_email_outbox o left join lateral (select coalesce(jsonb_agg(jsonb_build_object('outcome',e.outcome,'note',e.note,'created_at',e.created_at)),'[]') as email_reconciliations from email_reconciliations e where e.review_outbox_id=o.outbox_id) r on true order by o.created_at desc limit 100`,
       class_current_state:"select c.*,jsonb_build_object('name',t.name) tutors from class_current_state c left join tutors t using(tutor_id)",
       class_students:"select m.class_id,m.student_id,jsonb_build_object('student_id',s.student_id,'name',s.name) students from class_students m join students s using(student_id)",
       class_students_current:"select m.*,jsonb_build_object('name',s.name) students from class_students_current m join students s using(student_id)",
       tutors:'select t.* from tutors t where t.is_deleted is not true',
       consultation_requests:`select request_id,data,created_at,status,revision,updated_at,
         array(select jsonb_build_object('old_status',h.old_status,'new_status',h.new_status,'revision',h.revision,'created_at',h.created_at)
           from consultation_status_history h where h.request_id=r.request_id) consultation_status_history from consultation_requests r`,
       billing_periods:'select period_id,label from billing_periods',
       parent_accounts:`select p.parent_id,p.contact_link,p.display_name,p.phone,p.active,p.revision,
         array(select jsonb_build_object('auth_uid',i.auth_uid,'state',i.state,'revision',i.revision)
           from parent_identity_links i where i.parent_id=p.parent_id) parent_identity_links,
         array(select jsonb_build_object('student_id',s.student_id,'students',jsonb_build_object('name',s.name,'parent_link',s.parent_link,'date_of_birth',s.date_of_birth,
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
       }else if(admin&&name==='students'&&url.searchParams.get('select')?.includes('parent_student_links')){
         rows=(await db.query(`select s.student_id,s.name,s.date_of_birth::text,s.parent_number,
           array(select jsonb_build_object('parent_id',l.parent_id) from parent_student_links l where l.student_id=s.student_id) parent_student_links,
           array(select jsonb_build_object('status',m.status,'classes',jsonb_build_object('name',c.name,'status',c.status))
             from class_students_current m join class_current_state c using(class_id) where m.student_id=s.student_id) class_students
           from students s where s.is_deleted is not true and not s.parent_opt_out order by s.name,s.student_id`)).rows;
       }else rows=(await db.query(tables[name])).rows;
       // Keep the Admin directory consistent with teaching. Peer fixtures are for parent comparisons only.
       if(admin&&name==='tutors'&&url.searchParams.get('status')==='eq.active')rows=rows.filter(t=>t.status==='active');
       if(admin&&name==='students')rows=rows.filter(row=>!excluded.has(row.student_id));
       if(admin&&name==='class_current_state')rows=rows.filter(row=>!excluded.has(row.class_id));
       for(const row of rows)for(const k of ['date','start_date','end_date']){
         if(row[k] instanceof Date)row[k]=row[k].toISOString().slice(0,10);
       }
       for(const [k,v] of url.searchParams){
         if(name==='students'&&k==='parent_opt_out'&&v==='eq.false')rows=rows.filter(r=>!r.parent_opt_out);
         if(name==='parent_accounts'&&['phone','parent_id'].includes(k)&&v.startsWith('eq.'))rows=rows.filter(r=>r[k]===v.slice(3));
         if(k==='billing_period'&&v==='is.null')rows=rows.filter(r=>r.billing_period==null);
         if(['class_id','session_id','start_time','end_time','date','status','period_id','student_id','tutor_id','tutor_id_snapshot'].includes(k)&&v.startsWith('eq.'))rows=rows.filter(r=>r[k]===v.slice(3));
         if(['name','display_name','phone','parent_number'].includes(k)&&v.startsWith('ilike.'))rows=rows.filter(r=>String(r[k]||'').toLowerCase().includes(v.slice(6).replaceAll('%','').toLowerCase()));
         if(['session_id','class_id'].includes(k)&&v.startsWith('in.'))rows=rows.filter(r=>v.slice(4,-1).split(',').includes(r[k]));
         if(k==='review_status'&&v.startsWith('eq.'))rows=rows.filter(r=>r[k]===v.slice(3));
         if(['date','end_date'].includes(k)&&/^(gte|lte)\./.test(v))rows=rows.filter(r=>v.startsWith('gte.')?r[k]>=v.slice(4):r[k]<=v.slice(4));
       }
       if(name==='sessions')rows.sort((a,b)=>url.searchParams.get('order')==='date.desc'?String(b.date).localeCompare(String(a.date)):a.start_time.localeCompare(b.start_time));
       if(name==='parent_accounts')rows.sort((a,b)=>a.display_name.localeCompare(b.display_name,'vi')||a.parent_id.localeCompare(b.parent_id));
       const total=rows.length;
       const offset=Number(url.searchParams.get('offset'))||0;
       if(admin&&['parent_accounts','students'].includes(name))rows=rows.slice(offset,offset+(Number(url.searchParams.get('limit'))||total));
       res.setHeader('Content-Range',rows.length?offset+'-'+(offset+rows.length-1)+'/'+total:'*/'+total);
       send(res,req.headers.accept?.includes('vnd.pgrst.object')?rows[0]??null:rows);
     }).catch(e=>{console.warn(name,e.message);send(res,{},403)});
     return;
   }
   const method=url.pathname.split('/').pop();
   if(method==='create_class_with_learning'&&!admin)return send(res,{},403);
   if(!Object.hasOwn(methods,method)||req.method!=='POST')return send(res,{},404);
   let buf='';for await(const chunk of req)buf+=chunk;
   queue=queue.then(async()=>{
     const input=JSON.parse(buf||'{}'),args=methods[method].map(k=>input[k]??null);
     if(method==='take_attendance_safe'){
       if(!staff&&!admin)return send(res,{},403);
       const result=await db.transaction(tx=>teaching.attendance(tx,args[0],args[1],admin?'admin':'tutor'));
       await saveClasses(db);
       return send(res,result);
     }
     if(method==='course_progress'&&input.p_input?.action==='record')return send(res,{message:'Chốt nội dung tại buổi học.'},409);
     if(method==='course_progress'&&input.p_input?.action==='lesson'){
       if(!staff&&!admin)return send(res,{},403);
       const result=await db.transaction(async tx=>{
         await as(tx,session.role);
         return value(tx,'select pg_temp.portal_lesson($1,$2,$3)',[args[0],input.p_input.sid,JSON.stringify(input.p_input.content)]);
       });
       await saveClasses(db);
       return send(res,result);
     }
     if((admin||staff)&&['lesson_content','course_progress'].includes(method)&&input.p_input?.action==='read')await studio.syncGoals(true);
     if(['lesson_content','course_progress','class_course'].includes(method))args[1]=JSON.stringify(args[1]);
     if(method==='reconcile_email'&&(!admin||args[0]!=='review'))return send(res,{},403);
     if(method==='review_email_work'&&args[0]!=='preview')return send(res,{},403);
     if(method==='admin_learning_settings'||method==='review_email_work')args[1]=JSON.stringify(args[1]);
     if(method==='path_benchmarks'&&args[1]!==null)args[1]=JSON.stringify(args[1]);
     if(['peer_profile','oj_peer_batch'].includes(method)&&args[2]!==null)args[2]=JSON.stringify(args[2]);
     if(['oj_weekly_targets','oj_sync_finish'].includes(method)&&args[2]!==null)args[2]=JSON.stringify(args[2]);
     if(method==='class_candidates'||method==='class_conflicts'){
       if(!admin)return send(res,{},403);
       await as(db,'admin');
       if(method==='class_conflicts')return send(res,await value(db,'select class_conflicts($1)',[JSON.stringify(args[0])]));
       const list=await value(db,'select class_candidates()');
       return send(res,list.filter(s=>!excluded.has(s.id)).map(s=>({...s,rooms:s.rooms.filter(c=>!excluded.has(c.id))})));
     }
     if(method==='admin_new_child')return send(res,{message:'Tạo học sinh trong biểu mẫu học viên.'},409);
     if(method==='admin_save_student'){
       if(!admin||(args[0]&&!args[2]))return send(res,{},403);
       await as(db,'admin');
       const result=await value(db,'select admin_save_student($1,$2,$3)',[args[0],JSON.stringify(args[1]),args[2]]);
       await saveClasses(db);
       await access.record(id(1),'student',{owner:result.student_id,name:result.name,after:result.status});
       await access.tick(true,id(1));
       return send(res,result);
     }
     if(admin&&['manage_class','create_class_with_learning'].includes(method)){
       if(method==='manage_class'&&!['change_tutor','set_status','add_sessions','update_student_fee','update_csat_fee','rename_class','verify_session_roster','verify_attendance_fee'].includes(args[0]))return send(res,{},403);
       await db.exec('reset role');
       const creating=method==='create_class_with_learning';
       if(creating?args[0]?.students?.some(s=>excluded.has(s.student_id)):excluded.has(args[2]?.student_id))
         return send(res,{code:'22023',message:'Học sinh không có trong danh sách.'},422);
       const plan=creating?await access.planOrg(input.p_data?.ojPlan):null;
       await as(db,'admin');
       const previous=creating?null:(await db.query('select name,status,tutor_id from class_current_state where class_id=$1',[args[1]])).rows[0];
       const result=await db.transaction(async tx=>{
         const saved=creating?await value(tx,'select create_class_with_learning($1,$2)',[JSON.stringify(args[0]),args[1]]):
           await value(tx,'select manage_class($1,$2,$3,$4)',[args[0],args[1],JSON.stringify(args[2]),args[3]]);
         if(creating||args[0]==='add_sessions')await teaching.validateAdded(tx,creating?saved.class_id:args[1],creating?null:args[2].sessions);
         return saved;
       });
       await saveClasses(db);
       if(!creating&&['edit_session','edit_sessions','cancel_sessions','set_status'].includes(args[0])){
         try{await studio.follow();retrySchedule=false}catch{retrySchedule=true;result.message='Đã lưu lớp. Chưa đồng bộ được lịch contest.'}
       }
       const values=creating?args[0]:args[2];
       await access.record(id(1),creating?'create':args[0],{
         owner:result.class_id||args[1],name:creating?values.name:undefined,
         student:values.student_id,tutor:values.new_tutor_id||values.tutor_id,
         reason:values.notes||values.reason,date:values.effective_date,
         before:args[0]==='rename_class'?previous?.name:args[0]==='set_status'?previous?.status:undefined,
         after:values.new_name||values.status,priorTutor:args[0]==='change_tutor'?previous?.tutor_id:undefined
       });
       if(plan)await access.schedule(result.class_id,plan,id(1),'Thiết lập khi tạo lớp',args[1]);
       const current=await access.admin({op:'sync'},id(1));
       const job=current.jobs.find(j=>j.owner===result.class_id);
       if(job||current.pending)result.message='Đã lưu lớp. '+(job?.error||'Đang chờ OJ xác nhận.');
       return send(res,result);
     }
     if(['class_week','save_tutor_profile','tutor_profile_detail'].includes(method)){
       if(!admin&&!staff)return send(res,{},403);
       await as(db,session.role);
       if(method==='save_tutor_profile'||(method==='class_week'&&args[2]!==null))args[2]=JSON.stringify(args[2]);
     }else if(Object.hasOwn(adminMethods,method)||admin&&['lesson_content','course_progress','class_course','session_attendance_roster','take_attendance_safe','student_detail','learning_month_queue','learning_workspace','oj_grants_workspace','oj_session_roster'].includes(method)){
       if(!admin)return send(res,{},403);
       await as(db,'admin');
       if(method==='admin_start_account_removal'&&args[0]!=='parent')return send(res,{},403);
       if(method==='admin_import_parent_contacts')args[0]=JSON.stringify(args[0]);
       if(method==='get_unique_billing_periods')return send(res,(await db.query('select * from get_unique_billing_periods()')).rows);
     }else if(Object.hasOwn(tutorMethods,method)||(staff&&['learning_progress_view','peer_report','learning_context'].includes(method))){
       if(!staff)return send(res,{},403);
       if(method==='save_learning_record')return send(res,{},403);
       if(method==='manage_class'&&args[0]!=='add_sessions')return send(res,{},403);
       if(method==='manage_class')args[2]=JSON.stringify(args[2]);
       if(method==='tutor_publication')args[4]=JSON.stringify(args[4]);
       if(method==='save_student_review')args[10]=JSON.stringify(input.p_tags);
       if(method==='oj_save_session_groups')args[3]=JSON.stringify(args[3]);
       await as(db,'tutor');
     }else if(method==='finish_account_removal'||method.startsWith('oj_')){
       if(req.headers.apikey!==process.env.SUPABASE_SERVICE_ROLE_KEY)return send(res,{},403);
       await service(db);
     }else{
       if(session?.role!=='parent')return send(res,{},403);
       await parent(db);
     }
     const sql='select '+method+'('+args.map((_,i)=>'$'+(i+1)).join(',')+')';
     const result=method==='manage_class'&&args[0]==='add_sessions'?await db.transaction(async tx=>{
       const saved=await value(tx,sql,args);
       await teaching.validateAdded(tx,args[1],input.p_data.sessions);
       return saved;
     }):await value(db,sql,args);
     // Mirror parent_class_portal scope for the tutor preview after the RPC verified access.
     if(staff&&method==='learning_context'&&result){
       await db.exec('reset role');
       const single=await value(db,`select count(*)=1 and bool_and(c.class_id=$2)
         from class_students_current m join classes c using(class_id)
         where m.student_id=$1 and m.status='active' and c.status='active'`,args);
       if(!single)return send(res,null);
     }
     if(admin&&method==='learning_month_queue'&&Array.isArray(result))
       return send(res,result.filter(row=>!excluded.has(row.class_id)&&!excluded.has(row.student_id)));
     if(['parent_portal','parent_class_portal'].includes(method)&&result?.student?.student_id)
       result.directions=await settings.directions(result.student.student_id);
     if(Object.hasOwn(familyWrites,method)||needsCheckpoint(method,input))await saveClasses(db);
     if(method==='oj_sync_finish'){
       await db.exec('reset role');
       const check=await value(db,"select jsonb_build_object('as_of',as_of,'result',result) from csat_internal.oj_sync where lease=$1",[args[0]]);
       fs.writeFileSync(path.join(local,'sync-check.json'),JSON.stringify(check));
     }
     console.log(method,'ok');send(res,result);
   }).catch(e=>{console.error(method,e.code,e.message.slice(0,130));send(res,e.public?{code:'22023',message:e.message}:{code:e.code,message:['40001','42501','22023','23514','23505'].includes(e.code)?e.message:undefined},403)});
 }).listen(53678,host);
 const app=require(root+'/node_modules/next')({dev:!builtFixture,webpack:!builtFixture,dir:root,hostname:host,port});
 await app.prepare();
 const handle=app.getRequestHandler();
 sessions.install();
 http.createServer(async(req,res)=>{
   if(req.headers.host!==host+':'+port)return send(res,{},403);
   const session=sessions.resolve(req);
   if(await sessions.handle(req,res,session))return;
   const route=req.url.split('?')[0];
   if(route==='/qa-profile-check' && process.env.CSAT_PROFILE_TEST==='disposable' && session?.role==='admin')
     return send(res,{disposable:true});
   const isAdmin=session?.role==='admin';
   if(route==='/admin/oj/studio'||route==='/admin/oj/assign'){
     if(!isAdmin||req.method!=='GET')return send(res,{error:'Cần phiên quản trị Portal.'},403);
     if(route==='/admin/oj/studio'){
       const params=new URL(req.url,origin).searchParams;
       const tab=params.get('tab');
       let dest;
       if(tab==='assign'){
         const target=new URLSearchParams();
         for(const key of ['room','session','other','range','first','last']){
           const value=params.get(key)||(key==='room' && params.get('class'));
           if(value && (['room','session'].includes(key)?/^[a-f0-9-]{36}$/i:/^\d{1,4}$/).test(value))
             target.set(key,value);
         }
         dest='/admin/oj/assign?'+target;
       }else if(tab==='history' && ['access','links','sync','repair'].includes(params.get('type'))){
         dest='/admin/oj/access?view=history';
       }else{
         const section=['bank','contests','templates','grading','history'].includes(tab)?tab:'bank';
         dest='http://127.0.0.1:19765/api/csat/v2/studio/?tab='+section;
       }
       res.writeHead(302,{Location:dest,'Cache-Control':'no-store'});return res.end();
     }
     res.writeHead(200,{'Content-Type':'text/html; charset=UTF-8','Cache-Control':'no-store','X-Frame-Options':new URL(req.url,origin).searchParams.get('embedded')==='1'?'SAMEORIGIN':'DENY',
       'Content-Security-Policy':"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'"});
     return res.end(fs.readFileSync(path.join(root,'scripts/local/assignments.html')));
   }
   if(route==='/api/local/studio')return send(res,{error:'Đã chuyển sang CSATOJ.'},403);
   if(route==='/api/local/teaching'||route==='/api/local/lesson-history'||route==='/api/local/coordination'||route==='/api/local/operations'){
     const teacher=route==='/api/local/lesson-history'||(route==='/api/local/coordination'&&session?.role==='tutor');
     if((teacher?session?.role!=='tutor':!isAdmin)||req.method!=='POST'||req.headers.origin!==origin||req.headers['content-type']!=='application/json')return send(res,{},403);
     req.setEncoding('utf8');
     const limit=route==='/api/local/teaching'?4*1024*1024+262144:262144;
     let body='';for await(const chunk of req){body+=chunk;if(body.length>limit)return send(res,{error:'Dữ liệu quá lớn.'},413)}
     queue=queue.then(async()=>{
       const input=JSON.parse(body);
       if(route==='/api/local/operations'){
         if(input.op==='journal')return send(res,await journal(input));
         return send(res,input.op==='funds'?await funds(input):await operations(input));
       }
       const result=route==='/api/local/coordination'?await desk.handle(input,teacher):await teaching.handle(input,teacher);
       if(input.op==='confirm'&&['edit','close','move','cancel'].includes(input.input.kind)){
         try{await studio.follow()}catch{retrySchedule=true;result.warning='Đã lưu, đang chờ đồng bộ lịch contest.'}
       }
       send(res,result);
     }).catch(e=>{console.warn('teaching',e.code||e.message.slice(0,80));
       send(res,{error:e.public||['22023','23514','40001'].includes(e.code)?e.message:
         route==='/api/local/operations'?'Chưa thể xác nhận kết quả. Kiểm tra lịch sử kỳ và tải lại dữ liệu.':'Chưa thể xác nhận. Kiểm tra lại lịch và dữ liệu lớp.'},409)});
     return;
   }
   if(route==='/api/local/students'||route==='/api/local/handoff'){
     const handoff=route==='/api/local/handoff';
     if((handoff?session?.role!=='tutor':!isAdmin)||req.method!=='POST'||req.headers.origin!==origin||req.headers['content-type']!=='application/json')return send(res,{},403);
     req.setEncoding('utf8');
     let body='';for await(const chunk of req){body+=chunk;if(body.length>262144)return send(res,{},413)}
     queue=queue.then(async()=>{
       const input=JSON.parse(body);
       send(res,handoff?await studentAdmin.handoff(input.student):await studentAdmin.handle(input));
     }).catch(e=>{console.warn('student admin',e.code||e.message.slice(0,80));
       send(res,{error:e.public||['22023','23514','40001'].includes(e.code)?e.message:'Không thể xác nhận thao tác. Tải lại dữ liệu để kiểm tra.'},409)});
     return;
   }
   if(route==='/api/local/assignments'){
     if(!isAdmin||req.method!=='POST'||req.headers.origin!==origin||req.headers['content-type']!=='application/json')return send(res,{},403);
     req.setEncoding('utf8');
     let body='';for await(const chunk of req){body+=chunk;if(body.length>1000000)return send(res,{error:'Tệp quá lớn.'},413)}
     queue=queue.then(async()=>send(res,await studio.handle(JSON.parse(body))))
       .catch(e=>{console.warn('studio',e.code||e.message.slice(0,80));send(res,{error:e.public?e.message:'Không lưu được. Kiểm tra lại kết nối và dữ liệu.'},e.public?422:503)});
     return;
   }
   if(route==='/api/local/class-settings'){
     if(!(isAdmin||session?.role==='tutor')||req.method!=='POST'||req.headers.origin!==origin||req.headers['content-type']!=='application/json')return send(res,{},403);
     req.setEncoding('utf8');
     let body='';for await(const chunk of req){body+=chunk;if(body.length>16384)return send(res,{},413)}
     queue=queue.then(async()=>send(res,await settings.handle(session,JSON.parse(body))))
       .catch(e=>{console.warn('class-settings',e.code,e.message.slice(0,100));send(res,{error:e.public?e.message:'Chưa xác nhận được thay đổi. Vui lòng tải lại.'},e.status||(e.public?409:503))});
     return;
   }
   if(route==='/api/local/oj-access'){
     if(!isAdmin||req.method!=='POST'||req.headers.origin!==origin||req.headers['content-type']!=='application/json')return send(res,{},403);
     let body='';for await(const chunk of req){body+=chunk;if(body.length>65536)return send(res,{},413)}
     queue=queue.then(async()=>{
       const input=JSON.parse(body);
       try{
         send(res,await access.admin(input,id(1)));
       }catch(error){
         if(['bind','unlink','secondary','applyBatch','createOrg'].includes(input.op))
           await access.record(id(1),'failed',{owner:input.owner,action:input.op,message:error.public?error.message:'Chưa xác nhận được kết quả từ OJ.'});
         throw error;
       }
     })
       .catch(e=>{console.warn('access',e.code||e.message.slice(0,50));send(res,{error:e.public?e.message:'Không thể xác nhận với OJ. Hãy kiểm tra lại.'},e.public?409:503)});
     return;
   }
   const hasTutor=session?.role==='tutor';
   if(route==='/api/local/lesson-contests'){
     if((!hasTutor&&!isAdmin)||req.method!=='POST'||req.headers.origin!==origin||req.headers['content-type']!=='application/json')return send(res,{},403);
     let body='';for await(const chunk of req){body+=chunk;if(body.length>131072)return send(res,{},413)}
     queue=queue.then(async()=>{
       const data=JSON.parse(body);
       send(res,await studio.logged(data,()=>catalog.handle(data,isAdmin),session.user.id,true));
     })
       .catch(e=>{console.warn('catalog',e.code,e.message.slice(0,100));send(res,{error:e.public?e.message:'Chưa xác nhận được dữ liệu. Hãy tải lại trước khi thử lại.'},e.status||503)});
     return;
   }
   const canPost=req.method==='POST'&&req.headers.origin===origin&&(
     isAdmin&&['/api/admin/parents','/api/admin/parents/import','/api/admin/parents/identity','/api/admin/learning/reviews','/api/admin/learning/emails','/api/admin/emails/reconcile','/api/admin/learning','/api/learning/class-week','/api/attendance','/api/admin/path-benchmarks','/api/admin/classes','/api/admin/students'].includes(route)&&req.headers['content-type']?.split(';')[0]==='application/json'||
     session?.role==='parent'&&route==='/api/parents/family'||
     hasTutor&&['/api/tutor/payments','/api/tutor/reviews','/api/tutor/reviews/suggest','/api/tutor/classes','/api/learning/progress','/api/tutor/publication','/api/learning/exams','/api/learning/class-week','/api/attendance'].includes(route)&&req.headers['content-type']?.split(';')[0]==='application/json'
   );
   const canSaveProfile=req.method==='PUT'&&req.headers.origin===origin&&
     (hasTutor&&route==='/api/tutor/profile'||isAdmin&&/^\/api\/admin\/tutors\/[0-9a-f-]{36}\/profile$/.test(route));
   if(!['GET','HEAD'].includes(req.method)&&!canPost&&!canSaveProfile)return send(res,{},403);
   req.headers.cookie=session?.cookie||'';
   return handle(req,res);
 }).listen(port,host,()=>{console.log('Ready',origin+'/parents');family.serve()});
}
main().catch(e=>{console.error(e.code,e.message.slice(0,220),e.stack.split('\n').slice(-3));process.exit(1)});
