'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { useConfirm } from '@/components/ui/use-dialog';
import { useViewState } from '@/components/layout/ViewState';
import { difficulties, targetLabels } from '@/lib/learning-progress';

const grades = ['1–3', '4–5', '6–7', '8–9', '10–12'];
const months = ['Dưới 3 tháng', '3–5 tháng', '6–11 tháng', '12–17 tháng', '18–23 tháng', 'Từ 24 tháng'];
type Level = number | null;
type Table = { revision: number; levels: Level[][] };
type Draft = { base: Table; levels: Level[][] };
const endpoint = '/api/admin/path-benchmarks';
const label = (value: Level) => value === null ? 'Chưa đặt mốc' : targetLabels[value];
async function read(): Promise<Table> {
  const response = await fetch(endpoint, { cache: 'no-store' });
  if (!response.ok) throw Error();
  return response.json();
}

export function PathBenchmarks({ active, grade, onGrade }: {
  active: boolean; grade: string | null; onGrade: (value: string) => void;
}) {
  const group = grades.findIndex((_, i) => String(i) === grade);
  const selected = group < 0 ? 3 : group;
  const [draft, setDraft] = useViewState<Draft | undefined>('program-benchmarks', undefined);
  const [table, setTable] = useState<Table>();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [message, notify] = useState('');
  const [conflict, compare] = useState<Table>();
  const { confirm, ConfirmDialog } = useConfirm();

  useEffect(() => {
    if (!active || table || failed) return;
    let current = true;
    read().then(value => { if (current) setTable(value); })
      .catch(() => { if (current) setFailed(true); });
    return () => { current = false; };
  }, [active, table, failed]);

  if (failed) return <p className="rounded-xl border bg-card p-5" role="alert">Không tải được bảng mốc. <Button variant="outline" onClick={() => setFailed(false)}>Thử lại</Button></p>;
  if (!table) return <p role="status">Đang tải bảng mốc…</p>;

  const base = draft?.base ?? table;
  const levels = draft?.levels ?? base.levels;
  const latest = conflict ?? (table.revision !== base.revision ? table : undefined);
  const changes = levels.flatMap((row, i) => row.flatMap((value, j) =>
    value === base.levels[i][j] ? [] : [{ i, j, value }]));
  const changedGroups = grades.filter((_, j) => changes.some(cell => cell.j === j));
  const invalid = grades.map((_, j) => {
    let previous = 0;
    return levels.findIndex(row => {
      const n = row[j];
      if (n === null) return false;
      if (n < previous) return true;
      previous = n;
      return false;
    });
  });
  const first = invalid.findIndex(i => i >= 0);

  function change(i: number, value: Level) {
    const next = levels.map(row => row.slice());
    next[i][selected] = value;
    setDraft(next.some((row, r) => row.some((v, c) => v !== base.levels[r][c])) ? { base, levels: next } : undefined);
    notify('');
  }

  async function save() {
    if (busy || latest || !changes.length || first >= 0) return;
    setBusy(true); notify('');
    try {
      const response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ revision: base.revision, levels }) });
      if (response.status === 409) { compare(await read()); return; }
      const result = await response.json();
      if (!response.ok) { notify(result.error || 'Chưa lưu được bảng mốc.'); return; }
      setTable(result); setDraft(undefined); notify('Đã lưu các mốc tham khảo.');
    } catch { notify('Chưa lưu được bảng mốc. Vui lòng thử lại.'); }
    finally { setBusy(false); }
  }

  return <section className="space-y-3 rounded-2xl border bg-card p-3 text-sm sm:space-y-4 sm:p-5">
    <ConfirmDialog/>
    <header className="space-y-1">
      <h2 className="sr-only text-lg font-bold sm:not-sr-only">Mốc tham khảo theo khối lớp</h2>
      <p className="text-muted-foreground">Mốc dùng chung cho nhận xét, không đổi điểm hay mục tiêu kiến thức của lớp. Bảng ban đầu dùng để minh họa.</p>
    </header>
    <fieldset disabled={busy || !!latest} className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1fr)_18rem]">
      <table className="hidden w-full table-fixed text-center text-xs lg:table">
        <thead><tr><th className="w-24 text-left">Thời gian học</th>
          {grades.map((grade, j) => <th key={grade}>
            <button className="min-h-10 w-full rounded-lg hover:bg-muted aria-pressed:bg-primary aria-pressed:text-primary-foreground"
              aria-pressed={selected === j} onClick={() => onGrade(String(j))}>Khối {grade}</button>
          </th>)}
        </tr></thead>
        <tbody>{levels.map((row, i) => <tr key={months[i]} className="border-b">
          <th className="text-left font-medium">{months[i]}</th>
          {row.map((n, j) => <td key={j} className={'px-1 py-2 ' + (selected === j ? 'bg-primary/5 ' : '') +
            (invalid[j] === i ? 'font-bold text-destructive' : n !== base.levels[i][j] ? 'font-bold text-primary' : '')}>
            {label(n)}{n !== base.levels[i][j] && <span aria-label="Đã sửa"> *</span>}
          </td>)}
        </tr>)}</tbody>
      </table>
      <div className="min-w-0 space-y-1 sm:space-y-2">
        <label className="flex items-center justify-between gap-2 font-semibold">Khối lớp
          <select className="min-h-10 rounded-lg border bg-background px-3" value={selected} onChange={e => onGrade(e.target.value)}>
            {grades.map((g, i) => <option key={g} value={i}>{g}</option>)}
          </select>
        </label>
        {months.map((month, i) => <label className="flex flex-wrap items-center justify-between gap-1" key={month}>
          <span className="max-[380px]:text-xs">{month}{levels[i][selected] !== base.levels[i][selected] && <b className="text-primary"> *</b>}</span>
          <select value={levels[i][selected] ?? ''} aria-invalid={invalid[selected] === i}
            className="min-h-10 w-44 max-w-full rounded-lg border bg-background px-1 aria-invalid:border-destructive max-[380px]:w-40 max-[380px]:text-xs"
            onChange={e => change(i, Number(e.target.value) || null)}>
            <option value="">Chưa đặt mốc</option>
            {difficulties.map(n => <option key={n} value={n}>{targetLabels[n]}</option>)}
          </select>
        </label>)}
      </div>
    </fieldset>
    {first >= 0 && <p className="text-destructive" role="alert">
      <button className="font-semibold underline" onClick={() => onGrade(String(first))}>Khối {grades[first]} · {months[invalid[first]]}</button>
      {' '}phải bằng hoặc cao hơn mốc trước đó.
    </p>}
    {latest && <div role="alert" className="space-y-2 rounded-lg bg-muted p-3">
      <b>Bảng vừa thay đổi. Kiểm tra các mốc đang sửa trước khi lưu.</b>
      {changes.map(({ i, j, value }) => <p key={i + '-' + j}>Khối {grades[j]} · {months[i]} · Hiện tại {label(latest.levels[i][j])} · Nháp {label(value)}</p>)}
      <Button variant="outline" onClick={() => {
        const merged = latest.levels.map(row => row.slice());
        changes.forEach(({ i, j, value }) => { merged[i][j] = value; });
        setTable(latest); compare(undefined);
        setDraft(changes.some(({ i, j, value }) => value !== latest.levels[i][j]) ? { base: latest, levels: merged } : undefined);
      }}>Áp dụng nháp lên bản mới</Button>
    </div>}
    <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-3">
      <p role="status">{message || (changes.length ? '* ' + changes.length + ' mốc đã sửa ở khối ' + changedGroups.join(', ') : 'Mức sau phải bằng hoặc cao hơn mức trước.')}</p>
      <div className="flex flex-wrap gap-2">
        {!!changes.length && <Button variant="outline" className="min-h-10" disabled={busy} onClick={async () => {
          if (await confirm({ title: 'Hoàn tác thay đổi', description: 'Bỏ tất cả mốc chưa lưu ở khối ' + changedGroups.join(', ') + '?', confirmText: 'Hoàn tác' })) {
            if (latest) setTable(latest);
            setDraft(undefined); compare(undefined); notify('');
          }
        }}>Hoàn tác thay đổi</Button>}
        <Button className="min-h-10" disabled={!changes.length || busy || first >= 0 || !!latest} onClick={save}>{busy ? 'Đang lưu…' : 'Lưu mốc tham khảo'}</Button>
      </div>
    </div>
  </section>;
}
