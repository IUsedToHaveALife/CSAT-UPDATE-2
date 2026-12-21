# Vận hành Google, CSATOJ grants và quyền nghiệp vụ

Mã và migration 30–34 đã có; trạng thái Supabase/deploy/nghiệm thu thật tại [PROJECT_STATUS](PROJECT_STATUS.md). Không chạy lại reset/SQL hoặc khởi tạo lại provider để tiếp tục công việc.

[Hướng dẫn từng bước](PORTAL_DEPLOYMENT_STEP_BY_STEP.md) sở hữu cấu hình Google/Supabase/Vercel/OJ. [Danh tính/database](PARENT_IDENTITY_DATABASE_DESIGN.md) sở hữu quan hệ, RPC và quyền. Tài liệu này giữ các lưu ý vận hành, không lặp trạng thái từng lượt kiểm.

## Kiểm tra local có thể chạy ngay

Dùng Node.js 24 (`node --version`), cài dependency theo lockfile của root và `database/tests`. Chạy `npm run check:repo`, `npm run test:repo`, `npm run test:db`, `npm run typecheck`, `npm run lint:strict`, `npm run build`. Suite database giới hạn hai file đồng thời để tránh nhiều PGlite/PostgreSQL tranh RAM trên Windows; các ca tranh chấp vẫn chạy nhiều connection thật trong từng test.

`node scripts/run-oj-ui.cjs` mở Edge headless và Next loopback với transport giả, chặn request browser ra ngoài origin kiểm thử; không cần Google hoặc secret thật. Kiểm đổi mã, hạng/thu hồi, không polling, onboarding phone, thu tiền, chứng chỉ và responsive; ảnh/log ở `scratch/oj-ui`, không đưa vào Git/runtime. PostgreSQL native dùng fixture riêng để kiểm concurrent claims/receipts/grants và phục hồi sau reset; không trỏ test vào database thật.

## Thứ tự triển khai và hợp đồng

1. Đọc registry của môi trường đích. Với Supabase thử trống, dựng schema theo [chuỗi migration hiện hành](../database/README.md#khởi-tạo-database-thử-mới). Trong luồng Google/CSATOJ, migration 30 đặt ràng buộc liên kết, 32 quản lý grant và thu hồi các RPC của adapter 28 cũ, 33 tách quyền ba cổng.
2. Migration30 cưỡng chế một parent/một student và tạo `parent_identity_links`. Nhiều–nhiều hiện hữu phải được đối soát hoặc reset đã được duyệt trước30; migration tự dừng thay vì chọn đại một con. `admin_save_student` và `admin_save_parent` đồng bộ số trong transaction, revision/audit; form và API học sinh đều gọi RPC, không dùng service role ghi bảng trực tiếp. API cập nhật học sinh yêu cầu revision. Từ migration 35, admin chọn `archive` hoặc `hard_delete` cho học sinh và gửi `revision`, `requestId`. Cả hai thao tác đều giải phóng số và thu hồi quyền phụ huynh theo [quy trình lưu trữ, xóa hoàn toàn và đối soát](PARENT_IDENTITY_DATABASE_DESIGN.md#lưu-trữ-xóa-hoàn-toàn-và-đối-soát). Import cũ dùng chung khóa claim và unique; bản xem trước chặn số xuất hiện ở nhiều học sinh dù cùng tên phụ huynh. Phone chuẩn trong `parent_accounts` là nguồn quyền; không so đuôi số.
3. `POST /api/parents/auth` kiểm Origin, CAPTCHA và budget rồi bắt đầu Google OAuth qua Supabase SSR/PKCE. `/auth/callback` đổi code, điều hướng theo vai trò: admin/tutor về cổng nhân sự, Google parent về `/parents`; lỗi về `/login?error=google`. Proxy làm mới phiên, logout kết thúc phiên local. Không gán role mới; staff role hiện có vẫn giữ.
4. `POST /api/parents/link` chỉ nhận phone. `claim_parent_phone` kiểm Google/role/trạng thái hiện hành do Auth quản lý, loại nhân sự theo migration33, chuẩn hóa 0/+84/0084, khóa transaction, trả lại liên kết cũ khi cùng chủ. `PHONE_ALREADY_LINKED` trả409, không lộ email/con. `LINK_BLOCKED` không thể tự mở khóa. Parent đọc qua `parent_portal`, chuyên đề và API OJ từ quyền DB hiện hành. Token lookup cũ không còn quyền.
5. Admin đổi/chặn liên kết tại quản lý phụ huynh: email phải thuộc tài khoản đã đăng nhập Google, revision và lý do bắt buộc. Thay Auth UID trong cùng transaction, không hợp nhất/xóa Auth. Trang quản lý hiện đồng thời hiện học sinh, phone, email Google, username/profile/state OJ.
6. Migration31 thêm `certificates`, giữ giá trị khi client cũ không gửi trường. Thành tích/chứng chỉ: mỗi dòng một mục, tối đa2000 ký tự; trường đại học200; giới thiệu2000. Lưu hiển thị ngay qua read model; chỉ admin sửa thông tin nền. Không upload chứng chỉ.
7. Migration31 bổ sung `/tutor/payments` và RPC thu tiền: chỉ chứng từ có billing items, xác định lớp thuộc phân công hiện hành, toàn bộ dư nợ dương. Khóa chung với nghiệp vụ lớp/kế toán; expected balance, request UUID và actor chống trùng. Đổi gia sư thu hồi quyền thu của người cũ, giữ ledger. Admin vẫn chốt, đính chính, hoàn và đảo; parent/admin đọc cùng ledger.
8. Migration32 tách mapping student/organization/contest; grant revision OJ khác local revision. Adapter server-only gọi exchange/receipt/accounts, không gọi bindings/parent-batch. Roster lịch sử và grant peers chỉ có ở service RPC sau xác thực actor, không đưa ra parent browser. Thiếu lịch sử roster hoặc grant làm roster không đầy đủ.

## Cấu hình Google

Theo [Supabase Google](https://supabase.com/docs/guides/auth/social-sign-in/auth-google) và [identity linking](https://supabase.com/docs/guides/auth/auth-identity-linking):

- Google Cloud: OAuth client Web, consent screen và tài khoản thử cho project thử; Authorized redirect URI là callback do Supabase provider hiển thị (`https://<project-ref>.supabase.co/auth/v1/callback`). Client ID/secret nhập trong Supabase Google provider, không đưa vào frontend hoặc repo.
- Supabase: bật Google, Site URL là origin Portal chính xác, Redirect URLs cho `<APP_ORIGIN>/auth/callback`. Preview dùng project thử và URL cụ thể đã cho phép, không wildcard production.
- Vercel: Node24, `APP_ORIGIN`, Supabase URL/anon key và service key server-only; Turnstile site/secret/hostname/action theo [LOGIN_CAPTCHA](LOGIN_CAPTCHA.md). Không thêm CAPTCHA vào bước claim phone.
- Nghiệm thu mới/cũ, hủy callback, code hết hạn, refresh/logout; Google có email trùng Auth admin/gia sư phải giữ role/phân công. Không dùng metadata người dùng tự sửa để cấp vai trò. Google không xác minh phone tự khai; SEC-02 còn mở theo quyết định sản phẩm.

## Cấu hình và vận hành OJ

Đọc docs repo OJ theo thứ tự `PORTAL_HANDOFF.md` → `PORTAL_CONNECTION_API.md` → `PORTAL_ACCOUNT_API.md`. Bật OJ accounts/grants tại môi trường thử theo docs phía OJ. Portal server env: `CSAT_OJ_ENABLED`, `CSAT_OJ_ORIGIN` (HTTPS origin), `CSAT_OJ_INSTANCE_ID`, `CSAT_OJ_READ_KEY`, `CSAT_OJ_MANAGE_KEY` (hai key khác nhau, tối thiểu32 ký tự). Không đặt NEXT_PUBLIC, không dùng global sync key.

Admin chọn student rồi nhập mã43 ký tự từ admin OJ. Portal lưu operation UUIDv4 và SHA256 digest trước HTTP, không lưu mã rõ. Timeout/không rõ kết quả: **Đối soát receipt** cùng UUID;404 chưa khẳng định exchange thất bại. Receipt hết hạn hoặc conflict cần admin đối chiếu OJ rồi dừng thao tác và nhập mã mới. Không tự tăng grant revision. Pending/unavailable không được đọc. Thu hồi grant ở UI OJ; Portal không có endpoint revoke OJ.

Trang **Kết nối CSATOJ** có ba phần độc lập:

| Phần | Cách nhập và điều kiện |
|---|---|
| Tài khoản học sinh | Mã kết nối 43 ký tự do admin OJ cấp; chỉ admin Portal được đổi mã |
| Contest của buổi | Chọn lớp/buổi; tối đa 20 ID số hoặc mã sau `/contest/`, cách nhau bằng dấu phẩy. Tra mã cần học sinh đã liên kết và đã đăng ký/tham gia contest. ID số lưu trực tiếp, chưa kiểm tồn tại từ xa; để trống và lưu để gỡ tất cả |
| Tổ chức của lớp | Admin nhập tên đầy đủ hoặc slug sau `/organization/`; không nhập ID số/URL. Cần học sinh có liên kết OJ đang hoạt động và là thành viên tổ chức |

Tổ chức được đối chiếu qua toàn bộ danh sách membership: ưu tiên slug chính xác, tên không phân biệt hoa thường/khoảng trắng nhưng giữ dấu. Tên trùng yêu cầu slug. Giới hạn 25 trang × 20 mục và 20 giây; thiếu trang, timeout hoặc lỗi đều không ghi và giữ bản nhập. Không có tra cứu toàn OJ. Portal vẫn lưu khóa số nội bộ và revision, giữ liên kết cũ; không cần migration/env mới.

Lưu mapping không tạo tổ chức/contest, thêm thành viên hoặc đăng ký thi. Tổ chức lớp chỉ là thông tin đối chiếu, không quyết định roster/xếp hạng buổi và không hiện phần quản lý cho phụ huynh. Phụ huynh xem contest tại **Kết quả CSATOJ → Kết quả và xếp hạng theo buổi**, theo quyền đọc và điều kiện công bố OJ.

Phụ huynh tải summary mới một lần khi mount cổng; staff giữ tải theo phần/làm mới. Danh sách/chi tiết tải theo thao tác; không polling10giây. Quota DB dùng chung instance/read120 và manage30 mỗi phút, tôn trọng Retry-After. Khóa instance/schema/grant; kiểm quyền trước/sau HTTP; không cache công khai. `null`, withheld, frozen và not_participated được giữ nguyên, không diễn giải thành0 hoặc tự đánh dấu thành thạo.

### Bàn giao cho phía CSATOJ

[Bàn giao Portal ↔ CSATOJ](CSATOJ_INTEGRATION.md) là nguồn duy nhất cho endpoint, tên/slug, phạm vi hai hệ thống và việc phối hợp nghiệm thu. [Contract phụ huynh](CSATOJ_PARENT_DATA_CONTRACT.md) giữ đặc tả dữ liệu chi tiết.

## Bảo trì dữ liệu

Các đợt làm mới 04/11 và 09/11 đã kết thúc; phạm vi 09/11 thay trạng thái dữ liệu 04/11. Không chạy lại reset/nhập mẫu để triển khai Google, OJ hoặc thêm hồ sơ. Dùng form/API/RPC có kiểm quyền và revision; thao tác bảo trì mới cần phạm vi được duyệt riêng. Xem [database README](../database/README.md#bảo-trì-và-dữ-liệu-lịch-sử).

## Cổng nghiệm thu còn phải làm trên môi trường thật

Supabase thử: Google + CAPTCHA hợp lệ, cùng email staff, refresh/logout, RLS với JWT thật, upload/thay/gỡ avatar, schema registry. OJ thử: exchange timeout/receipt, revoked/revision, hai contest, roster thiếu, cursor/429, frozen/withheld. Đích production: xác minh project/runtime/registry/config, backup/restore thật, nguồn dữ liệu nhập lại, pilot và đo lỗi bằng code/count. Không ghi phone, token, mã kết nối hoặc payload thật vào log.
