import {
  amounts,
  codes,
  labels,
  opsLabels,
  rates,
  reportKeys,
  states,
  tagsFor,
  titles,
  type Report,
  type Table,
  type View,
} from './reportModel';

export type Scope = 'filtered' | 'page' | 'all';
export const groups = {
  pupils: 'Học viên',
  teachers: 'Gia sư',
  rooms: 'Lớp học',
  cash: 'Giao dịch',
  open: 'Buổi chưa chốt',
  receivables: 'Kỳ còn phải thu',
  trend: 'Tháng',
};

// A filtered export follows just the selected table, including rows beyond the current page.
export function selectRows(d: Report, tab: number, table: Table, scope: Scope) {
  const full = scope === 'all';
  const finance = full || tab === 1;
  if (scope !== 'filtered')
    return {
      pupils: full || tab === 2 ? d.pupils : undefined,
      teachers: finance || tab === 3 ? d.teachers : undefined,
      rooms: finance || tab === 4 ? d.rooms : undefined,
      cash: finance ? d.cash : undefined,
      open: finance || tab === 0 ? d.open : undefined,
      receivables: finance ? d.receivables : undefined,
      trend: undefined,
    };
  const { kind, rows } = table;
  return {
    pupils: kind === 'students' || kind === 'oj' ? rows.map((r) => r.pupil!) : undefined,
    teachers: kind === 'teachers' ? rows.map((r) => r.teacher!) : undefined,
    rooms: kind === 'rooms' || kind === 'sync' ? rows.map((r) => r.room!) : undefined,
    cash: kind === 'cash' ? rows.map((r) => r.event!) : undefined,
    open: kind === 'pending' ? rows.map((r) => r.pending!) : undefined,
    trend: kind === 'trend' ? rows.map((r) => r.trend!) : undefined,
    receivables: undefined,
  };
}
export function rowCounts(selected: ReturnType<typeof selectRows>) {
  return Object.entries(selected).flatMap(([key, rows]) =>
    rows ? [{ key, name: groups[key as keyof typeof groups], count: rows.length }] : [],
  );
}
const rules: Record<string, string> = {
  students: 'Số học viên đang học tại ngày cắt, mỗi người một lần.',
  held: 'Tạm dừng tại ngày cắt.',
  left: 'Đã nghỉ tại ngày cắt.',
  completed: 'Hoàn thành tại ngày cắt.',
  sessions: 'Buổi đã kết thúc và hoàn thành, kể cả chưa chốt.',
  tutors: 'Gia sư thực dạy ít nhất một buổi đã học.',
  classes: 'Lớp có ít nhất một buổi đã học.',
  attendance: '100 × lượt có mặt / lượt điểm danh trong kỳ.',
  homework:
    '100 × tổng bài bắt buộc đã AC / tổng bài bắt buộc đủ dữ liệu. Loại bài miễn, tính một lần mỗi bài trong cùng contest cho mỗi học viên.',
  unclosed: 'Buổi đã học chưa chốt.',
  tuition: 'Học phí buổi đã chốt theo ngày học, gồm điều chỉnh.',
  salary: 'Thù lao buổi đã chốt theo ngày học, gồm điều chỉnh.',
  center: 'Phần trung tâm từ buổi đã chốt sau điều chỉnh, chưa trừ chi phí vận hành.',
  cashIn: 'Thu học phí trừ hoàn.',
  cashOut: 'Thực chi lương.',
  flow: 'cashIn − cashOut, bằng tổng dòng tiền có dấu của các giao dịch đủ điều kiện.',
  refund: 'Tổng số tiền hoàn học phí, ghi dương.',
  invoices: 'Tổng hóa đơn học phí có ngày cuối kỳ thuộc tháng.',
  paid: 'Đã thu theo hóa đơn, giới hạn trong giá trị từng hóa đơn, tại lúc tải.',
  rate: '100 × paid / invoices.',
  debt: 'Tổng số dư dương của hóa đơn theo kỳ tại lúc tải, không bù trừ khoản dư.',
  linked: 'Học viên đã liên kết tài khoản OJ hiện tại.',
  coverage: 'Học viên đã xác minh OJ hiện tại.',
  week: 'Có nộp trong 7 ngày đến ngày cắt.',
  month: 'Có nộp trong 30 ngày đến ngày cắt.',
  inactive: 'Đã xác minh và không nộp trong 30 ngày đến ngày cắt.',
  submissions: 'Tổng lượt nộp trong tháng của học viên đã xác minh.',
  solved: 'Mỗi học viên tính một lần mỗi bài AC trong tháng.',
  contests: 'Contest khác nhau đã giao trong tháng.',
  attention: 'Học viên có cảnh báo còn mở.',
  support: 'Học viên được đề nghị hỗ trợ trong nhận xét đã công bố.',
  ending: 'Học viên có cảnh báo sắp kết thúc khóa còn mở trong tháng hiện tại.',
  behind: 'Lớp còn cảnh báo tiến độ và số buổi đã học dưới mốc theo ngày.',
  unsynced: 'Lớp đang hoạt động cần kiểm tra đồng bộ tại lúc tải.',
  busy: 'Gia sư có ít nhất một việc còn mở, gồm cả cảnh báo học viên.',
};
const units: Record<string, string> = {
  tutors: 'gia sư',
  busy: 'gia sư',
  classes: 'lớp',
  unsynced: 'lớp',
  behind: 'lớp',
  sessions: 'buổi',
  unclosed: 'buổi',
  submissions: 'lượt nộp',
  solved: 'lượt bài',
  contests: 'contest',
};
const num = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) ? n : null);
const day = (v?: string | null) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
const flag = (v: unknown) => (typeof v === 'boolean' ? v : null);
const alertCode = (type: string) => (Object.hasOwn(labels, type) ? type : 'unknownAlert');
const labelNames = { ...labels, ...opsLabels };
const attendance = (p: Report['pupils'][number] | Report['rooms'][number]) => ({
  attendance: num(p.attendance),
  attended: num(p.attended),
  marks: num(p.marks),
});
const trendRow = (r: Report['trend'][number]) => ({
  month: /^\d{4}-\d{2}$/.test(r.month) ? r.month : null,
  students: num(r.students),
  sessions: num(r.sessions),
  tuition: num(r.tuition),
  salary: num(r.salary),
  center: num(r.center),
  cashIn: num(r.cashIn),
  cashOut: num(r.cashOut),
  flow: num(r.flow),
});

export function analysisFile(
  d: Report,
  tab: number,
  month: string,
  compare: string,
  view: View,
  table: Table,
  scope: Scope,
) {
  const selected = selectRows(d, tab, table, scope);
  const counts = rowCounts(selected);
  const filtered = scope === 'filtered';
  if (filtered && !counts.some((c) => c.count)) throw Error('Không có dòng phù hợp.');
  const keys = scope === 'all' ? [...new Set(codes.flat())] : codes[tab];
  const entries = (list: string[], value: (key: string) => unknown) =>
    Object.fromEntries(list.map((k) => [k, value(k)]));
  const metrics = (source: Report['metrics']) => entries(keys, (k) => num(source[k]));
  const samples = (s: Report['samples']) => ({
    attendance: keys.includes('attendance') ? { attended: num(s.attended), marks: num(s.marks) } : undefined,
    homework: keys.includes('homework') ? { ac: num(s.solved), required: num(s.required) } : undefined,
  });
  // Only projected fields cross the download boundary. Raw IDs and the lookup never leave this call.
  const ids = new Map<string, string>();
  function alias(kind: string, id: unknown) {
    if (id == null || id === '') return null;
    const key = kind + '/' + id;
    if (!ids.has(key)) ids.set(key, kind + '_' + crypto.randomUUID());
    return ids.get(key)!;
  }
  const room = (id: string) => alias('class', id);
  const rows = {
    pupils: selected.pupils?.map((p) => ({
      id: alias('student', p.id),
      rooms: p.roomIds.map(room),
      state: Object.keys(states).find((k) => labels[k] === p.state) ?? null,
      ...attendance(p),
      homework: num(p.homework),
      ac: num(p.hw?.ac),
      required: num(p.hw?.n),
      debt: filtered && table.kind === 'oj' ? undefined : num(p.debt),
      linked: flag(p.linked),
      verified: flag(p.verified),
      attempts: p.verified ? num(p.attempts) : null,
      solved: p.verified ? num(p.solved) : null,
      lastSubmission: p.verified ? day(p.last) : null,
      active7: p.verified ? flag(p.week) : null,
      active30: p.verified ? flag(p.month) : null,
      labels: [
        ...new Set(p.alerts.map((a) => alertCode(a.type))),
        ...(!p.verified ? ['unknown'] : p.month === false ? ['inactive'] : []),
        ...(p.alerts.length ? ['attention'] : []),
      ],
      alerts: p.alerts.map((a) => ({
        type: alertCode(a.type),
        room: room(a.room),
        overdue: flag(a.overdue),
        minimum: num(a.threshold?.minimum),
        thresholdPercent: num(a.threshold?.attendance),
        sessions: a.sessions.map((s) => ({
          id: alias('session', s.id),
          day: day(s.day),
          attended: flag(s.attended),
        })),
      })),
      homeworkGap:
        p.homework != null
          ? null
          : !p.verified
            ? 'unverified'
            : !p.hw
              ? 'missingProblems'
              : 'noRequiredTasks',
    })),
    teachers: selected.teachers?.map((t) => ({
      id: alias('tutor', t.id),
      classes: num(t.classes),
      students: num(t.students),
      sessions: num(t.sessions),
      onTimePercent: num(t.attendance),
      onTime: num(t.onTime),
      timed: num(t.timed),
      expected: num(t.expected),
      reviewPercent: num(t.review),
      reviewed: num(t.reviewed),
      reviewPairs: num(t.reviewPairs),
      tuition: num(t.tuition),
      salary: num(t.salary),
      center: num(t.center),
      labels: tagsFor({ teacher: t }),
      tasks: t.alerts.map((a) => ({
        type: alertCode(a.type),
        room: room(a.roomId),
        session: alias('session', a.session),
        student: alias('student', a.studentId),
      })),
    })),
    rooms: selected.rooms?.map((r) =>
      filtered && table.kind === 'sync'
        ? {
            id: room(r.id),
            syncRequired: r.sync == null ? null : !!r.sync,
            labels: tagsFor({ room: r }).filter((k) => k === 'sync' || k === 'noSync'),
          }
        : {
            id: room(r.id),
            students: num(r.students),
            change: num(r.change),
            planned: num(r.planned),
            sessions: num(r.sessions),
            cancelled: num(r.cancelled),
            ...attendance(r),
            progress: num(r.progress),
            due: num(r.due),
            target: num(r.target),
            behind: flag(r.behind),
            syncRequired: r.sync == null ? null : !!r.sync,
            tuition: num(r.tuition),
            salary: num(r.salary),
            center: num(r.center),
            closedSessions: num(r.closedSessions),
            centerPerSession: num(r.avg),
            labels: tagsFor({ room: r }),
          },
    ),
    cash: selected.cash?.map((e) => ({
      id: alias('event', e.id),
      account: alias('account', e.account),
      owner: alias(e.salary ? 'tutor' : 'student', e.ownerId),
      period: alias('period', e.period),
      effectiveDay: day(e.day) || day(e.date),
      usedLedgerDay: !e.day,
      type: tagsFor({ event: e })[0],
      flow: num(e.salary ? -e.delta : e.delta),
    })),
    open: selected.open?.map((s) => ({ id: alias('session', s.id), room: room(s.room), day: day(s.day) })),
    receivables: selected.receivables?.map((r) => ({
      period: alias('period', r.period),
      balance: num(r.balance),
    })),
    trend: selected.trend?.map(trendRow),
  };
  const trend = d.trend.map((r) => {
    const point = trendRow(r);
    return {
      month: point.month,
      ...entries(
        keys.filter((k) => Object.hasOwn(point, k)),
        (k) => point[k as keyof typeof point],
      ),
    };
  });
  return {
    meta: {
      version: 1,
      exportedAt: new Date().toISOString(),
      loadedAt: new Date(d.loadedAt).toISOString(),
      timezone: 'Asia/Ho_Chi_Minh',
      month,
      cut: day(d.cut),
      compare,
      compareCut: day(d.priorCut),
      scope,
      page: scope === 'all' ? null : reportKeys[tab],
      table: filtered ? table.kind : null,
      label: filtered && Object.hasOwn(labelNames, view.mode) ? view.mode : null,
      searchApplied: filtered && !!view.query.trim(),
      selectedEntity: filtered && !!view.owner,
      rowCounts: Object.fromEntries(counts.map((c) => [c.key, c.count])),
      ojAvailable: flag(d.oj),
    },
    definitions: {
      metrics: entries(keys, (k) => ({
        name: titles[k],
        unit: amounts.includes(k) ? 'VND' : rates.includes(k) ? '%' : units[k] || 'học viên',
        rule: rules[k],
      })),
      rows: entries(
        counts.map((c) => c.key),
        (k) => groups[k as keyof typeof groups],
      ),
      scope:
        'Mỗi dòng ứng với một đối tượng trong nhóm. Chỉ nối bằng mã trong tệp. Không cộng các nhóm nhãn có thể trùng nhau.',
      samples:
        'Tỷ lệ theo %, tính trên tổng tử số và mẫu số, không lấy trung bình tỷ lệ. attendance = 100 × attended / marks. homework = 100 × ac / required.',
      teachers:
        'onTimePercent = 100 × onTime / timed. expected là số buổi đến hạn. reviewPercent = 100 × reviewed / reviewPairs theo cặp học viên có mặt và lớp, đúng người viết. Việc còn mở dùng để phân công.',
      rooms:
        'Sĩ số tại ngày cắt. change so với ngày trước đầu tháng. planned gồm cả buổi hủy. progress = 100 × sessions / target. due là mục tiêu nhân tỷ lệ ngày đã qua, làm tròn xuống. centerPerSession = center / closedSessions, làm tròn đồng.',
      cash: 'VND, thu dương, hoàn và chi âm. Dùng ngày thực hiện hoặc ngày ghi sổ khi thiếu. Loại bù trừ và giao dịch bị đảo. Công nợ là số dư tại lúc tải.',
      oj: 'active7 và active30 tính cả ngày cắt. solved đếm bài AC khác nhau trong kỳ. linked và verified là trạng thái hiện tại.',
    },
    summary: {
      scope: 'center',
      current: metrics(d.metrics),
      comparison: metrics(d.prior),
      samples: samples(d.samples),
      comparisonSamples: samples(d.priorSamples),
    },
    trend: { scope: 'center', months: trend },
    rows,
    labels: {
      names: labelNames,
      rule: 'Chỉ tính cảnh báo còn mở. low khi tỷ lệ có mặt dưới thresholdPercent và đủ minimum lượt trong lớp. inactive chỉ áp dụng khi đã xác minh OJ. behind khi còn cảnh báo và sessions < due. timing khi timed < expected.',
    },
    quality: {
      missing:
        'null là chưa xác định hoặc không áp dụng. Mẫu số 0 không cho tỷ lệ. Số 0 là giá trị đã ghi nhận.',
      oj: !d.oj
        ? 'Không tải được CSATOJ'
        : !d.metrics.coverage
          ? 'Chưa có học viên được xác minh'
          : 'Chỉ tính hoạt động đã xác minh',
      unverified: rows.pupils?.filter((p) => !p.verified).length,
      reasons: {
        unverified: 'Chưa xác minh OJ',
        missingProblems: 'Thiếu danh sách bài',
        noRequiredTasks: 'Không có bài bắt buộc',
        lastSubmission: 'Chưa nộp hoặc chưa xác minh',
        target: 'Chưa đặt mục tiêu',
        syncRequired: 'Chưa đủ dữ liệu đồng bộ',
        onTimePercent: 'Chưa có buổi đủ dữ liệu thời gian',
      },
    },
  };
}
