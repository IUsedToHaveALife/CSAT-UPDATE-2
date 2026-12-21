'use client';
import { useParams, useSearchParams } from 'next/navigation';
import { StudentDetailView } from '@/features/students/components/StudentDetailView';

export default function TutorStudentPage() {
  const { id } = useParams<{ id: string }>();
  const fromClass = useSearchParams().get('fromClass');
  return <StudentDetailView fromClass={fromClass && /^[0-9a-f-]{36}$/i.test(fromClass) ? fromClass : undefined} studentId={id} scope="tutor" />;
}
