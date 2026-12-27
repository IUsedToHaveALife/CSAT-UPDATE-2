import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { QualityDesk } from '@/features/classes/components/QualityDesk';

import { businessSession } from '@/lib/business-api';

export default async function Page() {
  if (process.env.NEXT_PUBLIC_CSAT_LOCAL_LESSONS !== '1') notFound();
  const { user } = await businessSession('admin');
  return (
    <Suspense>
      <QualityDesk owner={user?.id ?? ''} />
    </Suspense>
  );
}
