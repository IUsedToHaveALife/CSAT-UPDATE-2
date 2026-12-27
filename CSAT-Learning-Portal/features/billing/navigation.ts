export const billingLinks = [
  { href: '/admin/billing', label: 'Chốt kỳ' },
  { href: '/admin/billing?view=fees', label: 'Học phí & công nợ' },
  { href: '/admin/billing?view=salary', label: 'Lương gia sư' },
  { href: '/admin/billing?view=journal', label: 'Lịch sử tài chính' },
];

export const journalTabs = [
  ['journal', 'Nhật ký'],
  ['items', 'Buổi đã chốt'],
  ['credits', 'Khoản dư'],
] as const;
export const journalViews = journalTabs.map(([key]) => key);
export type JournalView = (typeof journalViews)[number];

export function billingSection(view?: string | null) {
  if (view === 'fees' || view === 'salary') return view;
  return view && (view === 'history' || journalViews.some(key => key === view)) ? 'journal' : '';
}
