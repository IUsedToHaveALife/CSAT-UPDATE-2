'use client';

import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { ArrowUpRight, BookOpen, Table2 } from 'lucide-react';
import { ProgramDirections } from '@/components/learning/ProgramDirections';
import { PathBenchmarks } from '@/components/learning/PathBenchmarks';
import { PROGRAM_CODES } from '@/lib/class-programs';

function Programs() {
  const initial = useSearchParams();
  // The URL transition can finish after the next edit. Switch the form immediately.
  const [params, setParams] = useState(() => new URLSearchParams(initial.toString()));
  const benchmarks = params.get('tab') === 'benchmarks';
  const code = PROGRAM_CODES.find(key => key === params.get('program')) ?? 'A1';
  function select(key: string, value: string) {
    const url = new URL(window.location.href);
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
    setParams(url.searchParams);
    window.history.replaceState(null, '', url);
  }
  const tab = 'flex min-h-11 items-center justify-center gap-2 rounded-lg px-3 font-semibold text-sm text-muted-foreground hover:bg-muted aria-pressed:bg-primary aria-pressed:text-primary-foreground';
  return <div className="min-w-0 space-y-3 sm:space-y-4">
    <header className="flex flex-wrap items-center justify-between gap-2">
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Chương trình học</h1>
      {!benchmarks && process.env.NEXT_PUBLIC_CSAT_LOCAL_LESSONS === '1' &&
        <a className="inline-flex min-h-10 items-center gap-1 rounded-xl border bg-card px-3 text-sm font-semibold hover:text-primary dark:text-blue-300"
          href="/admin/oj/studio?tab=templates" target="_blank" rel="noopener noreferrer">
          Kho contest mẫu <ArrowUpRight size={16} aria-hidden/>
        </a>}
    </header>
    <nav aria-label="Nội dung chương trình" className="grid grid-cols-2 gap-1 rounded-xl border bg-card p-1 sm:flex sm:w-fit">
      <button className={tab} aria-pressed={!benchmarks} onClick={() => select('tab', '')}>
        <BookOpen className="hidden sm:block" size={17}/>Chương trình
      </button>
      <button className={tab} aria-pressed={benchmarks} onClick={() => select('tab', 'benchmarks')}>
        <Table2 className="hidden sm:block" size={17}/>Mốc tham khảo theo khối lớp
      </button>
    </nav>
    <div hidden={benchmarks}>
      <ProgramDirections code={code} onCode={value => select('program', value)}/>
    </div>
    <div hidden={!benchmarks}>
      <PathBenchmarks active={benchmarks} grade={params.get('grade')} onGrade={value => select('grade', value)}/>
    </div>
  </div>;
}

export default function AdminPrograms() {
  return <Suspense><Programs/></Suspense>;
}
