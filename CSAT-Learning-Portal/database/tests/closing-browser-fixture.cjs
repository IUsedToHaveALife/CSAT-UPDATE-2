// Launch from CSAT-Learning-Portal. One in-memory database per browser run.
const { localPortalDB, as, value, id } = require('./portal-upgrade-helper.cjs');
const { operations } = require('../../scripts/local/operations.cjs');
const { funds } = require('../../scripts/local/funds.cjs');
const { billingPresentation } = require('../../features/billing/report.ts');
const { createInterface } = require('node:readline');

async function main() {
  const db = await localPortalDB();
  try {
    const service = { db, as, value, actor: id(1), save: async () => {} };
    const run = operations(service);
    const ledger = await funds(service);
    // Journal tests opt in to synthetic deposits. The closing browser stays read-only for funds.
    let journal;
    async function journalService() {
      const access = { tick: async () => {}, record: async () => {} };
      const shared = { ...service, access, excluded: new Set() };
      await require('../../scripts/local/class-settings.cjs').settings(service);
      const students = await require('../../scripts/local/student-admin.cjs').students({
        ...shared, cfg: { instance: id(900) },
      });
      const teaching = await require('../../scripts/local/teaching.cjs').teaching({ ...shared, students });
      const desk = await require('../../scripts/local/coordination.cjs').desk({
        ...shared, teaching, studio: { handle: async () => { throw Error('offline'); } },
      });
      return require('../../scripts/local/journal.cjs').service({
        ...service, desk, funds: ledger, adminName: 'Quản trị mẫu',
      });
    }
    async function handle(x) {
      switch (x.op) {
        case 'audit':
        case 'close':
          return run(x);
        case 'funds':
          if (x.action !== 'read' && !(process.argv.includes('--journal') && ['pay','collect'].includes(x.action)))
            throw Error('Unexpected write');
          return ledger(x);
        case 'family': {
          if (!process.argv.includes('--journal')) throw Error('Unexpected family request');
          await as(db);
          const parent = await value(db, 'select admin_save_parent(null,$1,$2,$3,true,null)', [
            'Phụ huynh mẫu', '0912345678', id(10),
          ]);
          await value(db,
            "select admin_save_family($1,'Phụ huynh mẫu','0912345678',$2,true,(select revision from parent_accounts where parent_id=$1),'Thử phân bổ')",
            [parent, [id(10), id(11)]],
          );
          return true;
        }
        case 'earnings':
          if (!process.argv.includes('--journal') || !journal) throw Error('Missing journal fixture');
          await as(db, 'tutor');
          return value(db, 'select tutor_billing_history($1)', [x.period]);
        case 'journal':
          if (!process.argv.includes('--journal')) throw Error('Unexpected journal request');
          journal ??= await journalService();
          return journal(x);
        case 'verify':
          await as(db);
          for (const n of [41, 42])
            await value(db, 'select manage_class($1,$2,$3,$4)', [
              'verify_session_roster', id(30), JSON.stringify({
                session_id: id(n), student_ids: n === 41 ? [id(10), id(11)] : [id(10)],
                reason: 'Đã kiểm tra danh sách mẫu',
              }), id(n + 600),
            ]);
          return true;
        case 'price':
          await db.exec('reset role');
          await db.query('update session_attendance set tuition_fee_snapshot=$1 where attendance_id=$2', [x.amount,id(51)]);
          return true;
        case 'stats':
          await as(db);
          return billingPresentation(await value(db, 'select billing_report(null,null,$1)', [x.label]));
        default:
          throw Error('Unexpected request');
      }
    }
    for await (const line of createInterface({ input: process.stdin })) {
      try {
        console.log(JSON.stringify({ data: await handle(JSON.parse(line)) }));
      } catch (e) {
        console.log(JSON.stringify({ error: e.message }));
      }
    }
  } finally { await db.close(); }
}
main().catch(e => { console.error(e); process.exitCode = 1; });
