const { test } = require('node:test');
const assert = require('node:assert/strict');
const { localPortalDB, parent, as, id, value } = require('./portal-upgrade-helper.cjs');

test('85 · profile migration, role boundaries, independent revisions and family projection', async () => {
  const db = await localPortalDB('20270110_84');
  const profile = {
    school: 'THPT A',
    cohort: '2020-2023',
    major: 'Tin',
    university: 'Đại học A',
    achievements: 'HSG',
    avatar_action: 'keep',
  };
  const slot = { weekday: 0, start: '18:00', finish: '19:30' };
  const work = {
    skills: 'C++, Python',
    programs: 'Tỉnh, Quốc gia',
    accepting: false,
    slots: [slot, { ...slot, start: '19:30', finish: '21:00' }],
  };
  const read = (n = 20) => value(db, 'select tutor_profile_detail($1)', [id(n)]);
  const save = (rev, data, n = 20) =>
    value(db, 'select save_tutor_profile($1,$2,$3)', [id(n), rev, JSON.stringify(data)]);
  try {
    await db.exec('reset role;create table csat_internal.teacher_cards(tutor uuid primary key,body jsonb)');
    await db.query('insert into csat_internal.teacher_cards values ($1,$2)', [
      id(20),
      JSON.stringify({ skills: 'Python', level: 'Tỉnh', phone: '012345', slots: [], audience: 'THPT' }),
    ]);
    await db.query(
      "insert into tutor_public_profiles(tutor_id,introduction,achievements,certificates) values($1,'Old',E'A\\nB',E'B\\nC')",
      [id(20)],
    );
    await db.exec(
      require('fs').readFileSync(require.resolve('../migrations/20270111_85_tutor_profile.sql'), 'utf8'),
    );
    await as(db, 'tutor');
    const initial = await read();
    assert.equal(initial.achievements, 'A\nB\nC');
    assert.equal(initial.school, '');
    assert.equal(initial.work.programs, 'Tỉnh');
    assert.equal(initial.phone, '012345');
    assert.equal(await read(21), null);
    await assert.rejects(save(0, profile, 21), { code: '42501' });
    for (const key of ['name', 'email', 'phone', 'introduction', 'background', 'certificates'])
      await assert.rejects(save(1, { ...profile, [key]: 'forbidden' }), { code: '22023' });
    for (const invalid of [
      { slots: [slot, slot] },
      { slots: [{ ...slot, start: '22:00' }] },
      { skills: 'Java' },
      { programs: 'AB' },
      { phone: 'x' },
    ])
      await assert.rejects(save(1, { work: { ...work, ...invalid }, work_revision: 1 }), { code: '22023' });
    const result = await save(1, { ...profile, work, work_revision: 1 });
    assert.deepEqual(result.work, work);
    assert.equal(result.revision, 2);
    assert.equal(result.work_revision, 2);
    await as(db);
    await assert.rejects(save(1, { ...profile, work: { ...work, skills: '' }, work_revision: 2 }), {
      code: '40001',
    });
    assert.equal((await read()).work_revision, 2);
    await save(2, { ...profile, major: 'IT' });
    await as(db, 'tutor');
    await assert.rejects(save(2, { work, work_revision: 1 }), { code: '40001' });
    assert.equal((await save(2, { work: { ...work, slots: [] }, work_revision: 2 })).major, 'IT');
    await as(db);
    await value(db, "select admin_save_parent(null,'A','0912345678',$1,true,null)", [id(10)]);
    await parent(db);
    await value(db, "select claim_parent_phone('0912345678')");
    const family = await value(db, "select parent_class_portal($1,$2,'2026-06',0)", [id(10), id(30)]);
    const t = family.tutors[0];
    assert.equal(t.school, profile.school);
    assert.equal(t.cohort, profile.cohort);
    assert.equal(t.achievements, profile.achievements);
    for (const key of ['phone', 'email', 'work', 'slots', 'introduction', 'certificates', 'background'])
      assert.ok(!(key in t));
    assert.equal(await read(), null);
    await assert.rejects(save(3, profile), { code: '42501' });
    await db.exec("reset role;update tutors set status='inactive' where tutor_id='" + id(20) + "'");
    await as(db, 'tutor');
    assert.equal(await read(), null);
    await assert.rejects(save(3, profile), { code: '42501' });
  } finally {
    await db.close();
  }
});
