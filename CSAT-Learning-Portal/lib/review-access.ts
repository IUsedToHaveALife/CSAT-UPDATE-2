import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export const json = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } });

export function databaseError(error: { code?: string }) {
  if (['PGRST202', 'PGRST204', '42703', '42883'].includes(error.code || '')) {
    return json({ error: 'Chức năng nhận xét đang chờ cập nhật hệ thống. Nội dung đang nhập được giữ lại; vui lòng thử lại sau.', code: 'REVIEW_SCHEMA_NOT_READY' }, 503);
  }
  if (error.code === '40001') return json({ error: 'Bản nháp đã được cập nhật ở một phiên khác. Nội dung đang nhập được giữ lại; mở lại bản nháp để đối chiếu trước khi lưu.' }, 409);
  if (error.code === '23505') return json({ error: 'Nhận xét này đã được gửi. Vui lòng tải lại lịch sử để kiểm tra trước khi tạo nhận xét mới.' }, 409);
  if (error.code === '42501') return json({ error: 'Bạn không còn quyền nhận xét học sinh trong lớp này.' }, 403);
  if (['23514', '22023', '23503'].includes(error.code || '')) return json({ error: 'Kiểm tra lại nội dung, kỳ nhận xét và buổi học. Chỉ nhận xét sau khi buổi học đã kết thúc.' }, 400);
  return json({ error: 'Chưa lưu được nhận xét. Vui lòng thử lại; nội dung đang nhập được giữ nguyên.' }, 500);
}

export async function authorize(classId: string, studentId: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { response: json({ error: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.' }, 401) };
  if (user.app_metadata?.role !== 'tutor') return { response: json({ error: 'Cần quyền gia sư.' }, 403) };
  const { data: tutor, error: tutorError } = await supabase.from('tutors').select('tutor_id')
    .eq('auth_uid', user.id).eq('status', 'active').not('is_deleted', 'is', true).maybeSingle();
  if (tutorError) return { response: databaseError(tutorError) };
  if (!tutor) return { response: json({ error: 'Tài khoản chưa có quyền gia sư đang hoạt động.' }, 403) };
  const { data: classInfo, error: classError } = await supabase.from('class_current_state').select('class_id,name,class_type')
    .eq('class_id', classId).eq('tutor_id', tutor.tutor_id).maybeSingle();
  if (classError) return { response: databaseError(classError) };
  if (!classInfo) return { response: json({ error: 'Lớp học không thuộc quyền phụ trách của bạn.' }, 403) };
  const { data: enrollment, error: enrollmentError } = await supabase.from('class_students_current').select('student_id')
    .eq('class_id', classId).eq('student_id', studentId).eq('status', 'active').maybeSingle();
  if (enrollmentError) return { response: databaseError(enrollmentError) };
  if (!enrollment) return { response: json({ error: 'Học sinh không còn trong danh sách đang học của lớp.' }, 403) };
  const { data: student, error: studentError } = await supabase.from('students').select('student_id,name')
    .eq('student_id', studentId).not('is_deleted', 'is', true).maybeSingle();
  if (studentError) return { response: databaseError(studentError) };
  if (!student) return { response: json({ error: 'Không tìm thấy học sinh đang được quản lý.' }, 403) };
  return { supabase, tutor, classInfo, student, actorId:user.id };
}
