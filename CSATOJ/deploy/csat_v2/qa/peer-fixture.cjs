// PGlite only. Anonymous, fictional peers in a separate class; no external OJ accounts are created.
exports.seed=async(db,id,instance)=>{
 await db.exec('reset role');
 const week="(date_trunc('week',(now() at time zone 'Asia/Ho_Chi_Minh')+interval '1 minute')::date-1)";
 await db.query("insert into classes(class_id,tutor_id,name,start_date,end_date,csat_fee_per_session) values($1,$2,'Nhóm mẫu đối chiếu',current_date-90,current_date+90,30000)",[id(601),id(21)]);
 for(const i of [10,...Array.from({length:16},(_,n)=>610+n)]){
   if(i!==10){
     await db.query("insert into students(student_id,name) values($1,$2)",[id(i),'Hồ sơ mô phỏng '+i]);
     await db.query('insert into class_students(class_id,student_id,tuition_fee_per_session) values($1,$2,100000)',[id(601),id(i)]);
     await db.query("insert into student_oj_accounts(student_id,instance_id,profile_id,grant_id,grant_revision,username,state) values($1,$2,$3,$3,1,$4,'active')",[id(i),instance,300000+i,'qa_peer_'+i]);
   }
   await db.query("update students set date_of_birth=make_date(csat_internal.peer_year("+week+")-14,5,12) where student_id=$1",[id(i)]);
   await db.query("insert into csat_internal.peer_profile select $1,9,csat_internal.peer_year("+week+"),(date_trunc('month',"+week+")-interval '8 months')::date,1,$2,now()",[id(i),id(2)]);
   // The current OJ session is on Monday. Seed an explicitly fictional Sunday snapshot for all profiles.
   await db.query("insert into csat_internal.peer_score select student_id,"+week+",instance_id,profile_id,grant_id,grant_revision,revision,$2,.31,22 from student_oj_accounts where student_id=$1",[id(i),i===10?.14:-1.05+(i-610)*.095]);
 }
};
