'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { billingLinks, billingSection } from '../navigation';
import s from './Funds.module.css';

export function BillingNav({ view, period = '' }: { view: string; period?: string }) {
  const router = useRouter();
  const section = billingSection(view);
  const current = '/admin/billing' + (section ? '?view=' + section : '');
  const links = billingLinks.map(({ href, label }) => ({
    label,
    active: href === current,
    href: href !== current && period && href.includes('?') ? href + '&period=' + encodeURIComponent(period) : href,
  }));
  return (
    <nav className={s.nav} aria-label="Tài chính">
      <h1>Tài chính<span className="sr-only"> · {links.find(link => link.active)?.label}</span></h1>
      {links.map(({ href, label, active }) => (
        <Link key={label} href={href} aria-current={active ? 'page' : undefined}>{label}</Link>
      ))}
      <select aria-label="Mục tài chính" value={current} onChange={e => router.push(e.target.value)}>
        {links.map(({ href, label }) => <option key={label} value={href}>{label}</option>)}
      </select>
    </nav>
  );
}
