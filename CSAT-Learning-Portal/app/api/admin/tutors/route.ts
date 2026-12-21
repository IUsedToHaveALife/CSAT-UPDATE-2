import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/service';
import { z } from 'zod';
import { isSameOrigin } from '@/lib/parents';
import { accountRemoval } from '@/lib/account-removal';
import { businessSession } from '@/lib/business-api';

const createTutorSchema = z.object({
  action: z.literal('create'),
  name: z.string().min(2, "Tên gia sư phải có ít nhất 2 ký tự"),
  email: z.string().email("Email không hợp lệ"),
  phone: z.string().regex(/^(0|\+84)[35789][0-9]{8}$/, "Số điện thoại không hợp lệ"),
});

const tutorActionSchema = createTutorSchema;

/**
 * API Quản lý Gia sư (Admin Only)
 * Sử dụng Service Role để bypass RLS và quản lý Auth Users
 */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return NextResponse.json({ error: 'Nguồn yêu cầu không hợp lệ.' }, { status: 403 });
  try {
    const session = await businessSession('admin', request);
    if (session.response) return session.response;

    const body = await request.json();
    const removal = await accountRemoval(session.supabase, 'tutor', body);
    if (removal) return removal;
    const parsed = tutorActionSchema.safeParse(body);
    
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 });
    }

    const adminClient = createAdminClient();

    // HÀNH ĐỘNG: TẠO MỚI GIA SƯ
    if (parsed.data.action === 'create') {
      const { name, email, phone } = parsed.data;

      // Bước A: Tạo tài khoản Auth cho Gia sư (Mật khẩu là SĐT)
      const { data: authData, error: authError } = await adminClient.auth.admin.createUser({
        email: email, 
        password: phone,
        email_confirm: true,
        user_metadata: { name: name, phone: phone },
        app_metadata: { role: 'tutor' },
      });

      if (authError) throw authError;

      // Bước B: Lưu vào bảng tutors trong DB
      const { data: tutorData, error: dbError } = await adminClient
        .from('tutors')
        .insert([{ 
          auth_uid: authData.user.id, 
          name, 
          email: email,
          // phone không lưu vào DB — chỉ dùng làm mật khẩu khởi tạo trong Supabase Auth
          status: 'active' 
        }])
        .select()
        .single();

      if (dbError) {
        // A timeout may hide a committed insert. Keep Auth for reconciliation;
        // deleting here could orphan a real tutor or destroy an active account.
        return NextResponse.json({ error: 'Tài khoản đã được tạo nhưng chưa xác nhận được hồ sơ. Cần đối soát trước khi tạo lại.' }, { status: 503 });
      }

      return NextResponse.json({ message: 'Tạo gia sư thành công', data: tutorData });
    }

    return NextResponse.json({ error: 'Hành động không hợp lệ' }, { status: 400 });

  } catch {
    return NextResponse.json({ error: 'Chưa hoàn tất thao tác tài khoản. Kiểm tra hồ sơ hiện có trước khi thử lại.' }, { status: 500 });
  }
}
