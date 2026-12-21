import { createClient } from '@/lib/supabase/server';
import { CLASS_PROGRAMS, classProgramTags, classCodesMatchingTags } from '@/lib/class-programs';

export async function getClasses(params: {
  page?: number;
  limit?: number;
  search?: string;
  status?: string;
  classType?: string;
}) {
  const supabase = await createClient();
  const page = params.page || 1;
  const limit = params.limit || 20;
  
  let query = supabase.from('class_current_state').select('*, tutors(name)', { count: 'exact' });

  if (params.status && params.status !== 'Tất cả') {
    query = query.eq('status', params.status);
  }
  
  if (params.classType && params.classType !== 'Tất cả') {
    const tags = classProgramTags(params.classType);
    query = tags.length ? query.in('program_code', classCodesMatchingTags(tags))
      : Object.hasOwn(CLASS_PROGRAMS, params.classType) ? query.eq('program_code', params.classType)
      : query.eq('class_type', params.classType);
  }
  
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

  return { data, count: count || 0 };
}
