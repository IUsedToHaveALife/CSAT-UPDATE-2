import type { ReactNode } from 'react';

export const localContestUrl = (code: string) => 'http://127.0.0.1:19765/contest/' + encodeURIComponent(code);

export const contestInput =
  'min-w-0 max-w-full min-h-9 rounded-lg border border-input bg-background px-2.5 py-1 text-sm';
export const contestButton =
  'inline-flex min-h-8 items-center justify-center gap-1.5 rounded-lg border border-border bg-background px-2.5 text-sm font-medium hover:bg-muted disabled:opacity-50';
export const contestMain =
  'inline-flex min-h-8 items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50';
export const categoryNames = { classwork: 'Trên lớp', homework: 'Bài tập về nhà', other: 'Cuộc thi khác' };

export function ContestTabs({
  active,
  groups,
  select,
  busy,
}: {
  active: string;
  groups: { key: keyof typeof categoryNames; count?: number }[];
  select: (k: keyof typeof categoryNames) => void;
  busy: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 border-b">
      {groups.map(({ key, count }) => (
        <button
          type="button"
          key={key}
          disabled={busy}
          aria-pressed={active === key}
          className="-mb-px inline-flex min-h-9 items-center gap-1 border-b-2 border-transparent text-sm font-medium text-muted-foreground hover:text-foreground aria-pressed:border-blue-600 aria-pressed:text-blue-600"
          onClick={() => select(key)}
        >
          {categoryNames[key]}
          {count !== undefined ? ' · ' + count : ''}
        </button>
      ))}
    </div>
  );
}
export function ContestRow({
  name,
  children,
  actions,
}: {
  name: string;
  children?: ReactNode;
  actions: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 py-2.5">
      <div className="min-w-0 flex-1 basis-40 [overflow-wrap:anywhere]">
        <strong className="text-sm font-semibold">{name}</strong>
        {children}
      </div>
      <div className="flex flex-wrap items-center gap-2">{actions}</div>
    </div>
  );
}
