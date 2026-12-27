'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';

export const localOJ = process.env.NEXT_PUBLIC_CSAT_LOCAL_LESSONS === '1';
type Status = { label: string; ok: boolean };
import { linkStatus, request, type Snapshot } from './access-data';
export async function readStatus() {
  const s: Snapshot = await request({ op: 'read' });
  return Object.fromEntries(
    s.rows.map((r) => {
      const { text, ok } = linkStatus(s, r);
      return [r.owner, { label: [r.label, text].filter(Boolean).join(' · '), ok }];
    }),
  ) as Record<string, Status>;
}
export function useAdminOJ(enabled = true) {
  const [status, setStatus] = useState<Record<string, Status>>({});
  useEffect(() => {
    if (!localOJ || !enabled) return;
    let live = true;
    const refresh = () =>
      readStatus()
        .then((data) => {
          if (live) setStatus(data);
        })
        .catch(() => {
          if (live) setStatus({});
        });
    void refresh();
    const timer = setInterval(refresh, 15000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [enabled]);
  return status;
}
export function OJLink({ owner, status }: { owner: string; status?: Status }) {
  if (!localOJ) return null;
  if (!status) return <span className="text-xs text-muted-foreground">CSATOJ · Chưa có dữ liệu</span>;
  return (
    <Link
      onClick={(e) => e.stopPropagation()}
      className={
        'inline-block rounded-md px-2 py-1 text-xs font-medium hover:underline ' +
        (status?.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-900')
      }
      href={'/admin/oj/access?owner=' + owner}
    >
      CSATOJ · {status?.label || 'Kiểm tra'}
    </Link>
  );
}
