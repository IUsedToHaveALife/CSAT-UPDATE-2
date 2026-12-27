// Portal side of the local CSATOJ admin tools. All calls run in the shared PGlite queue.
const {commit} = require('./lesson-catalog.cjs');
const fs = require('node:fs');
const { createHmac, randomUUID } = require('node:crypto');
const fail = (message) => {
  throw Object.assign(Error(message), { public: true });
};
const stamp = (s) => s.day + 'T' + s.time + ':00+07:00';
function assignments(db, cfg, origin, as, value, catalog, actor, checkpoint) {
  if (origin !== 'https://127.0.0.1:19766') throw Error('Requires isolated OJ');
  const query = async (sql, args = []) => (await db.query(sql, args)).rows;
  const sign = (x) => createHmac('sha256', cfg.manage).update(JSON.stringify(x)).digest('hex');
  async function oj(body) {
    const response = await fetch(origin + '/api/csat/v2/connections/assignments/', {
      method: 'POST',
      redirect: 'error',
      headers: {
        'Content-Type': 'application/json',
        'X-CSAT-OJ-Instance': cfg.instance,
        'X-CSAT-Portal-Key': cfg.manage,
      },
      signal: AbortSignal.timeout(body.op === 'goalSnapshot' ? 3000 : 60000),
      body: JSON.stringify({ ...body, actor: body.op === 'follow' ? 'Portal' : actor }),
    });
    if (response.status === 413) fail('Tệp quá lớn. Giới hạn ZIP 600 KB.');
    const raw = await response.json();
    if (raw.instance !== cfg.instance) fail('Sai máy chấm.');
    if (!response.ok || !raw.data) fail(raw.error || 'OJ chưa phản hồi.');
    return raw.data;
  }
  async function context() {
    await db.exec('reset role');
    const classes = await query(
      `select d.owner id,d.name,d.active,(select program_code from classes where class_id=d.owner) program,b.target::int org,
    (select string_agg(t.name,', ') from csat_internal.oj_edges e join csat_internal.oj_directory t on t.owner=e.person
     where e.org=d.owner and t.kind='tutor') tutor,
    array(select contest_id::int from csat_internal.other_contests where class_id=d.owner) other
    from csat_internal.oj_directory d left join csat_internal.oj_bindings b on b.owner=d.owner and b.kind='class' and b.instance=$1
    where d.kind='class' order by d.name`,
      [cfg.instance],
    );
    const sessions = await query(
      `select s.class_id,s.session_id id,s.date::text as "day",left(s.start_time::text,5) as "time",
     left(s.end_time::text,5) as finish,s.status,coalesce(m.contest_ids,'{}') ids,csat_internal.oj_groups(s.session_id) labels
     from sessions s left join oj_session_contests m using(session_id)
     where class_id=any($1::uuid[]) order by s.date,s.start_time`,
      [classes.map((c) => c.id)],
    );
    return { classes, sessions };
  }
  async function follow() {
    const { sessions, classes } = await context();
    const active = new Set(classes.filter((c) => c.active).map((c) => c.id));
    return oj({
      op: 'follow',
      sessions: Object.fromEntries(
        sessions.map((s) => [
          s.id,
          { ids: s.ids, start: stamp(s), cancelled: s.status === 'cancelled' || !active.has(s.class_id) },
        ]),
      ),
    });
  }
  async function assign(input) {
    const { classId, session, category, source, confirm } = input;
    const other = category === 'other';
    const { classes, sessions } = await context();
    const room = classes.find((c) => c.id === classId && c.active);
    if (!room?.org) fail('Lớp chưa liên kết tổ chức hoặc đã dừng.');
    const slot = sessions.find((s) => s.class_id === classId && s.id === session && s.status !== 'cancelled');
    if (
      !/^(?:t:[\p{L}\p{N}_-]+|a:\d+)$/u.test(source) ||
      (other ? session !== null : !slot || !['classwork', 'homework'].includes(category))
    )
      fail('Kiểm tra buổi và mục giao bài.');
    const roster = await query(
      `select st.name,st.student_id,a.profile_id::int id,a.grant_revision revision
     from students st left join student_oj_accounts a on st.student_id=a.student_id and a.state='active' and a.instance_id=$3
     where st.is_deleted is not true and
      (case when $2::uuid is null then exists(select from class_students cs where cs.class_id=$1 and cs.student_id=st.student_id and cs.status='active')
       else exists(select from csat_internal.session_roster($2) r where r.student_id=st.student_id) end)
     order by st.student_id`,
      [classId, session, cfg.instance],
    );
    const students = roster.filter((s) => s.id).map((s) => s.id);
    const missing = roster.filter((s) => !s.id).map((s) => s.name);
    if (!students.length) fail('Chưa có học sinh liên kết OJ. ' + missing.join(', '));
    await as(db, 'admin');
    const ws = await value(db, "select oj_grants_workspace($1,'')", [classId]);
    const current = ws.sessions.find((s) => s.session_id === session);
    if (!other && !current) fail('Buổi học nằm ngoài 100 buổi gần nhất.');
    const ids = (other ? ws.other_ids : current.contest_ids).map(Number);
    const rev = other ? ws.other_revision : current.revision;
    const groups = current?.contest_groups || [];
    const { offset, duration } = input;
    if (source.startsWith('t:') && !Number.isSafeInteger(input.version)) fail('Hãy chọn lại mẫu đã công bố.');
    if (
      !Number.isSafeInteger(duration) ||
      duration <= 0 ||
      duration > 525600 ||
      !Number.isSafeInteger(offset) ||
      Math.abs(offset) > 525600
    )
      fail('Kiểm tra thời gian.');
    const ms = (other ? Date.parse(input.start) : Date.parse(stamp(slot))) + offset * 60000;
    const draft = {
      op: 'plan',
      version: input.version,
      classId,
      session,
      category,
      source,
      org: room.org,
      students,
      start: new Date(ms).toISOString(),
      end: new Date(ms + duration * 60000).toISOString(),
      follow: !other && source.startsWith('t:') && input.follow === true,
      offset,
      duration,
    };
    const template = other ? '' : source.startsWith('t:') ? source.slice(2) : input.template || '';
    if (template && !source.startsWith('t:')) {
      await db.exec('reset role');
      const valid=await value(db,`select exists(select from csat_internal.class_courses h,
        lateral jsonb_array_elements(h.catalog->'lessons') x
        where h.class_id=$1 and h.closed is null and x->>'classwork'=$2)`,[classId,template]);
      if(!valid)fail('Buổi mẫu đã thay đổi. Kiểm tra lại khóa học.');
    }
    const preview = await oj(draft);
    const signature = sign([draft, roster, template, preview.signature || preview.id]);
    const attached = ids.includes(preview.id);
    const exists =
      attached &&
      (other || groups.some((g) => Number(g.contest_id) === preview.id && g.category === category));
    if (!attached && ids.length >= (other ? 1000 : 20)) fail('Mục này đã đủ số contest.');
    const summary = {
      signature,
      name: preview.name,
      start: preview.start || draft.start,
      end: preview.end || draft.end,
      total: students.length,
      missing,
      exists,
      prior: ids.length,
      existing: preview.existing,
    };
    if (!confirm || exists) return summary;
    if (signature !== confirm) fail('Dữ liệu đã đổi. Hãy xem lại.');
    if (missing.length && !input.acceptMissing) fail('Cần xác nhận học sinh chưa liên kết.');
    const created = preview.existing
      ? preview
      : await oj({ ...draft, confirm: preview.signature, batch: input.batch });
    if (!Number.isSafeInteger(created.id)) fail('Chưa nhận được mã contest.');
    const next = attached ? ids : [...ids, created.id],
      labels = [...groups, { contest_id: created.id, category }];
    await commit({db,as,value,persist:catalog.persist},{role:'admin',other,session,classId,next,labels,rev,sources:template?{[created.id+':'+category]:template}:{},actor});
    if (source.startsWith('t:') && !other && preview.course && preview.lesson)
      remember(classId, room.program, session, preview);
    return { ...summary, done: true, key: created.key };
  }
  // Confirm the exact group membership before detaching a contest. A second group may still use it.
  async function unlink(input) {
    const { classId, session, category, contestId, confirm } = input;
    const other = session === null;
    const { classes, sessions } = await context();
    const room = classes.find((c) => c.id === classId);
    const slot = sessions.find((s) => s.id === session && s.class_id === classId);
    if (!room || (!other && !slot) || (other && category !== 'other')) fail('Không tìm thấy liên kết lớp.');
    await as(db, 'admin');
    const ws = await value(db, "select oj_grants_workspace($1,'')", [classId]);
    const current = ws.sessions.find((s) => s.session_id === session);
    if (!other && !current) fail('Buổi học nằm ngoài phạm vi quản lý.');
    const ids = (other ? ws.other_ids : current.contest_ids).map(Number);
    const groups = current?.contest_groups || [];
    const rev = other ? ws.other_revision : current.revision;
    if (!ids.includes(contestId)) fail('Liên kết đã thay đổi.');
    const labels = groups.filter((g) => Number(g.contest_id) !== contestId || g.category !== category);
    if (!other && labels.length === groups.length) fail('Không tìm thấy nhóm contest.');
    const next = ids.filter((id) => id !== contestId || labels.some((g) => Number(g.contest_id) === id));
    const impact = await oj({ op: 'impact', id: contestId });
    await db.exec('reset role');
    const [{ total }] = await query(
      other
        ? 'select count(*)::int total from csat_internal.other_members m join csat_internal.other_contests c using(link_id) where c.class_id=$1 and c.contest_id=$2'
        : 'select count(*)::int total from csat_internal.session_roster($1)',
      other ? [classId, contestId] : [session],
    );
    const before = { ids, groups, rev },
      after = { ids: next, groups: labels, rev: rev + 1 };
    const signature = sign([classId, session, category, contestId, before, impact, total]);
    const result = {
      impact,
      total,
      signature,
      before,
      after,
      roomName: room.name,
      day: slot?.day,
      retained: next.includes(contestId),
    };
    if (!confirm) return result;
    if (confirm !== signature) fail('Dữ liệu đã thay đổi. Vui lòng kiểm tra lại.');
    await commit({db,as,value,persist:catalog.persist},{role:'admin',other,session,classId,next,labels,rev,actor});
    return result;
  }
  // When the judge is temporarily unreachable, retry journal delivery with the same id.
  const pending = checkpoint + '.events';
  function backlog() {
    if (!fs.existsSync(pending)) return [];
    const { items, signature } = JSON.parse(fs.readFileSync(pending, 'utf8'));
    if (sign(items) !== signature) throw Error('Invalid journal');
    return items;
  }
  function writeLog(items) {
    fs.writeFileSync(pending + '.tmp', JSON.stringify({ items, signature: sign(items) }), { mode: 0o600 });
    fs.renameSync(pending + '.tmp', pending);
  }
  async function flush() {
    const items = backlog();
    while (items.length) {
      await oj({ op: 'portalLog', item: items[0] });
      items.shift();
      writeLog(items);
    }
  }
  async function journal(entry) {
    writeLog([...backlog(), { ...entry, id: randomUUID(), date: new Date().toISOString() }]);
    try {
      await flush();
    } catch {
      console.warn('Studio journal pending');
    }
  }
  async function logged(data, execute, who, viaCatalog = false) {
    if (viaCatalog ? !['remove', 'assign', 'create'].includes(data.op) : !data.confirm) return execute();
    const op = data.op === 'remove' ? 'unlink' : data.op;
    const { classes } = await context();
    const room = classes.find((c) => c.id === data.classId);
    const snapshot = () =>
      context().then((ctx) =>
        data.session
          ? ctx.sessions.find((s) => s.id === data.session && s.class_id === data.classId)
          : ctx.classes.find((c) => c.id === data.classId)?.other,
      );
    const before = await snapshot();
    const logContext = (x) => (Array.isArray(x) ? { ids: x } : x);
    const item = {
      actor: who,
      room: room?.id,
      roomName: room?.name,
      session: data.session,
      category: data.category,
      batch: typeof data.batch === 'string' ? data.batch.slice(0, 64) : null,
      op,
      before: logContext(before),
      object: room?.name || 'Lớp chưa xác định',
      source: String(
        data.source || data.contestId || data.choices?.map((c) => c.id) || data.draft?.template || '',
      ).slice(0, 180),
    };
    let result;
    try {
      result = await execute();
    } catch (error) {
      await journal({
        ...item,
        outcome: 'failed',
        reason: error.public ? error.message : 'Chưa xác nhận được thao tác.',
      });
      throw error;
    }
    await journal({
      ...item,
      object: result.impact?.key || result.key || item.object,
      impact: result.impact,
      outcome: result.exists ? 'existing' : 'ok',
      after: logContext(await snapshot()),
      affected: result.total,
    });
    return result;
  }
  const mapFile = checkpoint + '.roadmap';
  function preferences() {
    if (!fs.existsSync(mapFile)) return {};
    const { items, signature } = JSON.parse(fs.readFileSync(mapFile, 'utf8'));
    if (sign(items) !== signature) fail('Không đọc được lộ trình đã lưu.');
    return items;
  }
  function remember(room, program, session, preview) {
    const items = preferences();
    items[room] = { program, course: preview.course };
    items[session] = { program, course: preview.course, lesson: preview.lesson };
    fs.writeFileSync(mapFile + '.tmp', JSON.stringify({ items, signature: sign(items) }), { mode: 0o600 });
    fs.renameSync(mapFile + '.tmp', mapFile);
  }
  let lastLinks,
    lastSent = 0;
  async function syncLinks() {
    const links = await context();
    const rooms = new Map(links.classes.map(room => [room.id, room]));
    for (const room of links.classes) room.mapped = [];
    const mapped = await query(
      `with members as (
        select s.class_id,unnest(m.contest_ids) contest_id,r.student_id
        from sessions s join oj_session_contests m using(session_id)
        cross join lateral csat_internal.session_roster(s.session_id) r
        where s.class_id=any($1::uuid[]) and s.status<>'cancelled'
        union all
        select c.class_id,c.contest_id,m.student_id from csat_internal.other_contests c
        join csat_internal.other_members m using(link_id) where c.class_id=any($1::uuid[])
      )
      select m.class_id,m.contest_id::int id,array_agg(distinct a.profile_id::int order by a.profile_id::int) profiles
      from members m join student_oj_accounts a using(student_id)
      where a.instance_id=$2 and a.state='active' group by m.class_id,m.contest_id order by m.class_id,m.contest_id`,
      [[...rooms.keys()], cfg.instance],
    );
    for (const { class_id, id, profiles } of mapped) rooms.get(class_id).mapped.push({ id, profiles });
    const fingerprint = sign(links);
    if (fingerprint !== lastLinks || Date.now() - lastSent > 60000) {
      await oj({ op: 'links', links });
      lastLinks = fingerprint;
      lastSent = Date.now();
    }
  }
  let lastGoalCheck = 0, goalSignature;
  async function syncGoals(onRead = false) {
    if (Date.now() - lastGoalCheck < (onRead ? 1000 : 15000)) return;
    lastGoalCheck = Date.now();
    try {
      const snapshot = await oj({op: 'goalSnapshot'});
      const signature = sign(snapshot);
      if (signature === goalSignature) return;
      await db.exec('reset role');
      await db.query('select csat_internal.replace_oj_goals($1)', [snapshot]);
      goalSignature = signature;
    } catch (error) {
      console.warn('Chưa đồng bộ được kiến thức mẫu OJ.', error.code || error.name);
    }
  }
  async function tick() {
    await syncGoals();
    if (fs.existsSync(pending)) await flush();
    await syncLinks();
  }
  async function handle(data) {
    const paused = process.env.CSAT_QA_ASSIGNMENTS === '0';
    if (paused && data.op === 'assign' && data.confirm) fail('Đang tạm dừng giao bài mới.');
    if (data.op === 'assign' || data.op === 'unlink') {
      const result = await logged(data, () => (data.op === 'assign' ? assign(data) : unlink(data)), actor);
      if (data.confirm)
        await syncLinks().catch(() => {
          lastLinks = null;
        });
      return result;
    }
    if (data.op === 'context') {
      const ctx = await context();
      const prefs = preferences();
      const routes=await query(`select h.class_id,csat_internal.course_state(h)->'items' items
        from csat_internal.class_courses h where h.closed is null`);
      for(const room of ctx.classes){
        room.plan=routes.find(x=>x.class_id===room.id)?.items||[];
      }
      for (const room of ctx.classes) {
        const saved = prefs[room.id];
        room.course = saved?.program === room.program ? saved?.course : null;
      }
      for (const s of ctx.sessions) s.mapping = prefs[s.id];
      return { ...ctx, paused };
    }
    if (data.op === 'options') {
      const { classes, sessions } = await context();
      const room = classes.find((c) => c.id === data.classId && c.active);
      if (!room?.org) fail('Lớp chưa liên kết tổ chức CSATOJ.');
      const ids = [...room.other, ...sessions.filter((s) => s.class_id === room.id).flatMap((s) => s.ids)];
      return oj({
        op: 'options',
        org: room.org,
        ids: [...new Set(ids)],
        course: data.course,
        first: data.first,
        last: data.last,
      });
    }
    fail('Thao tác này chỉ thực hiện trên CSATOJ.');
  }
  async function forecast(items) {
    const sessions = Object.fromEntries(
      items.map((s) => [s.id, { ids: s.ids, start: stamp(s), cancelled: s.cancelled }]),
    );
    return (await oj({ op: 'forecast', sessions })).items;
  }
  return { handle, follow, tick, logged, forecast, syncGoals };
}
module.exports = { assignments };
