'use client';

import { useOJ } from '@/components/oj/ParentOJPanel';
import type { ParentLearningData } from '@/lib/parent-learning';
import { recentSubmissions } from '@/lib/student-reviews';

export function RecentActivity({ activity }: { activity: NonNullable<ParentLearningData['recentActivity']> }) {
  const { summary, pending } = useOJ();
  const count = recentSubmissions(summary?.data?.activity, activity.start, activity.end);
  return <section className="parent-card" aria-label="Hoạt động 14 ngày gần đây">
    <h2 className="text-lg font-bold">14 ngày gần đây</h2>
    <p className="mt-1 text-xs text-muted-foreground">{activity.start.split('-').reverse().join('/')} – {activity.end.split('-').reverse().join('/')}</p>
    <dl className="mt-4 grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
      <div><dt>Có mặt</dt><dd className="font-bold">{activity.attended} buổi</dd></div>
      <div><dt>Vắng</dt><dd className="font-bold">{activity.absent} buổi</dd></div>
      <div><dt>Nộp bài trên CSATOJ</dt><dd className="font-bold">{pending.summary ? 'Đang tải…' : count === null ? 'Chưa đủ dữ liệu' : count + ' lượt'}</dd></div>
      <div><dt>Nhận xét đã gửi</dt><dd className="font-bold">{activity.published}</dd></div>
    </dl>
  </section>;
}
