const test = require('node:test');
const assert = require('node:assert/strict');
const { localPortalDB, as, value, id } = require('./portal-upgrade-helper.cjs');
test('Upgrade old profiles without changing attendance or authorizing student archive', async () => {
  const db = await localPortalDB('20270101_75');
  try {
    const count = () => value(db, 'select count(*) from session_attendance');
    const before = await count();
    await db.exec(`insert into students(name,status,is_deleted) values
      ('left','Nghỉ học',false), ('old','Đang học',true), ('paused','Bảo lưu',false), ('new','Chưa xếp lớp',false), ('future','Sắp học',false)`);
    await db.exec(require('node:fs').readFileSync(__dirname + '/../migrations/20270102_76_student_status.sql','utf8'));
    assert.equal(await count(), before);
    for (const [name,status] of Object.entries({left:'Đã nghỉ',old:'Đã nghỉ',paused:'Tạm dừng',new:'Đang học',future:'Đang học'}))
      assert.equal(await value(db,'select status from students where name=$1 and not is_deleted',[name]), status);
    await assert.rejects(db.exec("update students set status='Bảo lưu'"), {code:'23514'});
    await assert.rejects(db.exec("update students set is_deleted=true"), {code:'23514'});
    await as(db,'admin');
    await assert.rejects(db.query("select admin_start_account_removal('student',$1,'archive',$2,1)", [id(10),id(905)]),{code:'22023'});
  } finally {
    await db.close();
  }
});
