'use client';
import { useParams } from 'next/navigation';
import { StudentDetailView } from '@/features/students/components/StudentDetailView';

export default function TutorStudentPage() {
  const { id } = useParams<{ id: string }>();
  return <StudentDetailView studentId={id} scope="tutor" />;
}
