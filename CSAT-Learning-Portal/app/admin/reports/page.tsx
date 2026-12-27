import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { ReportsDesk } from '@/features/billing/components/ReportsDesk';

export default function Page() {
  if (process.env.NEXT_PUBLIC_CSAT_LOCAL_LESSONS !== '1') notFound();
  return (
    <Suspense fallback={<p>Đang tải báo cáo…</p>}>
      <ReportsDesk />
    </Suspense>
  );
}
