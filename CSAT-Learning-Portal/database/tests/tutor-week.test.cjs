const { test } = require('node:test');
const assert = require('node:assert/strict');
const { localPortalDB, as, id, value, parent } = require('./portal-upgrade-helper.cjs');
const { templates, available, matches } = require('../../lib/tutor-week.ts');

test('87 · defaults, fixed classes, manual choices, roles and upgrade', async () => {
  const db = await localPortalDB('20270112_86');
  const read = (n = 20) => value(db, 'select tutor_profile_detail($1)', [id(n)]);
  const change = (rev, slots) => value(db, 'select class_week($1,$2,$3)', [id(30), rev, JSON.stringify(slots)]);
  const work = { skills: 'Python', programs: '', accepting: false, slots: [] };
  const save = (slots, revision) => value(db, 'select save_tutor_profile($1,0,$2)', [
    id(20), JSON.stringify({ work: { ...work, slots }, work_revision: revision }),
  ]);
  try {
    const request = { weekday: 1, start: '18:00', finish: '20:00' };
    const fixed = { dayOfWeek: 1, start_time: '18:00', end_time: '20:00' };
    await db.query('insert into csat_internal.tutor_work(tutor,body) values ($1,$2),($3,$4)', [
      id(20), JSON.stringify(work), id(21),
      JSON.stringify({ ...work, slots: [{ ...request, start: '17:00' }] }),
    ]);
    await db.exec(require('fs').readFileSync(require.resolve('../migrations/20270113_87_tutor_week.sql'), 'utf8'));
    await as(db);
    assert.deepEqual((await read(21)).work.slots, [templates[7]]);
    await as(db, 'tutor');
    assert.equal(await read(21), null);
    assert.equal(available((await read()).work.slots).length, 23);
    assert.equal(templates.filter(s => !s.weekday).length, 5);
    await change(0, [fixed]);
    const profile = await read();
    assert.deepEqual(profile.busy, [request]);
    const free = available(profile.work.slots, profile.busy);
    assert.equal(free.length, 21);
    assert.equal(matches(free, request), false);
    assert.equal(matches(templates, request), true);
    assert.equal(matches(free, templates[14]), false);
    assert.equal(matches(free, templates[15]), true);
    await assert.rejects(save([request], 1), { code: '23514' });
    await save(templates.slice(1), 1);
    await as(db);
    assert.deepEqual((await read()).busy, [request]);
    await change(1, []);
    const restored = await read();
    assert.deepEqual(restored.busy, []);
    assert.equal(available(restored.work.slots).length, 22);
    await save([], 2);
    await as(db, 'tutor');
    assert.deepEqual(available((await read()).work.slots), []);
    await save(templates, 3);
    await change(2, [fixed, { ...fixed, dayOfWeek: 0, start_time: '08:00', end_time: '10:00' }]);
    assert.equal(available(templates, (await read()).busy).length, 19);
    await db.exec('reset role');
    await db.query(`insert into class_tutor_history(class_id,effective_from,tutor_id,source,reason)
      values ($1,(now() at time zone 'Asia/Ho_Chi_Minh')::date,$2,'change','Transfer')`, [id(30), id(21)]);
    await as(db);
    assert.deepEqual((await read()).busy, []);
    assert.equal(available(templates, (await read(21)).busy).length, 19);
    await parent(db);
    assert.equal(await read(), null);
  } finally {
    await db.close();
  }
});
