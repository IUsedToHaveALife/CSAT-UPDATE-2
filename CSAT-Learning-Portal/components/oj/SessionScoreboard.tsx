'use client';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { ojLabels, type OJClassResults, type OJGroups, type OJParticipation } from '@/lib/oj-grants';

type Session = { session_id: string; revision: number; contest_ids: number[]; contest_groups?: OJGroups };
type Student = { student_id: string; name: string; revision: number | null; connected: boolean };
type Roster = { revision: number; students: Student[] };
type Row = Student & { result?: OJClassResults; asOf?: string };
const pageSize = 8;
const button = 'min-h-11 rounded-md border bg-background px-3 text-sm font-semibold hover:bg-muted disabled:opacity-60';
const cell = 'border-b px-3 py-2 text-left align-top';
const status: Record<string, string> = {
  disqualified: 'Bị loại', not_participated: 'Chưa tham gia', pending: 'Chờ điểm',
  not_submitted: 'Chưa nộp', withheld: 'Chưa công bố', frozen: 'Đóng băng', limited: 'Chưa đủ dữ liệu',
  registered: 'Đã đăng ký', not_started: 'Chưa bắt đầu',
};

async function read<T>(path: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(path, { cache: 'no-store', signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]) });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error || 'Chưa tải được bảng điểm.');
  return body;
}

function contestScore(row: Row, item?: OJParticipation) {
  if (!row.connected) return 'Chưa liên kết';
  if (!item) return 'Chưa có kết quả';
  if (item.participation?.state === 'disqualified') return status.disqualified;
  if (item.status !== 'available') return status[item.status] ?? 'Chưa công bố';
  return item.metrics?.score ?? 'Chờ điểm';
}

export function SessionScoreboard({ session }: { session: Session }) {
  const [page, setPage] = useState(0), [total, setTotal] = useState(0);
  const [rows, setRows] = useState<Row[] | null>(null), [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);

  // The roster and the mapping revision must still match when the last pupil returns.
  // Keep authorization live on every refresh, even if the background worker has a saved score.
  async function load(index: number) {
    if (controller.current) return;
    const abort = new AbortController();
    controller.current = abort;
    setBusy(true); setRows(null); setError('');
    try {
      const rosterUrl = '/api/oj/links?session=' + session.session_id;
      const before = await read<Roster>(rosterUrl, abort.signal);
      const stale = new Error('Danh sách hoặc liên kết đã thay đổi. Hãy tải lại trang.');
      if (before.revision !== session.revision) throw stale;
      const next: Row[] = [];
      const offset = index * pageSize;
      for (const student of before.students.slice(offset, offset + pageSize)) {
        if (!student.connected) { next.push(student); continue; }
        const query = new URLSearchParams({ student: student.student_id, kind: 'session', session: session.session_id });
        const response = await read<{ data?: OJClassResults; as_of: string }>('/api/oj/accounts?' + query, abort.signal);
        if (!response.data) throw stale;
        next.push({ ...student, result: response.data, asOf: response.as_of });
      }
      const after = await read<Roster>(rosterUrl, abort.signal);
      if (JSON.stringify(before) !== JSON.stringify(after)) throw stale;
      setTotal(before.students.length); setPage(index); setRows(next);
    } catch (e) {
      if (!abort.signal.aborted) setError(e instanceof Error && e.name === 'Error' ? e.message : 'Chưa kết nối được. Vui lòng thử lại.');
    } finally { controller.current = null; setBusy(false); }
  }

  const refresh=useEffectEvent(()=>{if(!document.hidden&&!busy)void load(page);});
  const watching=rows!==null || !!error;
  useEffect(()=>{
    if(!watching)return;
    const timer=window.setInterval(refresh,60000);
    return ()=>window.clearInterval(timer);
  },[watching]);

  return <section className="min-w-0 space-y-3 border-t pt-4" aria-label="Bảng điểm của lớp">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="font-semibold">Bảng điểm của lớp</h3>
      <button className={button} disabled={busy} onClick={() => void load(page)}>
        {busy ? 'Đang đọc điểm…' : error ? 'Thử lại' : rows ? 'Đồng bộ ngay' : 'Xem bảng điểm'}
      </button>
    </div>
    <p className="text-sm">Theo danh sách buổi học trong phạm vi được phép xem. Mỗi lần đọc tối đa {pageSize} học sinh. Khi mở, bảng tự cập nhật mỗi phút.</p>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {rows && !rows.length && <p>Không có học sinh trong trang này.</p>}
    {rows && rows.length > 0 && session.contest_ids.map(id => {
      const entries = rows.map(row => ({ row, item: row.result?.contests.find(c => c.contest.contest_id === id) }));
      const name = entries.find(e => e.item)?.item?.contest.name ?? 'Contest ' + id;
      const groups = session.contest_groups?.filter(g => g.contest_id === id).map(g => ojLabels[g.category]);
      const problems = new Map(entries.flatMap(e => e.item?.problems?.map(p => [p.problem_id, p.name] as const) ?? []));
      return <div key={id} className="overflow-x-auto" tabIndex={0} role="region" aria-label={'Điểm ' + name}>
        <table className="w-full text-sm">
          <caption className="pb-2 text-left font-semibold">{name} · {groups?.join(' · ') || ojLabels.unclassified}</caption>
          <thead><tr>{['Học sinh', 'Tài khoản OJ', 'Điểm contest', ...problems.values(), 'Cập nhật'].map((label,i) =>
            <th className={cell} scope="col" key={i}>{label}</th>)}</tr></thead>
          <tbody>{entries.map(({ row, item }) => <tr key={row.student_id}>
            <th className={cell} scope="row">{row.name}</th>
            <td className={cell}>{row.result?.account.username ?? '—'}</td>
            <td className={cell}>{contestScore(row, item)}</td>
            {[...problems.keys()].map(problem => {
              const p = item?.problems?.find(entry => entry.problem_id === problem);
              return <td key={problem} className={cell}>{!p ? '—' : p.status === 'available'
                ? p.score + '/' + p.max_score + ' · ' + p.submission_count + ' lượt' : status[p.status]}</td>;
            })}
            <td className={cell}>{row.asOf ? new Date(row.asOf).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) : '—'}</td>
          </tr>)}</tbody>
        </table>
      </div>;
    })}
    {rows && (total > pageSize || page > 0) && <div className="flex flex-wrap items-center gap-3">
      <button className={button} disabled={!page} onClick={() => void load(page-1)}>Trang trước</button>
      <span>Trang {page+1} · {total} học sinh</span>
      <button className={button} disabled={(page+1)*pageSize >= total} onClick={() => void load(page+1)}>Trang sau</button>
    </div>}
  </section>;
}
