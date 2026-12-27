const assert = require('node:assert/strict');
module.exports = async ({ db, as, value, id, desk, overview }) => {
  const deps = { db, as, value, actor: id(1), adminName: 'Người thử', save: async () => {} };
  const funds = await require('../../scripts/local/funds.cjs').funds(deps);
  const make = () => require('../../scripts/local/journal.cjs').service({ ...deps, desk, funds });
  const handle = await make();
  const read = () => handle({ action: 'read' });
  const pre = (x) => handle({ ...x, reason: 'Kiểm tra dữ liệu', action: 'preview' });
  const apply = async (x, v) =>
    handle({
      ...x,
      reason: 'Kiểm tra dữ liệu',
      action: 'apply',
      confirm: true,
      token: (v || (await pre(x))).token,
    });
  const initial = await read();
  const allocations = initial.log.filter(e => e.ref === 'GD01');
  assert.deepEqual(allocations.map(e => e.delta).sort(), [40000,50000]);
  assert.ok(allocations.every(e => e.total === 90000 && e.receipt === 'GD01' && e.code.startsWith('HP')));
  assert.ok(allocations.every(e => e.admin === 'Người thử · Admin'));
  await db.exec('begin');
  try {
    for (const actor of [id(2),id(3)]) {
      await db.query(`insert into payment_events(payment_id,kind,amount,actor_id,reason)
        values($1,'receipt',1000,$2,'Thử chứng từ thiếu ngày')`, [id(61), actor]);
    }
    await db.query("update auth.users set raw_app_meta_data='{}' where id=$1",[id(3)]);
    const missing = (await read()).log.filter(e => e.reason === 'Thử chứng từ thiếu ngày');
    assert.equal(missing.length,2);
    assert.ok(missing.every(e => !e.day && e.date && e.cash));
    assert.equal(missing.find(e => e.actor === id(2)).admin,'Tutor A · Gia sư');
    assert.equal(missing.find(e => e.actor === id(3)).admin,'Chưa xác định');
    const fallback = await handle({action:'reports',month:initial.day.slice(0,7),compare:'2026-06'});
    assert.ok(missing.every(e => fallback.cash.some(r => r.id === e.id && !r.day)));
  } finally {
    await db.exec('rollback');
  }
  const item = initial.items.find((i) => i.amount > 0);
  const tutorSettlement = async (period) => {
    await as(db, 'tutor');
    const history = await value(db, 'select tutor_billing_history($1)', [period]);
    assert.doesNotMatch(JSON.stringify(history), /bank|reference|actor_id|Chi01|Chi02|9876/);
    return history.settlement;
  };
  assert.equal(await tutorSettlement('Legacy'), null);
  assert.deepEqual(await tutorSettlement(item.period), { paid: 70000, offset: 0 });
  const x = { kind: 'adjust', id: item.id, status: 'absent', absence: 'excused', fee: item.fee };
  const v = await pre(x);
  // The isolated browser test can request the same synthetic ledger and preview.
  if (process.env.CSAT_QA_JOURNAL_DIR) {
    const file = require('node:path').join(process.env.CSAT_QA_JOURNAL_DIR, 'journal.json');
    require('node:fs').writeFileSync(file, JSON.stringify({ initial, preview: v }), { flag: 'wx' });
  }
  assert.deepEqual(
    v.lines.map((x) => x.after),
    [-100000, -70000],
  );
  await assert.rejects(handle({ ...x, action: 'apply', reason: ' ' }), /lý do/);
  await assert.rejects(apply({ ...x, fee: 5000 }, v), /thay đổi/);
  await apply(x, v);
  const b = await read();
  assert.equal(b.log.find((e) => e.type === 'adjust').net, -70000);
  assert.equal((await overview()).finance.refund, 100000);
  const correction = b.items.find((i) => i.id === item.id).last;
  await apply({ ...x, reverse: correction });
  await assert.rejects(pre({ ...x, reverse: correction }), /mới nhất/);
  const payout = b.log.find((e) => e.type === 'pay' && e.ref === 'Chi02');
  await apply({ id: payout.id, kind: 'undo' });
  assert.deepEqual(await tutorSettlement(item.period), { paid: 30000, offset: 0 });
  assert.equal((await overview()).finance.salary, 40000);
  await assert.rejects(pre({ id: payout.id, kind: 'undo' }), /đảo/);
  const receipt = b.log.find((e) => e.type === 'receipt' && e.ref === 'GD02');
  await apply({ id: receipt.id, kind: 'undo' });
  assert.equal((await overview()).finance.unpaid, 90000);
  await assert.rejects(pre({ id: receipt.id, kind: 'undo' }), /đảo/);
  await apply(x);
  const offset = { kind: 'offset', id: item.bill, target: id(61), amount: 1000 };
  await assert.rejects(pre(offset), /cùng một người/);
  await db.exec('reset role');
  await db.query("insert into billing_periods(label,source) values('Legacy B','legacy')");
  await db.query(
    "insert into payments(payment_id,student_id,class_id,billing_period,amount,status) values($1,$2,$3,'Legacy B',20000,'unpaid')",
    [id(993), item.student, item.roomid],
  );
  offset.target = id(993);
  await assert.rejects(pre({ ...offset, amount: 15000 }), /vượt/);
  const { parent } = require('./portal-upgrade-helper.cjs');
  await parent(db);
  await value(db, "select claim_parent_phone('0912345678')");
  const checkFamily = async (balance) => {
    await parent(db);
    const family = await value(db, 'select parent_tuition($1)', [item.student]);
    const child = await value(db, 'select parent_class_portal($1,$2,null,1)', [item.student, item.roomid]);
    for (const tuition of [family, child.tuition]) {
      assert.equal(tuition.invoices.find(i => i.payment_id === id(993)).balance, balance);
      const cash = tuition.events.filter(e => ['receipt', 'refund'].includes(e.kind));
      assert.deepEqual(cash.map(e => e.amount).sort((a,b) => a-b), [-30000, 40000, 90000]);
      assert.ok(tuition.events.some(e => e.kind === 'adjustment'));
      assert.ok(tuition.events.some(e => e.kind === 'reversal'));
    }
  };
  await checkFamily(20000);
  await apply(offset);
  await checkFamily(19000);
  const result = await read();
  assert.equal(result.accounts.find((a) => a.id === id(993)).balance, 19000);
  assert.equal(result.log.filter((e) => e.type === 'offset' && !e.cash).length, 2);
  await apply({ kind: 'undo', id: result.log.find((e) => e.type === 'offset' && e.canUndo).id });
  await checkFamily(20000);
  const restored = await read();
  assert.equal(restored.accounts.find(a => a.id === id(993)).balance,20000);
  assert.ok(restored.log.filter(e => e.type==='offset').every(e => e.reversed && !e.cash && !e.canUndo));
  for (const undo of restored.log.filter(e => e.type==='undoOffset')) {
    assert.equal(restored.log.find(e => e.id===undo.original).account, undo.account);
  }
  const report = await handle({ action: 'reports', month: initial.day.slice(0, 7), compare: '2026-06' });
  assert.equal(report.metrics.students + report.metrics.held + report.metrics.left + report.metrics.completed, report.pupils.length);
  assert.equal(report.metrics.cashIn, 60000);
  assert.equal(report.metrics.cashOut, 30000);
  assert.equal(report.metrics.flow, 30000);
  assert.equal(report.metrics.submissions, null);
  assert.equal(report.prior.tuition, 0);
  assert.equal(report.trend.length, 6);
  await assert.rejects(handle({ action: 'reports', month: '2026-13', compare: '2026-06' }), /tháng/);
  const j = await read();
  await apply({ ...x, reverse: j.items.find((i) => i.id === item.id).last });
  const june = await handle({ action: 'reports', month: '2026-06', compare: '2026-05' });
  const { rollup } = require('../../scripts/local/reports.cjs');
  const d = await desk.handle({ op: 'read', month: '2026-06' });
  // The lesson, the invoice period, the payment and its posting have separate dates.
  const boundary = {
    lessons: [{ day: '2026-06-30', tuition: 100000, net: 70000, csat: 30000 }],
    accounts: [{ month: '2026-06', amount: 100000, balance: -20000, salary: false }],
    log: [{ cash: true, day: '2026-07-02', date: '2026-07-03', delta: 120000, salary: false }],
  };
  const juneEnd = rollup(d, boundary, '2026-06', false);
  const julyStart = rollup(d, boundary, '2026-07', false);
  assert.equal(juneEnd.tuition, 100000);
  assert.equal(juneEnd.rate, 100);
  assert.equal(juneEnd.cashIn, 0);
  assert.equal(julyStart.tuition, 0);
  assert.equal(julyStart.cashIn, 120000);
  const session = d.sessions.find(s => s.status === 'completed' && s.day.startsWith('2026-06'));
  const pupil = d.list.find(p => session.roster.includes(p.id));
  Object.assign(pupil, { profile: 17, pending: false, issue: null });
  session.groups = [{ contest_id: 70, category: 'homework' }, { contest_id: 71, category: 'homework' }];
  const attempts = [70, 71].map(contest => ({ contest, user: 17, problem: contest, day: session.day, result: 'AC' }));
  const summary = () => rollup(d, initial, '2026-06').pupils.find(p => p.id === pupil.id);
  d.judge = { users: [17], problems: { 70: [70], 71: [71] }, attempts };
  for (const [result, expected, solved] of [['AC', 100, 2], ['WA', 50, 1], ['AC', 100, 2]]) {
    attempts[0].result = result;
    const row = summary();
    assert.equal(row.homework, expected);
    assert.equal(row.solved, solved);
  }
  d.judge = null;
  assert.equal(summary().homework, null);
  assert.equal(summary().solved, null);
  assert.equal(june.metrics.tuition, 100000);
  assert.equal(june.metrics.salary, 70000);
  assert.equal(june.metrics.center, 30000);
  assert.equal(june.metrics.debt, 90000);
  assert.equal(june.metrics.rate, 10);
  await db.exec('reset role');
  await db.query(
    "insert into sessions(session_id,class_id,date,start_time,end_time,status,csat_fee_snapshot,tutor_id_snapshot) values($1,$2,'2026-07-04','11:00','12:00','completed',30000,$3)",
    [id(994), item.roomid, item.tutor],
  );
  await db.query(
    "insert into session_attendance(attendance_id,session_id,student_id,status,tuition_fee_snapshot) values($1,$2,$3,'attended',100000)",
    [id(995), id(994), item.student],
  );
  await as(db);
  await value(db, 'select manage_class($1,$2,$3,$4)', [
    'verify_session_roster',
    item.roomid,
    JSON.stringify({
      session_id: id(994),
      student_ids: [item.student],
      reason: 'Đối chiếu danh sách tháng 7',
    }),
    id(996),
  ]);
  const july = await value(db, "select billing_report('2026-07-04','2026-07-04',null)");
  await value(
    db,
    "select close_billing_with_deadline('2026-07-04','2026-07-04','Kỳ tháng 7',$1,$2,'{}',current_date+3)",
    [july.previewToken, id(997)],
  );
  await apply(x);
  const second = (await read()).accounts.find(
    (a) => a.salary && a.owner === item.tutor && a.id !== item.salary,
  );
  assert.equal(second.balance, 70000);
  await apply({ kind: 'offset', id: item.salary, target: second.id, amount: 25000 });
  const paid = await read();
  const balances = (d) => [item.salary, second.id].map((key) => d.accounts.find((a) => a.id === key).balance);
  assert.deepEqual(balances(paid), [-5000, 45000]);
  assert.deepEqual(await tutorSettlement(item.period), { paid: 30000, offset: -25000 });
  assert.deepEqual(await tutorSettlement(second.period), { paid: 0, offset: 25000 });
  await apply({ kind: 'undo', id: paid.log.find((e) => e.type === 'offset' && e.salary && e.canUndo).id });
  assert.deepEqual(balances(await read()), [-30000, 70000]);
  assert.deepEqual(await tutorSettlement(item.period), { paid: 30000, offset: 0 });
  assert.deepEqual(await tutorSettlement(second.period), { paid: 0, offset: 0 });
  // Upgrade the two foreign keys from an existing local checkpoint, with receipts in place.
  await db.exec(`reset role;
    alter table csat_internal.local_allocations drop constraint local_allocations_event_fkey,
      add foreign key(event) references payment_events(event_id);
    alter table csat_internal.local_reminders drop constraint local_reminders_payment_fkey;`);
  await require('../../scripts/local/funds.cjs').funds(deps);
  await make();
  const julyItem = (await read()).items.find(i => i.sid === id(994));
  const adjust = fee => ({ kind:'adjust', id:julyItem.id, status:'attended', fee });
  const low = await pre(adjust(20000));
  assert.equal(low.change.salaryAfter, -10000);
  await assert.rejects(pre(adjust(100000.001)), /đơn giá/);
  await apply(adjust(100000.5));
  const state = await funds({ action:'read' });
  const invoice = state.invoices.find(p => p.id === julyItem.bill);
  const salary = state.salaries.find(p => p.id === julyItem.salary);
  const transfer = (row, amount, ref) => ({
    day:'2026-07-15', method:'cash', ref, amount, id:row.id, version:row.version, note:'',
    allocations:[{id:row.id,version:row.version,amount}],
  });
  const submit = (action, ...lines) => funds({action, confirm:true, lines});
  assert.equal(invoice.balance,100000.5);
  assert.equal(salary.balance,70000.5);
  await assert.rejects(submit('pay',transfer(salary,0.001,'bad')), /thập phân/);
  await assert.rejects(submit('remind',...Array(201).fill(invoice)), /200 dòng/);
  await submit('collect',transfer(invoice,100000.39,'Dec-A'),transfer(invoice,0.11,'Dec-B'));
  await submit('pay',transfer(salary,70000.5,'Dec-C'));
  assert.equal((await read()).accounts.find(a=>a.id===invoice.id).balance,0);
  const totals = async () => (await handle({action:'reports',month:'2026-07',compare:'2026-06'})).metrics;
  const julyCash = (await handle({action:'reports',month:'2026-07',compare:'2026-06'})).cash;
  const split = julyCash.filter(e => e.account === invoice.id);
  assert.equal(split.length,2);
  assert.equal(new Set(split.map(e => e.id)).size,2);
  assert.ok(split.every(e => e.day==='2026-07-15' && e.date===initial.day));
  assert.equal(split.find(e => e.ref==='Dec-B').balance,0);
  const before = await totals();
  assert.equal(before.cashOut,70000.5);
  assert.deepEqual(await tutorSettlement(second.period), { paid: 70000.5, offset: 0 });
  assert.equal(before.cashIn,100000.5);
  await as(db);
  await value(db,"select admin_start_account_removal('tutor',$1,'hard',$2,null)",[id(20),id(7801)]);
  const removed = (await funds({action:'read'})).salaries.find(s=>s.pid===salary.pid);
  assert.equal(removed.tutor,null);
  assert.equal(removed.bank,null);
  assert.equal(removed.paid,70000.5);
  assert.equal(removed.balance,0);
  assert.equal((await totals()).cashOut,before.cashOut);
  assert.equal((await read()).log.find(e=>e.ref==='Dec-C').canUndo,false);
  await apply(adjust(110000.5));
  const row = (await funds({action:'read'})).salaries.find(s=>s.pid===salary.pid);
  assert.equal(row.balance,10000);
  await assert.rejects(submit('pay',transfer(row,10000,'invalid')), /đã xóa/);
  await assert.rejects(funds({action:'bank',confirm:true,id:row.id,version:row.version}),/đã xóa/);
  await assert.rejects(pre({kind:'offset',id:item.salary.split(':')[0]+':removed',target:row.id,amount:1}),/cùng một người/);
  const shared = async () => (await funds({action:'read'})).invoices.find(p=>p.id===id(61));
  const retained = await shared();
  await as(db);
  const revision = await value(db,'select revision from students where student_id=$1',[item.student]);
  await value(db,"select admin_start_account_removal('student',$1,'hard',$2,$3)",[item.student,id(7802),revision]);
  assert.deepEqual(await shared(),retained);
  assert.equal(retained.events.find(e=>e.ref==='GD01').amount,50000);
  assert.equal(await value(db,"select count(*)::int from csat_internal.local_allocations where code='GD01'"),1);
  assert.equal(await value(db,'select count(*)::int from csat_internal.local_reminders where payment=$1',[item.bill]),0);
};
