'use client';
import { useParams, useSearchParams } from 'next/navigation';
import { TutorSession } from '@/features/attendance/TutorSession';

export default function SessionAttendancePage() {
  const {class_id,session_id}=useParams<{class_id:string;session_id:string}>();
  const section=useSearchParams().get('section');
  return <TutorSession key={class_id+session_id} classId={class_id} sessionId={session_id} section={section}/>;
}
