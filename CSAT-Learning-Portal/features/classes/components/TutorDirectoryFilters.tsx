'use client';

import { createContext, useContext, useReducer, type ReactNode } from 'react';
import { initialWork } from './TutorWorkFields';

const empty = {
  search: '',
  status: '',
  receiving: '',
  oj: '',
  load: '',
  room: '',
  work: initialWork({ slots: [] }),
  day: undefined as string | undefined,
  matchOnly: false,
};
type Filters = typeof empty;
const Directory = createContext<[Filters, (patch: Partial<Filters>) => void] | null>(null);

// Keep search terms inside this admin route, out of URLs and persistent storage.
export function TutorDirectoryFilters({ children }: { children: ReactNode }) {
  const value = useReducer((state: Filters, patch: Partial<Filters>) => ({ ...state, ...patch }), empty);
  return <Directory.Provider value={value}>{children}</Directory.Provider>;
}

export function useTutorFilters() {
  const value = useContext(Directory);
  if (!value) throw Error('Thiếu bộ lọc danh sách gia sư.');
  const [filters, update] = value;
  return { filters, update, reset: () => update(empty) };
}
