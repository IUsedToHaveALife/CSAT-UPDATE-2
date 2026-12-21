import Link from 'next/link';
import { Banknote, ReceiptText } from 'lucide-react';
import { cn } from '@/lib/utils';

const sections = [
  { id: 'payments', label: 'Thu học phí', icon: ReceiptText },
  { id: 'salary', label: 'Bảng lương', icon: Banknote },
] as const;

export function TutorFinanceHeader({ active }: { active: typeof sections[number]['id'] }) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-bold tracking-tight">Tài chính</h1>
      <nav aria-label="Tài chính" className="flex w-full rounded-2xl border bg-card p-1 shadow-sm sm:w-auto">
        {sections.map(({ id, label, icon: Icon }) => (
          <Link key={id} href={'/tutor/' + id} aria-current={active === id ? 'page' : undefined}
            className={cn(
              'inline-flex min-h-11 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-2 text-sm font-semibold no-underline transition-colors sm:px-5',
              active === id ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-accent hover:text-foreground',
            )}>
            <Icon size={17} aria-hidden />{label}
          </Link>
        ))}
      </nav>
    </header>
  );
}
