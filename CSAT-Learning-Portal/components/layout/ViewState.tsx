'use client';

import { createContext, useContext, useState, useLayoutEffect, type ReactNode } from 'react';

// Keep filters in memory for this signed-in layout only. Searches can contain phone numbers.
const Views = createContext<Map<string, unknown> | null>(null);

export const ViewOwner = createContext('');
export function ViewState({ children, owner='' }: { children: ReactNode; owner?:string }) {
  const [views] = useState(() => new Map<string, unknown>());
  return <ViewOwner.Provider value={owner}><Views.Provider value={views}>{children}</Views.Provider></ViewOwner.Provider>;
}

export function useViewState<T>(key: string, initial: T) {
  const views = useContext(Views);
  const state = useState<T>(() => views?.has(key) ? views.get(key) as T : initial);
  const [value] = state;
  useLayoutEffect(() => { views?.set(key, value); }, [views, key, value]);
  return state;
}
