'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { BillingNav } from './BillingNav';

import { journalTabs, type JournalView } from '../navigation';
const tabs = [...journalTabs, ['history', 'Kỳ hóa đơn & Excel']] as const;

export function FinancialHistory({
  view,
  period,
  focus,
}: {
  view: JournalView | 'history';
  period: string;
  focus?: string;
}) {
  const router = useRouter();
  function url(key: string) {
    const query = new URLSearchParams({ view: key });
    if (period) query.set('period', period);
    if (focus && key !== 'history') query.set('focus', focus);
    return '/admin/billing?' + query;
  }
  return (
    <header className="space-y-3">
      <BillingNav view={view} period={period} />
      <select className="w-full min-w-0 min-h-10 rounded-lg border bg-card px-3 text-sm font-semibold md:hidden"
        aria-label="Mục lịch sử" value={view} onChange={e => router.push(url(e.target.value))}>
        {tabs.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select>
      <nav className="hidden flex-wrap gap-2 md:flex" aria-label="Lịch sử tài chính">
        {tabs.map(([key, label]) => {
          return (
            <Link
              key={key}
              href={url(key)}
              aria-current={view === key ? 'page' : undefined}
              className={
                'rounded-lg border px-3 py-2 text-sm font-semibold ' +
                (view === key
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'bg-card hover:bg-secondary')
              }
            >
              {label}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
