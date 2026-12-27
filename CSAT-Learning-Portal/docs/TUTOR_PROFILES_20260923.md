# Hồ sơ và avatar gia sư

Tài liệu này sở hữu hồ sơ và vòng đời avatar, không phải danh sách hồ sơ hiện có. Đợt nhập 04/11 đã bị thay bởi làm mới 09/11; không nhập lại gói cũ hoặc tạo Auth để khớp danh sách lịch sử. [Trạng thái theo môi trường](PROJECT_STATUS.md), [bảo trì dữ liệu](../database/README.md#bảo-trì-và-dữ-liệu-lịch-sử).

## Nội dung và vận hành

Trên UPDATE 2 local, gia sư hoạt động sửa hồ sơ của mình tại `/tutor/profile`. Admin cập nhật hồ sơ và liên hệ tại `/admin/tutors/[id]`. Lưu có hiệu lực ngay. Phụ huynh xem họ tên, ảnh, trường THPT, niên khóa, đại học, ngành và thành tích theo lớp của con sau khi tải lại. Ẩn mục trống. Thành tích gồm cả chứng chỉ, mỗi dòng một mục, tổng cộng tối đa 4.001 ký tự.

Migration 85 chuyển dữ liệu sau 84. Sao lưu trước khi chuyển. Giá trị nền mặc định không xác nhận trường đã học. Đối soát các mô tả không khớp tên trường và mức dạy ngoài danh sách trước khi chuyển. Không công bố liên hệ hay lịch rảnh. RPC tutor_profile_detail và save_tutor_profile dùng phiên cá nhân hoặc Admin. Thông tin phân công nằm trong csat_internal.tutor_work với phiên bản riêng. Admin local dùng cùng bảng qua teaching.cjs.

Khi có xung đột, biểu mẫu khóa lưu và nhắc người dùng sao chép phần cần giữ trước khi tải lại trang.

## Database và Storage

Schema22/31 đã áp Supabase hiện tại03/11 cùng dependency19/21/29/30/32; không chạy lại. Ngày04/11 đã tạo bucket/policy avatar riêng và nhập10 hồ sơ/ảnh; SQL/RPC/Storage/public URL được kiểm trong đợt maintenance. Chưa nghiệm thu UI upload/thay/gỡ qua phiên gia sư thật; không coi thao tác import là nghiệm thu mọi luồng UI.

Migration `20260923_22_tutor_profiles.sql` sau 21; không sửa migration cũ. Mở rộng tutor_public_profiles, RPC save_tutor_profile kiểm tra quyền và phiên bản, giữ audit_business_write, mở rộng JSON parent_learning_portal nhưng giữ chữ ký. Đường ghi profile cũ của admin_learning_settings bị chặn để tránh bỏ qua revision.

`tutor_avatar_assets` lưu trạng thái pending → ready → attached → retired → deleting. Bản ghi được tạo trước upload. Nếu kết quả lưu RPC không chắc chắn, tuyệt đối không xóa ảnh vừa tải: có thể database đã commit. Tệp chưa gắn quá 24 giờ được công cụ cleanup xử lý qua RPC claim; trạng thái deleting không được gắn lại. Ảnh đang được hồ sơ tham chiếu luôn bị loại khỏi cleanup. Khi đổi/gỡ ảnh thành công, ứng dụng thử dọn ảnh retired ngay. Lỗi Storage hoặc xóa registry để lại việc dọn cho lần sau.

Bucket `tutor-avatars` public, chỉ lưu WebP đã xử lý, tối đa 204.800 byte/tệp. Input JPG/PNG/WebP tối đa 3 MiB, 20 megapixel; máy chủ kiểm tra format thật, từ chối ảnh động, tự xoay, cắt giữa 512 × 512 và bỏ metadata. Ảnh được xử lý bằng Sharp; phiên bản được khóa trong package.json/lockfile. Public URL có tên ngẫu nhiên và cache dài; thay ảnh tạo URL mới. Người đã tải ảnh có thể giữ bản sao sau khi gỡ. Không dùng dịch vụ biến đổi ảnh trả phí của Supabase.

## Quy trình kiểm thử và phát hành

Thao tác nhập ảnh lịch sử không thay thế nghiệm thu UI bằng tài khoản thật. Các bước dưới áp dụng cho lần phát hành/chỉnh Storage tiếp theo; không chạy lại setup hoặc nhập trùng chỉ vì tài liệu có checklist.

1. Kiểm tra migration thực tế và usage Supabase Storage/egress. Sao lưu theo runbook hiện tại, có bản sao tệp Storage riêng khi đã sử dụng (backup database không chứa byte ảnh).
2. Trên môi trường thử được phép, áp dụng các migration còn thiếu theo phụ thuộc 19 → 21 → 22 và kiểm tương thích với 23–27 nếu đã có; chạy `database/verification/20260923_tutor_profiles.sql`. invalid_avatar_links phải bằng 0; anon_may_write và authenticated_may_cleanup phải false.
3. Chạy riêng `database/verification/20260923_tutor_avatar_storage_setup.sql` trên Supabase thử. File này CÓ THAY ĐỔI: tạo bucket và restrictive policies chặn ghi trực tiếp từ anon/authenticated, không đổi quyền bucket khác. Nếu bucket đã có cấu hình khác, script dừng để đối chiếu. Không đưa script này vào migration PostgreSQL thường vì môi trường test không có Storage.
4. Cấu hình Vercel đúng môi trường: NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY và SUPABASE_SERVICE_ROLE_KEY. Service key chỉ ở máy chủ. Không thêm secret mới, không cần Resend hoặc cron. Tuyệt đối không dùng database/bucket production cho Preview kiểm thử ghi.
5. Deploy thử, tải một ảnh giả qua form; kiểm tra tệp thực đúng WebP 512 × 512, public URL tải được, anon/tutor không upload trực tiếp được, tutor không sửa người khác được. Thử thay/gỡ ảnh và lỗi lưu; kiểm tra registry và cleanup trên dữ liệu giả. Xóa dữ liệu thử bằng luồng quản trị được phép.
6. Trình kết quả trước khi xin phép migration, bucket và deploy production. Deploy sau migration; client cũ đọc các trường cũ vẫn tương thích. Nếu cần rollback app, giữ migration và bucket; chức năng profile cũ sẽ yêu cầu mở giao diện mới, không phục hồi đường ghi không kiểm tra phiên bản.

## Dọn tệp theo yêu cầu

Cấp biến môi trường bằng công cụ quản lý secret hiện có, không đưa khóa lên dòng lệnh/log. Script mặc định chỉ đọc:

```sh
node scripts/tutor-avatar-cleanup.cjs
```

Sau khi xem số lượng và được phép trên môi trường đích:

```sh
node scripts/tutor-avatar-cleanup.cjs --apply --project=<hostname-Supabase-chính-xác>
```

Mỗi lượt tối đa 500 tệp, chỉ ghi số lượng tổng hợp. Nếu còn nhiều tệp, chạy lại. Dùng Storage API để xóa byte ảnh, không xóa trực tiếp storage.objects. Không thêm lịch cron.

## Kiểm thử

- `node --test database/tests/*.test.cjs`: migration, quyền, history, ảnh, lỗi API, concurrency và backup/restore PostgreSQL.
- `node scripts/run-tutor-profile-ui.cjs`: Chỉ chạy với parent.cjs khởi động bằng CSAT_PROFILE_TEST=disposable và dữ liệu giả. Máy chủ này không ghi checkpoint. Khởi động lại không có biến đó sau khi thử.
- TypeScript, lint và production build.


Nghiệm thu Storage thực cần môi trường Supabase thử và quyền tạo bucket/upload. Kiểm thử giả lập không thay thế bước đó.

## Trạng thái

Mã và fixture có sẵn; Supabase Storage thật, schema/bucket production còn chờ theo [PROJECT_STATUS](PROJECT_STATUS.md). Kiểm thử giả lập không chứng minh upload thật hoặc khả năng phục hồi; không bật luồng này chỉ vì build đạt.
