// Local-only Supabase HTTP adapter. Real Portal SQL functions and Next.js routes.
const fs=require('node:fs'),path=require('node:path'),https=require('node:https'),http=require('node:http');
const {randomUUID,createHash}=require('node:crypto');
const local=path.resolve('.local'),root=fs.realpathSync(path.resolve('../CSAT-Learning-Portal'));
const cfg=JSON.parse(fs.readFileSync(path.join(local,'csat-qa.json')));
const host='127.0.0.1',port=3116,origin='http://'+host+':'+port;
const api='http://127.0.0.1:53668',oj='https://127.0.0.1:19766';
if (fs.readdirSync(root).some(p=>p.startsWith('.env')&&p!=='.env.example')) throw Error('Requires isolated checkout');
process.chdir(root);
Object.assign(process.env,{NODE_ENV:'development',NEXT_PUBLIC_SUPABASE_URL:api,NEXT_PUBLIC_SUPABASE_ANON_KEY:'synthetic-anon',
 SUPABASE_SERVICE_ROLE_KEY:'synthetic-service',APP_ORIGIN:origin,CSAT_OJ_ENABLED:'true',CSAT_OJ_ORIGIN:oj,
 CSAT_OJ_READ_KEY:cfg.read,CSAT_OJ_MANAGE_KEY:cfg.manage,CSAT_OJ_INSTANCE_ID:cfg.instance,CSAT_OJ_MASTERY_ENABLED:'true',
 CSAT_SHADOW_LOCAL_DIR:path.join(local,'assessment-history'),
 CSAT_OJ_SYNC_ENABLED:'true',CSAT_OJ_DETAILS_ENABLED:'true',CONSULTATIONS_EMAIL_ENABLED:'false',CONSULTATIONS_ENABLED:'false',NEXT_TELEMETRY_DISABLED:'1',
 GEMINI_API_KEY:'',GEMINI_MODEL:''});
const {portalDB,parent,as,id,value}=require(root+'/database/tests/portal-upgrade-helper.cjs');
const user={id:id(80),aud:'authenticated',role:'authenticated',app_metadata:{role:'parent',provider:'google'},user_metadata:{name:'Phụ huynh minh họa'}};
const encode=o=>Buffer.from(JSON.stringify(o)).toString('base64url');
const ticket=randomUUID(),staffToken=randomUUID();
const tutor={...user,id:id(2),app_metadata:{role:'tutor',provider:'google'},user_metadata:{name:'Gia sư mẫu'}};
function cookie(staff){
 const viewer=staff?tutor:user;
 const iat=Math.floor(Date.now()/1000),exp=iat+3600;
 const token=encode({alg:'HS256',typ:'JWT'})+'.'+encode({sub:viewer.id,aud:user.aud,exp,iat})+'.'+(staff?staffToken:encode('fixture'));
 return 'sb-127-auth-token=base64-'+encode({user:viewer,access_token:token,token_type:'bearer',expires_at:exp,expires_in:3600,refresh_token:'fixture'});
}
async function service(db){
 await db.exec('reset role');
 await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({role:'service_role'})]);
 await db.exec('set role service_role');
}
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
const tutorMethods={current_tutor_id:[],oj_grants_workspace:['p_class','p_search'],oj_save_session_groups:['p_id','p_values','p_revision','p_groups'],oj_save_other_contests:['p_class','p_values','p_revision'],oj_session_roster:['p_session']};
const methods={...tutorMethods,
 oj_sync_claim:['p_instance'],oj_sync_finish:['p_lease','p_as_of','p_result'],oj_insight_selection:['p_fingerprint','p_codes'],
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
 let queue=Promise.resolve();
 http.createServer(async(req,res)=>{
   const staff=req.headers.authorization?.endsWith('.'+staffToken);
   if(req.url==='/auth/v1/user')return send(res,staff?tutor:user);
   const method=req.url.split('/').pop();
   if(!Object.hasOwn(methods,method)||req.method!=='POST')return send(res,{},404);
   let buf='';for await(const chunk of req)buf+=chunk;
   queue=queue.then(async()=>{
     const input=JSON.parse(buf||'{}'),args=methods[method].map(k=>input[k]??null);
     if(method==='oj_sync_finish'&&args[2]!==null)args[2]=JSON.stringify(args[2]);
     if(Object.hasOwn(tutorMethods,method)){
       if(!staff)return send(res,{},403);
       if(method==='oj_save_session_groups')args[3]=JSON.stringify(args[3]);
       await as(db,'tutor');
     }else if(method.startsWith('oj_')){
       if(req.headers.apikey!=='synthetic-service')return send(res,{},403);
       await service(db);
     }else await parent(db);
     const result=await value(db,'select '+method+'('+args.map((_,i)=>'$'+(i+1)).join(',')+')',args);
     if(method==='oj_sync_finish'){
       await db.exec('reset role');
       const check=await value(db,"select jsonb_build_object('as_of',as_of,'result',result) from csat_internal.oj_sync where lease=$1",[args[0]]);
       fs.writeFileSync(path.join(local,'sync-check.json'),JSON.stringify(check));
     }
     console.log(method,'ok');send(res,result);
   }).catch(e=>{console.error(method,e.code,e.message.slice(0,130));send(res,{code:e.code},403)});
 }).listen(53668,host);
 const app=require(root+'/node_modules/next')({dev:true,webpack:true,dir:root,hostname:host,port});
 await app.prepare();
 const handle=app.getRequestHandler();
 fs.writeFileSync(path.join(local,'gia-su-oj.html'),`<!doctype html><meta charset="utf-8"><title>Gia sư mẫu</title><form action="${origin}/qa-tutor" method="post"><input type="hidden" name="ticket" value="${ticket}"><button>Mở lớp mẫu</button></form><script>document.forms[0].submit()</script>`);
 http.createServer(async(req,res)=>{
   if(req.headers.host!==host+':'+port)return send(res,{},403);
   if(req.method==='POST'&&req.url==='/qa-tutor'){
     let body='';for await(const chunk of req){body+=chunk;if(body.length>150)return send(res,{},403)}
     if(new URLSearchParams(body).get('ticket')!==ticket)return send(res,{},403);
     res.writeHead(303,{Location:'/tutor/oj','Set-Cookie':'qaTutor='+ticket+'; HttpOnly; Path=/; SameSite=Lax'});return res.end();
   }
   const route=req.url.split('?')[0];
   const staff=['/tutor/oj','/api/oj/links','/api/oj/accounts'].includes(route)&&req.headers.cookie?.split('; ').includes('qaTutor='+ticket);
   if(!['GET','HEAD'].includes(req.method)&&!(((staff&&route==='/api/oj/links')||route==='/api/parents/family')&&req.method==='POST'&&req.headers.origin===origin))return send(res,{},403);
   if(req.url==='/'){res.writeHead(302,{location:'/parents'});return res.end();}
   req.headers.cookie=cookie(staff);
   return handle(req,res);
 }).listen(port,host,()=>{console.log('Ready',origin+'/parents');family.serve()});
}
main().catch(e=>{console.error(e.code,e.message.slice(0,220),e.stack.split('\n').slice(-3));process.exit(1)});
