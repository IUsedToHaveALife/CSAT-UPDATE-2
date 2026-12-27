'use client';
import { StudentAdmin } from '@/features/students/components/StudentAdmin';
import { useParams } from 'next/navigation';

export default function AdminStudentPage() {
  const { id } = useParams<{ id: string }>();
  return <StudentAdmin key={id} studentId={id} />;
}
