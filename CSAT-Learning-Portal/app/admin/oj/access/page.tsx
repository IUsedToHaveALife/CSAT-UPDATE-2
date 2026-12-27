'use client';
import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { OJWorkspace } from '@/components/oj/OJWorkspace';
import { Access } from '@/components/oj/Access';
export default function AccessPage() {
  if (process.env.NEXT_PUBLIC_CSAT_LOCAL_LESSONS !== '1') return <OJWorkspace admin />;
  return (
    <Suspense fallback={<p>Đang tải CSATOJ…</p>}>
      <AccessRoute />
    </Suspense>
  );
}
function AccessRoute() {
  const query = useSearchParams();
  return <Access searchParams={query.toString()} />;
}
