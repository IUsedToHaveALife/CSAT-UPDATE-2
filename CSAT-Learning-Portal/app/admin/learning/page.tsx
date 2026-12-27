import { AdminMonthQueue } from '@/components/learning/AdminMonthQueue';
import { businessSession } from '@/lib/business-api';

export default async function LearningAdmin({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const { month } = await searchParams;
  const session = await businessSession('admin');
  const result = session.response
    ? null
    : await session.supabase.from('class_current_state').select('class_id,name').order('name');
  return (
    <section id="monthly" className="scroll-mt-24 min-w-0">
      <AdminMonthQueue
        owner={session.user?.id ?? ''}
        key={month}
        initialMonth={month}
        rooms={result?.data ?? []}
      />
      {(!result || result.error) && <p role="alert">Chưa tải được danh sách lớp.</p>}
    </section>
  );
}
