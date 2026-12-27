const fs = require('node:fs');
const codes = ['A1','A2','B','C','A1B','A2B','BC'];
const defaults = {"AB": "HSG Tỉnh lớp 9\nCon học cách viết chương trình C++ từ ý tưởng giải bài, sau đó luyện vét cạn, thống kê, số học, sắp xếp, tìm kiếm và xử lý xâu. Trọng tâm rèn luyện: đọc đúng yêu cầu, chọn cách giải phù hợp, tự kiểm tra kết quả và giải thích được ý tưởng.\n\nChuyên Tin\nCon luyện đề chuyên Tin, tập phân tích đề và kiểm tra các trường hợp dễ bỏ sót. Gia sư đối chiếu bài làm và mục tiêu trường chuyên để chọn nội dung ôn luyện, củng cố phần còn thiếu trước khi tăng độ khó.", "C": "HSG Tỉnh cấp THPT\nChương trình C kết nối kỹ thuật trên mảng, cấu trúc dữ liệu, đệ quy, chia để trị, quay lui, tham lam, tìm kiếm trên đáp án, băm và quy hoạch động. Con luyện chọn thuật toán theo đặc điểm bài toán và giới hạn dữ liệu. Trọng tâm rèn luyện: so sánh các cách giải, giải thích tính đúng đắn, đánh giá độ phức tạp và cải thiện chương trình từ kết quả kiểm thử.\n\nHSG Quốc gia\nTừ nền tảng Nâng cao, hướng tới việc phân tích bài toán sâu hơn, phối hợp nhiều kỹ thuật và rèn khả năng tự tìm lời giải. Gia sư cùng học sinh xem lại bài làm để xác định kiến thức cần củng cố và chuyên đề cần học tiếp. Chương trình HSG Quốc gia sẽ được bổ sung và công bố riêng sau khi trung tâm duyệt. Chương trình C hiện tại là nền tảng để phát triển tiếp."};
function fail(message,status=422) {
  throw Object.assign(Error(message), {public:true,status});
}

// Invoked only in the serialized Portal QA database queue.
async function settings({db,as,value,access,save}) {
  await db.exec('reset role');
  await db.exec(fs.readFileSync(__dirname+'/class-settings.sql','utf8'));
  for(const code of codes) await db.query(
    'insert into csat_internal.program_directions(code,description) values($1,$2) on conflict do nothing',
    [code,defaults[code]||({A1B:defaults.AB,A2B:defaults.AB})[code]||'']);

  async function directions(student) {
    await db.exec('reset role');
    return (await db.query(`select d.code,d.description,array_agg(c.name order by c.name,c.class_id) classes
      from class_students_current m join classes c using(class_id)
      join csat_internal.program_directions d on c.program_code=d.code
      where m.student_id=$1 and m.status='active' and c.status='active' and d.code=any($2::text[]) and d.description<>''
      group by d.code,d.description order by d.code`,[student,codes])).rows;
  }

  async function handle(session,input) {
    const {action,code,revision,class_id:classId,student}=input;
    const actor=session.user.id;
    if(session.role==='admin'){
      await db.exec('reset role');
      if(action==='direction'){
        if(!codes.includes(code)||typeof input.description!=='string'||input.description.length>4000)
          fail('Kiểm tra mã chương trình và mô tả (tối đa 4.000 ký tự).');
        const changed=await db.query(`update csat_internal.program_directions set description=$1,revision=revision+1
          where code=$2 and revision=$3 returning revision`,[input.description.trim(),code,revision]);
        if(!changed.rows.length) fail('Mô tả đã thay đổi, vui lòng tải lại.',409);
        await save(db);
      } else if(action!=='directions') fail('Thao tác không hợp lệ.',403);
      return {items:(await db.query('select * from csat_internal.program_directions where code=any($1::text[]) order by code',[codes])).rows};
    }
    if(session.role!=='tutor'||!classId) fail('Không có quyền.',403);
    await as(db,'tutor');
    const tutor=await value(db,'select current_tutor_id()');
    if(!tutor||actor!==await value(db,'select auth.uid()')) fail('Không có quyền.',403);
    if(!await value(db,'select is_current_class_tutor($1)',[classId])) fail('Bạn không phụ trách lớp này.',403);
    await db.exec('reset role');
    const cls=(await db.query(`select program_code from class_current_state
      where class_id=$1 and tutor_id=$2 and status='active'`,[classId,tutor])).rows[0];
    if(!cls) fail('Bạn không còn phụ trách lớp đang hoạt động này.',403);
    if(!['account','preview','bind','unlink'].includes(action)||!student||
       !await value(db,`select exists(select from class_students_current where class_id=$1 and student_id=$2 and status='active')`,[classId,student]))
      fail('Học sinh không thuộc lớp đang phụ trách.',403);
    const state=await access.admin({op:'read'},actor);
    const row=state.rows.find(r=>r.kind==='student'&&r.owner===student&&r.active);
    if(!row) fail('Hồ sơ không khả dụng.',403);
    if(action==='account') return {label:row.label||'',version:state.version};
    if(state.version!==input.version) fail('Liên kết vừa thay đổi. Hãy mở lại.',409);
    const request={op:action,owner:student,version:state.version,label:input.label,id:input.id,issue:input.issue,
      reason:'Gia sư cập nhật liên kết từ lớp '+classId};
    const result=await access.admin(request,actor);
    if(action==='preview'){
      const {id,label,issue}=result.account;
      if(!['','group'].includes(issue)) fail('Tài khoản không đủ điều kiện liên kết.');
      return {id,label,issue};
    }
    return {ok:true,pending:result.pending};
  }
  return {directions,handle};
}
module.exports={settings};
