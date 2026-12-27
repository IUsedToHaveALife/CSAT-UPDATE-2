const { test } = require('node:test');
const assert = require('node:assert/strict');
const { localPortalDB, as, id, value } = require('./portal-upgrade-helper.cjs');
const { students } = require('../../scripts/local/student-admin.cjs');

test('one month at a time, draft transfer, edits and idempotent corrections', async () => {
  const db = await localPortalDB();
  try {
    await db.exec('reset role');
    const api = await students({ db, as, value, excluded: new Set(), save: async () => {} });
    await as(db, 'tutor');
    const save = (n, student, status) =>
      value(db, "select save_student_review($1,$2,$3,null,'2026-06','','Initial','','',$4,'[]')", [
        id(n),
        id(student),
        id(30),
        status,
      ]);
    const draft = await save(741, 10, 'draft');
    const sent = await save(742, 11, 'published');
    const query = {
      op: 'review-info',
      id: draft.review_id,
      student: id(10),
      room: id(30),
      month: '2026-06',
      version: draft.updated_at,
    };
    assert.equal((await api.handle(query)).transferable, false);
    for (const wrong of [
      { student: id(11) },
      { month: '2026-05' },
      { room: id(31) },
      { id: sent.review_id },
    ]) {
      await assert.rejects(api.handle({ ...query, ...wrong }), /đã thay đổi/);
    }
    const follow = (who, action, key) =>
      value(db, "select admin_review_followup($1,$2,$3,'Clarification')", [action, who.review_id, id(key)]);
    await as(db, 'tutor');
    await assert.rejects(follow(draft, 'reassign_draft', 744), { code: '42501' });
    await as(db);
    await value(db, "select manage_class('change_tutor',$1,$2,$3)", [
      id(30),
      { new_tutor_id: id(21) },
      id(743),
    ]);
    assert.equal((await api.handle(query)).transferable, true);
    await as(db);
    await assert.rejects(follow(sent, 'reassign_draft', 745), { code: '23514' });
    await assert.rejects(follow(draft, 'correction', 746), { code: '22023' });
    await db.exec('reset role');
    await db.query("update class_students set status='dropped' where class_id=$1 and student_id=$2", [
      id(30),
      id(10),
    ]);
    assert.equal((await api.handle(query)).transferable, false);
    await as(db);
    await assert.rejects(follow(draft, 'reassign_draft', 747), { code: '22023' });
    await db.exec('reset role');
    await db.query("update class_students set status='active' where class_id=$1 and student_id=$2", [
      id(30),
      id(10),
    ]);
    await as(db);
    const transferred = await follow(draft, 'reassign_draft', 747);
    assert.equal(transferred.tutor_id, id(21));
    assert.equal(transferred.review_status, 'draft');
    assert.equal(transferred.general_assessment, 'Initial');
    await assert.rejects(api.handle(query), /đã thay đổi/);
    assert.equal((await api.handle({ ...query, version: transferred.updated_at })).transferable, false);
    await as(db);
    await follow(sent, 'correction', 748);
    await follow(sent, 'correction', 748);
    const list = await value(db, "select admin_class_reviews($1,'2026-06')", [id(30)]);
    assert.equal(list.find((x) => x.review_id === sent.review_id).corrections.length, 1);
  } finally {
    await db.close();
  }
});
