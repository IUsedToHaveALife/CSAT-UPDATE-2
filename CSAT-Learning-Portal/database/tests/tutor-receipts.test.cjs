const { test } = require('node:test');
const assert = require('node:assert/strict');
const { localPortalDB, portalDB, as, id, value, parent } = require('./portal-upgrade-helper.cjs');
const { close, verifyFixtureRosters } = require('./accounting.test.cjs');
const { isolatedPostgres, native } = require('./isolated-postgres.cjs');

const invoices = db => value(db, 'select tutor_payment_accounts()');
const receive = (db, pid, rid, balance) =>
  value(db, 'select tutor_record_receipt($1,$2,$3)', [pid, id(rid), balance]);

async function prepare(db) {
  await as(db);
  await verifyFixtureRosters(db);
  await close(db, 101, undefined, undefined, 'April');
  await as(db, 'tutor');
  const rows = await invoices(db);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].balance, 100000);
  assert.deepEqual((await value(db, 'select tutor_billing_history()')).periods, ['April', 'Legacy']);
  return rows[0].payment_id;
}

test('93: closed invoices follow enrollment and assignment, receipts update the family and admin ledger', async () => {
  const db = await localPortalDB();
  try {
    const pid = await prepare(db);
    const salary = () => value(db, "select tutor_billing_history('April')");
    const denied = async () => {
      assert.deepEqual(await invoices(db), []);
      await assert.rejects(receive(db, pid, 501, 100000), { code:'42501' });
    };
    for (const [table, key, n, off, on] of [
      ['class_students','student_id',10,'dropped','active'],
      ['classes','class_id',30,'archived','active'],
    ]) {
      await db.exec('reset role');
      await db.query(`update ${table} set status=$1 where ${key}=$2`, [off,id(n)]);
      await as(db, 'tutor');
      await denied();
      await db.exec('reset role');
      await db.query(`update ${table} set status=$1 where ${key}=$2`, [on,id(n)]);
    }
    await as(db);
    await assert.rejects(invoices(db), { code:'42501' });
    await value(db, "select admin_save_parent(null,'Parent','0912345678',$1,true,null)",[id(10)]);
    const item = await value(db,'select item_id from billing_items where attendance_id=$1',[id(51)]);
    const preview = await value(db,"select preview_billing_adjustment($1,'attended',120000.50)",[item]);
    await value(db,"select apply_billing_adjustment($1,'attended',120000.50,'Fee correction',$2,$3)",[item,preview.previewToken,id(901)]);
    await db.exec('reset role');
    await db.query("insert into payment_events(payment_id,kind,amount,actor_id,reason) values($1,'receipt',20000,$2,'Partial')",[pid,id(1)]);
    await parent(db);
    await value(db,"select claim_parent_phone('0912345678')");
    await assert.rejects(invoices(db), { code:'42501' });
    await assert.rejects(receive(db,pid,501,100000.5), { code:'42501' });
    await as(db,'tutor');
    const before = await salary();
    const [row] = await invoices(db);
    assert.equal(row.amount,120000.5);
    assert.equal(row.balance,100000.5);
    await assert.rejects(receive(db,pid,501,100000), { code:'40001' });
    await assert.rejects(receive(db,pid,501,-1), { code:'22023' });
    const result = await receive(db,pid,501,100000.5);
    assert.equal(result.balance,0);
    assert.deepEqual(await receive(db,pid,501,100000.5), result);
    await assert.rejects(receive(db,pid,502,100000.5), { code:'40001' });
    assert.equal((await invoices(db))[0].balance,0);
    assert.deepEqual(await salary(),before);
    await parent(db);
    const family = await value(db,'select parent_class_portal($1,$2,null,1)',[id(10),id(30)]);
    assert.equal(family.tuition.invoices.find(x=>x.payment_id===pid).balance,0);
    await as(db);
    assert.equal((await value(db,'select payment_accounts()')).find(x=>x.payment_id===pid).balance,0);
    assert.equal(await value(db,'select actor_id from payment_events where event_id=$1',[result.event_id]),id(2));
    await value(db,"select manage_class('change_tutor',$1,$2,$3)",[id(30),{new_tutor_id:id(21)},id(950)]);
    await as(db,'tutor');
    await denied();
    assert.deepEqual(await salary(),before);
  } finally { await db.close(); }
});

test('93: concurrent admin and tutor receipts post once on PostgreSQL', native, () =>
  isolatedPostgres(async connect => {
    const a = await connect(), b = await connect();
    await portalDB('20270119_93',a,{skipLegacyOJ:true});
    const pid = await prepare(a);
    await as(b);
    const results = await Promise.allSettled([
      receive(a,pid,601,100000),
      value(b,'select record_payment_event($1,$2,100000)',[pid,id(602)]),
    ]);
    assert.equal(results.filter(x=>x.status==='fulfilled').length,1);
    assert.equal(results.find(x=>x.status==='rejected').reason.code,'40001');
    assert.equal(await value(b,'select count(*)::int from payment_events where payment_id=$1',[pid]),1);
  }));
