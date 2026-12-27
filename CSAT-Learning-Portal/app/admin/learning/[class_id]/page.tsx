import Link from 'next/link';
import { businessSession } from '@/lib/business-api';
import { AdminClassReviews } from '@/components/learning/AdminClassReviews';
import { getVietnamMonthRange } from '@/lib/calendar';
import { monthSchema } from '@/lib/learning';

import { redirect } from 'next/navigation';
export default async function Page({ params, searchParams }: {
  params: Promise<{ class_id: string }>;
  searchParams: Promise<{ month?: string }>;
}) {
  const { class_id: classId } = await params;
  const parsed = monthSchema.safeParse((await searchParams).month);
  const month = parsed.success ? parsed.data : getVietnamMonthRange().startDate.slice(0, 7);
  if(process.env.NEXT_PUBLIC_CSAT_LOCAL_LESSONS==='1')redirect('/admin/classes/'+encodeURIComponent(classId)+'?tab=reviews&month='+month);
  const session = await businessSession();
  const room = session.response ? null : (await session.supabase.from('class_current_state')
    .select('name').eq('class_id', classId).maybeSingle()).data;
  return <div className="space-y-5">
    <Link className="text-sm underline" href={'/admin/learning?month='+month+'#monthly'}>← Nhận xét các lớp</Link>
    <h1 className="text-2xl font-bold">Nhận xét tháng{room?.name && ' · ' + room.name}</h1>
    <form className="flex flex-wrap items-center gap-3">
      <label>Tháng <input type="month" name="month" defaultValue={month} required /></label>
      <button className="csat-btn">Xem nhận xét</button>
    </form>
    <AdminClassReviews className={room?.name} key={month} classId={classId} month={month}/>
  </div>;
}
