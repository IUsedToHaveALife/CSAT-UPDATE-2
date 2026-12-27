import { useMemo, useState } from 'react';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Button } from '@/components/ui/button';
import { calcAge } from '@/lib/calendar';
import { clean } from '@/features/students/components/DirectoryControls';
import { studentStatuses } from '@/features/students/status';

export type Candidate = {
  id: string;
  name: string;
  status: string;
  dob: string | null;
  rooms: { id: string; name: string }[];
};
export type Member = { id: string; name: string; fee?: string };
const field = 'h-10 min-w-0 w-full rounded-lg border bg-background px-3 text-sm';
export function CreationRoster({
  students,
  selected,
  onSelect,
  individual,
  fee,
  onFee,
}: {
  students: Candidate[];
  selected: Member[];
  onSelect: (list: Member[]) => void;
  individual: boolean;
  fee: string;
  onFee: (value: string) => void;
}) {
  const [query, search] = useState('');
  const [status, setStatus] = useState('');
  const [room, setRoom] = useState('');
  const rooms = useMemo(
    () =>
      [...new Map(students.flatMap((s) => s.rooms.map((r) => [r.id, r.name] as const)))].sort((a, b) =>
        a[1].localeCompare(b[1], 'vi'),
      ),
    [students],
  );
  const term = clean(query);
  const visible = students.filter(
    (s) =>
      clean(s.name).includes(term) &&
      (!status || s.status === status) &&
      (!room || (room === 'none' ? !s.rooms.length : s.rooms.some((c) => c.id === room))),
  );
  const ids = new Set(selected.map((s) => s.id));
  const remove = (id: string) => onSelect(selected.filter((m) => m.id !== id));
  return (
    <section className="space-y-3 border-t pt-5">
      <div className="flex flex-wrap justify-between gap-1 text-sm">
        <h3 className="font-semibold">
          Học sinh trong lớp <span className="font-normal text-muted-foreground">(tùy chọn)</span>
        </h3>
        <span>
          Đã chọn {selected.length}
          {individual ? ' / 1' : ''}
        </span>
      </div>
      <div className="grid gap-2 sm:grid-cols-3">
        <Input
          className="h-10"
          type="search"
          aria-label="Tìm học sinh"
          placeholder="Tìm tên học sinh…"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        <select
          className={field}
          aria-label="Trạng thái học sinh"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          <option value="">Tất cả trạng thái</option>
          {studentStatuses.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <select
          className={field}
          aria-label="Lớp hiện tại"
          value={room}
          onChange={(e) => setRoom(e.target.value)}
        >
          <option value="">Tất cả lớp</option>
          <option value="none">Chưa có lớp</option>
          {rooms.map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </div>
      <div className="max-h-64 divide-y overflow-y-auto rounded-xl border">
        {!visible.length && (
          <p className="p-4 text-sm text-muted-foreground">Không tìm thấy học sinh phù hợp.</p>
        )}
        {visible.map((s) => {
          const chosen = ids.has(s.id),
            age = calcAge(s.dob);
          return (
            <label
              key={s.id}
              className={
                'flex cursor-pointer items-center gap-3 px-3 py-2.5 text-sm ' +
                (chosen ? 'bg-primary/5' : 'hover:bg-secondary/50')
              }
            >
              <Checkbox
                aria-label={s.name}
                disabled={individual && !!ids.size && !chosen}
                checked={chosen}
                onCheckedChange={(checked) =>
                  checked ? onSelect([...selected, { id: s.id, name: s.name }]) : remove(s.id)
                }
              />
              <span className="min-w-0 flex-1 wrap-anywhere">
                <strong className="font-medium">{s.name}</strong>
                <span className="block text-xs text-muted-foreground">
                  {age === null ? 'Chưa có ngày sinh' : age + ' tuổi'} ·{' '}
                  {s.rooms.map((c) => c.name).join(', ') || 'Chưa có lớp'}
                </span>
              </span>
              <span className="text-xs">{s.status}</span>
            </label>
          );
        })}
      </div>
      {!!selected.length && (
        <div className="space-y-3 rounded-xl bg-secondary/40 p-3 text-sm">
          <label className="block font-medium">
            Học phí chung (đồng/học sinh/buổi)
            <Input
              type="number"
              min={0}
              max={99999999}
              className="mt-1 h-10 bg-card"
              placeholder="Nhập học phí"
              value={fee}
              onChange={(e) => onFee(e.target.value)}
            />
          </label>
          <p className="text-xs text-muted-foreground">
            Sửa số tiền bên dưới để đặt học phí riêng. Mức riêng được giữ khi đổi học phí chung.
          </p>
          {selected.map((m) => (
            <div key={m.id} className="flex flex-wrap items-center gap-2">
              <span className="min-w-24 flex-1 wrap-anywhere">{m.name}</span>
              <Input
                className="h-10 w-32 max-w-full bg-card"
                aria-label={'Học phí ' + m.name}
                type="number"
                min={0}
                max={99999999}
                value={m.fee ?? fee}
                placeholder="Học phí"
                onChange={(e) =>
                  onSelect(selected.map((x) => (x.id === m.id ? { ...x, fee: e.target.value } : x)))
                }
              />
              {m.fee !== undefined && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    onSelect(selected.map((x) => (x.id === m.id ? { ...x, fee: undefined } : x)))
                  }
                >
                  Dùng mức chung
                </Button>
              )}
              <Button size="sm" variant="ghost" aria-label={'Bỏ chọn ' + m.name} onClick={() => remove(m.id)}>
                Bỏ
              </Button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
