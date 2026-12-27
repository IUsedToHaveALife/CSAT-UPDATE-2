const legacy = require('./legacy-lessons.cjs');
const { available, matches } = require('../../lib/tutor-week.ts');
// Runs exclusively inside the serialized local Portal adapter.
const { randomUUID, createHash } = require('node:crypto');
const { lessonRoster } = require('./roster.cjs');
const { quality, defaults, validRules } = require('./quality.cjs');
const digest = (v) => createHash('sha256').update(JSON.stringify(v)).digest('hex');
const rows = async (tx, q, args = []) => (await tx.query(q, args)).rows;
function requireThat(ok, message) {
  if (!ok) throw Object.assign(Error(message), { public: true });
}
const valid = (d) =>
  typeof d === 'string' &&
  /^\d{4}-\d\d-\d\d$/.test(d) &&
  Number.isFinite(Date.parse(d)) &&
  new Date(d).toISOString().slice(0, 10) === d;
const shift = (d, n) => new Date(Date.parse(d) + n * 86400000).toISOString().slice(0, 10);
const dow = (d) => new Date(d).getUTCDay();
const time = (t) => typeof t === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
const minutes = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
const hour = (n) => String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0');
const overlaps = (a, b) => a.day === b.day && a.start < b.finish && b.start < a.finish;
const names = {
  move: 'Đổi lịch',
  cancel: 'Hủy buổi',
  rules: 'Cập nhật tiêu chí',
  track: 'Theo dõi xử lý',
};
async function install(db, value) {
  await db.exec('reset role');
  await legacy.retire(db, value);
  await db.exec(`begin;
 create table if not exists csat_internal.quality_settings(key text primary key,body jsonb);
 create table if not exists csat_internal.quality_cases(key text primary key,body jsonb);
 create table if not exists csat_internal.desk_history(id bigint generated always as identity primary key,kind text,body jsonb,actor uuid,stamp timestamptz default clock_timestamp());
 revoke all on csat_internal.quality_settings,csat_internal.quality_cases,csat_internal.desk_history from public,anon,authenticated,service_role;
 commit;`);
}
async function desk({ db, teaching, studio, as, value, save, access, actor }) {
  await install(db, value);
  async function snapshot(tx, full = false) {
    const d = await teaching.inspect(tx, full);
    const types = await rows(tx, 'select class_id id,class_type from classes');
    for (const c of d.classes) c.classType = types.find((t) => t.id === c.id)?.class_type || c.program || '';
    const settings = Object.fromEntries(
      (await rows(tx, 'select key,body from csat_internal.quality_settings order by key')).map((x) => [
        x.key,
        x.body,
      ]),
    );
    const cases = Object.fromEntries(
      (await rows(tx, 'select key,body from csat_internal.quality_cases order by key')).map((x) => [
        x.key,
        x.body,
      ]),
    );
    const rules = { all: defaults },
      overrides = {};
    for (const [key, body] of Object.entries(settings)) {
      if (key.startsWith('lesson:')) overrides[key.slice(7)] = body;
      else rules[key] = body;
    }
    return { ...d, rules, overrides, cases };
  }
  function range(d, x, s) {
    requireThat(['one', 'future', 'weekday', 'range'].includes(x.scope), 'Chọn phạm vi.');
    if (x.scope === 'range')
      requireThat(
        valid(x.from) && valid(x.to) && x.from <= s.day && s.day <= x.to,
        'Khoảng phải chứa buổi đang chọn.',
      );
    const selected = d.sessions.filter(
      (a) =>
        a.room === s.room &&
        a.status === 'scheduled' &&
        (x.scope === 'one'
          ? a.id === s.id
          : x.scope === 'range'
            ? a.day >= x.from && a.day <= x.to
            : (a.day > s.day || (a.day === s.day && a.start >= s.start)) &&
              (x.scope !== 'weekday' || dow(a.day) === dow(s.day))),
    );
    requireThat(selected.length && selected.length <= 200, 'Chọn từ 1 đến 200 buổi.');
    return selected;
  }
  function clashes(d, items, removed) {
    const collisions = [];
    const rest = d.sessions.filter((s) => !removed.has(s.id) && s.status !== 'cancelled');
    for (const [i, a] of items.entries()) {
      for (const b of [...rest, ...items.slice(0, i)]) {
        if (!overlaps(a, b)) continue;
        // Earlier items in this batch already carry their final roster.
        const roster = removed.has(b.id) ? b.roster : lessonRoster(d, b);
        const students = a.roster.filter((id) => roster.includes(id));
        const reasons = [
          ...(a.room === b.room ? ['Lớp'] : []),
          ...(a.tutor === b.tutor ? ['Gia sư ' + d.tutors.find((t) => t.id === a.tutor)?.name] : []),
          ...students.map((id) => 'Học sinh ' + d.list.find((p) => p.id === id)?.name),
        ];
        if (reasons.length)
          collisions.push({ id: b.id, day: b.day, start: b.start, finish: b.finish, room: b.room, reasons });
      }
    }
    return collisions;
  }
  const free = (d, a) => {
    const tutor = d.tutors.find((t) => t.id === a.tutor);
    return !!tutor && matches(available(tutor.card.slots, tutor.busy), { ...a, weekday: dow(a.day) });
  };
  function alternatives(d, a, removed, c) {
    const lesson = a.id && d.sessions.find(x => x.id === a.id);
    const duration = minutes(a.finish) - minutes(a.start);
    const slots = [];
    for (let i = 0; i < 8; i++) {
      const day = shift(a.day, i);
      if (day < c.start || (c.finish && day > c.finish) || (c.stop && day >= c.stop.day)) continue;
      if (a.id) {
        const tid = d.terms.find((t) => t.room === a.room && t.day <= day)?.tutor;
        if (tid !== a.tutor) continue;
        if (lesson) {
          const ids = lessonRoster(d, lesson, day);
          if (ids.sort().join() !== a.roster.slice().sort().join()) continue;
        }
      }
      for (let m = 420; m + duration <= 1380; m += 30) {
        const s = { ...a, day, start: hour(m), finish: hour(m + duration) };
        if (lesson && !legacy.canMove(lesson, s.day, s.start)) continue;
        if (day < d.day || (day === d.day && s.start <= d.time) || clashes(d, [s], removed).length) continue;
        slots.push({
          day,
          start: s.start,
          finish: s.finish,
          free: free(d, s),
          rank: i * 200 + Math.abs(m - minutes(a.start)),
        });
      }
    }
    return slots.sort((a, b) => Number(b.free) - Number(a.free) || a.rank - b.rank).slice(0, 4);
  }
  function selectedSlots(d,x,s) {
    if(x.kind==='cancel' && x.scope==='matching'){
      requireThat(valid(x.from)&&valid(x.to)&&x.from<=x.to,'Kiểm tra khoảng ngày hủy.');
      return d.sessions.filter(a=>a.room===s.room&&a.status==='scheduled'&&!a.locked&&
        a.day>=x.from&&a.day<=x.to&&dow(a.day)===dow(s.day)&&a.start===s.start&&a.finish===s.finish);
    }
    if(x.kind==='move' && x.scope==='selected'){
      requireThat(Array.isArray(x.ids)&&x.ids.includes(s.id),'Kiểm tra danh sách buổi.');
      const slots=d.sessions.filter(a=>a.room===s.room&&x.ids.includes(a.id));
      requireThat(slots.length===x.ids.length,'Danh sách buổi đã thay đổi.');
      return slots;
    }
    return x.kind==='move'?range(d,x,s):[s];
  }
  async function preview(tx, d, x, teacher) {
    const s = d.sessions.find((s) => s.id === x.id);
    const c = d.classes.find((c) => c.id === s?.room);
    requireThat(
      s && c && c.status === 'active' && ['move', 'cancel'].includes(x.kind),
      'Chọn buổi thuộc lớp đang hoạt động.',
    );
    const now = (a) => a.day > d.day || (a.day === d.day && a.start > d.time);
    const movable = (a) =>
      a.status === 'scheduled' && !a.locked && now(a) && !d.attendance.some((b) => b.session === a.id);
    const isMove = x.kind === 'move',
      cancel = x.kind === 'cancel';
    const selected = selectedSlots(d,x,s);
    requireThat(selected.length,'Không có buổi phù hợp.');
    const batch=isMove&&x.scope==='selected';
    if(batch)requireThat(typeof x.content==='string'&&x.content.length<=2000&&(x.setTime||x.content.trim()),'Nhập giờ mới hoặc nội dung.');
    if(teacher)requireThat(c.lead===teacher && cancel &&
      selected.every(a=>a.tutor===teacher),'Không phụ trách buổi này.');
    requireThat(selected.every(movable),
      'Chỉ đổi hoặc hủy buổi chưa bắt đầu, chưa điểm danh và chưa chốt.',
    );
    const removed = new Set(selected.map((a) => a.id));
    const items = [],
      warnings = [],
      blocked = [];
    if (isMove && !batch)
      requireThat(
        valid(x.day) && time(x.start) && time(x.finish) && x.start < x.finish && now(x),
        'Kiểm tra ngày và giờ mới.',
      );
    if (isMove) {
      if(batch&&x.setTime)requireThat(time(x.start)&&time(x.finish)&&x.start<x.finish,'Kiểm tra khung giờ.');
      const offset = batch?0:(Date.parse(x.day) - Date.parse(s.day)) / 86400000;
      const delta = batch ? 0 : minutes(x.start) - minutes(s.start),
        endDelta = batch ? 0 : minutes(x.finish) - minutes(s.finish);
      requireThat(batch || offset || delta || endDelta, 'Lịch mới chưa thay đổi.');
      for (const a of selected) {
        const day = shift(a.day, offset),
          begin = batch?minutes(x.setTime?x.start:a.start):minutes(a.start) + delta,
          end = batch?minutes(x.setTime?x.finish:a.finish):minutes(a.finish) + endDelta;
        requireThat(begin >= 0 && begin < end && end < 1440, 'Dải giờ vượt ngày hoặc không hợp lệ.');
        const tutor = d.terms.find((t) => t.room === a.room && t.day <= day)?.tutor;
        if (!legacy.canMove(a, day, hour(begin)))
          blocked.push('Lịch mới phải sau buổi học đã liên kết trước đây.');
        const rate = day === a.day || legacy.ruleFor(a)?.keepRate
          ? a.rate
          : await value(tx, 'select csat_internal.csat_on($1,$2)::float', [a.room, day]);
        const roster = lessonRoster(d, a, day);
        if (roster.slice().sort().join() != a.roster.slice().sort().join())
          blocked.push(
            'Danh sách học sinh thay đổi theo ngày tại ' + a.day + '. Kiểm tra ghi danh trước khi di chuyển.',
          );
        items.push({
          id: a.id,
          room: a.room,
          old: a.day + ' ' + a.start + '–' + a.finish,
          day,
          start: hour(begin),
          finish: hour(end),
          tutor,
          rate,
          roster,
        });
      }
    }
    for (const a of items) {
      if (
        !now(a) ||
        (a.day < c.start || (c.finish && a.day > c.finish) || (c.stop && a.day >= c.stop.day))
      )
        blocked.push('Ngoài thời hạn lớp hoặc đã qua giờ bắt đầu · ' + a.day);
      if (a.rate == null || !d.tutors.some((t) => t.id === a.tutor && t.status === 'active' && t.connected))
        blocked.push('Chưa có gia sư hoặc đơn giá hợp lệ tại ' + a.day);
      if (!free(d, a)) warnings.push(a.day + ' · Chưa xác nhận giờ rảnh của gia sư.');
      if (d.sessions.find((b) => b.id === a.id).tutor !== a.tutor)
        warnings.push(a.day + ' · Đổi gia sư theo lịch bàn giao.');
    }
    const conflicts = clashes(d, items, removed);
    const options =
      conflicts.length && items.length === 1 ? alternatives(d, items[0], removed, c) : [];
    let contests = [];
    if (selected.some((a) => a.groups.length)) {
      try {
        contests = await studio.forecast(
          selected.map((a) => {
            const item = items.find((b) => b.id === a.id) || a;
            return {
              id: a.id,
              day: item.day,
              time: item.start,
              ids: a.groups.map((g) => g.contest_id),
              cancelled: cancel,
            };
          }),
        );
      } catch {
        blocked.push('Không đọc được kế hoạch contest. Hãy kiểm tra kết nối OJ trước khi xác nhận.');
      }
    }
    const view = {
      cancelled: cancel?selected.map(a=>({id:a.id,day:a.day,start:a.start,finish:a.finish})):[],
      title: names[x.kind],
      items,
      warnings: [...new Set(warnings)],
      blocked: [...new Set(blocked)],
      conflicts,
      options,
      contests,
    };
    return { ...view, token: digest([x, view, selected, c]) };
  }

  async function apply(tx, d, x, v, teacher, author) {
    const s = d.sessions.find((a) => a.id === x.id),
      ids = [s.id];
    const reason = x.reason.trim();
    if (x.kind === 'cancel') {
      ids.splice(0,1,...v.cancelled.map(a=>a.id));
      await as(tx, teacher?'tutor':'admin');
      await value(tx, 'select manage_class($1,$2,$3,$4)', [
        'cancel_sessions',
        s.room,
        JSON.stringify({ session_ids: ids, reason }),
        randomUUID(),
      ]);
      await tx.exec('reset role');
    } else if (x.kind === 'move') {
      for (const a of v.items) {
        await tx.query(
          `update sessions set date=$2,start_time=$3,end_time=$4,tutor_id_snapshot=$5,csat_fee_snapshot=$6,planned_content=coalesce($7,planned_content) where session_id=$1`,
          [a.id, a.day, a.start, a.finish, a.tutor, a.rate, x.scope==='selected'?x.content.trim()||null:null],
        );
        if (a.id !== s.id) ids.push(a.id);
      }
    }
    await tx.query(
      'insert into csat_internal.teaching_events(room,tutor,kind,detail,actor) values($1,$2,$3,$4,$5)',
      [
        s.room,
        v.items[0]?.tutor || s.tutor,
        names[x.kind],
        JSON.stringify({
          ids,
          reason,
          session: s.id,
          date: v.items[0]?.day,
          changes: v.items,
          contests: v.contests,
        }),
        author,
      ],
    );
    return { ids };
  }
  async function handle(data, asTutor=false) {
    let teacher=null,author=actor;
    if(asTutor){
      await as(db,'tutor');
      teacher=await value(db,'select current_tutor_id()');
      author=await value(db,'select auth.uid()');
      await db.exec('reset role');
      requireThat(teacher&&author&&(data.op==='read'||data.input?.kind==='cancel'),'Không có quyền thao tác.');
    }
    const month = data.month;
    requireThat(valid(month + '-01') && month.length === 7, 'Tháng không hợp lệ.');
    if (data.op === 'case-history') {
      requireThat(!asTutor && typeof data.key === 'string' && data.key.length <= 240 &&
        (data.before == null || /^[0-9]{1,18}$/.test(data.before)), 'Không thể đọc lịch sử.');
      const page = await rows(db, `select id::text as cursor,body,stamp from csat_internal.desk_history
        where kind='track' and body->>'key'=$1 and ($2::bigint is null or id<$2)
        order by id desc limit 21`, [data.key, data.before ?? null]);
      return { entries: page.slice(0,20), next: page.length > 20 ? page[19].cursor : null };
    }
    if (data.op === 'read') {
      const d = await snapshot(db,!teacher);
      if(teacher){
        const c=d.classes.find(c=>c.id===data.room&&c.lead===teacher&&c.status==='active');
        requireThat(c,'Không phụ trách lớp này.');
        const sessions=d.sessions.filter(s=>s.room===c.id&&s.tutor===teacher).map(
          s=>{
            const {id,day,start,finish,status,room,tutor,locked,over}=s;
            return {id,day,start,finish,status,room,tutor,locked,over,roster:[],groups:[]};
          });
        return {day:d.day,time:d.time,classes:[{id:c.id,name:c.name}],sessions,
          tutors:d.tutors.filter(t=>t.id===teacher).map(({id,name})=>({id,name})),
          list:[],attendance:[],rates:[],enrollments:[]};
      }
      return { ...d, alerts: quality(d, month, d.rules, d.overrides) };
    }
    const x = data.input;
    requireThat(x && Object.hasOwn(names, x.kind), 'Thao tác không còn được hỗ trợ.');
    // The local adapter serializes requests. Read OJ evidence before opening the write transaction.
    const current = x.kind === 'track' ? await snapshot(db, true) : null;
    const result = await db.transaction(async (tx) => {
      const d = current || await snapshot(tx);
      if(data.op==='preview'){
        const v=await preview(tx,d,x,teacher);
        if(!teacher)return v;
        return {title:v.title,token:v.token,cancelled:v.cancelled,items:v.items.map(({day,start,finish,roster,tutor})=>({day,start,finish,roster,tutor})),
          warnings:v.warnings,options:[],conflicts:[],contests:[],
          blocked:[...v.blocked,...(v.conflicts.length?['Trùng lịch đã xếp.']:[])]};
      }
      requireThat(
        data.op === 'confirm' && typeof x.reason === 'string' && x.reason.trim() && x.reason.length <= 500,
        'Cần ghi rõ nội dung xử lý.',
      );
      let result = {};
      if (x.kind === 'rules') {
        requireThat(
          x.key === 'all' ||
            d.classes.some((c) => c.id === x.key || (c.classType && 'type:' + c.classType === x.key)) ||
            d.sessions.some((s) => 'lesson:' + s.id === x.key && s.status !== 'cancelled'),
          'Đối tượng không hợp lệ.',
        );
        const lesson = x.key.startsWith('lesson:');
        const prior = lesson ? d.overrides[x.key.slice(7)] : d.rules[x.key];
        requireThat(
          JSON.stringify(prior ?? null) === JSON.stringify(x.prior ?? null),
          'Thiết lập đã thay đổi. Hãy tải lại.',
        );
        if (x.parent !== undefined) {
          const room = lesson ? d.sessions.find(s=>'lesson:'+s.id===x.key)?.room : x.key;
          const type = d.classes.find(c=>c.id===room)?.classType;
          const parent = (lesson && d.rules[room]) || (type && d.rules['type:'+type]) || d.rules.all;
          requireThat(require('node:util').isDeepStrictEqual(parent, x.parent), 'Tiêu chí cấp trên đã thay đổi. Hãy tải lại.');
        }
        if (x.body === null && x.key !== 'all')
          await tx.query('delete from csat_internal.quality_settings where key=$1', [x.key]);
        else {
          requireThat(
            lesson ? typeof x.body === 'boolean' : validRules(x.body),
            'Kiểm tra ngưỡng cảnh báo và hạn nhận xét.',
          );
          await tx.query(
            'insert into csat_internal.quality_settings values($1,$2) on conflict(key) do update set body=excluded.body',
            [x.key, JSON.stringify(x.body)],
          );
        }
      } else if (x.kind === 'track') {
        requireThat(
          typeof x.key === 'string' &&
            x.key.length <= 240 &&
            x.key.includes(':') &&
            ['watch', 'done'].includes(x.status),
          'Trạng thái không hợp lệ.',
        );
        const prior = d.cases[x.key];
        requireThat((prior?.revision || 0) === x.revision, 'Người khác đã cập nhật. Hãy tải lại.');
        requireThat(
          x.owner === 'admin' || d.tutors.some((t) => t.id === x.owner && t.status === 'active'),
          'Chọn người phụ trách.',
        );
        requireThat(
          x.status === 'done' || (valid(x.due) && x.due >= d.day),
          'Ngày kiểm tra lại phải từ hôm nay.',
        );
        const stored = prior?.alert;
        const sameSaved = stored && stored.fingerprint === x.alert?.fingerprint;
        const period = sameSaved ? stored.day.slice(0,7) : month;
        const active = quality(d, period, d.rules, d.overrides).find(a => a.key === x.key);
        // An old follow-up may outlive the source alert. Never close a new occurrence with an old decision.
        const a = active?.fingerprint === x.alert?.fingerprint ? active : sameSaved ? stored : null;
        requireThat(a && x.alert?.key === a.key && a.room === x.alert.room && a.student === x.alert.student &&
          a.day.slice(0,7) === x.alert.day?.slice(0,7) && a.type === x.alert.type &&
          (!x.fromQueue || a === active), 'Cảnh báo đã thay đổi. Hãy tải lại trước khi lưu.');
        x.alert = a;
        if (x.status === 'done') delete x.due;
        const item = {
          alert: a,
          reason: x.reason,
          owner: x.owner,
          due: x.due,
          status: x.status,
          revision: x.revision + 1,
          stamp: new Date().toISOString(),
        };
        await tx.query(
          'insert into csat_internal.quality_cases values($1,$2) on conflict(key) do update set body=excluded.body',
          [x.key, JSON.stringify(item)],
        );
      } else {
        const v = await preview(tx, d, x,teacher);
        requireThat(v.token === data.token, 'Dữ liệu đã thay đổi. Xem trước lại.');
        requireThat(!v.blocked.length && !v.conflicts.length, 'Còn xung đột hoặc dữ liệu cần kiểm tra.');
        result = await apply(tx, d, x, v,teacher,author);
      }
      await tx.query('insert into csat_internal.desk_history(kind,body,actor) values($1,$2,$3)', [
        x.kind,
        JSON.stringify(x),
        author,
      ]);
      return result;
    });
    if (data.op === 'confirm') {
      await save(db);
      if (['move', 'cancel'].includes(x.kind)) await access.tick(true, actor);
    }
    return result;
  }
  return { handle };
}
module.exports = { desk };
