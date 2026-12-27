'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { CalendarDays, ChevronDown, Ellipsis, Plus } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { slotLabel, weekLabel, type Week } from '@/lib/class-week';
import { classKind, classProgramLabel } from '@/lib/class-programs';
import styles from './ClassDirectory.module.css';

export function DirectoryHeader({ local }: { local: boolean }) {
  const router = useRouter();
  const shortcuts = [
    ['Lịch toàn trung tâm', '/admin/dashboard#calendar'],
    ['Tổ chức CSATOJ', '/admin/oj/access?kind=class'],
  ];
  return (
    <header className={styles.header}>
      <h1>Lớp học</h1>
      {local && shortcuts.map(([label, href]) => <Link key={href} className={styles.shortcut} href={href}>{label}</Link>)}
      <Link href="/admin/classes/new" className={styles.primary}><Plus size={17}/> Tạo lớp</Link>
      {local && <DropdownMenu>
        <DropdownMenuTrigger aria-label="Liên kết khác" className={styles.extra}><Ellipsis size={18}/></DropdownMenuTrigger>
        <DropdownMenuContent align="end" className={styles.menu}>
          {shortcuts.map(([label, href]) => <DropdownMenuItem key={href} onClick={() => router.push(href)}>{label}</DropdownMenuItem>)}
        </DropdownMenuContent>
      </DropdownMenu>}
    </header>
  );
}

export function ClassName({ href, name, kind, code, status, active }: {
  href: string; name: string; kind?: string; code?: string; status: string; active: boolean;
}) {
  return <>
    <Link href={href} className={styles.name}>{name}</Link>
    <small>{classProgramLabel(code) ? code : 'Chưa gắn mã'} · {classKind(kind, code) || 'Chưa xác nhận'}</small>
    <span className={styles.status} data-active={active}>{status}</span>
  </>;
}

export function FixedWeek({ week }: { week?: Week }) {
  const [expanded, setExpanded] = useState(false);
  if (week === undefined) return <small>Không tải được lịch cố định</small>;
  if (!week?.length) return <small>{week === null && <span className={styles.mobileLabel}>Lịch học cố định · </span>}{weekLabel(week)}</small>;
  return <>
    <span className={styles.mobileLabel}>Lịch học cố định</span>
    <div className={styles.week}>
      <CalendarDays size={15} aria-hidden/>
      <div>
        {(expanded ? week : week.slice(0, 2)).map(s => <div key={s.dayOfWeek + '/' + s.start_time}>{slotLabel(s)}</div>)}
        {week.length > 2 && <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          {expanded ? 'Thu gọn' : 'Xem thêm ' + (week.length - 2) + ' khung giờ'}
        </button>}
      </div>
    </div>
  </>;
}

export type ClassOption = { label: string; run: () => void; destructive?: boolean };
export function ClassMenu({ name, options }: { name: string; options: ClassOption[] }) {
  const trigger = useRef<HTMLButtonElement>(null);
  const pending = useRef<ClassOption | null>(null);
  return <DropdownMenu onOpenChangeComplete={visible => {
    if (visible || !pending.current) return;
    const option = pending.current;
    pending.current = null;
    trigger.current?.focus({ preventScroll: true });
    option.run();
  }}>
    <DropdownMenuTrigger ref={trigger} className={styles.trigger} aria-label={'Thao tác cho ' + name}>
      Thao tác <ChevronDown size={15} aria-hidden/>
    </DropdownMenuTrigger>
    <DropdownMenuContent className={styles.menu} align="end">
      {options.map(option => <DropdownMenuItem key={option.label}
        variant={option.destructive ? 'destructive' : 'default'}
        onClick={() => { pending.current = option; }}>
        {option.label}
      </DropdownMenuItem>)}
    </DropdownMenuContent>
  </DropdownMenu>;
}
