import { createClient } from '@/lib/supabase/server';


export async function getClasses(params: {
  page?: number;
  limit?: number;
  search?: string;
  status?: string;
  classType?: string; program?:string;
}) {
  const supabase = await createClient();
  const page = params.page || 1;
  const limit = params.limit || 20;
  
  let query = supabase.from('class_current_state').select('*, tutors(name)', { count: 'exact' });

  if (params.status && params.status !== 'Tất cả') {
    query = query.eq('status', params.status);
  }
  
  if (params.classType && params.classType !== 'Tất cả') {
    query = query.eq('class_type',params.classType);
  }
  if(params.program)query=query.eq('program_code',params.program);
  if (params.search?.trim()) {
    const search = params.search.trim().replace(/[\\%_]/g, '\\$&');
    query = query.ilike('name', `%${search}%`);
  }

  const { data, count, error } = await query
    .order('created_at', { ascending: false })
    .order('class_id', { ascending: true })
    .range((page - 1) * limit, page * limit - 1);

  if (error) {
    console.error('Lỗi khi lấy danh sách lớp:', error);
    return { data: [], count: 0 };
  }

  if (!data?.length) return { data: [], count: count || 0 };
  const { data: weeks, error: weekError } = await supabase.rpc('admin_class_weeks', {
    p_rooms: data.map(c => c.class_id),
  });
  if (weekError) console.error('Lỗi khi lấy lịch cố định:', weekError);
  return {
    data: data.map(c => ({ ...c, fixedWeek: weekError ? undefined : weeks?.[c.class_id] ?? null })),
    count: count || 0,
  };
}
