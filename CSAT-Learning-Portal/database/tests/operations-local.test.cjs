const test = require('node:test'),
  assert = require('node:assert/strict');

const { localPortalDB, as, value, id } = require('./portal-upgrade-helper.cjs');
test('Local dashboard, audit, invoice and salary snapshots, no duplicate close', async () => {
  const db = await localPortalDB();
  try {
    await db.exec('reset role;update classes set end_date=current_date+90');
    await require('../../scripts/local/class-settings.cjs').settings({ db, as, value });
    const service = await require('../../scripts/local/student-admin.cjs').students({
      db,
      as,
      value,
      save: async () => {},
      access: { record: async () => {}, tick: async () => {} },
      actor: id(1),
      excluded: new Set(),
      cfg: { instance: id(900) },
    });
    const ops = await require('../../scripts/local/teaching.cjs').teaching({
      db,
      as,
      value,
      save: async () => {},
      students: service,
      access: { tick: async () => {} },
      actor: id(1),
      excluded: new Set(),
    });

    const access = {
      admin: async () => {
        throw Error('offline');
      },
    };
    const studio = {
      handle: async () => {
        throw Error('offline');
      },
    };
    const desk = await require('../../scripts/local/coordination.cjs').desk({
      db,
      as,
      value,
      teaching: ops,
      studio,
      actor: id(1),
      save: async () => {},
      access,
    });
    let writes = 0;
    const run = require('../../scripts/local/operations.cjs').operations({
      db,
      as,
      value,
      desk,
      studio,
      access,
      actor: id(1),
      save: async () => {
        writes++;
      },
    });
    const month = '2026-06';
    const begin = await run({ op: 'overview', month });
    assert.equal(begin.finance.due, 0);
    assert.equal((await run({ op: 'oj', month })).changes, null);
    access.admin = async () => ({ changes: [['+', 1, 2]], issues: { one: 'missing' } });
    studio.handle = async () => assert.fail('Không truy vấn máy chấm từ Portal');
    assert.equal((await run({ op: 'oj', month })).changes, 2);
    await db.exec('begin');
    try {
      await db.query(
        "insert into sessions(session_id,class_id,date,start_time,end_time,status,csat_fee_snapshot,tutor_id_snapshot) values($1,$2,'2026-06-06','11:00','12:00','scheduled',30000,$3)",
        [id(888), id(30), id(20)],
      );
      await db.query('insert into oj_session_contests(session_id,contest_ids,updated_by) values($1,array[81,82],$2)', [id(888), id(1)]);
      studio.forecast = async slots => [
        { session: slots[0].id, action: 'Đổi lịch', id: 81 },
        { session: slots[0].id, action: 'Giữ nguyên', id: 82 },
      ];
      const alerts = await run({ op: 'oj', month });
      assert.equal(alerts.contests.length, 1);
      assert.equal(alerts.contests[0].room, id(30));
      assert.equal(alerts.contests[0].day, '2026-06-06');
      assert.ok(alerts.missing.some(p => p.id === id(10) && p.day === '2026-06-06'));
    } finally {
      await db.exec('rollback');
    }
    const input = {
      op: 'audit',
      start: '2026-06-01',
      end: '2026-06-03',
      label: 'Tháng 6',
      due: '2099-01-01',
    };
    await assert.rejects(run({ ...input, due: '2000-01-01' }), /Hạn đóng/);
    let v = await run(input);
    assert.equal(v.count, 1);
    assert.equal(v.pending, 2);
    assert.ok(v.issues.some((x) => x.block));
    await assert.rejects(
      run({ ...input, op: 'close', token: v.token, accept: true, confirm: true }),
      /Chưa đủ điều kiện/,
    );
    await as(db);
    for (const n of [41, 42])
      await value(db, 'select manage_class($1,$2,$3,$4)', [
        'verify_session_roster',
        id(30),
        JSON.stringify({
          session_id: id(n),
          student_ids: n === 41 ? [id(10), id(11)] : [id(10)],
          reason: 'Đã kiểm tra sổ lớp',
        }),
        id(n + 600),
      ]);
    v = await run(input);
    assert.ok(v.preview, JSON.stringify(v.issues));
    assert.equal(v.preview.totalStudentTuition, 100000);
    assert.equal(v.preview.totalTutorSalary, 70000);
    const close = { ...input, op: 'close', token: v.token, confirm: true };
    await assert.rejects(run(close), /Cần xác nhận/);
    await assert.rejects(run({ ...close, accept: true, due: '' }), /đã thay đổi/);
    await db.exec('reset role');
    await db.query('update session_attendance set tuition_fee_snapshot=0 where attendance_id=$1', [id(51)]);
    await assert.rejects(run({ ...close, accept: true }), /đã thay đổi/);
    const free = await run(input);
    assert.deepEqual(free.zero, [id(51)]);
    assert.equal(free.preview.totalStudentTuition, 0);
    await assert.rejects(run({ ...close, token: free.token }), /Cần xác nhận/);
    await db.exec('reset role');
    await db.query('update session_attendance set tuition_fee_snapshot=100000 where attendance_id=$1', [
      id(51),
    ]);
    close.token = (await run(input)).token;
    assert.equal(writes, 0);
    const r = await run({ ...close, accept: true });
    assert.equal(r.invoice_count, 1);
    assert.equal(r.session_count, 2);
    assert.equal(writes, 1);
    await assert.rejects(run({ ...close, accept: true }), /đã tồn tại/);
    const again = await run({ ...input, label: 'Lần 2' });
    assert.equal(again.count, 3);
    assert.equal(again.pending, 0);
    const after = await run({ op: 'overview', month });
    assert.equal(after.finance.due, 100000);
    assert.equal(after.finance.unpaid, 100000);
    assert.equal(after.finance.salary, 70000);
    assert.equal(
      await value(db, 'select closed_by from billing_periods where label=$1', [input.label]),
      id(1),
    );
    assert.equal(
      await value(db, 'select due_on::text from csat_internal.tuition_deadlines where period_id=$1', [
        r.period_id,
      ]),
      input.due,
    );
    // Exercise the same adjustment the profile sees, then restore the fixture for the cash tests.
    await db.exec('begin');
    try {
      await as(db);
      const item=await value(db,'select item_id from billing_items where attendance_id=$1',[id(51)]);
      const preview=await value(db,"select preview_billing_adjustment($1,'attended',150000)",[item]);
      await value(db,"select apply_billing_adjustment($1,'attended',150000,'Fixture correction',$2,$3)",
        [item,preview.previewToken,id(810)]);
      const payment=(await service.snapshot(db,id(10))).payments.find(p=>p.period===input.label);
      assert.equal(payment.id,await value(db,'select payment_id from payments where student_id=$1 and class_id=$2 and billing_period=$3',[id(10),payment.room,input.label]));
      assert.equal(payment.amount,150000);
      assert.equal(payment.balance,150000);
    } finally { await db.exec('rollback'); }
    await require('./funds-check.cjs')({db,as,value,id,overview:()=>run({op:'overview',month})});
    await require('./journal-check.cjs')({db,as,value,id,desk,overview:()=>run({op:'overview',month})});
  } finally {
    await db.close();
  }
});
