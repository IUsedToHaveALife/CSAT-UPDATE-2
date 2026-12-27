'use client';

import { useEffect, useState } from 'react';
import { ArrowRight, ListOrdered } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle, DialogHeader, DialogDescription, DialogTrigger } from '@/components/ui/dialog';
import { classProgramLabel } from '@/lib/class-programs';

type Lesson = { module: string; number: number; classwork: string | null; homework: string | null };
type Catalog = { version: number; modules: string[]; lessons: Lesson[] };

export function ProgramCatalog({ code }: { code: string }) {
  const [data, setData] = useState<Catalog>();
  const [search, setSearch] = useState('');
  const [error, setError] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const abort = new AbortController();
    async function load() {
      const response = await fetch('/api/admin/program-catalog?program=' + code, {
        cache: 'no-store', signal: abort.signal,
      });
      if (!response.ok) throw Error();
      const body = await response.json();
      if (!abort.signal.aborted) setData(body);
    }
    load().catch(() => { if (!abort.signal.aborted) setError(true); });
    return () => abort.abort();
  }, [code, attempt]);

  if (error) return <p role="alert">Chưa tải được buổi mẫu. <button className="font-semibold text-primary" onClick={() => {
    setError(false); retry(n => n + 1);
  }}>Thử lại</button></p>;
  if (!data) return <p role="status">Đang tải buổi mẫu…</p>;
  const parts = data.modules.map(name => ({ name, lessons: data.lessons.filter(x => x.module === name) }));
  const query = search.trim().toLowerCase();
  const matches = !query ? parts : parts.map(part => ({
    ...part,
    lessons: part.lessons.filter(item => /^\d+$/.test(query)
      ? item.number === Number(query)
      : [item.classwork, item.homework].some(code => code?.toLowerCase().includes(query))),
  })).filter(part => part.lessons.length);
  return <section className="space-y-1 rounded-xl bg-primary/5 p-3 sm:space-y-3 sm:p-4">
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
      <h3 className="font-semibold">{data.lessons.length} buổi mẫu<span className="hidden sm:inline"> · {parts.length} học phần</span></h3>
      <Dialog onOpenChange={open => { if (open) setSearch(''); }}>
        <DialogTrigger className="inline-flex min-h-10 items-center gap-1 font-semibold text-primary hover:underline dark:text-blue-300">
          <ListOrdered size={17}/>Xem các buổi
        </DialogTrigger>
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Buổi mẫu · {classProgramLabel(code)}</DialogTitle>
            <DialogDescription>{data.lessons.length} buổi · Danh mục phiên bản {data.version}. Xem tiến độ thực tế trong hồ sơ lớp.</DialogDescription>
            <input type="search" value={search} onChange={e => setSearch(e.target.value)}
              aria-label="Tìm buổi mẫu" placeholder="Số buổi hoặc mã contest"
              className="min-h-10 w-full rounded-lg border bg-background px-3 text-base sm:text-sm"/>
          </DialogHeader>
          {!matches.length && <p role="status">Không tìm thấy buổi phù hợp.</p>}
          {matches.map(part => <section key={part.name}>
            <h3 className="rounded-lg bg-muted px-3 py-2 font-semibold">Học phần {part.name} · {part.lessons.length} buổi</h3>
            <ol className="divide-y">
              {part.lessons.map(item => <li className="grid gap-1 px-2 py-3 sm:grid-cols-[5rem_1fr_1fr]" key={item.number}>
                <strong>Buổi {item.number}</strong>
                <div><span className="block text-xs text-muted-foreground">Trên lớp</span>{item.classwork || 'Thiếu bài trên lớp'}</div>
                <div><span className="block text-xs text-muted-foreground">Về nhà</span>{item.homework || 'Thiếu BTVN'}</div>
              </li>)}
            </ol>
          </section>)}
        </DialogContent>
      </Dialog>
    </div>
    {parts.length > 1 && <ol className="flex flex-wrap items-center gap-1 sm:gap-2">
      {parts.map(({ name, lessons }, i) => <li key={name} className="flex items-center gap-1 sm:gap-2">
        {i > 0 && <ArrowRight size={16} aria-hidden/>}
        <span className="rounded-md border bg-card px-2 py-2 sm:px-3"><b className="text-primary dark:text-blue-300">{name}</b> · {lessons.length} buổi</span>
      </li>)}
    </ol>}
    <p className="text-sm text-muted-foreground">Mẫu cho khóa mới · Phiên bản {data.version}</p>
  </section>;
}
