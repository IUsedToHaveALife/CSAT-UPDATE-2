# Database: phiên bản, kiểm chứng và bảo trì

Nguồn schema/dependency là SQL trong `migrations/`. Lần kiểm production ngày **30/11/2026** ghi nhận 39 phiên bản, mới nhất **20261130_45**. [Hiện trạng theo môi trường](../docs/PROJECT_STATUS.md).

| Nhóm | Nguồn hiện hành |
|---|---|
| Học phí, snapshot và ledger | [Học phí](../docs/BILLING_LOGIC.md), [nền kế toán](ACCOUNTING_UPGRADE.md) |
| Google, một phụ huynh/một con, lưu trữ/xóa | [Danh tính/database](../docs/PARENT_IDENTITY_DATABASE_DESIGN.md), migrations 30/33/35 |
| OJ accounts/grants | [Bàn giao OJ](../docs/CSATOJ_INTEGRATION.md), migration 32; không dùng bindings 28 để dựng mới |
| Đơn và email | [Runbook email](../docs/EMAIL_VERCEL_SETUP_20260914.md), migrations 24/34/36/37/45 |
| Chương trình và quyền lớp | [Backend](../docs/BACKEND_COMPLETION.md), migrations 38–42; V2/phối A/B/C, E riêng, K chọn nguồn/nội dung riêng |
| Đọc hồ sơ học sinh cho gia sư | Migration [43](migrations/20261114_43_student_detail.sql), sau 42; `student_detail(uuid)` kiểm phân công hiện hành, không đổi RLS/quyền ghi hoặc dữ liệu nghiệp vụ |

## Kiểm tra phiên bản

Registry của Portal bắt đầu từ 05. Kiểm phiên bản trên đúng database trước khi nâng cấp.

```sql
SELECT version FROM csat_internal.schema_migrations ORDER BY version;
```

## Bản đồ các nhóm migration

| Phiên bản | Trách nhiệm |
|---|---|
| 01–04 | Quyền, tài khoản/lookup phụ huynh, nhận xét/tag |
| 05–10 | Giữ lịch sử, chốt sổ atomic, workflow lớp, read models/báo cáo, đồng bộ schema |
| 11–15 | Cổng học tập, template, workflow tháng, import phụ huynh, lịch sử nhận xét |
| 16–17 | Chuẩn hóa số điện thoại và chương trình mặc định khi tạo lớp |
| 18 | Yêu cầu tư vấn + outbox |
| 19 | Vận hành email và reconcile |
| 20 | Khung A/B/C/D đã duyệt, snapshot và chuyển các lớp hiện có |
| 21 | Hoàn thiện email + phí từng buổi trong JSON phụ huynh; MAIL-01/02 được sửa tiếp ở 37 |
| 22 | Hồ sơ/avatar gia sư, revision, quyền, audit, JSON phụ huynh |
| 23 | Aggregate số buổi completed của lớp cho chỉ báo chặng phụ huynh; cần 20 |
| 24 | Đăng ký intake v2 không tạo outbox/email; lịch sử trạng thái có revision; cần 18 |
| 25 | Mã A/B/AB/C/E/PREVOI/K, lịch sử phân loại; giữ tên/giáo án/học phí; cần 23 |
| 26 | Nền Auth phụ huynh/rate limit/provisioning lịch sử; cần 23; luồng Auth được 27 thay thế |
| 27 | Tra cứu phụ huynh bằng số, thu hồi lookup/RPC Auth cũ, chống spam chung với staff; cần 26. Luồng lịch sử đã bị 30/33 thay thế; không dùng cho đăng nhập hiện hành |
| 28 | OJ metadata/bindings cũ, cần27; chưa chứa grant exchange mới |
| 29 | Nâng budget định danh login, cần27; độc lập28 |
| 30 | Google parent identity một–một, contact/student RPC, revision/audit, retire lookup; cần29 |
| 31 | Certificates và tutor receipts; cần22 và30 |
| 32 | OJ accounts/grants, operation/receipt, quota, server context; cần31 |
| 33 | Tách quyền admin/gia sư/Google phụ huynh, bảo vệ RPC và RLS; cần 32 |
| 34 | Chấp nhận URL đăng ký tiếng Anh và URL cũ; cần 24 |
| 35 | Lưu trữ/xóa hoàn toàn học sinh/gia sư/phụ huynh; operation Auth/Storage và dọn dữ liệu riêng có audit; cần 34 |
| 36 | Hàng đợi thông báo nguyên tử cho đơn mới, ba Gmail, marker tách legacy và RPC worker service-only; cần 19/34/35 |
| 37 | Mẫu HTML/văn bản/logo csat-mark, receipt riêng, nhắc gia sư theo lớp và sửa retry/digest; cần 36 |
| 38 | Quyền hồ sơ hiện hành/nhận xét công bố, ACL avatar, hóa đơn từ đính chính và kiểm tiền hữu hạn; cần 37 |
| 39 | Bỏ V1 sau làm mới, chặn nếu còn tham chiếu, giữ V2/default và bất biến template; cần38 |
| 40 | AB/AC/BC/ABC, E riêng, K nguồn A/B/C hoặc riêng; snapshot nguồn V2 trong giáo án lớp; cần39 |
| 41 | Chặn đổi lớp còn nguồn A/B/C sang E, giữ nguyên nội dung khi đổi phân loại; cần40 |
| 42 | Gia sư tạo học sinh mới trong lớp, gia hạn kèm lịch và đổi loại; không mở danh sách tổng/quyền tài chính khác; cần41 |
| 43 | Hồ sơ và lịch sử học sinh, chỉ đọc cho gia sư có phân công hiện hành. Cần 42 |
| 45 | Admin chặn nguồn đơn theo mã HMAC trong 24 giờ hoặc 7 ngày. Cần registry ở 43. Migration 44 đã rút |
| 46 | Phân nhóm contest, bảo toàn ID cũ. Cần phiên bản 45 |
| 47 | Nhận xét theo kỳ, tóm tắt và hoạt động 14 ngày |
| 48 | Lịch, lý do vắng, chính sách tính phí mới và chi thù lao |
| 49 | Kiến thức, mục tiêu thi, buổi sắp tới và lịch sử đánh giá. Xem [hướng dẫn](../docs/GDG_PORTAL.md) |
| 50 | Thứ tự chủ đề, điểm quan sát, kho đề đã duyệt, điều kiện nhiều kiến thức và mốc điểm thi |
| 51 | Danh sách học sinh của buổi cho bảng điểm theo quyền nhân sự |
| 52 | Ngày thực chi và ghi chú của phiếu chi thù lao |

## Khởi tạo database thử mới

Mỗi thành viên tự quản lý database local của mình. Từ thư mục repo, dùng Node.js 24 để tạo gói SQL cho bản mã đang kiểm thử.

```sh
npm run db:bundle:testing
```

Tệp `scratch/testing-schema.sql` nằm ngoài Git. Gói gồm [baseline đến 10](CSAT_master_schema.sql), các migration 11–27, 29–43 và 45–52 theo thứ tự. Migration 28 thuộc bộ kết nối OJ cũ. Gói giữ transaction của từng migration và các cấu hình, giáo trình khởi tạo sẵn.

1. Chuẩn bị một Supabase local **mới và riêng**, có Auth và các role chuẩn, chưa có bảng ứng dụng hoặc người dùng. Với Supabase CLI và Docker, chạy `supabase init` rồi `supabase start` trong một thư mục trống ngoài repo. Ghi nhận cổng database local. [Hướng dẫn Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started).
2. Từ thư mục repo, chạy lệnh dưới bằng `psql`. Thay cổng nếu CLI cấp cổng khác và dùng mật khẩu local khi được hỏi.

   ```sh
   psql -X -h 127.0.0.1 -p 54322 -U postgres -d postgres -f scratch/testing-schema.sql
   ```

3. Kết quả cuối có **47 phiên bản**, dòng cuối `20261220_53`. Nếu một migration lỗi, psql dừng tại đó. Các transaction trước đó có thể đã commit. Sửa nguyên nhân và dùng một database thử trống khác để dựng lại.
4. Khi chạy Portal, điền URL và key **local** vào `.env.development.local` theo [mẫu](../.env.example). Giữ gửi thư tắt, dùng tài khoản và hồ sơ giả. Để thử avatar, cấu hình riêng [bucket và policy](verification/20260923_tutor_avatar_storage_setup.sql) trên cùng môi trường local.

Bộ test tự động dùng fixture. Sau khi cài dependency theo README gốc, chạy `npm run test:db` để kiểm tra database và API.

## Kiểm chứng và maintenance

Luồng lưu đơn dùng 18/24/34/45 và hàng đợi email dùng 36–37. Chương trình dùng 23/25, Google và phân quyền dùng 30/33, hồ sơ gia sư/thu tiền/OJ dùng 31/32 cùng các dependency. Phần nghiệm thu đã thực hiện theo từng môi trường nằm trong [PROJECT_STATUS](../docs/PROJECT_STATUS.md).

[Preflight](verification/20261012_backend_preflight.sql) và [postflight](verification/20261012_backend_postflight.sql) đều READ ONLY, trả aggregate/grants/digest, không PII. Lưu kết quả nội bộ; chạy lại preflight sau thay đổi schema để đối chiếu digest lịch sử/nháp/công bố/tài chính. Digest classes bỏ cột program mới, parent_accounts bỏ auth_uid; các phần còn lại phải giữ nguyên khi không có ghi nghiệp vụ. Postflight mô tả hợp đồng tại migration 26. [Kiểm tra lookup](verification/20261014_parent_phone_access.sql) dành cho chuỗi lịch sử ở 27. Với Google từ 30 và quyền ba cổng từ 33, xem [runbook Google](../docs/PORTAL_GOOGLE_GRANTS_ROLLOUT.md) và [ma trận quyền](../docs/PORTAL_ACCESS_AND_ROUTES.md).

- `verification/`: đọc từng file trước khi chạy. Phần lớn là SQL kiểm tra; **`20260923_tutor_avatar_storage_setup.sql` có ghi**, tạo bucket và policy, cần cho phép đúng môi trường.
  Kỳ vọng `registration_outbox_rows=0` của postflight 24/26 chỉ áp dụng trước migration 36. Từ 36, mỗi đơn v2 mới có một dòng thông báo nhân sự trong `consultation_email_outbox`. Từ 37, đơn mới có email hợp lệ còn được xếp thư cảm ơn vào `registration_receipt_outbox` nếu địa chỉ còn trong hạn mức ba thư mỗi 24 giờ. Hai hàng đợi được ghi ngay cả khi cờ gửi đang tắt. Kiểm marker và người nhận theo [runbook email](../docs/EMAIL_VERCEL_SETUP_20260914.md).
- `maintenance/20260923_student_phone_fallback.sql`: thao tác dữ liệu một lần đã dùng, có guard/audit; không phải chính sách tự copy số cho hồ sơ mới và không chạy mặc định khi onboarding.
- `tests/`: dữ liệu giả + kiểm tra quyền/bảo toàn/concurrency. Giữ fixture cũ vì kiểm tra nâng cấp, không xóa vì trông giống schema trùng.
- `upgrade-*.sql`, baseline, seed/tag cũ: có vai trò kiểm thử/khởi tạo/lịch sử; không xóa trước khi xác minh mọi nơi tham chiếu.

Backup, kết quả đối soát có ID/PII, ảnh Storage thật nằm ngoài Git. Backup ứng dụng `public`/`csat_internal` không phải backup đầy đủ Auth/Storage. Không restore đè lên production đang có dữ liệu phát sinh; dùng thay đổi bù được kiểm chứng.

Setup/rollout: [Vercel–Supabase](../docs/SETUP_VERCEL_SUPABASE.md). Hiện trạng/backlog: [PROJECT_STATUS.md](../docs/PROJECT_STATUS.md).

## Bảo trì và dữ liệu lịch sử

- Đợt 04/11 dùng `scripts/portal-reinitialize.cjs` và đợt 09/11 dùng `scripts/portal-fresh-start.cjs` đã kết thúc. Phạm vi 09/11 thay trạng thái nhập mẫu 04/11: giữ admin/dòng gia sư, cấu hình/email và nguồn giáo trình; dọn Auth/dữ liệu vận hành/avatar khác theo quyền riêng. Không xóa tài khoản hoặc lịch sử CSATOJ. Sau đó 39–41 giữ hai nguồn V2, bỏ V1 và lưu snapshot phối nguồn.
- Không chạy lại reset, nhập mẫu hoặc backup/restore chỉ vì còn công cụ. `portal-activity-reset.cjs` chỉ là maintenance lịch sử, `portal-reset.cjs --apply` vẫn bị chặn. Không nối maintenance vào runtime/deploy; thao tác mới phải có đích/phạm vi/ủy quyền riêng, giữ actor/audit và kiểm bảo toàn.
- Các backup đã diễn tập được phục hồi vào PostgreSQL local riêng, không restore đè production. Gói database không chứa byte avatar. Đợt 09/11 không tạo backup mới theo chỉ đạo riêng; lịch/mã hóa/offsite vẫn là backlog, không phải chính sách bỏ backup.
- Migration 16 chuẩn hóa số về dạng nội địa, không tự thêm chữ số hoặc lấy số học sinh thay số phụ huynh. [Verification định dạng](verification/20260911_parent_domestic_phones.sql) là kiểm lịch sử; đăng nhập hiện hành theo Google/claim 30/33.
- Phạm vi/đối soát chi tiết của các đợt đã đóng tra Git và kho nội bộ. Không đưa dump, log, định danh hoặc nhật ký thao tác vào tài liệu phát triển; không xóa SQL/fixture vì trông giống mã trùng.
