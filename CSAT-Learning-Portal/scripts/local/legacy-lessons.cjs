// Local checkpoints only. Never create guest tables or grant new guest access.
const hasGuard = async (tx, value) => !!(await value(tx,
  "select to_regprocedure('csat_internal.makeup_already_billed(uuid,uuid)')"));

async function retire(db, value) {
  const guests = await value(db, "select to_regclass('csat_internal.lesson_guests')");
  const pairs = await value(db, "select to_regclass('csat_internal.makeups')");
  if (!guests && !pairs) return;
  await db.transaction(async tx => {
    if (pairs && !await value(tx,'select exists(select from csat_internal.makeups)'))
      await tx.exec('drop table csat_internal.makeups');
    if (!guests) return;
    if (!await value(tx,'select exists(select from csat_internal.lesson_guests)')) {
      // Undo only the known local patch. An unknown version must roll back.
      await tx.exec(`
        drop trigger if exists check_makeup_charge on session_attendance;
        drop function if exists csat_internal.check_makeup_charge();
        drop function if exists csat_internal.makeup_already_billed(uuid,uuid);
        do $patch$
        declare body text:=pg_get_functiondef('public.take_attendance_safe(uuid,jsonb)'::regprocedure);
        prefix text:='NOT EXISTS(SELECT FROM csat_internal.lesson_guests g WHERE g.host=p_session_id AND g.student=(x->>''student_id'')::uuid) AND ';
        begin
          if strpos(body,prefix)=0 then raise exception 'Unexpected attendance guard'; end if;
          execute replace(body,prefix,'');
        end $patch$;
        drop function csat_internal.session_roster(uuid);
        alter function csat_internal.regular_session_roster(uuid) rename to session_roster;
        drop table csat_internal.lesson_guests;`);
      return;
    }
    await tx.exec(`
 -- Follow a pupil through every replacement, including cancelled intermediate lessons.
 create or replace function csat_internal.makeup_already_billed(sid uuid, pupil uuid) returns boolean
 language sql stable set search_path='' as $$
   with recursive related(id) as (
     select sid
     union
     select case when g.host=r.id then g.original else g.host end
     from related r join csat_internal.lesson_guests g on r.id in (g.original,g.host)
     where g.student=pupil
   )
   select exists(select from related r join csat_internal.effective_attendance a on a.session_id=r.id
     join public.sessions s on s.session_id=r.id
     where r.id<>sid and a.student_id=pupil and s.status<>'cancelled' and a.tuition_fee_snapshot>0
       and csat_internal.billable(a.status,a.absence_reason,s.charge_unexcused))
 $$;
 revoke all on function csat_internal.makeup_already_billed(uuid,uuid) from public,anon,authenticated,service_role;
 create or replace function csat_internal.check_makeup_charge() returns trigger language plpgsql security definer set search_path='' as $$
 begin
 if new.tuition_fee_snapshot>0 and csat_internal.billable(new.status,new.absence_reason,(select charge_unexcused from public.sessions where session_id=new.session_id))
 and csat_internal.makeup_already_billed(new.session_id,new.student_id)
 then raise exception 'Đã tính học phí cho cùng học sinh ở buổi liên quan. Cần đối soát trước.' using errcode='23514'; end if;
 return new;
 end $$;
 create or replace trigger check_makeup_charge before insert or update on session_attendance for each row execute function csat_internal.check_makeup_charge();
 revoke all on function csat_internal.check_makeup_charge() from public,anon,authenticated,service_role;
    `);
  });
}
// Store only constraints on affected sessions. No historical links in API objects.
const constraints = new WeakMap();
async function loadConstraints(tx, sessions) {
  const [schema] = (await tx.query(`select to_regclass('csat_internal.lesson_guests') guests,
    to_regclass('csat_internal.makeups') pairs`)).rows;
  if (!schema.guests && !schema.pairs) return;
  const byId = new Map(sessions.map(s => [s.id, s]));
  const sources = [];
  if (schema.guests) sources.push('select host,original,student,mode from csat_internal.lesson_guests');
  if (schema.pairs) sources.push('select replacement host,original,null::uuid student,null::text mode from csat_internal.makeups');
  for (const row of (await tx.query(sources.join(' union all '))).rows) {
    const session = byId.get(row.host);
    if (!session) continue;
    const rule = constraints.get(session) ?? { students: [], fixed: false, keepRate: false, after: '' };
    if (row.student) rule.students.push(row.student);
    if (row.mode === 'makeup') rule.fixed = true;
    if (rule.fixed || !row.student) rule.keepRate = true;
    const source = byId.get(row.original);
    if (!source) rule.unresolved = true;
    else if (source.day + ' ' + source.finish > rule.after) rule.after = source.day + ' ' + source.finish;
    constraints.set(session, rule);
  }
}
function canMove(session, day, start) {
  const rule = constraints.get(session);
  return !rule || (!rule.unresolved && day + ' ' + start >= rule.after);
}

async function enrollmentExceptions(tx, student, date) {
  const fixed = new Set(), invited = new Set();
  if ((await tx.query("select to_regclass('csat_internal.lesson_guests') present")).rows[0].present) {
    const result = await tx.query(`select g.host, g.mode, g.student=$1 as invited
      from csat_internal.lesson_guests g join sessions s on s.session_id=g.host
      where s.date >= $2 and s.status<>'cancelled' and (g.student=$1 or g.mode='makeup')`, [student, date]);
    for (const g of result.rows) {
      if (g.mode === 'makeup') fixed.add(g.host);
      if (g.invited) invited.add(g.host);
    }
  }
  return {fixed, invited};
}
async function alreadyBilled(tx, value, sid, student) {
  return await hasGuard(tx,value) &&
    await value(tx, 'select csat_internal.makeup_already_billed($1,$2)', [sid, student]);
}
async function duplicateSql(tx, value) {
  return await hasGuard(tx,value) ? 'csat_internal.makeup_already_billed(s.session_id,a.student_id)' : 'false';
}
module.exports = { retire, loadConstraints, ruleFor: s => constraints.get(s), canMove, enrollmentExceptions, duplicateSql, alreadyBilled };
