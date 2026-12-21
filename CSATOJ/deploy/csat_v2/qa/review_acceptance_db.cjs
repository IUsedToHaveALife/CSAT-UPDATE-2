// Private test process. Only newline-delimited commands over stdin, never a listening socket.
const path=require('node:path'),fs=require('node:fs'),readline=require('node:readline');
const root=path.resolve(__dirname,'../../../../CSAT-Learning-Portal');
const {portalDB,as,id,value,parent}=require(path.join(root,'database/tests/portal-upgrade-helper.cjs'));
const reply=payload=>console.log(JSON.stringify(payload));
async function main(){
 const db=await portalDB('20261109_38',undefined,{skipLegacyOJ:true});
 try{
  await db.exec('reset role;truncate learning_history,csat_internal.curriculum_migration_snapshots,learning_records');
  const dir=path.join(root,'database/migrations');
  for(const f of fs.readdirSync(dir).filter(f=>f>='20261109_39'&&f.endsWith('.sql')).sort())
    await db.exec(fs.readFileSync(path.join(dir,f),'utf8'));
  await as(db);
  await value(db,'select admin_save_parent(null,$1,$2,$3,true,null)',['Phụ huynh mẫu','0912345678',id(10)]);
  await parent(db);
  await value(db,"select claim_parent_phone('0912345678')");
  await as(db,'tutor');
  reply({ready:true});
  for await(const line of readline.createInterface({input:process.stdin})){
   const {op,body:r}=JSON.parse(line);
   if(op==='end')break;
   try{
    if(op==='start'){await db.exec('begin');reply({ok:true});continue;}
    if(op==='rollback'){await db.exec('rollback');reply({ok:true});continue;}
    if(op==='parent'){
      await parent(db);
      const data=await value(db,"select parent_portal($1,'2026-06',0)",[id(10)]);
      await as(db,'tutor');reply(data.reviews);continue;
    }
    if(op==='queue'){reply(await value(db,"select learning_month_queue('2026-06')"));continue;}
    if(op==='list'){
     reply((await db.query("select to_jsonb(r) as entry from student_reviews r where class_id=$1 and student_id=$2 and month_year='2026-06'",[id(30),r])).rows.map(x=>x.entry));continue;
    }
    if(op!=='save'||r.class_id!==id(30)||![id(10),id(11)].includes(r.student_id)||r.month_year!=='2026-06'||r.review_period!=='month')throw Error('Unexpected test data');
    // A failed statement must not poison the test transaction.
    await db.exec('savepoint writes');
    try{
     const saved=await value(db,'select save_student_review($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)',
       [r.review_id,r.student_id,r.class_id,r.expected_updated_at,r.month_year,r.review_context,r.general_assessment,
        r.learning_attitude,r.logical_thinking,r.review_status,JSON.stringify(r.tags),r.review_period,r.period_start,r.session_id,
        r.summary_done,r.summary_blocker,r.summary_next]);
     await db.exec('release savepoint writes');
     reply({review:saved});
    }catch(error){
      await db.exec('rollback to savepoint writes');
      reply({code:error.code,error:'Không lưu được nhận xét ở phiên này.'});
    }
   }catch(error){reply({error:error.message,code:error.code});}
  }
 }finally{await db.close();}
}
main().catch(e=>{console.error(e.code,e.message);process.exitCode=1;});
