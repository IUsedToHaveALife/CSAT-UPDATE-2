'use client';

import { ChevronDown } from 'lucide-react';
import {
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem,
} from '@/components/ui/dropdown-menu';

type Props = {
  items: Record<string, string>;
  tab: string;
  select: (key: string) => void;
};

export function ProfileTabs({ items, tab, select }: Props) {
  const more: string[] = Object.keys(items).filter(key => key === 'finance' || key === 'history');
  const isClass = 'program' in items;
  const groups: Record<string, string[]> = isClass
    ? { program: ['program', 'reviews', 'oj'] }
    : {};
  const group = Object.keys(groups).find(key => groups[key].includes(tab));
  const main = isClass
    ? { overview: items.overview, students: items.students, schedule: items.schedule, program: 'Học tập' }
    : items;
  return <>
    <nav aria-label="Mục chính">
      {Object.entries(main).filter(([key]) => !more.includes(key)).map(([key, title]) => (
        <button key={key} aria-pressed={(group ?? tab) === key} onClick={() => select(key)}>
          {title}
        </button>
      ))}
      <DropdownMenu>
        <DropdownMenuTrigger aria-pressed={more.includes(tab)}>
          {more.includes(tab) ? items[tab] : 'Thêm'} <ChevronDown className="inline size-4" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {more.map(key => <DropdownMenuItem key={key} onClick={() => select(key)}>
            {items[key]}
          </DropdownMenuItem>)}
        </DropdownMenuContent>
      </DropdownMenu>
    </nav>
    {group && <nav aria-label="Nội dung">
      {groups[group].map(key => <button key={key} aria-pressed={tab === key} onClick={() => select(key)}>
        {items[key]}
      </button>)}
    </nav>}
  </>;
}
