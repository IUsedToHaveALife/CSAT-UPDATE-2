import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { describe, ownerId, readDirectory, type Student } from './family';

export function StudentPicker({
  selected,
  parentId,
  change,
  transfer,
}: {
  selected: Student[];
  parentId?: string;
  change: (list: Student[]) => void;
  transfer: (from: string, child: Student) => void;
}) {
  const [opened, setOpened] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Student[]>();
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!opened) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const data = await readDirectory({ view: 'students', q: query }, controller.signal);
        if (!controller.signal.aborted) setResults(data.students);
      } catch {
        if (!controller.signal.aborted) setError('Không tải được học sinh.');
      }
    }, 200);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [opened, query, retry]);

  function remove(id: string) {
    change(selected.filter((s) => s.student_id !== id));
  }
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {selected.map((child) => (
          <Button
            type="button"
            className="h-auto max-w-full whitespace-normal py-1"
            variant="secondary"
            key={child.student_id}
            aria-label={'Gỡ ' + describe(child)}
            onClick={() => remove(child.student_id)}
          >
            {selected.some((s) => s.name === child.name && s.student_id !== child.student_id)
              ? describe(child)
              : child.name}
            <X />
          </Button>
        ))}
      </div>
      <label className="block font-medium">
        Tìm học sinh
        <Input
          id="student-search"
          onFocus={() => setOpened(true)}
          className="mt-2 h-10"
          placeholder="Tên hoặc số điện thoại phụ huynh"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setResults(undefined);
            setError('');
          }}
        />
      </label>
      {!opened ? null : error ? (
        <p role="alert">
          {error}{' '}
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setError('');
              setRetry((v) => v + 1);
            }}
          >
            Thử lại
          </Button>
        </p>
      ) : !results ? (
        <p role="status">Đang tìm học sinh…</p>
      ) : !results.length ? (
        <p>Không tìm thấy học sinh.</p>
      ) : (
        <ul className="divide-y md:max-h-56 md:overflow-y-auto rounded-lg border">
          {results.map((child) => {
            const owner = ownerId(child);
            const other = owner && owner !== parentId;
            return (
              <li key={child.student_id} className="p-3">
                <label className="flex items-start gap-3">
                  <input
                    type="checkbox"
                    className="mt-1 size-4 shrink-0"
                    disabled={!!other}
                    checked={selected.some((s) => s.student_id === child.student_id)}
                    onChange={(e) => (e.target.checked ? change([...selected, child]) : remove(child.student_id))}
                  />
                  <span>
                    {describe(child)}
                    <span className="block text-xs text-muted-foreground">
                      {child.parent_number || 'Chưa có số liên hệ'}
                      {other && ' · Đã có phụ huynh'}
                    </span>
                  </span>
                </label>
                {other &&
                  (parentId ? (
                    <button
                      type="button"
                      className="ml-7 mt-2 text-primary underline"
                      onClick={() => transfer(owner, child)}
                    >
                      Chuyển về gia đình này
                    </button>
                  ) : (
                    <p className="ml-7 text-xs">Chỉ chuyển được giữa hai hồ sơ đã có.</p>
                  ))}
              </li>
            );
          })}
        </ul>
      )}
      {results?.length === 20 && (
        <p className="text-xs text-muted-foreground">Đang hiện 20 kết quả. Nhập thêm để thu hẹp tìm kiếm.</p>
      )}
    </div>
  );
}
