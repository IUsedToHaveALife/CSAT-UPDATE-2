import BillingPageClient from '@/features/billing/components/BillingPageClient';
import { getVietnamMonthRange } from '@/lib/calendar';
import { ClosingDesk } from '@/features/billing/components/ClosingDesk';
import { FundsDesk } from '@/features/billing/components/FundsDesk';
import { journalViews } from '@/features/billing/navigation';
import { JournalDesk } from '@/features/billing/components/JournalDesk';

export const dynamic = 'force-dynamic';

export default async function BillingPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; month?: string; period?: string; focus?: string; room?: string; session?: string; student?: string; event?: string; report?: string; compare?: string }>;
}) {
  if (process.env.NEXT_PUBLIC_CSAT_LOCAL_LESSONS === '1') {
    const query = await searchParams;
    const journal = journalViews.find((view) => view === query.view);
    if (journal)
      return (
        <JournalDesk
          key={JSON.stringify([journal, query.focus, query.period, query.room, query.session, query.event])}
          room={journal === 'items' ? query.room : undefined}
          session={journal === 'items' ? query.session : undefined}
          view={journal}
          event={journal === 'journal' ? query.event : undefined}
          report={query.report}
          compare={query.compare}
          focus={query.focus || ''}
          period={query.period || ''}
        />
      );
    if (query.view === 'fees' || query.view === 'salary')
      return (
        <FundsDesk
          key={JSON.stringify([query.view, query.focus, query.period, query.student, query.room])}
          student={query.view === 'fees' ? query.student || '' : ''}
          roomId={query.view === 'fees' ? query.room || '' : ''}
          salary={query.view === 'salary'}
          focus={query.focus || ''}
          period={query.period || ''}
        />
      );
    if (query.view !== 'history') return <ClosingDesk key={query.month} />;
    return (
      <BillingPageClient
        key={query.period}
        initialRange={getVietnamMonthRange()}
        initialPeriod={query.period || ''}
      />
    );
  }
  // One server value also initializes hydration, including across month boundaries.
  return <BillingPageClient initialRange={getVietnamMonthRange()} />;
}
