'use client';
import { Suspense } from 'react';
import { useParams } from 'next/navigation';
import { TeachingAdmin } from '@/features/classes/components/TeachingAdmin';
import { ClassDetail } from '@/features/classes/components/ClassDetail';
import { localOJ } from '@/components/oj/AdminLinks';

export default function ClassDetailPage() {
  const { id } = useParams<{ id: string }>();
  return (
    <Suspense fallback={<p>Đang tải lớp học…</p>}>
      {localOJ ? <TeachingAdmin key={id} page="classes" id={id} /> : <ClassDetail key={id} classId={id} />}
    </Suspense>
  );
}
