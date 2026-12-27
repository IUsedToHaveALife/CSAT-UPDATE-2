import { useRouter } from 'next/navigation';
import { useState, useRef } from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  BookOpen,
  ChevronDown,
  ChevronRight,
  CirclePause,
  CirclePlay,
  Ellipsis,
  GraduationCap,
  KeyRound,
  NotebookPen,
  Pencil,
  Receipt,
  UserMinus,
  UserPlus,
  Users,
  PanelsTopLeft,
} from 'lucide-react';
import { Command, CommandInput, CommandItem, CommandList, CommandEmpty } from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import { titles, type Room, type Kind, type Row } from './studentModel';
import type { Open } from './StudentAdmin';
import css from './StudentAdmin.module.css';

export const clean = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f\s.()-]/g, '')
    .replaceAll('đ', 'd');
type Option = { id: string; name: string; hint: string };

function distinguish(options: Option[]) {
  const names = new Set<string>();
  const duplicate = new Set<string>();
  for (const { name } of options) {
    if (names.has(name)) duplicate.add(name);
    names.add(name);
  }
  return options
    .map(({ id, name, hint }) => ({
      id,
      name: duplicate.has(name) ? [name, hint, id.slice(-6)].filter(Boolean).join(' · ') : name,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'vi'));
}

export function filterOptions(classes: Room[]) {
  const tutors = new Map<string, Option>();
  for (const c of classes) {
    if (c.tutorId && c.tutor && !tutors.has(c.tutorId))
      tutors.set(c.tutorId, { id: c.tutorId, name: c.tutor, hint: c.name });
  }
  return {
    rooms: distinguish(classes.map((c) => ({ id: c.id, name: c.name, hint: c.tutor || c.program }))),
    tutors: distinguish([...tutors.values()]),
  };
}

export function DirectoryFilter({
  label,
  emptyLabel,
  options,
  value,
  onChange,
}: {
  label: string;
  emptyLabel?: string;
  options: { id: string; name: string }[];
  value?: string;
  onChange: (v: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, search] = useState('');
  const current = options.find((x) => x.id === value);
  const term = clean(query);
  const matches = options.filter((x) => clean(x.name).includes(term));
  const placeholder = 'Tìm ' + label.toLowerCase();
  function select(id: string) {
    if (id !== (value || '')) onChange(id);
    setOpen(false);
  }
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) search('');
      }}
    >
      <PopoverTrigger
        className={css.filterTrigger}
        aria-label={label}
        data-active={!!current}
        title={current?.name}
      >
        <span>{current?.name || emptyLabel || label}</span>
        <ChevronDown size={15} />
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-72 max-w-[calc(100vw-24px)] gap-0 rounded-xl p-1"
        initialFocus
      >
        <Command shouldFilter={false} label={placeholder}>
          <CommandInput placeholder={placeholder} value={query} onValueChange={search} />
          {term && (
            <button
              type="button"
              className="mt-1 cursor-pointer rounded-md px-2 py-1.5 text-left text-sm text-muted-foreground hover:bg-muted"
              onClick={() => select('')}
            >
              Tất cả {label.toLowerCase()}
            </button>
          )}
          <CommandList className="mt-1 max-h-[min(17rem,45dvh)]">
            {!term && (
              <CommandItem
                className="sticky top-0 z-10 cursor-pointer bg-popover!"
                value="all"
                data-checked={!value}
                onSelect={() => select('')}
              >
                Tất cả {label.toLowerCase()}
              </CommandItem>
            )}
            <CommandEmpty>Không có kết quả phù hợp.</CommandEmpty>
            {matches.map((x) => (
              <CommandItem
                className="min-h-9 cursor-pointer whitespace-normal wrap-anywhere max-sm:min-h-11"
                key={x.id}
                value={x.id}
                data-checked={x.id === value}
                onSelect={() => select(x.id)}
              >
                {x.name}
              </CommandItem>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

const icons = {
  enroll: UserPlus,
  transfer: ArrowLeftRight,
  pause: CirclePause,
  resume: CirclePlay,
  leave: UserMinus,
  finish: GraduationCap,
};
const changes = Object.keys(titles) as Kind[];
export function Actions({ r, open, showTab, showOJ, showParent }: { showOJ?:()=>void; showParent?:()=>void; r: Row; open: Open; showTab?: (tab: string) => void }) {
  const router = useRouter();
  const [group, setGroup] = useState<'classes' | 'more' | null>(null);
  const restoreFocus = useRef(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  function switchGroup(next: typeof group) {
    setGroup(next);
    requestAnimationFrame(() => {
      if (trigger.current?.getAttribute('aria-expanded') === 'true')
        menu.current?.querySelector<HTMLElement>('[role=menuitem]')?.focus();
    });
  }
  const profile = '/admin/students/' + r.p.id;
  return (
    <DropdownMenu
      onOpenChangeComplete={(visible) => {
        if (!visible && restoreFocus.current) trigger.current?.focus();
      }}
      onOpenChange={(visible, event) => {
        if (visible) {
          restoreFocus.current = false;
          setGroup(null);
        } else if (event.reason === 'escape-key') restoreFocus.current = true;
      }}
    >
      <DropdownMenuTrigger
        ref={trigger}
        className={css.more}
        aria-label={'Thao tác cho ' + r.p.name}
        title="Thao tác"
      >
        <Ellipsis size={20} />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-52 rounded-xl p-1.5 [&_[role=menuitem]]:min-h-9 [&_[role=menuitem]]:cursor-pointer [&_[role=menuitem]]:gap-2.5 [&_[role=menuitem]]:rounded-lg [&_[role=menuitem]]:px-3 max-sm:[&_[role=menuitem]]:min-h-11"
      >
        <div ref={menu}>
          {!group ? (
            <>
              <DropdownMenuItem onClick={() => open('profile', r.p)}>
                <Pencil />
                Sửa hồ sơ
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => open('note', r.p)}>
                <NotebookPen />
                Ghi chú
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem closeOnClick={false} onClick={() => switchGroup('classes')}>
                <BookOpen />
                Lớp học
                <ChevronRight className="ml-auto" />
              </DropdownMenuItem>
              <DropdownMenuItem closeOnClick={false} onClick={() => switchGroup('more')}>
                <PanelsTopLeft />
                Xem thêm
                <ChevronRight className="ml-auto" />
              </DropdownMenuItem>
            </>
          ) : (
            <>
              <DropdownMenuItem closeOnClick={false} onClick={() => switchGroup(null)}>
                <ArrowLeft />
                Quay lại
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              {group === 'classes' ? (
                changes
                  .filter(
                    (k) =>
                      k === 'enroll' ||
                      (k === 'resume' ? r.holds.length : k === 'leave' ? r.live.length : r.active.length),
                  )
                  .map((k) => {
                    const Icon = icons[k];
                    return (
                      <DropdownMenuItem key={k} onClick={() => open(k, r.p)}>
                        <Icon />
                        {titles[k]}
                      </DropdownMenuItem>
                    );
                  })
              ) : (
                <>
                  <DropdownMenuItem
                    onClick={() => (showParent ? showParent() : showTab ? showTab('parents') : router.push(profile + '#parents'))}
                  >
                    <Users />
                    Phụ huynh
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => (showTab ? showTab('fees') : router.push(profile + '?tab=fees'))}
                  >
                    <Receipt />
                    Học phí
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={showOJ ?? (() => router.push('/admin/oj/access?owner=' + r.p.id))}>
                    <KeyRound />
                    Quyền OJ
                  </DropdownMenuItem>
                </>
              )}
            </>
          )}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
