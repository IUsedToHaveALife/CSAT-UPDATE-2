const { test } = require('node:test');
const assert = require('node:assert/strict');
const { portalDB, parent, as, id, value } = require('./portal-upgrade-helper.cjs');

test('exclusive roles deny stale staff claims, keep parent links and recheck OJ actors', async () => {
  const db = await portalDB('20261105_33');
  try {
    await db.exec('reset role');
    await db.query("update auth.users set raw_app_meta_data=jsonb_build_object('role',case when id=$1 then 'admin' else 'tutor' end,'provider','google')", [id(1)]);
    await as(db);
    const parentId = await value(db, "select admin_save_parent(null,'Parent','0912345678',$1,true,null)", [id(10)]);
    await parent(db);
    assert.equal((await value(db, "select claim_parent_phone('0912345678')")).state, 'active');
    const before = await value(db, 'select parent_access()');
    assert.equal((await value(db, 'select parent_portal()')).student.student_id, id(10));
    await db.exec('reset role');
    await db.query("update auth.users set raw_app_meta_data=raw_app_meta_data||'{\"role\":\"tutor\"}' where id=$1", [id(80)]);
    await parent(db);
    assert.equal((await value(db, 'select parent_access()')).state, 'unlinked');
    await assert.rejects(() => value(db, 'select parent_portal()'), { code: '42501' });
    await assert.rejects(() => value(db, "select claim_parent_phone('0912345678')"), { code: '42501' });
    await as(db);
    await assert.rejects(() => value(db, 'select admin_transfer_parent($1,$2,$3,$4)', [parentId, id(2), before.revision, 'Fixture transfer']), {code:'22023'});
    assert.deepEqual(await value(db, "select admin_parent_google_candidates('parent80@example.test')"), []);
    // Service OJ reads reconstruct permissions from the current Auth record.
    await db.exec('reset role');
    await db.query("select set_config('request.jwt.claims',$1,false)", [JSON.stringify({role:'service_role'})]);
    await db.exec('set role service_role');
    await assert.rejects(() => value(db, 'select oj_account_context($1,null,$2)', [id(10), id(80)]), {code:'42501'});
    assert.equal((await value(db, 'select oj_account_context($1,null,$2)', [id(10), id(1)])).mapping, null);
    assert.equal((await value(db, 'select oj_account_context($1,null,$2)', [id(10), id(2)])).mapping, null);
    await as(db, 'tutor');
    assert.equal(await value(db, 'select current_tutor_id()'), id(20));
    await db.exec('reset role');
    await db.query("update auth.users set raw_app_meta_data='{\"provider\":\"google\"}' where id=$1", [id(2)]);
    await as(db, 'tutor');
    assert.equal(await value(db, 'select current_tutor_id()'), null);
    assert.equal(Number(await value(db, 'select count(*) from classes')), 0);
    await db.exec('reset role');
    await db.query("update auth.users set banned_until=now()+interval '1 day' where id=$1", [id(1)]);
    await as(db);
    assert.equal(await value(db, 'select is_admin()'), false);
    // No migration deletes historical links or silently transfers ownership.
    await db.exec('reset role');
    assert.equal(Number(await value(db, 'select count(*) from parent_identity_links')), 1);
    await db.query("update auth.users set raw_app_meta_data='{\"provider\":\"google\"}' where id=$1", [id(80)]);
    await parent(db);
    assert.deepEqual(await value(db, 'select parent_access()'), before);
  } finally { await db.close(); }
});

test('English registration URLs and existing requests stay valid after migration 34', async () => {
 const db=await portalDB('20261105_34');
 try {
  await db.exec('reset role');
  await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({role:'service_role'})]);
  await db.exec('set role service_role');
  const urls=['/','/enroll','/roadmap','/roadmap/a','/dang-ky-hoc','/lo-trinh/b'];
  for (const [index,source_path] of urls.entries()) {
   const payload={schema_version:2,role:'parent',name:'Fixture Parent',phone:'09123456'+String(index+10),email:'',level:'thcs',course:'B',goal:'beginner',background:'none',school_year:'8',message:'',source_path,consent:true};
   const args=[id(901+index),JSON.stringify(payload),String(index+1).repeat(64)];
   assert.equal(await value(db,'select submit_registration($1,$2,$3)',args),args[0]);
   assert.equal(await value(db,'select submit_registration($1,$2,$3)',args),args[0]);
   await assert.rejects(()=>value(db,'select submit_registration($1,$2,$3)',[id(951+index),JSON.stringify({...payload,source_path:'/roadmap/invalid'}),args[2]]),{code:'22023'});
  }
 } finally {await db.close();}
});

test('current tutors can add and cancel their own class sessions after migration 33 with idempotent retries', async () => {
  const db = await portalDB('20261105_33');
  try {
    const today = await value(db, "select (now() at time zone 'Asia/Ho_Chi_Minh')::date::text");
    const tomorrow = await value(db, "select ((now() at time zone 'Asia/Ho_Chi_Minh')::date+1)::text");
    const end = await value(db, "select ((now() at time zone 'Asia/Ho_Chi_Minh')::date+30)::text");
    const create = async (tutor, request) => value(db, 'select create_class_with_learning($1,$2)', [
      JSON.stringify({
        name: 'Schedule fixture', program_code: 'B', start_date: today, end_date: end,
        tutor_id: id(tutor), csat_fee_per_session: 30000, students: [], sessions: [],
      }),
      id(request),
    ]);
    const own = await create(20, 970);
    const other = await create(21, 971);
    const manage = (action, classId, data, request) => value(db, 'select manage_class($1,$2,$3,$4)', [
      action, classId, JSON.stringify(data), id(request),
    ]);
    const schedule = { sessions: [{ date: tomorrow, start_time: '18:00', end_time: '19:00' }] };
    await manage('add_sessions', other.class_id, schedule, 972);
    const otherSession = await value(db, 'select session_id from sessions where class_id=$1', [other.class_id]);

    await as(db, 'tutor');
    assert.equal(await value(db, 'select current_tutor_id()'), id(20));
    const added = await manage('add_sessions', own.class_id, schedule, 973);
    assert.deepEqual(await manage('add_sessions', own.class_id, schedule, 973), added);
    assert.equal(await value(db, 'select count(*)::int from sessions where class_id=$1', [own.class_id]), 1);
    const session = await value(db, 'select to_jsonb(s) from sessions s where class_id=$1', [own.class_id]);
    assert.equal(session.tutor_id_snapshot, id(20));
    assert.equal(Number(session.csat_fee_snapshot), 30000);
    assert.equal(session.status, 'scheduled');

    await assert.rejects(() => manage('add_sessions', other.class_id, schedule, 974), { code: '42501' });
    await assert.rejects(() => manage('cancel_sessions', other.class_id, { session_ids: [otherSession] }, 975), { code: '42501' });
    await assert.rejects(() => manage('cancel_sessions', own.class_id, { session_ids: [otherSession] }, 976), { code: '23514' });
    const cancellation = { session_ids: [session.session_id] };
    const cancelled = await manage('cancel_sessions', own.class_id, cancellation, 977);
    assert.deepEqual(await manage('cancel_sessions', own.class_id, cancellation, 977), cancelled);
    assert.equal(await value(db, 'select status from sessions where session_id=$1', [session.session_id]), 'cancelled');
    await as(db);
    assert.equal(await value(db, 'select status from sessions where session_id=$1', [otherSession]), 'scheduled');
    assert.equal(await value(db, 'select count(*)::int from sessions where class_id=$1', [other.class_id]), 1);
  } finally { await db.close(); }
});
