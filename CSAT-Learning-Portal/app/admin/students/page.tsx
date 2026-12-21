import { Suspense } from 'react';
import { createClient } from '@/lib/supabase/server';
import { StudentsClient } from './StudentsClient';
import StudentsLoading from './loading';
import type { Student } from '@/types/database';

export const dynamic = 'force-dynamic';

const ITEMS_PER_PAGE = 20;

interface PageProps {
  searchParams: Promise<{ page?: string; search?: string; status?: string; fee?: string; view?: string }>;
}

export default async function StudentsPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const currentPage = Math.max(1, parseInt(params.page || '1', 10));
  const searchTerm = params.search || '';
  const archived = params.view === 'archived';
  const statusFilter = params.status || (archived ? 'Tất cả' : 'Đang học');
  const feeFilter = params.fee || 'Tất cả';

  const supabase = await createClient();

  // Xây dựng query tùy theo bộ lọc
  let query;
  if (feeFilter === 'Chưa nộp học phí') {
    query = supabase
      .from('students')
      .select('*, payments!inner(status)', { count: 'exact' })
      .eq('is_deleted', archived)
      .eq('payments.status', 'unpaid');
  } else {
    query = supabase
      .from('students')
      .select('*', { count: 'exact' })
      .eq('is_deleted', archived);
  }

  if (statusFilter !== 'Tất cả') {
    query = query.eq('status', statusFilter);
  }

  if (searchTerm) {
    query = query.or(`name.ilike.%${searchTerm}%,parent_number.ilike.%${searchTerm}%,student_contact.ilike.%${searchTerm}%,province.ilike.%${searchTerm}%`);
  }

  const { data, count, error } = await query
    .order('name', { ascending: true })
    .order('student_id', { ascending: true })
    .range((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE - 1);

  if (error) {
    console.error('Error fetching students:', error);
  }

  const totalStudents = count ?? 0;
  const totalPages = Math.ceil(totalStudents / ITEMS_PER_PAGE) || 1;

  return (
    // Bắt buộc wrap Suspense vì StudentsClient dùng useSearchParams()
    <Suspense fallback={<StudentsLoading />}>
      <StudentsClient
        initialStudents={(data ?? []) as Student[]}
        totalStudents={totalStudents}
        totalPages={totalPages}
        currentPage={currentPage}
        searchTerm={searchTerm}
        statusFilter={statusFilter}
        feeFilter={feeFilter}
      />
    </Suspense>
  );
}
