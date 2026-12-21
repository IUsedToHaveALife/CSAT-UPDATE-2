import { LessonSchedule } from '@/components/oj/LessonCatalog';
import { OJWorkspace } from '@/components/oj/OJWorkspace';
export default function Page() { return process.env.NEXT_PUBLIC_CSAT_LOCAL_LESSONS === '1' ? <LessonSchedule/> : <OJWorkspace admin={false}/>; }
