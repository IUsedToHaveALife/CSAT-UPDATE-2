import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { normalizeParentPhone, parentPhoneSchema, isSameOrigin } from '@/lib/parents';
import { accountRemoval } from '@/lib/account-removal';

const studentIds = z.array(z.string().uuid()).refine(ids => new Set(ids).size === ids.length);
const reason=z.string().trim().min(1).max(300);
const contactLink = z.union([z.literal(''),z.url({protocol:/^https?$/}).max(2000)]).optional();
const inputSchema = z.discriminatedUnion('action', [
  z.object({action:z.literal('preference'),student:z.uuid(),revision:z.number().int().positive(),skip:z.boolean()}),
  z.object({action:z.literal('move'),parentId:z.uuid(),target:z.uuid(),student:z.uuid(),revision:z.number().int().positive(),targetRevision:z.number().int().positive(),reason}),
  z.object({action:z.literal('newChild'),parentId:z.uuid(),name:z.string().trim().min(2).max(200),birth:z.iso.date(),revision:z.number().int().positive(),reason}),
  z.object({ action: z.literal('create'), reason, name: z.string().trim().min(1).max(150), phone: parentPhoneSchema, contactLink, studentIds: studentIds.min(1) }),
  z.object({ action: z.literal('update'), reason, parentId: z.string().uuid(), name: z.string().trim().min(1).max(150), studentIds, phone: parentPhoneSchema, contactLink, revision: z.number().int().positive(), active: z.boolean() }),
]);
const response = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

export async function GET(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user || user.app_metadata?.role !== 'admin') return response({ error: 'Không có quyền truy cập.' }, 403);
  const params = new URL(request.url).searchParams;
  if (params.get('view') === 'provisioning') {
    const result = await supabase.rpc('parent_contact_candidates');
    return result.error ? response({ error: 'Chưa đọc được danh sách liên hệ.' }, 503) : response({ rows: result.data });
  }
  const query = (params.get('q') || '').trim().slice(0, 150);
  if (params.get('view') === 'google') {
    const result = await supabase.rpc('admin_parent_google_candidates', { p_email: query });
    return result.error ? response({ error: 'Chưa tìm được tài khoản.' }, 503) : response({ users: result.data });
  }
  const normalized = normalizeParentPhone(query);
  const escaped = query.replace(/[\\%_]/g, '\\$&');
  if (params.get('view') === 'students') {
    let search = supabase.from('students').select('student_id, name, parent_number, date_of_birth, class_students(status,classes(name,status)), parent_student_links(parent_id)').eq('is_deleted', false).eq('parent_opt_out',false).order('name').limit(20);
    if (normalized) search = search.ilike('parent_number', '%' + normalized + '%');
    else if (query) search = search.ilike(/^\d+$/.test(query) ? 'parent_number' : 'name', `%${escaped}%`);
    const { data, error } = await search;
    return error ? response({ error: 'Không tải được danh sách học sinh.' }, 500) : response({ students: data });
  }
  const page = Math.max(0, Math.min(10000, Number.parseInt(params.get('page') || '0', 10) || 0));
  let search = supabase.from('parent_accounts')
    .select('parent_id, display_name, contact_link, phone, active, revision, parent_identity_links(auth_uid,state,revision), parent_student_links(student_id, students(name, parent_link, date_of_birth, class_students(status,classes(name,status))))', { count: 'exact' })
    .order('display_name').order('parent_id').range(page * 25, page * 25 + 24);
  if (params.get('view') === 'phone') {
    if (!normalized) return response({ error: 'Số điện thoại không hợp lệ.' }, 400);
    search = search.eq('phone', normalized);
  } else if (params.get('view') === 'account') {
    if (!z.uuid().safeParse(query).success) return response({ error: 'Mã hồ sơ không hợp lệ.' }, 400);
    search = search.eq('parent_id', query);
  } else if (normalized) search = search.eq('phone', normalized);
  else if (query) search = search.ilike(/^[+\d\s]+$/.test(query) ? 'phone' : 'display_name', `%${/^[+\d\s]+$/.test(query) ? query.replace(/\s/g, '').replace(/^(?:\+84|0084)/, '0') : escaped}%`);
  const { data, error, count } = await search;
  if (!error && data?.length) {
    const details = await supabase.rpc('admin_parent_link_details', { p_parents: data.map(p => p.parent_id) });
    if (details.error) return response({ error: 'Chưa đọc được trạng thái liên kết. Vui lòng thử lại.' }, 503);
    // Accommodate a pre-57 single link while rolling out the new directory.
    return response({ parents: data.map(p => ({ ...p,
      parent_identity_links: Array.isArray(p.parent_identity_links) ? p.parent_identity_links[0] ?? null : p.parent_identity_links,
      parent_student_links: Array.isArray(p.parent_student_links) ? p.parent_student_links : p.parent_student_links ? [p.parent_student_links] : [],
      link_details: details.data?.[p.parent_id] ?? null,
    })), total: count || 0 });
  }
  return error ? response({ error: 'Chưa tải được tài khoản phụ huynh. Kiểm tra migration 20260906_03 đã được áp dụng.' }, 503)
    : response({ parents: data, total: count || 0 });
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return response({ error: 'Yêu cầu không hợp lệ.' }, 403);
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user || user.app_metadata?.role !== 'admin') return response({ error: 'Không có quyền truy cập.' }, 403);
  const body = await request.json().catch(() => null);
  const removal = await accountRemoval(supabase, 'parent', body);
  if (removal) return removal;
  const parsed = inputSchema.safeParse(body);
  if (!parsed.success) return response({ error: parsed.error.issues[0].message }, 400);
  const input = parsed.data;
  if(input.action==='preference'){
    const {error}=await supabase.rpc('admin_parent_preference',{p_student:input.student,p_revision:input.revision,p_skip:input.skip});
    return error ? response({error:'Chưa cập nhật được. Tải lại để kiểm tra liên kết.'},409) : response({ok:true});
  }
  const {error}=input.action==='move'?await supabase.rpc('admin_move_child',{
    p_from:input.parentId,p_to:input.target,p_student:input.student,p_from_revision:input.revision,p_to_revision:input.targetRevision,p_reason:input.reason
  }):input.action==='newChild'?await supabase.rpc('admin_new_child',{
    p_parent:input.parentId,p_revision:input.revision,p_name:input.name,p_birth:input.birth,p_reason:input.reason
  }):await supabase.rpc(input.contactLink===undefined?'admin_save_family':'admin_save_family_contact', {
    ...(input.contactLink===undefined?{}:{p_link:input.contactLink}),
    p_parent_id: input.action === 'update' ? input.parentId : null, p_display_name: input.name,
    p_phone: input.phone, p_students: input.studentIds, p_reason:input.reason, p_active: input.action === 'update' ? input.active : true,
    p_revision: input.action === 'update' ? input.revision : null,
  });
  if (error) {
    if (error.code === '40001') return response({ conflict: 'revision', error: 'Hồ sơ đã thay đổi. Tải lại trước khi lưu.' }, 409);
    if (error.code === '23505') return response({ error: 'Số điện thoại hoặc học sinh đã có liên kết. Hãy chỉnh sửa hồ sơ hiện có.' }, 409);
    if (['PGRST202', '42883', '42P01', '42703'].includes(error.code)) return response({ error: 'Chưa cập nhật database quản lý liên kết.' }, 503);
    if (input.action === 'newChild' && error.code === '22023') return response({ error: 'Kiểm tra ngày sinh và hồ sơ trùng tên, ngày sinh trong gia đình.' }, 400);
    return response({ error: 'Chưa lưu được phụ huynh. Kiểm tra danh sách học sinh đã chọn.' }, 400);
  }
  return response({ message: input.action==='newChild'?'Đã tạo và liên kết học sinh. Chọn hồ sơ này khi xếp lớp.':input.action === 'create' ? 'Đã lưu hồ sơ. Phụ huynh đăng nhập Google và nhập số điện thoại để liên kết.' : 'Đã cập nhật quyền tra cứu.' });
}
