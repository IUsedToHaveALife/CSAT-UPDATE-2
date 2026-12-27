const assert = require('node:assert/strict');
module.exports = async ({ db, as, value, id, overview }) => {
  const make = () =>
    require('../../scripts/local/funds.cjs').funds({ db, as, value, actor: id(1), save: async () => {} });
  const run = await make();
  const read = () => run({ action: 'read' });
  const submit = (action, lines, extra = {}) => run({ action, lines, confirm: true, ...extra });
  let d = await read();
  const { day } = d;
  const a = d.invoices.find((x) => x.period !== 'Legacy'),
    b = d.invoices.find((x) => x.id === id(61));
  assert.equal(a.roomId, await value(db, 'select class_id from payments where payment_id=$1', [a.id]));
  assert.ok(d.salaries.flatMap(s => s.lessons).every(l => l.roomId));
  // A tutor can use the shared local connection between the list and the detail request.
  await as(db, 'tutor');
  const details = await run({ action: 'details', id: a.id });
  assert.ok(details.length);
  assert.equal(details.reduce((sum, i) => sum + i.amount, 0), a.amount);
  assert.deepEqual(await run({ action: 'details', id: id(61) }), []);
  const split = (p, amount) => ({ id: p.id, version: p.version, amount });
  const item = {
    day,
    method: 'bank',
    ref: 'GD01',
    note: 'Đợt 1',
    amount: 90000,
    allocations: [split(a, 40000), split(b, 50000)],
  };
  await assert.rejects(submit('collect', [item]), /gia đình/);
  await as(db);
  const parent = await value(db, 'select admin_save_parent(null,$1,$2,$3,true,null)', [
    'PH thử nghiệm',
    '0912345678',
    id(10),
  ]);
  await value(
    db,
    "select admin_save_family($1,'PH thử nghiệm','0912345678',$2,true,(select revision from parent_accounts where parent_id=$1),'Đối chiếu hồ sơ thử')",
    [parent, [id(10), id(11)]],
  );
  const bill = async (p) => (await read()).invoices.find((x) => x.id === p.id);
  item.allocations = [split(await bill(a), 40000), split(await bill(b), 50000)];
  await assert.rejects(submit('collect', [{ ...item, amount: 90001 }]), /phân bổ/);
  await assert.rejects(submit('collect', [item, { ...item, ref: ' gd 01 ' }]), /trùng/);
  assert.equal((await bill(a)).balance, 100000);
  const partial = (ref, amount) => ({...item, ref, amount, allocations: [split(item.allocations[0],amount)]});
  await assert.rejects(submit('collect', [partial('A1',60000), {...partial('A2',40001),allowCredit:true}]), /vượt công nợ/);
  assert.equal((await bill(a)).balance, 100000);
  assert.ok(!(await read()).refs.includes('A1'));
  await submit('collect', [item]);
  assert.equal((await bill(a)).balance, 60000);
  assert.equal((await bill(b)).balance, 150000);
  assert.equal((await overview()).finance.paid, 40000);
  await assert.rejects(submit('collect', [item]), /ghi nhận/);
  await assert.rejects(submit('collect', [{ ...item, ref: 'GD02' }]), /thay đổi/);
  await submit('remind', [await bill(a)], { day, follow: day });
  assert.equal((await bill(a)).reminders.length, 1);
  const extra = { ...item, ref: 'GD02', allocations: [split(await bill(a), 90000)] };
  await assert.rejects(submit('collect', [extra]), /thu dư/);
  await submit('collect', [{ ...extra, allowCredit: true }]);
  assert.equal((await bill(a)).balance, -30000);
  await assert.rejects(submit('collect', [
    { ...item, method: 'refund', amount: 30001, ref: 'HT1', allocations: [split(await bill(a), 30001)] },
  ]), /cần hoàn/);
  assert.equal((await bill(a)).balance, -30000);
  await submit('collect', [
    { ...item, method: 'refund', amount: 30000, ref: 'HT1', allocations: [split(await bill(a), 30000)] },
  ]);
  assert.equal((await bill(a)).balance, 0);
  const sal = async () => (await read()).salaries[0];
  const s = await sal();
  assert.equal(s.balance, 70000);
  const pay = { ...split(s, 30000), ref: 'Chi01', method: 'bank', note: 'Chi thử', day };
  await assert.rejects(submit('pay', [pay]), /tài khoản/);
  const bank = async (account) =>
    run({ action: 'bank', confirm: true, ...split(await sal(), 0), bank: 'QA', holder: 'Tutor A', account });
  await bank('001234');
  const old = await sal();
  await bank('009876');
  await assert.rejects(
    submit('pay', [{ ...pay, ...split(old, 30000), bankRevision: old.bank.revision }]),
    /thay đổi/,
  );
  const next = await sal();
  assert.equal(next.bank.changed, true);
  const line = { ...pay, ...split(next, 30000), bankRevision: next.bank.revision };
  await assert.rejects(submit('pay', [{ ...line, amount: 70001 }]), /vượt/);
  await assert.rejects(submit('pay', [line,{...line,ref:'Chi02'}]), /trùng/);
  assert.equal((await sal()).balance,70000);
  await submit('pay', [line]);
  assert.equal((await sal()).balance, 40000);
  assert.equal((await sal()).events[0].destination, 'QA · ••••9876');
  assert.equal((await overview()).finance.salary, 40000);
  await assert.rejects(submit('pay', [line]), /ghi nhận/);
  await submit('pay', [{ ...pay, ...split(await sal(), 40000), ref: 'Chi02', method: 'cash' }]);
  assert.equal((await sal()).balance, 0);
  assert.equal((await sal()).events[0].method, 'cash');
  await make();
  assert.equal((await bill(a)).events.length, 3);
  await as(db, 'tutor');
  await assert.rejects(db.query('select * from csat_internal.local_bank_history'), /permission denied/);
};
