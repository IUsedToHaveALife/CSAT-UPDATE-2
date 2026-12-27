'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

type Change = {
  log_id: string;
  classes?: { name: string } | null;
  old_value: string | null;
  created_at: string;
};

export function TutorChanges({ tutorId }: { tutorId: string }) {
  const [changes, setChanges] = useState<Change[]>();
  const [attempt, retry] = useState(0);
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    createClient()
      .rpc('admin_class_history', { p_tutor_id: tutorId })
      .then(({ data, error }) => {
        if (active) {
          setChanges(data ?? []);
          setError(!!error);
        }
      });
    return () => {
      active = false;
    };
  }, [tutorId, attempt]);
  return (
    <Card>
      <CardHeader>
        <CardTitle>Lịch sử phân công</CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {error ? (
          <p role="alert">
            Không tải được lịch sử phân công.{' '}
            <button
              className="text-primary underline"
              onClick={() => {
                setChanges(undefined);
                setError(false);
                retry((n) => n + 1);
              }}
            >
              Thử lại
            </button>
          </p>
        ) : !changes ? (
          <p role="status">Đang tải lịch sử phân công…</p>
        ) : !changes.length ? (
          <p className="text-sm text-muted-foreground">Chưa có thay đổi phân công.</p>
        ) : (
          changes.map((log) => (
            <div
              key={log.log_id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm"
            >
              <span>
                <strong>{log.classes?.name}</strong> ·{' '}
                {log.old_value === tutorId ? 'Chuyển sang gia sư khác' : 'Được phân công vào lớp'}
              </span>
              <time className="text-xs text-muted-foreground" dateTime={log.created_at}>
                {new Date(log.created_at).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}
              </time>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}
