// Local admin only. The adapter serializes this with attendance, enrollment and closing.
const { randomUUID, createHash } = require('node:crypto');
const rows = async (tx, q, args = []) => (await tx.query(q, args)).rows;
function check(ok, message) {
  if (!ok) throw Object.assign(Error(message), { public: true });
}
const validDate = (d) =>
  typeof d === 'string' &&
  /^\d{4}-\d\d-\d\d$/.test(d) &&
  Number.isFinite(Date.parse(d)) &&
  new Date(d).toISOString().slice(0, 10) === d;
const text = (s, n) => typeof s === 'string' && s.trim().length > 0 && s.length <= n;
const { amountOk: validAmount, fundsLimit } = require('../../features/billing/money.ts');
const normalized = (s) => s.normalize('NFKC').replace(/\s/g, '').toUpperCase();
const round = (n) => Math.round(n * 100) / 100;
const revision = (row) => createHash('sha256').update(JSON.stringify(row)).digest('hex');
const clock = "(now() at time zone 'Asia/Ho_Chi_Minh')::date";
async function funds({ db, as, value, actor, save }) {
  await db.exec('reset role');
  await db.exec(`
 create table if not exists csat_internal.local_receipts(
  code text primary key,reference text not null,received date not null,method text not null,note text not null,
  amount numeric(14,2) not null,actor uuid not null,stamp timestamptz default clock_timestamp());
 create table if not exists csat_internal.local_allocations(
  event uuid primary key references public.payment_events(event_id) on delete cascade,code text not null references csat_internal.local_receipts(code));
 create table if not exists csat_internal.local_reminders(
  id bigint generated always as identity primary key,payment uuid not null references public.payments(payment_id) on delete cascade,reminded date not null,follow date,actor uuid not null,stamp timestamptz default clock_timestamp());
 create table if not exists csat_internal.local_bank_history(
  id bigint generated always as identity primary key,tutor uuid not null,bank text not null,account text not null,holder text not null,actor uuid not null,stamp timestamptz default clock_timestamp());
 create table if not exists csat_internal.local_payout_methods(
  payout uuid primary key references csat_internal.tutor_payouts(payout_id),bank_id bigint references csat_internal.local_bank_history(id));
 -- Upgrade existing local checkpoints too. Only allocations belonging to the deleted
 -- event disappear. The original receipt and the other children's allocations stay intact.
 do $$ begin
   if exists(select from pg_constraint where conrelid='csat_internal.local_allocations'::regclass
       and conname='local_allocations_event_fkey' and confdeltype <> 'c') then
     alter table csat_internal.local_allocations drop constraint local_allocations_event_fkey,
       add foreign key(event) references public.payment_events(event_id) on delete cascade;
   end if;
   if not exists(select from pg_constraint where conrelid='csat_internal.local_reminders'::regclass
       and conname='local_reminders_payment_fkey') then
     alter table csat_internal.local_reminders add foreign key(payment) references public.payments(payment_id)
       on delete cascade not valid;
   end if;
 end $$;
 revoke all on csat_internal.local_receipts,csat_internal.local_allocations,csat_internal.local_reminders,csat_internal.local_bank_history,csat_internal.local_payout_methods from public,anon,authenticated,service_role;
 `);
  async function snapshot(tx) {
    await tx.exec('reset role');
    const day = await value(tx, 'select ' + clock + '::text');
    const invoices = await rows(
      tx,
      `select p.payment_id id,p.student_id student,s.name,c.name room,c.class_id "roomId",p.billing_period period,
   coalesce(a.parent_id,p.student_id) family,coalesce(a.display_name,s.parent_name) parent,coalesce(a.phone,s.parent_number) phone,
   d.due_on::text due,(p.amount+coalesce((select sum(tuition_delta) from billing_adjustments x where x.payment_id=p.payment_id),0))::float amount,
   csat_internal.payment_balance(p.payment_id)::float balance,
   coalesce((select jsonb_agg(jsonb_build_object('id',e.event_id,'amount',e.amount,'at',e.occurred_at,
     'kind',e.kind,'day',r.received,'ref',r.reference,'method',r.method,'note',coalesce(r.note,e.reason),'total',r.amount) order by e.occurred_at desc,e.event_id)
     from payment_events e left join csat_internal.local_allocations l on l.event=e.event_id left join csat_internal.local_receipts r using(code) where e.payment_id=p.payment_id),'[]') events,
   coalesce((select jsonb_agg(jsonb_build_object('day',m.reminded,'follow',m.follow) order by m.id desc)
     from csat_internal.local_reminders m where m.payment=p.payment_id),'[]') reminders
   from payments p join billing_periods b on b.label=p.billing_period left join csat_internal.tuition_deadlines d using(period_id)
   join students s on s.student_id=p.student_id join classes c on c.class_id=p.class_id
   left join parent_student_links link on link.student_id=s.student_id
   left join parent_accounts a on a.parent_id=link.parent_id and a.active
   order by b.end_date desc nulls last,s.name,c.name,p.payment_id`,
    );
    for (const p of invoices) {
      p.paid = round(p.amount - p.balance);
      p.code = 'HP' + p.id.replaceAll('-', '').slice(-12).toUpperCase();
      p.version = revision(p);
    }
    const salaries = await rows(
      tx,
      `with lessons as (
    select b.period_id,b.tutor_id,b.session_id,b.date,b.start_time,b.class_id,b.class_name,b.tutor_name,
    b.tuition+coalesce(sum(d.tuition_delta),0) tuition,b.csat+coalesce(sum(d.csat_delta),0) csat,b.net+coalesce(sum(d.net_delta),0) net
    from billing_sessions b left join billing_items i using(session_id) left join billing_adjustments d using(item_id)
    group by b.session_id)
    select b.label period,b.period_id pid,l.tutor_id tutor,min(l.tutor_name) name,sum(l.net)::float amount,
      jsonb_agg(jsonb_build_object('id',l.session_id,'day',l.date,'start',left(l.start_time::text,5),'room',l.class_name,'roomId',l.class_id,
       'tuition',l.tuition,'csat',l.csat,'net',l.net) order by l.date,l.start_time,l.session_id) lessons,
      coalesce((select jsonb_agg(jsonb_build_object('id',p.payout_id,'amount',p.amount,'day',p.paid_on,'ref',p.reference,'note',p.note,'at',p.recorded_at,
      'method',case when m.payout is null then null when m.bank_id is null then 'cash' else 'bank' end,
      'destination',h.bank||' · ••••'||right(h.account,4))
      order by p.recorded_at desc,p.payout_id) from csat_internal.tutor_payouts p
      left join tutors u on u.tutor_id=p.tutor_id
      left join csat_internal.local_payout_methods m on m.payout=p.payout_id
      left join csat_internal.local_bank_history h on h.id=m.bank_id
      where u.tutor_id is not distinct from l.tutor_id and p.period_id=b.period_id),'[]') events
    from lessons l join billing_periods b using(period_id)
    where b.source='ledger' group by b.period_id,l.tutor_id order by b.end_date desc,min(l.tutor_name),l.tutor_id`,
    );
    const bank = await rows(
      tx,
      `select distinct on (tutor) tutor,bank,account,holder,id::text revision,stamp,count(*) over(partition by tutor)>1 changed
     from csat_internal.local_bank_history order by tutor,id desc`,
    );
    for (const s of salaries) {
      s.id = s.pid + ':' + (s.tutor ?? 'removed');
      s.paid = s.events.reduce((n, p) => n + Math.round(p.amount * 100), 0) / 100;
      s.balance = round(s.amount - s.paid);
      s.bank = bank.find((x) => x.tutor === s.tutor) || null;
      s.version = revision(s);
    }
    const refs = await rows(
      tx,
      'select reference from csat_internal.local_receipts union select reference from csat_internal.tutor_payouts',
    );
    return { day, invoices, salaries, refs: refs.map((x) => normalized(x.reference)) };
  }
  function find(list, line) {
    const row = list.find((x) => x.id === line.id);
    check(
      row && row.version === line.version,
      'Dữ liệu đã thay đổi. Tải lại và kiểm tra số dư, người nhận trước khi xác nhận.',
    );
    return row;
  }
  async function write(tx, x) {
    const d = await snapshot(tx);
    const { day, invoices, salaries } = d;
    const refs = new Set(d.refs);
    const used = new Set();
    function validate(t) {
      check(text(t.ref, 200) && normalized(t.ref), 'Cần mã giao dịch hoặc số phiếu.');
      const key = normalized(t.ref);
      check(!refs.has(key), 'Mã giao dịch đã được ghi nhận hoặc trùng trong danh sách.');
      refs.add(key);
      check(
        validAmount(t.amount) && validDate(t.day) && t.day <= day,
        'Số tiền phải dương, tối đa 2 chữ số thập phân. Ngày thực tế không được sau hôm nay.',
      );
      check(typeof t.note === 'string' && t.note.length <= 160, 'Ghi chú tối đa 160 ký tự.');
      return key;
    }
    if (x.action === 'bank') {
      const s = find(salaries, x);
      check(s.tutor, 'Không thể đổi tài khoản gia sư đã xóa.');
      check(
        text(x.bank, 100) &&
          text(x.holder, 120) &&
          typeof x.account === 'string' &&
          /^\d{4,32}$/.test(x.account),
        'Kiểm tra ngân hàng, chủ tài khoản và số tài khoản từ 4 đến 32 chữ số.',
      );
      check(
        x.bank.trim() !== s.bank?.bank || x.account !== s.bank.account || x.holder.trim() !== s.bank.holder,
        'Thông tin tài khoản không thay đổi.',
      );
      await tx.query(
        'insert into csat_internal.local_bank_history(tutor,bank,account,holder,actor) values($1,$2,$3,$4,$5)',
        [s.tutor, x.bank.trim(), x.account, x.holder.trim(), actor],
      );
      return;
    }
    check(Array.isArray(x.lines) && x.lines.length > 0 && x.lines.length <= fundsLimit, `Chọn từ 1 đến ${fundsLimit} dòng.`);
    const remaining = new Map(invoices.map((p) => [p.id, p.balance]));
    for (const t of x.lines) {
      if (x.action === 'remind') {
        const p = find(invoices, t);
        check(
          p.balance > 0 &&
            !used.has(p.id) &&
            validDate(x.day) &&
            x.day <= day &&
            (!x.follow || (validDate(x.follow) && x.follow >= day)),
          'Kiểm tra ngày nhắc, ngày hẹn và công nợ.',
        );
        used.add(p.id);
        await tx.query(
          'insert into csat_internal.local_reminders(payment,reminded,follow,actor) values($1,$2,$3,$4)',
          [p.id, x.day, x.follow || null, actor],
        );
        continue;
      }
      const code = validate(t);
      if (x.action === 'pay') {
        const s = find(salaries, t);
        check(s.tutor, 'Không thể chi cho gia sư đã xóa.');
        check(
          !used.has(s.id) && t.amount <= s.balance,
          'Bảng lương trùng hoặc số tiền vượt khoản còn phải chi.',
        );
        used.add(s.id);
        check(
          t.method === 'cash' || (t.method === 'bank' && s.bank && t.bankRevision === s.bank.revision),
          'Cần kiểm tra tài khoản nhận hoặc chọn chi tiền mặt.',
        );
        await as(tx, 'admin');
        const paid = await value(tx, 'select record_tutor_payout($1,$2,$3,$4,$5,$6,$7,$8)', [
          s.pid,
          s.tutor,
          t.amount,
          s.balance,
          t.ref.trim(),
          randomUUID(),
          t.day,
          t.note,
        ]);
        await tx.exec('reset role');
        await tx.query('insert into csat_internal.local_payout_methods values($1,$2)', [
          paid.payout_id,
          t.method === 'bank' ? s.bank.revision : null,
        ]);
        continue;
      }
      check(
        x.action === 'collect' && ['cash', 'bank', 'refund'].includes(t.method),
        'Hình thức giao dịch không hợp lệ.',
      );
      const refund = t.method === 'refund';
      check(
        Array.isArray(t.allocations) && t.allocations.length > 0 && t.allocations.length <= fundsLimit,
        'Chưa phân bổ số tiền.',
      );
      const seen = new Set();
      let total = 0,
        family;
      await tx.query(
        'insert into csat_internal.local_receipts(code,reference,received,method,note,amount,actor) values($1,$2,$3,$4,$5,$6,$7)',
        [code, t.ref.trim(), t.day, t.method, t.note, refund ? -t.amount : t.amount, actor],
      );
      for (const a of t.allocations) {
        const p = find(invoices, a);
        family ??= p.family;
        check(
          !seen.has(p.id) && family === p.family && validAmount(a.amount),
          'Chỉ phân bổ một lần cho mỗi hóa đơn của cùng một gia đình.',
        );
        seen.add(p.id);
        total += Math.round(a.amount * 100);
        const before = remaining.get(p.id);
        check(refund || before === p.balance || a.amount <= before,
          'Nhiều dòng cùng phân bổ vượt công nợ. Kiểm tra và ghi riêng từng giao dịch.');
        check(
          refund ? before < 0 && a.amount <= -before : before > 0,
          'Kiểm tra công nợ hoặc số tiền cần hoàn.',
        );
        check(
          refund || a.amount <= before || t.allowCredit === true,
          'Cần xác nhận khoản thu dư trên hóa đơn.',
        );
        const amount = refund ? -a.amount : a.amount;
        const eid = await value(
          tx,
          `insert into payment_events(payment_id,kind,amount,reason,actor_id) values($1,$2,$3,$4,$5) returning event_id`,
          [
            p.id,
            refund ? 'refund' : 'receipt',
            amount,
            (refund ? 'Hoàn học phí' : t.method === 'bank' ? 'Thu chuyển khoản' : 'Thu tiền mặt') +
              ' · ' +
              t.ref.trim(),
            actor,
          ],
        );
        await tx.query('insert into csat_internal.local_allocations values($1,$2)', [eid, code]);
        const balance = await value(tx, 'select csat_internal.payment_balance($1)::float', [p.id]);
        check(balance === round(before - amount), 'Số dư đã thay đổi. Hãy đối soát lại.');
        remaining.set(p.id, balance);
        await tx.query(
          `update payments set status=case when $2 then 'paid'::payment_status else 'unpaid'::payment_status end,
         paid_at=case when $2 then coalesce(paid_at,clock_timestamp()) else paid_at end where payment_id=$1`,
          [p.id, balance <= 0],
        );
      }
      check(total === Math.round(t.amount * 100), 'Tổng phân bổ phải bằng số tiền giao dịch.');
    }
  }
  const handle = async (x) => {
    if (x.action === 'read') return snapshot(db);
    if (x.action === 'details') {
      check(typeof x.id === 'string', 'Thiếu mã hóa đơn.');
      await db.exec('reset role');
      return rows(db, `select i.item_id id,s.date::text as day,left(s.start_time::text,5) as time,
          i.amount::float amount,coalesce(jsonb_agg(jsonb_build_object('delta',a.tuition_delta,'reason',a.reason)
          order by a.created_at,a.adjustment_id) filter(where a.adjustment_id is not null),'[]') changes
        from payments p join billing_periods k on k.label=p.billing_period
        join billing_sessions s on s.period_id=k.period_id and s.class_id=p.class_id
        join billing_items i on i.session_id=s.session_id and i.student_id=p.student_id
        left join billing_adjustments a on a.item_id=i.item_id
        where p.payment_id=$1 group by i.item_id,s.session_id order by s.date,s.start_time,i.item_id`, [x.id]);
    }
    check(
      x.confirm === true && ['bank', 'pay', 'collect', 'remind'].includes(x.action),
      'Cần xác nhận thao tác ghi sổ.',
    );
    await db.transaction((tx) => write(tx, x));
    await save(db);
    return { ok: true };
  };
  return Object.assign(handle,{snapshot});
}
module.exports = { funds };
