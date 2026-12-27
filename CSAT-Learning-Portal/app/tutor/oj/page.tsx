import { redirect } from 'next/navigation';
import { OJWorkspace } from '@/components/oj/OJWorkspace';
export default function Page() {
  if (process.env.NEXT_PUBLIC_CSAT_LOCAL_LESSONS === '1') redirect('/tutor/dashboard?view=scheduled');
  return <OJWorkspace admin={false}/>;
}
