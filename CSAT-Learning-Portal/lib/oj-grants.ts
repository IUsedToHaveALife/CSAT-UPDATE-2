import { z } from 'zod';
// Portal stores numeric OJ primary keys. Text keys must be resolved through an
// authorized account read before saving; never Number(key) -> NaN -> JSON null.
export function parseOJContestReferences(input: string, classWide=false): (number | string)[] {
  if (!input.trim()) return [];
  const entries = input.trim().split(/[,\n]/).map(value => value.trim());
  if (classWide && entries.length > 1000) throw new Error('Tối đa 1.000 cuộc thi khác cho mỗi lớp.');
  if (!classWide && entries.length > 20) throw new Error('Mỗi buổi tối đa 20 contest.');
  const references = entries.map(value => {
    if (/^-?\d+$/.test(value)) {
      const id = Number(value);
      if (Number.isSafeInteger(id) && id > 0) return id;
    } else if (/^[A-Za-z0-9_-]{1,128}$/.test(value)) return value;
    throw new Error('Nhập ID nguyên dương hoặc mã contest, cách nhau bằng dấu phẩy. Với đường dẫn OJ, chỉ lấy mã sau /contest/.');
  });
  if (new Set(references).size !== references.length) throw new Error('Danh sách có contest trùng. Chỉ giữ mỗi contest một lần.');
  return references;
}
export const ojCategories = ['classwork', 'homework', 'other'] as const;
export const ojLabels = { classwork: 'Trên lớp', homework: 'Bài tập về nhà', other: 'Khác', unclassified: 'Chưa phân loại' };
export const ojGroups = z.array(z.object({ contest_id: z.number().int().positive(), category: z.enum(ojCategories) }).strict()).max(60)
  .refine(rows => new Set(rows.map(row => row.contest_id + ':' + row.category)).size === rows.length);
export type OJGroups = z.infer<typeof ojGroups>;
export function contestFields(ids: number[], groups: OJGroups = []) {
  const list = (category: keyof typeof ojLabels) => ids.filter(id => category === 'unclassified'
    ? !groups.some(g => g.contest_id === id) : groups.some(g => g.contest_id === id && g.category === category)).join(', ');
  return { classwork: list('classwork'), homework: list('homework'), other: list('other'), unclassified: list('unclassified') };
}
export async function resolveContestFields(fields: ReturnType<typeof contestFields>, lookup: (key: string) => Promise<number>) {
  const ids = new Set<number>(), groups: OJGroups = [], cache = new Map<string, number>();
  const classWide=!!fields.other&&!fields.classwork&&!fields.homework&&!fields.unclassified;
  for (const category of [...ojCategories, 'unclassified'] as const) {
    const seen = new Set<number>();
    for (const ref of parseOJContestReferences(fields[category],classWide)) {
      if (typeof ref === 'string' && !cache.has(ref)) cache.set(ref, await lookup(ref));
      const contest_id = typeof ref === 'number' ? ref : cache.get(ref)!;
      if (seen.has(contest_id)) throw new Error('Hai mục cùng trỏ tới một contest trong nhóm ' + ojLabels[category] + '.');
      seen.add(contest_id);
      ids.add(contest_id);
      if (!classWide && ids.size > 20) throw new Error('Mỗi buổi tối đa 20 contest khác nhau.');
      if (category !== 'unclassified') groups.push({ contest_id, category });
    }
  }
  return { values: [...ids], groups };
}

const count = z.number().int().nonnegative();
const number = z.union([z.number(), z.string().regex(/^-?\d+(\.\d+)?$/)]).transform(Number);
export const ojAccount = z.object({ profile_id: count, username: z.string(), url: z.string() });
export const ojGrantReceipt = z.object({ account: ojAccount, grant: z.object({ id: count, revision: z.number().int().positive(), status: z.literal('active') }) });
const stats = z.object({ submission_count: count.nullable(), attempted_count: count.nullable(), solved_count: count.nullable(), last_submission_at: z.string().nullable(), status: z.string().optional() });
// Additive extension to accounts/<id>/; an absent field means no daily data supplied.
export const ojActivity = z.object({ metric: z.literal('submission_count'), timezone: z.literal('Asia/Ho_Chi_Minh'),
  start_date: z.iso.date(), end_date: z.iso.date(), status: z.enum(['available', 'limited', 'unavailable']),
  available_years: z.array(z.number().int().min(2000).max(2100)).max(101),
  days: z.array(z.object({ date: z.iso.date(), submission_count: count.nullable() })).max(366),
  total_submissions: count.nullable(), active_days: count.nullable(),
}).superRefine((activity, ctx) => {
  const start = Date.parse(activity.start_date), end = Date.parse(activity.end_date), length = (end - start) / 86400000 + 1;
  const invalid = () => ctx.addIssue({ code: 'custom', message: 'Invalid daily submission activity' });
  if (!Number.isFinite(start) || !Number.isFinite(end) || length < 1 || length > 366 || new Set(activity.available_years).size !== activity.available_years.length) { invalid(); return; }
  if (activity.status === 'unavailable') {
    if (activity.days.length || activity.total_submissions !== null || activity.active_days !== null) invalid();
    return;
  }
  if (activity.days.length !== length || activity.days.some((day, index) => day.date !== new Date(start + index * 86400000).toISOString().slice(0, 10))) { invalid(); return; }
  if (activity.days.some(day => day.submission_count === null)) {
    if (activity.status === 'available' || activity.total_submissions !== null || activity.active_days !== null) invalid();
  } else if (activity.total_submissions !== activity.days.reduce((sum, day) => sum + day.submission_count!, 0)
    || activity.active_days !== activity.days.filter(day => day.submission_count! > 0).length) invalid();
});
export const ojSummary = z.object({ account: ojAccount, learning: z.object({ scope: z.string(), public_practice: stats, practice: stats, learning_total: stats }),
  site: z.object({ points: number.nullable(), performance_points: number.nullable(), problem_count: count.nullable(), rating: number.nullable(), performance_rank: count.nullable(), rating_rank: count.nullable(), rank_status: z.string() }),
  counts: z.object({ organizations: count, live_contests: count, virtual_participations: count, registered_contests: count }), activity: ojActivity.nullable().optional() });
export const ojParticipation = z.object({ contest: z.object({ contest_id: count, key: z.string(), name: z.string(), url: z.string(), start_time: z.string(), end_time: z.string() }),
  status: z.string(), participation: z.object({ participation_id: count, mode: z.string(), state: z.string() }).nullable(),
  metrics: z.object({ score: number, contest_rank: count.nullable(), contest_participants: count.nullable(), class_rank: count.nullable(), class_participants: count.nullable(),
    rank_scope: z.string(), submission_count: count.nullable(), attempted_count: count.nullable(), solved_count: count.nullable(), assigned_count: count.nullable() }).nullable(),
  rating: z.object({ value: number, rated_at: z.string() }).nullable() });
export const ojContests = z.object({ account: ojAccount, items: z.array(ojParticipation), next_cursor: z.string().nullable() });
export const ojOrganizations = z.object({ account: ojAccount, items: z.array(z.object({ organization_id: count, slug: z.string(), name: z.string(), url: z.string() })), next_cursor: z.string().nullable() });
// Read the complete authorized membership list so duplicate names never select an arbitrary organization.
export async function resolveOJOrganizationReference(input: string, readPage: (cursor?: string) => Promise<unknown>) {
  const normalize = (value: string) => value.normalize('NFC').trim().replace(/\s+/gu, ' ').toLocaleLowerCase('vi');
  const reference = normalize(input);
  if (reference.length > 200 || !/\p{L}/u.test(reference) || /[\p{Cc}<>/\\]/u.test(input)) throw new Error('Nhập tên đầy đủ hoặc slug tổ chức OJ, không nhập ID số hay đường dẫn.');
  const items = new Map<number, z.infer<typeof ojOrganizations>['items'][number]>(), cursors = new Set<string>();
  let cursor: string | undefined;
  let profile: number | undefined;
  for (let page = 0; page < 25; page++) {
    const parsed = ojOrganizations.safeParse(await readPage(cursor));
    if (!parsed.success) throw new Error('Danh sách tổ chức OJ không hợp lệ. Chưa lưu liên kết.');
    if (profile !== undefined && parsed.data.account.profile_id !== profile) throw new Error('Tài khoản OJ vừa thay đổi. Vui lòng tải lại danh sách.');
    profile = parsed.data.account.profile_id;
    for (const item of parsed.data.items) {
      if (!Number.isSafeInteger(item.organization_id) || item.organization_id <= 0) throw new Error('Danh sách tổ chức OJ không hợp lệ. Chưa lưu liên kết.');
      const previous = items.get(item.organization_id);
      if (previous && (previous.slug !== item.slug || previous.name !== item.name)) throw new Error('Danh sách tổ chức vừa thay đổi. Vui lòng thử lại.');
      items.set(item.organization_id, item);
    }
    const next = parsed.data.next_cursor;
    if (next === null) {
      const all = [...items.values()], slugs = all.filter(item => normalize(item.slug) === reference);
      const matches = slugs.length ? slugs : all.filter(item => normalize(item.name) === reference);
      if (!matches.length) throw new Error('Không tìm thấy tổ chức. Kiểm tra tên/slug và chọn học sinh là thành viên tổ chức trên OJ.');
      if (matches.length !== 1) throw new Error('Có nhiều tổ chức trùng tên. Nhập slug chính xác lấy sau /organization/ trên OJ.');
      return matches[0];
    }
    if (!next || cursors.has(next)) break;
    cursors.add(next); cursor = next;
  }
  throw new Error('Chưa đọc hết danh sách tổ chức. Chưa lưu liên kết; vui lòng thử lại hoặc chọn học sinh khác trong tổ chức.');
}
const ojProblem = z.object({
  evidence:z.object({
    topics:z.array(z.string().regex(/^[A-D]\d{2}$/)),level:z.number().positive(),b:z.number().nullable(),
    first:z.iso.datetime({offset:true}).nullable(),solved_at:z.iso.datetime({offset:true}).nullable(),
    failures:count,correct:count,opened:z.boolean(),returned:z.boolean(),help:z.string().nullable(),
    seconds:count.nullable(),median:z.number().positive().nullable(),faster:z.number().min(0).max(1).nullable(),
    rate:z.number().min(0).max(1).nullable(),
  }).optional(),
  problem_id: z.number().int().positive(), name: z.string().min(1).max(256),
  status: z.enum(['available', 'pending', 'not_submitted', 'withheld']),
  score: z.number().nonnegative().nullable(), max_score: z.number().positive(),
  submission_count: count.nullable(), updated_at: z.iso.datetime({ offset: true }),
}).refine(p => p.status === 'available'
  ? p.score !== null && p.score <= p.max_score && !!p.submission_count
  : p.score === null && (p.status === 'pending' ? !!p.submission_count : p.status === 'not_submitted' ? p.submission_count === 0 : p.submission_count === null));
const detailedContest = ojParticipation.extend({
  group:z.object({average:z.number().nonnegative(),solved:z.number().nonnegative(),size:z.number().int().min(5)}).optional(),
  problems: z.array(ojProblem).max(500).refine(rows => new Set(rows.map(p => p.problem_id)).size === rows.length).optional(),
}).transform(item => {
  if(item.status==='not_participated'&&!item.participation&&item.problems?.every(p=>p.status==='not_submitted'))return item;
  if (item.status !== 'available' || !item.participation || item.participation.state === 'disqualified') {
    return { ...item, problems: undefined };
  }
  return item;
});
export const ojClassResults = z.object({ account: ojAccount, roster_complete: z.boolean(), class_rank_basis: z.string(), contests: z.array(ojParticipation), totals: stats.extend({ assigned_count: count.nullable() }) });
export const ojDetailedResults = ojClassResults.extend({ contests: z.array(detailedContest) });
export type OJSummary = z.infer<typeof ojSummary>;
export type OJParticipation = z.infer<typeof detailedContest>;
export type OJClassResults = z.infer<typeof ojDetailedResults> & { contest_groups?: OJGroups };
export type OJActivity = z.infer<typeof ojActivity>;
export const ojContext = z.object({ mapping: z.object({ student_id: z.uuid(), instance_id: z.uuid(), profile_id: count, grant_id: count, grant_revision: count, revision: count, username: z.string(), state: z.literal('active') }).nullable(),
  access: z.unknown(), contest_groups: ojGroups.optional(), contest_ids: z.array(count).max(20), contest_revision: count.nullable(), roster: z.array(z.object({ profile_id: count, revision: count, mapping_revision: count })).max(200), roster_complete: z.boolean() });
