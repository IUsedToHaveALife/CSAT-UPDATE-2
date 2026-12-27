// Installation and all writes run exclusively in the serialized local PGlite fixture.
const { validMoney, amountOk } = require('../../features/billing/money.ts');
const { createHash, randomUUID } = require('node:crypto');
const query = async (tx, sql, args = []) => (await tx.query(sql, args)).rows;
const digest = (x) => createHash('sha256').update(JSON.stringify(x)).digest('hex');
const round = (n) => Math.round(n * 100) / 100;
function check(ok, message) {
  if (!ok) throw Object.assign(Error(message), { public: true });
}
const dayOf = (stamp) => new Date(new Date(stamp).getTime() + 7 * 3600000).toISOString().slice(0, 10);
async function install(db) {
  await db.exec('reset role');
  if (!(await query(db, "select to_regclass('csat_internal.local_offsets') t"))[0].t)
    await db.exec(`begin;
 create table csat_internal.local_offsets(
   id uuid primary key, other_id uuid not null unique, reason text not null, actor uuid not null,
   stamp timestamptz default clock_timestamp(), reversed uuid unique references csat_internal.local_offsets(id));
 revoke all on csat_internal.local_offsets from public,anon,authenticated,service_role;
 create trigger immutable_record before update or delete on csat_internal.local_offsets
 for each row execute function csat_internal.immutable_record();
 -- Keep positive external payments. Signed counter-entries are private to this local ledger.
 alter table csat_internal.tutor_payouts
   add column correction text,
   add column reverses uuid unique references csat_internal.tutor_payouts(payout_id),
   drop constraint tutor_payouts_amount_check,
   add constraint local_payout_amount check(amount::text<>'NaN' and (
    (correction is null and amount>0 and reverses is null) or
    (correction is not null and ((correction='reverse' and amount<0 and reverses is not null) or
      (correction='offset' and amount<>0 and reverses is null)))));
 commit;`);
  // Upgrade existing local checkpoints too. Keep the original access checks and grants.
  await db.exec(`
    do $local$
    declare
      fn regprocedure;
      body text;
      events text := 'FROM public.payment_events e JOIN accounts USING(payment_id)';
      earnings text := $sql$'totalTutorSalary',snapshot->'totalTutorSalary'$sql$;
    begin
      foreach fn in array array['public.parent_tuition(uuid)'::regprocedure,
                                'csat_internal.class_tuition(uuid,uuid)'::regprocedure] loop
        body := pg_get_functiondef(fn);
        if strpos(body, 'csat_internal.local_offsets') = 0 then
          if strpos(body, events) = 0 then raise exception 'Unexpected tuition events in %', fn; end if;
          -- Both legs of an offset and its undo change balances, never cash notifications.
          execute replace(body, events, events || $sql$
            WHERE NOT EXISTS (SELECT FROM csat_internal.local_offsets o
                              WHERE e.event_id IN (o.id,o.other_id))$sql$);
        end if;
      end loop;
      body := pg_get_functiondef('public.tutor_billing_history(text)'::regprocedure);
      if strpos(body, '''settlement''') = 0 then
        if strpos(body, earnings) = 0 then raise exception 'Unexpected tutor salary projection'; end if;
        -- No bank details or event references. Legacy periods have no payment ledger.
        execute replace(body, earnings, earnings || $sql$,
          'settlement', (SELECT jsonb_build_object(
            'paid', coalesce(sum(p.amount) filter (where p.correction is distinct from 'offset'),0),
            'offset', coalesce(sum(p.amount) filter (where p.correction = 'offset'),0))
            FROM public.billing_periods b
            LEFT JOIN csat_internal.tutor_payouts p ON p.period_id=b.period_id AND p.tutor_id=tid
            WHERE b.label=p_period AND b.source='ledger' AND periods ? p_period
            GROUP BY b.period_id)$sql$);
      end if;
    end $local$;`);
}
function accounts(d) {
  return [
    ...d.invoices.map((p) => ({
      id: p.id,
      owner: p.student,
      code: p.code,
      name: p.name,
      room: p.room,
      period: p.period,
      balance: p.balance,
      amount: p.amount,
      salary: false,
      version: p.version,
    })),
    ...d.salaries.map((p) => ({
      id: p.id,
      owner: p.tutor,
      name: p.name,
      room: '',
      period: p.period,
      balance: p.balance,
      amount: p.amount,
      salary: true,
      version: p.version,
    })),
  ];
}
async function journal(tx, d, actor, adminName) {
  const ac = accounts(d);
  const items = await query(
    tx,
    `select i.item_id id,i.session_id sid,i.student_id student,b.class_id roomid,b.tutor_id tutor,
   i.student_name name,b.class_name room,b.tutor_name teacher,k.label period,b.date::text as day,left(b.start_time::text,5) as time,
   i.status,i.absence_reason absence,i.fee::float fee,i.amount::float amount,i.charge_unexcused charge,
   p.payment_id bill,(b.period_id::text||':'||coalesce(b.tutor_id::text,'removed')) salary,k.closed_at stamp,k.closed_by actor
   from billing_items i join billing_sessions b using(session_id) join billing_periods k using(period_id)
   left join payments p on p.student_id=i.student_id and p.billing_period=k.label and p.class_id=b.class_id
   order by b.date desc,b.start_time,b.session_id,i.item_id`,
  );
  const map = new Map(items.map((i) => [i.id, i]));
  const log = [];
  function record(e) {
    e.date = dayOf(e.stamp);
    log.push(e);
  }
  for (const i of items) {
    i.original = { status: i.status, fee: i.fee, absence: i.absence };
    record({
      id: i.id,
      item: i.id,
      account: i.bill,
      type: 'close',
      name: i.name,
      room: i.room,
      teacher: i.teacher,
      period: i.period,
      stamp: i.stamp,
      actor: i.actor,
      day: i.day,
      delta: i.amount,
      after: i.original,
      reason: 'Chốt học phí theo buổi',
    });
  }
  const adjustments = await query(
    tx,
    `select adjustment_id id,item_id item,corrected_status status,corrected_fee::float fee,corrected_absence_reason absence,
   tuition_delta::float delta,net_delta::float net,csat_delta::float csat,created_at stamp,reason,actor_id actor,reversal_of original
   from billing_adjustments order by created_at,adjustment_id`,
  );
  for (const a of adjustments) {
    const i = map.get(a.item);
    if (!i) continue;
    const before = { status: i.status, fee: i.fee, absence: i.absence };
    const after = { status: a.status, fee: a.fee, absence: a.absence };
    record({
      ...a,
      before,
      after,
      account: i.bill,
      name: i.name,
      room: i.room,
      teacher: i.teacher,
      period: i.period,
      day: i.day,
      type: a.original ? 'undoAdjustment' : 'adjust',
    });
    Object.assign(i, after, { amount: round(i.amount + a.delta), last: a.original ? null : a.id });
  }
  const entries = await query(
    tx,
    `select e.event_id id,e.payment_id::text account,e.occurred_at stamp,e.actor_id actor,e.amount::float delta,
 e.kind as type,e.reversal_of original,e.reason,r.received::text as day,r.reference ref,r.method,r.note,r.code receipt,r.amount::float total
 from payment_events e left join csat_internal.local_allocations l on l.event=e.event_id left join csat_internal.local_receipts r using(code)
 union all select payout_id,period_id::text||':'||coalesce(u.tutor_id::text,'removed'),recorded_at,actor_id,amount::float,
 case when correction='reverse' then 'undoPay' else 'pay' end,reverses,coalesce(note,'Chi lương'),paid_on::text,reference,null,note,null,null
 from csat_internal.tutor_payouts p left join tutors u on u.tutor_id=p.tutor_id order by stamp,id`,
  );
  const pairs = await query(
    tx,
    'select id,other_id target,reason,reversed from csat_internal.local_offsets order by stamp,id',
  );
  const reversed = new Set(entries.map(e => e.original).filter(Boolean));
  const byPair = new Map(pairs.map(pair => [pair.id, pair]));
  for (const pair of pairs) {
    const original = byPair.get(pair.reversed);
    if (original) {
      reversed.add(original.id);
      reversed.add(original.target);
    }
  }
  const byEvent = new Map(entries.map((e) => [e.id, e]));
  const byAccount = new Map(ac.map((a) => [a.id, a]));
  const offset = new Map(
    pairs.flatMap((p) => [
      [p.id, p],
      [p.target, p],
    ]),
  );
  for (const e of entries) {
    const a = byAccount.get(e.account);
    if (!a) continue;
    const pair = offset.get(e.id);
    if (pair) {
      e.type = pair.reversed ? 'undoOffset' : 'offset';
      const source = byPair.get(pair.reversed);
      e.original = source && (pair.id === e.id ? source.id : source.target);
      e.reason = pair.reason;
      e.pair = pair.id;
      e.related = byEvent.get(pair.id === e.id ? pair.target : pair.id)?.account;
      e.otherPeriod = byAccount.get(e.related)?.period;
      e.ref = null;
    }
    e.reversed = reversed.has(e.id);
    e.canUndo = !!a.owner && !e.reversed && !e.original && (!pair || pair.id === e.id);
    e.cash = !pair && !e.reversed && !e.original;
    record({ ...e, name: a.name, room: a.room, period: a.period, salary: a.salary });
  }
  // The session user and the author of an older entry may be different.
  const authors = await query(tx, `select u.id, u.raw_app_meta_data->>'role' as role,
      case when u.raw_app_meta_data->>'role'='tutor' then t.name
           when u.raw_app_meta_data->>'role'='admin' then
              coalesce(nullif(u.raw_app_meta_data->>'name',''),case when u.id=$2 then $3::text end)
      end as name
    from auth.users u left join tutors t on t.auth_uid=u.id
    where u.id=any($1::uuid[]) and u.raw_app_meta_data->>'role' in ('admin','tutor')`,
    [[...new Set(log.map(e => e.actor).filter(Boolean))], actor, adminName ?? null]);
  const writers = new Map(authors.map(a => [a.id, a]));
  for (const e of log) {
    const writer = writers.get(e.actor);
    e.admin = writer?.name?.trim()
      ? writer.name.trim() + (writer.role === 'admin' ? ' · Admin' : ' · Gia sư')
      : 'Chưa xác định';
    e.code = byAccount.get(e.account)?.code;
  }
  // Walk back from the actual balances, including legacy opening amounts.
  const balances = new Map(ac.map((a) => [a.id, a.balance]));
  log.sort((a, b) => new Date(b.stamp) - new Date(a.stamp));
  for (const e of log) {
    const i = map.get(e.item);
    const key = e.account;
    if (key && balances.has(key)) {
      e.balance = balances.get(key);
      e.pre = round(e.balance + (i ? -e.delta : e.delta));
      balances.set(key, e.pre);
    }
    if (i && e.net != null && balances.has(i.salary)) {
      e.salaryAfter = balances.get(i.salary);
      e.salaryBefore = round(e.salaryAfter - e.net);
      balances.set(i.salary, e.salaryBefore);
    }
  }
  const periods = await query(tx, "select label,to_char(end_date,'YYYY-MM') as month from billing_periods");
  for (const a of ac) a.month = periods.find((p) => p.label === a.period)?.month;
  const lessons = await query(
    tx,
    `select b.session_id id,b.tutor_id tutor,b.class_id room,b.date::text as day,
  (b.tuition+coalesce(sum(a.tuition_delta),0))::float tuition,(b.net+coalesce(sum(a.net_delta),0))::float net,
  (b.csat+coalesce(sum(a.csat_delta),0))::float csat from billing_sessions b
  left join billing_items i using(session_id) left join billing_adjustments a using(item_id) group by b.session_id`,
  );
  return { accounts: ac, items, log, day: d.day, lessons };
}
async function service({ db, actor, adminName, save, as, value, funds, desk }) {
  await install(db);
  async function get(tx) {
    return journal(tx, await funds.snapshot(tx), actor, adminName);
  }
  async function calculate(tx, x, book) {
    const { kind, id } = x;
    const item = book.items.find((i) => i.id === id);
    const e = book.log.find((r) => r.id === id);
    const account = (key) => book.accounts.find((a) => a.id === key);
    const lines = [];
    let change = null,
      original = null;
    function line(a, n) {
      check(a, 'Không tìm thấy chứng từ đã chốt.');
      lines.push({
        id: a.id,
        name: a.name,
        period: a.period,
        room: a.room,
        salary: a.salary,
        amount: a.amount,
        before: a.balance,
        after: round(a.balance + n),
        version: a.version,
      });
    }
    if (kind === 'adjust') {
      check(item, 'Chọn chi tiết của kỳ đã chốt.');
      const reverse = x.reverse || null;
      check(!reverse || item.last === reverse, 'Chỉ có thể đảo điều chỉnh mới nhất.');
      check(
        ['attended', 'absent'].includes(x.status) && validMoney(x.fee),
        'Kiểm tra trạng thái và đơn giá.',
      );
      await as(tx, 'admin');
      const args = [id, x.status, x.fee, reverse, x.status === 'absent' && !reverse ? x.absence : null];
      const v = await value(tx, 'select preview_billing_adjustment($1,$2,$3,$4,$5)', args);
      await tx.exec('reset role');
      if (item.amount + v.tuition_delta > 0) {
        const duplicate = await require('./legacy-lessons.cjs').alreadyBilled(tx, value, item.sid, item.student);
        check(!duplicate, 'Học sinh đã được tính phí ở buổi liên quan. Hãy đối soát trước.');
      }
      change = { ...v, before: { status: item.status, fee: item.fee, absence: item.absence }, args };
      line(account(item.bill) || { ...item, id: null, balance: 0, salary: false }, v.tuition_delta);
      line(account(item.salary), v.net_delta);
      change.salaryAfter = round(lines[1].amount + v.net_delta);
    } else if (kind === 'undo') {
      check(e?.canUndo, 'Giao dịch không còn có thể đảo.');
      original = e.id;
      line(account(e.account), e.delta);
      if (e.pair) {
        const other = book.log.find((r) => r.pair === e.pair && r.id !== e.id);
        check(other && account(other.account), 'Không tìm thấy chứng từ bù trừ đích.');
        line(account(other.account), other.delta);
      }
    } else {
      check(kind === 'offset', 'Thao tác không hợp lệ.');
      const a = account(id),
        b = account(x.target),
        n = x.amount;
      check(
        a && b && a.owner && a.id !== b.id && a.owner === b.owner && a.salary === b.salary && a.period !== b.period,
        'Chỉ bù trừ giữa hai kỳ của cùng một người.',
      );
      check(
        amountOk(n) && n <= Math.min(-a.balance, b.balance),
        'Khoản bù trừ vượt số dư hoặc công nợ.',
      );
      line(a, n);
      line(b, -n);
    }
    const token = digest([kind, id, original, lines, change, x.reason]);
    return { lines, change, original, token };
  }
  async function apply(tx, x, v) {
    const reason = x.reason.trim();
    if (v.change) {
      const [item, status, fee, reverse, absence] = v.change.args;
      await as(tx, 'admin');
      const result = await value(tx, 'select apply_billing_adjustment($1,$2,$3,$4,$5,$6,$7,$8)', [
        item,
        status,
        fee,
        reason,
        v.change.previewToken,
        randomUUID(),
        reverse,
        absence,
      ]);
      check(Number(result.balance) === v.lines[0].after, 'Số dư học phí đã thay đổi.');
      return;
    }
    const ids = [];
    for (const l of v.lines) {
      const amount = round(l.before - l.after);
      if (l.salary) {
        const [pid, tutor] = l.id.split(':');
        ids.push(
          await value(
            tx,
            `insert into csat_internal.tutor_payouts(period_id,tutor_id,amount,actor_id,reference,note,correction,reverses)
      values($1,$2,$3,$4,$5,$6,$7,$8) returning payout_id`,
            [
              pid,
              tutor,
              amount,
              actor,
              (v.lines.length === 1 ? 'Đảo chi ' : 'Bù trừ ') + randomUUID(),
              reason,
              v.lines.length === 1 ? 'reverse' : 'offset',
              v.lines.length === 1 ? v.original : null,
            ],
          ),
        );
      } else if (v.lines.length === 1) {
        await as(tx, 'admin');
        const result = await value(tx, 'select record_payment_event($1,$2,$3,$4,$5)', [
          l.id,
          randomUUID(),
          l.before,
          reason,
          v.original,
        ]);
        check(Number(result.balance) === l.after, 'Số dư đã thay đổi.');
      } else {
        ids.push(
          await value(
            tx,
            `insert into payment_events(payment_id,kind,amount,actor_id,reason) values($1,$2,$3,$4,$5) returning event_id`,
            [l.id, amount > 0 ? 'receipt' : 'refund', amount, actor, 'Bù trừ · ' + reason],
          ),
        );
        await tx.query(
          "update payments set status=case when csat_internal.payment_balance(payment_id)<=0 then 'paid'::payment_status else 'unpaid'::payment_status end where payment_id=$1",
          [l.id],
        );
      }
    }
    if (ids.length === 2)
      await tx.query(
        'insert into csat_internal.local_offsets(id,other_id,reason,actor,reversed) values($1,$2,$3,$4,$5)',
        [...ids, reason, actor, v.original],
      );
  }
  return async (x) => {
    // The local operations route verifies the admin session before dispatch.
    if (x.action === 'reportAccess') return { authorized: true };
    if (x.action === 'read') return get(db);
    if (x.action === 'reports') {
      const { reports } = require('./reports.cjs');
      return reports(x, await get(db), desk);
    }
    check(
      ['preview', 'apply'].includes(x.action) &&
        typeof x.reason === 'string' &&
        x.reason.trim() &&
        x.reason.length <= 160,
      'Nhập lý do, tối đa 160 ký tự.',
    );
    const result = await db.transaction(async (tx) => {
      const book = await get(tx);
      const v = await calculate(tx, x, book);
      if (x.action === 'preview') return v;
      check(x.token === v.token && x.confirm === true, 'Dữ liệu đã thay đổi. Tải lại và xem trước lần nữa.');
      await apply(tx, x, v);
      const updated = await funds.snapshot(tx);
      for (const line of v.lines)
        if (line.id)
          check(
            accounts(updated).find((a) => a.id === line.id)?.balance === line.after,
            'Đối chiếu số dư không khớp. Đã hủy thao tác.',
          );
      return { ok: true };
    });
    if (x.action === 'apply') await save(db);
    return result;
  };
}
module.exports = { service };
