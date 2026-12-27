export const tabs = { student: 'Học viên', tutor: 'Gia sư', class: 'Lớp học' };
export type Kind = keyof typeof tabs;
export type Row = {
  owner: string;
  name: string;
  kind: Kind;
  active: boolean;
  id: number | null;
  label: string | null;
};
export type Account = { id: number; label: string; name: string; issue: string };
export type Edge = { org: string; person: string; role: string };
export type Snapshot = {
  jobs: { owner: string; label: string; error?: string }[];
  rows: Row[];
  edges: Edge[];
  version: string;
  checked: number | null;
  pending: boolean;
  effective: [number, number, string][];
  result: Record<string, Account>;
  warnings: [number, number, string, string?][];
  history: { at: string; actor: string; changes: [string, number, number, string][] }[];
  log: {
    seq: number;
    recorded_at: string;
    actor: string;
    event: string;
    detail: {
      priorTutor?: string;
      name?: string;
      before?: string;
      after?: string;
      reason?: string;
      add?: boolean;
      tutor?: string;
      owner?: string;
      student?: string;
      source?: string;
      target?: string;
      message?: string;
      action?: string;
      state?: string;
      date?: string;
      changes?: Change[];
      issues?: string[][];
      warnings?: unknown[];
    };
  }[];
};
export const roles: Record<string, string> = {
  admins: 'Quản trị viên',
  members: 'Thành viên',
  authors: 'Tác giả',
  curators: 'Biên tập đề',
  testers: 'Thử đề',
  view_contest_scoreboard: 'Xem bảng điểm',
  private_contestants: 'Được mời riêng',
};
export const issues: Record<string, string> = {
  group: 'Thiếu nhóm Giáo viên tổ chức',
  privileged: 'Tài khoản có quyền đặc biệt',
  locked: 'Tài khoản bị khóa',
  inactive: 'Hồ sơ không hoạt động',
  missing: 'Ngoài phạm vi quản lý',
  open: 'Tổ chức đang mở hoặc có mã tự gia nhập',
  revoked: 'OJ đã thu hồi quyền đọc. Cần xác minh lại.',
};
export async function request(body: object) {
  const res = await fetch('/api/local/oj-access', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.headers.get('content-type')?.includes('application/json'))
    throw Error('Chỉ dùng trên máy thử CSAT UPDATE 2.');
  const data = await res.json();
  if (!res.ok)
    throw Object.assign(Error(data.error || 'Cần phiên quản trị trên máy thử.'), { status: res.status });
  return data;
}
export const stamp = (date: string | number) =>
  new Date(date).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });

export type Change = [string, number, number, string];
export const accessPath = '/admin/oj/access';
export const detail = (owner: string) => accessPath + '?owner=' + encodeURIComponent(owner);
export function describeEdge(s: Snapshot, e: Edge) {
  const org = s.rows.find((r) => r.owner === e.org),
    user = s.rows.find((r) => r.owner === e.person);
  const role = e.role === 'student' ? 'members' : 'admins';
  const job = s.jobs.find((j) => j.owner === org?.owner);
  const manual = s.warnings.some(([o, p, f]) => o === org?.id && p === user?.id && f === role);
  const granted = ['members', ...(role === 'admins' ? ['admins'] : [])].every((field) =>
    s.effective.some(([o, p, f]) => o === org?.id && p === user?.id && f === field),
  );
  const issue = !org?.active
    ? 'Lớp chưa hoạt động'
    : !user?.active
      ? 'Hồ sơ không hoạt động'
      : job
        ? job.error || 'Đang tạo tổ chức'
        : !org.id
          ? 'Thiếu tổ chức'
          : !user.id
            ? 'Chưa liên kết tài khoản'
            : s.pending
              ? 'Chờ xác nhận'
              : issues[s.result[org.owner]?.issue] ||
                issues[s.result[user.owner]?.issue] ||
                (!granted ? 'Thiếu quyền' : '');
  return { org, user, granted: !issue, issue, manual };
}
export function identifiers(s: Snapshot) {
  const name = (owner?: string) => s.rows.find((r) => r.owner === owner)?.name || owner || '';
  const org = (id: number) => s.rows.find((r) => r.kind === 'class' && r.id === id)?.name || 'Tổ chức #' + id;
  const person = (id: number) =>
    s.rows.find((r) => r.kind !== 'class' && r.id === id)?.label || 'Tài khoản #' + id;
  const change = ([sign, o, p, f]: Change) =>
    [sign === '+' ? 'Cấp' : 'Thu hồi', roles[f] || f, person(p), '·', org(o)].join(' ');
  return { name, org, person, change };
}

export function linkStatus(s: Snapshot, r: Row) {
  const job = s.jobs.find((j) => j.owner === r.owner);
  const code = s.result[r.owner]?.issue;
  const edges = s.edges.filter((e) => e.org === r.owner || e.person === r.owner);
  const failed = edges.map((e) => describeEdge(s, e)).filter((e) => !e.granted);
  const issue = job
    ? job.error || 'Đang tạo tổ chức'
    : !r.active
      ? 'Hồ sơ không hoạt động'
      : !r.id
        ? r.kind === 'class'
          ? 'Chưa có tổ chức'
          : 'Chưa liên kết tài khoản'
        : s.pending
          ? 'Chờ xác nhận'
          : code
            ? issues[code] || 'Cần kiểm tra'
            : '';
  const partial = !issue && failed.length > 0;
  const places = [...new Set(failed.map((e) => (r.kind === 'class' ? e.user?.name : e.org?.name)))];
  const text =
    issue ||
    (partial
      ? 'Đã liên kết · ' + failed[0].issue + ' · ' + places.join(', ')
      : edges.length
        ? 'Đã liên kết · ' + edges.length + '/' + edges.length + ' phân công và ghi danh đủ quyền'
        : 'Đã liên kết · Chưa có phân công hoặc ghi danh');
  return { issue, partial, text, ok: !issue && !partial, error: !!job?.error || !!code, code, edges };
}
export function errorText(e: unknown) {
  return e instanceof Error ? e.message : 'Không thể kết nối với OJ.';
}
export function writeError(e: unknown) {
  return e instanceof Error && 'status' in e && e.status === 409
    ? e.message
    : 'Chưa xác nhận được kết quả. Hãy tải lại và kiểm tra nhật ký trước khi thử lại.';
}
export const syncConfirmation = {
  title: 'Đồng bộ tất cả lớp?',
  description:
    'OJ sẽ đối chiếu toàn bộ danh mục, có thể cấp hoặc thu hồi quyền do Portal quản lý ở mọi lớp. Quyền cấp riêng được giữ nguyên.',
  confirmText: 'Đồng bộ tất cả lớp',
};
