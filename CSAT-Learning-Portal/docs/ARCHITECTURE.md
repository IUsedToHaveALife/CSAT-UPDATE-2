# Kiến trúc CSAT Learning Portal

Một ứng dụng Next.js/React phục vụ website công khai và ba cổng admin, gia sư, phụ huynh. Supabase cung cấp Auth, PostgreSQL/RPC/RLS và Storage; Vercel chạy ứng dụng. Node.js 24 là runtime đã chốt. Phiên bản dependency đọc từ package/lockfile; trạng thái triển khai đọc [PROJECT_STATUS](PROJECT_STATUS.md).

Quản lý lớp gia sư dùng các phần lịch/phân loại chung với admin nhưng gửi `/api/tutor/classes`. Tạo học sinh mới gọi `tutor_create_class_student`: khóa nghiệp vụ/lớp, kiểm phân công hiện tại, gọi bộ ghi hồ sơ/liên hệ riêng trong `csat_internal`, rồi thêm thành viên/giá/lịch sử và lưu request ID trong cùng giao dịch. `admin_save_student` vẫn yêu cầu admin; bộ ghi riêng không cấp EXECUTE cho các role ứng dụng. Không có API đọc danh sách học sinh tổng cho gia sư. Gia hạn dùng `manage_class('extend')`, đổi loại dùng `admin_set_class_program` với quyền phân công và revision; không mở các thao tác tài chính khác. Danh sách thu tiền bổ sung `class_id` để lọc khi mở từ lớp, giữ nguyên RPC kiểm quyền và ghi sổ hiện có.

## Bản đồ website và quyền truy cập

| Khu vực | Route | Quyền/nguồn |
|---|---|---|
| Công khai | `/`, `/roadmap`, `/roadmap/[program]`, `/self-study`, `/enroll`, `/team`, `/achievements`, `/posts`, `/posts/[slug]`, `/free-resources`, `/privacy-policy` | Catalog/nội dung đã duyệt; sitemap chỉ chứa trang public |
| Đăng nhập | `/login`, `/auth/callback` | Google phụ huynh hoặc Auth nhân sự; không lập chỉ mục |
| Admin | `/admin/**` | Admin do máy chủ xác minh |
| Gia sư | `/tutor/**` | Tutor có hồ sơ hoạt động; nghiệp vụ kiểm phân công/ownership |
| Phụ huynh | `/parents` | Google đủ điều kiện; chưa liên kết thấy nhập số, bị khóa thấy trạng thái, active đọc một con |
| Bản đồ lớp | `/parents/roadmap/[classId]` | Auth/parent active, học sinh/lớp và giáo án công bố |
| Chuyên đề | `/parents/topics/[slug]` | Kiểm quyền hiện hành và chủ đề thuộc giáo án được phép trước đọc Markdown |
| API | `/api/**` | Tự kiểm phiên, vai trò, Origin và đối tượng; không dựa vào việc trang đã qua proxy |

URL chuẩn tiếng Anh; URL cũ và `/parent/**` có alias 308 tại `lib/route-aliases.json`/`next.config.ts`. Slug công khai tách khóa nội dung Markdown. [Ma trận quyền và URL](PORTAL_ACCESS_AND_ROUTES.md).

## Phân chia trách nhiệm

| Tầng | Nơi sửa | Trách nhiệm |
|---|---|---|
| Route/layout | `app/` | Điều phối trang, metadata, đọc dữ liệu được phép |
| Giao diện | `components/`, UI trong `features/` | Hiển thị/tương tác/trạng thái; không tự cấp quyền |
| Nghiệp vụ | `features/`, `lib/`, API/Actions | Contract/validation, Auth/Origin/phạm vi, gọi RPC và ánh xạ lỗi |
| Database | `database/migrations/` | Quyền, transaction, revision, audit, snapshot, idempotency và read models |
| Tích hợp | `lib/supabase/`, OJ/profile/email modules | Service role server-only, Storage/provider và giới hạn tác động |
| Nội dung | `lib/public-*.ts`, curriculum JSON, `content/`, media chọn lọc | Catalog/nội dung đã duyệt; độc lập dữ liệu cá nhân vận hành |

Đọc caller và RPC thực tế trước khi thay đổi. Không di chuyển đồng loạt module hoặc tách nhiều dịch vụ nếu chưa được giao.

### Vị trí tệp và phụ thuộc đường dẫn

Gốc repository giữ 16 tệp được theo dõi: `README.md`, `LICENSE.md`, mười ba cấu hình/manifest (gồm lockfile và mẫu môi trường), cùng `proxy.ts`. Proxy nằm cùng cấp với `app/` theo quy ước Next.js; giấy phép giữ ở gốc vì manifest/công cụ đóng gói tham chiếu `LICENSE.md`. `.github/` chứa CONTRIBUTING, SECURITY, template và CI YAML; `docs/` chứa kiến trúc/nghiệp vụ/trạng thái/changelog. Khi kiểm kê, dùng `git ls-files` để phân biệt nguồn với build, dependency và cấu hình máy.

`AGENTS.md` là entry point local cho một tài liệu quy tắc trong `.agents/`; cả hai không theo dõi trong Git, không đóng gói deploy. Không yêu cầu công cụ agent để đóng góp hoặc chạy ứng dụng. Các workflow Markdown rời và handoff dành cho agent được thay bằng hướng dẫn đóng góp chung, danh mục docs và kiến trúc; ràng buộc chuyển động nằm trong design system. Repo guard từ chối force-add lại hướng dẫn agent/workflow, còn CI YAML vẫn được quản lý tại `.github/workflows/`.

| Khu vực | Phụ thuộc cần kiểm trước khi dời tệp |
|---|---|
| `app/`, `features/`, `components/` | Route và layout quyết định URL và ranh giới client/server. Năm miền hiện có trong `features/` là lớp, điểm danh, học phí, học sinh và gia sư. UI riêng của một miền có thể đặt cạnh action/query như `features/billing/components/`; giữ các thành phần UI dùng chung tại `components/ui/`. |
| `lib/`, `types/` | Catalog tĩnh, mã dùng trong trình duyệt, adapter máy chủ và hợp đồng dữ liệu dùng chung. Nhóm theo caller và quyền dùng. Kiểm alias `@/*` trong `tsconfig.json`, cấu hình `components.json`, import từ route, script và test trước khi chuyển. |
| `content/`, `public/` | Markdown phụ huynh đi qua reader có kiểm quyền và được đóng gói bằng `outputFileTracingIncludes` trong `next.config.ts`. Media ở `public/` có URL trực tiếp và quy tắc riêng trong repo guard. Đổi đường dẫn phải kiểm bản build, reader, URL và các tham chiếu nội dung. |
| `scripts/`, `database/`, `docs/` | Đối chiếu lệnh trong `package.json`, đường dẫn gọi trực tiếp trong CI và runbook, kể cả cách script tìm gốc từ `__dirname`. Giữ migration, fixture nâng cấp và SQL lịch sử theo [database README](../database/README.md). Tra tài liệu qua [danh mục](README.md) trước khi đổi tên hoặc gom thư mục. |

### Tổ chức module lớp, điểm danh và học phí

Trang chi tiết lớp admin ở `app/admin/classes/[id]/page.tsx` điều phối hook tải chi tiết và ba cụm giao diện trong module lớp, giữ header/lịch sử/xuất báo cáo. Danh sách lớp dùng `features/classes/queries.ts` để đọc `class_current_state`. Có hai đường ghi cần phân biệt:

| Thao tác từ giao diện | Điểm vào và quyền | Kiểm thử liên quan trong `database/tests/` |
|---|---|---|
| Đổi trạng thái từ `ClassesClient` | Server Action `updateClassStatus` trong `features/classes/actions.ts` gọi `manage_class` bằng phiên hiện hành, sau đó làm mới đường dẫn danh sách và chi tiết. SQL nghiệp vụ bắt đầu ở migration 07, hàm công khai được bọc lại ở 25. | `class-workflows.test.cjs` kiểm chuyển trạng thái, enrollment và giới hạn quyền gia sư. |
| Đổi phân loại từ `ClassProgramEditor` trong trang chi tiết | POST `/api/admin/classes` với `set_program` kiểm phiên admin, mã, lý do và revision rồi gọi `admin_set_class_program` (25). Component tải lại dữ liệu trang sau khi lưu thành công. | `backend-completion.test.cjs` kiểm revision, audit, bảo toàn giáo án và dữ liệu kế toán. |

Hai luồng ngoài miền lớp là mốc đối chiếu cho các đợt sau. `PublicConsultation` gửi `/api/consultations` rồi API gọi `submit_registration` (24/34); `consultation-api.test.cjs` kiểm Origin, lỗi, ID trả về và việc lưu đơn độc lập với email. `ParentLinkForm` gửi `/api/parents/link`; API kiểm phiên và budget rồi gọi `claim_parent_phone` bằng phiên phụ huynh (30/33). `parent-api.test.cjs`, `portal-identity.test.cjs` và `portal-concurrency.test.cjs` lần lượt kiểm phản hồi API, liên kết một–một và hai tài khoản cùng nhận một số.

Module lớp gom `ClassesClient`, `ClassProgramEditor` và `RenameClassDialog` trong `features/classes/components/`. Hộp thoại đổi tên sở hữu bản nhập, trạng thái mở/lưu và tương tác bàn phím; trang chi tiết xử lý API, thông báo lỗi và refresh nền để giữ đích trả focus. `queries.ts` đọc danh sách và `actions.ts` giữ thao tác đổi trạng thái đang được danh sách sử dụng.

Trang chi tiết hiện điều phối ba cụm `ClassScheduleSection`, `ClassStudentsSection`, `ClassTermsSection`. Mỗi cụm sở hữu form/dialog/busy/draft của mình; enrollment và composer lịch giữ hai cột, danh sách học sinh/buổi giữ toàn ngang qua các phần giao diện truyền về trang. `use-class-detail.ts` tải sáu nguồn song song bằng phiên hiện hành, chỉ nhận snapshot đầy đủ, hủy phản hồi cũ khi đổi lớp và refresh nền không tháo form. Lỗi refresh giữ snapshot trước và hiện nút thử lại. Ngày hiệu lực dùng ngày Việt Nam; học phí áp theo ngày học, không theo lúc bấm điểm danh.

| Module | Điểm vào được dùng |
|---|---|
| `features/classes/client.ts` | `changeClass` cho admin, `changeTutorSessions` cho thêm/hủy buổi ở cổng gia sư; cả hai tái dùng request ID từ `lib/business-client.ts`. |
| `features/attendance/form.ts` | Dựng trạng thái điểm danh và payload cho trang buổi học cùng `SessionReconciliation`; giữ học sinh có lịch sử và trạng thái chưa được chọn. |
| `features/billing/report.ts` | Kiểu dữ liệu và cách trình bày báo cáo dùng chung trong API admin, API lương gia sư và UI học phí. |
| `features/billing/components/` | Màn hình chốt sổ, điều khiển, bảng học phí/lương và thao tác ledger; route `app/admin/billing/page.tsx` nối màn hình. |

Gia sư thêm/hủy lịch qua `/api/tutor/classes`, kiểm Origin, phiên hoạt động và schema chỉ gồm `add_sessions` hoặc `cancel_sessions`. RPC `manage_class` kiểm phân công, lịch trùng, giá theo ngày và trạng thái buổi trong transaction. API truyền request ID của caller để retry cùng thao tác. Các Server Action điểm danh/thu tiền cũ đã được gỡ sau khi đối chiếu caller với API đang dùng.

Tệp dùng riêng cho miền đặt trong module đó; hạ tầng Supabase, truyền yêu cầu và tiện ích phổ dụng ở `lib/`, thành phần UI phổ dụng ở `components/ui/`. Catalog chương trình lớp dùng chung với giáo án và phụ huynh tiếp tục có một nguồn tại `lib/class-programs.ts`. Chỉ tách component khi có cụm trạng thái/tương tác riêng; nhóm các phần nhỏ cùng trách nhiệm trong cùng tệp. Các module hiện có dùng import trực tiếp để thấy rõ ranh giới client/server và tránh thêm tầng re-export.

## Danh tính và phiên

### Lưu trữ và xóa tài khoản

`AccountRemovalActions` dùng chung ở danh sách học sinh/gia sư/phụ huynh. Học sinh/gia sư có `archive` và `hard_delete`, phụ huynh chỉ `delete`; không preview xét phát sinh/liên kết. API kiểm Origin/phiên rồi `lib/account-removal.ts` gọi `admin_start_account_removal` bằng phiên admin. Migration 35 lưu operation, dọn dữ liệu có giới hạn target và giữ audit; state pending khóa claim UID cũ. Học sinh cả hai mode đều xóa phụ huynh/Auth đi kèm. Gia sư gỡ phân công, hủy buổi tương lai; hard-delete gỡ danh tính khỏi dữ liệu lớp dùng chung. Ngoại lệ xóa lịch sử/tài chính riêng ở [DECISIONS](DECISIONS.md#lưu-trữ-và-xóa-hoàn-toàn--quyết-định-06112026).

Database và Auth/Storage là hai pha: module server dọn đường dẫn avatar đã lưu, xóa/khóa đúng Auth UID rồi service-only `finish_account_removal` xác nhận. Retry dùng operation/request ID, không tìm lại theo email/số hoặc cấp UID thay thế. `AccountRemovalRecovery` giữ ID thao tác để tiếp tục sau khi row biến mất hoặc trang tải lại. [Cách đối soát](PARENT_IDENTITY_DATABASE_DESIGN.md#lưu-trữ-xóa-hoàn-toàn-và-đối-soát). Migration mới chưa đồng nghĩa đã áp hosted; trạng thái ở PROJECT_STATUS.

Buổi dùng chung giữ `tutor_removed`/`attendance_removed` và chứng cứ roster gắn operation khi dữ liệu riêng bị xóa, để có thể tiếp tục chốt sổ mà không giả giá hoặc điểm danh. Marker chỉ do RPC có scope đặt; NULL/roster thiếu căn cứ ngoài luồng xóa vẫn chặn chốt. Snapshot tác giả giữ UUID lịch sử độc lập Auth. Xuất báo cáo phân biệt “Gia sư đã xóa” với “Chưa xác minh”.

`lib/auth-routing.ts` dùng chung trong proxy, callback và login. Admin/tutor ưu tiên trước Google; user không có vai trò hợp lệ về `/access-denied`. `current_tutor_id` kiểm hồ sơ tutor hoạt động. API và RPC kiểm lại quyền hiện hành theo thao tác.

`proxy.ts` refresh cookie và giữ cookie trên redirect. Phiên còn hợp lệ mở `/login`, kể cả `?role=tutor`, sẽ về đúng cổng; query chỉ chọn form cho khách. Đăng xuất kiểm Origin và kết thúc phiên trên thiết bị hiện tại.

Google phụ huynh dùng Supabase SSR/PKCE: gate xác minh Turnstile một lần → API auth kiểm proof phiên tab/budget → callback đổi code → xác định cổng theo vai trò. `parentSession()` xác thực Auth và `parent_access`; nhập số gọi `claim_parent_phone`. `parent_accounts.phone` là nguồn khớp, `parent_student_links` và `parent_identity_links` cưỡng chế một–một. Admin nhập/sửa qua `admin_save_student`/`admin_save_parent`; chuyển/khóa có revision/lý do/audit.

Migration 30 tạo identity/contact atomic; 33 siết vai trò hiện hành ở RPC/RLS. Lookup/provisioning lịch sử đã bị thu hồi. [Mô hình danh tính](PARENT_IDENTITY_DATABASE_DESIGN.md).

## Luồng dữ liệu nghiệp vụ

```mermaid
flowchart LR
    U[Trang theo vai trò] --> N[API hoặc Server Action]
    N --> A[Validation, Auth, Origin, phạm vi]
    A --> R[RPC và RLS]
    R --> D[Dữ liệu, audit, snapshot]
    N --> S[Storage avatar]
    N --> O[CSATOJ qua server adapter]
```

| Miền | Bảng/nguồn chính | Bất biến |
|---|---|---|
| Con người | students, tutors, parent_accounts, parent_student_links, parent_identity_links | Không ghép quyền bằng tên/email; nguồn số chuẩn; một–một |
| Lớp/lịch | classes, class_students, class_enrollments, sessions; tutor/fee history | Enrollment/phân công/giá theo ngày hiệu lực và roster |
| Điểm danh | session_attendance, roster/fee verification | Snapshot, không sửa trực tiếp dữ liệu đã chốt |
| Kế toán | billing_periods/sessions/items, adjustments, payments/payment_events | Chốt atomic, chứng từ gốc giữ nguyên, điều chỉnh và thu/hoàn qua ledger |
| Học tập | templates/defaults, learning_records/history, reviews/corrections | Nháp/công bố, revision và giáo án hiệu lực |
| Gia sư | tutor_public_profiles, tutor_avatar_assets | Ownership/revision, lưu hiển thị ngay, ảnh đang dùng không bị cleanup |
| Đăng ký | consultation_requests, consultation_status_history, consultation_email_outbox | Intake v2 lưu chung, request ID/revision/audit; migration 36 xếp hàng thông báo atomically cho đơn mới |
| OJ | student_oj_accounts, oj_connection_operations, class organizations/session contests | Grant revision tách Portal revision, pending không cấp dữ liệu |
| Nội bộ | csat_internal schema_migrations, budgets/operation results | Không mở bảng nội bộ trực tiếp cho client |

SQL là nguồn schema/chữ ký hàm; type trong ứng dụng không chứng minh DB môi trường đã đúng. [Database workflow](../.github/CONTRIBUTING.md#backend), [học phí](BILLING_LOGIC.md).

`OJWorkspace` nhận ID số hoặc mã contest. Parser trong `lib/oj-grants.ts` giữ mã dạng chuỗi, không ép `Number()` thành `NaN/null`; mã đi qua `/api/oj/accounts?kind=contests&contest=<key>&student=<uuid>` và reader kiểm quyền/grant trước–sau HTTP. Chỉ khi tất cả mã đổi được thành ID số không trùng, UI gửi `/api/oj/links` → `oj_save_local_mapping` với revision. RPC vẫn là nơi quyết định quyền admin/tutor và ghi mapping; không đổi contract/schema OJ hoặc tự tạo đối tượng trên OJ. Thay lớp/tìm kiếm chặn phản hồi cũ và thao tác trên scope chưa tải xong; lỗi tải lại không biến thành thông báo ghi thất bại.

Tổ chức lớp nhận tên đầy đủ hoặc slug, chặn nhập ID số/URL. Resolver cùng module đọc `/api/oj/accounts?kind=organizations&student=<uuid>` theo cursor, chỉ trong membership của học sinh có grant. Đọc hết danh sách trước khi chọn; ưu tiên slug chính xác, tên so sánh Unicode NFC/không phân biệt hoa thường và gộp khoảng trắng, không bỏ dấu hay tìm gần đúng. Tên trùng yêu cầu slug; lỗi/thu hồi, cursor lặp, tài khoản thay đổi hoặc quá25 trang (20 mục/trang)/20 giây đều không ghi. ID dương an toàn đã tra được mới gửi vào API/RPC mapping hiện hành kèm revision; số là khóa nội bộ và liên kết cũ giữ nguyên, không còn ô nhập ID tổ chức trực tiếp. Không đổi schema hoặc mở tra cứu toàn OJ.

### Từ màn hình đến dữ liệu

Đường đọc và đường ghi có thể khác nhau ngay trên cùng một màn hình. Dashboard admin gọi `admin_finance_summary` và đọc view `class_current_state`. Dashboard gia sư dùng Supabase theo phiên để đọc lớp, lịch và gọi `tutor_month_summary`. Cổng phụ huynh gọi `parent_portal` trên server để lấy phần dữ liệu được phép cho một con, sau đó tải CSATOJ riêng. Khi dời component, cần giữ cả nơi lấy phiên lẫn RLS của view/bảng hoặc quyền thực thi RPC.

| Người dùng và thao tác | Đường đi trong mã | Điều kiện quyết định kết quả |
|---|---|---|
| Khách đăng ký, admin xử lý đơn | `PublicConsultation` → `/api/consultations` → `submit_registration`. Admin xử lý qua `update_consultation_status` và chặn/gỡ theo ID đơn qua `admin_registration_source` (45). | RPC tiếp nhận kiểm ID đã lưu, rồi kiểm lệnh chặn và hạn mức ngay trong khóa transaction theo mã nguồn. Chỉ đơn có nguồn được API xác thực mới mở thao tác chặn. Bản ghi audit dùng ID đơn và thời hạn. |
| Admin quản lý hồ sơ và quyền phụ huynh | `/api/admin/students` và `/api/admin/parents` dùng `admin_save_student` và `admin_save_parent`. Chuyển hoặc khóa liên kết đi qua `/api/admin/parents/identity` → `admin_transfer_parent`. | Phân biệt hồ sơ liên hệ, quan hệ với học sinh và danh tính Google đang được quyền xem. Route admin `/admin/parents/provisioning` hiện chỉ đọc danh sách đối soát qua `parent_contact_candidates`. |
| Gia sư điểm danh buổi đã dạy | Trang buổi học `/tutor/classes/[class_id]/session/[session_id]` → `/api/attendance` → `take_attendance_safe` (07). | RPC khóa buổi, kiểm giờ kết thúc, phân công hiện tại và gia sư đã ghi trên buổi. Học sinh mới điểm danh phải thuộc danh sách tại ngày học. RPC lưu giá tại ngày học và đánh dấu buổi hoàn thành trong cùng giao dịch. |
| Admin chốt kỳ, gia sư ghi nhận đã thu | Báo cáo gọi `billing_report`. `BillingPageClient` gửi token của bản xem trước qua `/api/admin/billing/generate` → `close_billing_period`. Trang `/tutor/payments` gọi `tutor_record_receipt` qua `/api/tutor/payments`. | Chốt kiểm token, ID yêu cầu và giá snapshot. Thu xét lớp đang phụ trách tại thời điểm thu, khóa chứng từ và đối chiếu toàn bộ dư nợ dương. Cả hai vai trò ghi cùng sổ giao dịch. Admin sửa kỳ đã chốt qua khoản điều chỉnh. |
| Gia sư soạn giáo án và nhận xét | `LearningWorkspace` → `/api/learning` → `save_learning_record`; `TutorReviewWorkspace` → `/api/tutor/reviews` → `save_student_review`. | Giáo án gửi revision dự kiến và lựa chọn lưu nháp/công bố. Nhận xét kiểm lớp phụ trách và học sinh đang học, đối chiếu thời điểm sửa bản trước. Hai luồng có quy tắc xung đột riêng. |

Ba mốc thời gian dễ nhầm khi sửa giao diện lớp là **ngày học** để xác định danh sách và đơn giá, **lúc chốt kỳ** để cố định chứng từ, và **lúc thu tiền** để xác định ai đang phụ trách. Có thể lần lại bằng `class-workflows.test.cjs`, `accounting.test.cjs` và `portal-grants.test.cjs` trong `database/tests/`. Với nội dung học, `learning-portal.test.cjs` kiểm nháp/công bố và bản cũ khi revision xung đột; `student-review-api.test.cjs` kiểm quyền nhận xét tại API.

### CSATOJ

Adapter server-only dùng exchange/receipt/accounts. Lưu operation UUID/digest trước HTTP; mapping unique student và instance/profile. Timeout phục hồi receipt cùng UUID, không thử mù hoặc nâng grant revision. Context RPC kiểm actor, roster buổi và grant; kiểm quyền trước/sau fetch.

`ParentOJProvider` chia sẻ summary/activity/contests và controller theo nguồn. Summary tải mới một lần mỗi mount cổng phụ huynh; lịch sử/năm/buổi tải theo thao tác, không polling. Giữ nội dung cũ khi tải/lỗi mạng, nối trang tiếp theo, bỏ phản hồi cũ khi đổi buổi; thu hồi quyền dọn dữ liệu OJ. Ô ngày cố định 12 tháng; lịch năm có state riêng. Thiếu dữ liệu giữ null.

Mapping lớp–organization/buổi–contest thuộc Portal; không suy roster lịch sử từ membership hiện tại. [Bàn giao OJ](CSATOJ_INTEGRATION.md), [contract phụ huynh](CSATOJ_PARENT_DATA_CONTRACT.md), [runbook](PORTAL_GOOGLE_GRANTS_ROLLOUT.md).

### Lộ trình và chuyên đề

Curriculum JSON → template/default → giáo án lớp → bản công bố cho phụ huynh. Mã A/B/C phối nguồn, E riêng, K chọn nguồn hoặc nội dung riêng theo 40–42; PREVOI chỉ giữ dữ liệu/nhãn lịch sử, nội dung C/D giữ khóa chuẩn. Tiến độ lớp dùng số buổi completed đã kết thúc / số nội dung hiệu lực, tối đa 100%, không chứng nhận thành thạo.

`parent_portal` trả projection được phép → `ParentPortalView`. Thứ tự: tổng quan → Nhịp luyện tập → Nhận xét → Lộ trình → Buổi học → CSATOJ → Đồng hành cùng con (gia sư/học phí/định hướng lớp). Mobile đọc danh sách và mở bản đồ lớp riêng; desktop giữ bản đồ trong báo cáo.

43 chủ đề/54 bài tại `content/parent-topics/`, metadata trong `lib/parent-topic-catalog/`. Server kiểm quyền trước đọc bài, Shiki render server-only; nội dung tĩnh có thể cache nhưng Auth/ngữ cảnh học sinh không cache chung. Private/no-store/noindex; file tracing đóng gói Markdown, không công khai qua sitemap. [Chuyên đề](PARENT_TOPICS.md).

Nhận xét dùng `lib/student-reviews.ts` và `lib/review-tag-catalog.json`, tách khỏi nguồn giáo trình. Nháp/công bố/revision và lịch sử theo API/RPC; phụ huynh chỉ đọc bản công bố đúng phạm vi. Đổi giáo trình không viết lại tag/nhận xét cũ; cron hoặc ranking không tự công bố hay chứng minh năng lực. Đính chính qua luồng có audit; ngoại lệ dọn lịch sử chỉ theo operation Xóa hoàn toàn đã chốt.

### Hồ sơ, ảnh và website

Hồ sơ Portal ghi qua API/RPC có revision/audit; certificates đã có trong migration 31. Avatar multipart → kiểm quyền/ảnh qua Sharp → Storage → lưu registry/profile → cleanup sau thành công. Bucket public để xem, client không ghi trực tiếp. [Hồ sơ](TUTOR_PROFILES_20260923.md).

Danh mục `/team` là `lib/public-team.json` đã biên tập, độc lập bảng tài khoản/hồ sơ nội bộ. Đổi trạng thái gia sư cần cập nhật danh mục và phát hành lại, không tuyên bố đồng bộ DB tự động.

Public catalog tại `lib/public-courses.ts`, nội dung roadmap/outcomes và public posts/achievements. `/self-study` dùng snapshot/diagrams riêng, không thay giáo án công bố hay đồng bộ năng lực học sinh. [Website](PUBLIC_WEBSITE.md), [bản đồ kiến thức](KNOWLEDGE_MAP.md).

## Ranh giới giao diện và vận hành

`StudentDetailView` trong module học sinh dùng chung trình bày cho admin/gia sư. `/api/tutor/students/[studentId]` kiểm phiên gia sư rồi gọi `student_detail(uuid)` (43) bằng client người dùng. RPC kiểm phân công hiện hành trước khi đọc toàn bộ lịch sử đúng học sinh, dùng giá/đính chính/ledger hiện có, không mở RLS hoặc các RPC ghi. Trả một snapshot gồm hồ sơ, lớp, điểm danh, học phí, nhận xét/đính chính; không trả danh tính Auth. Trang bỏ phản hồi cũ, xóa snapshot khi mất quyền và kiểm lại khi trở về tab. Admin có fallback sang các reader/RLS cũ chỉ khi chưa có RPC 43, tránh gián đoạn lúc triển khai; gia sư nhận 503 rõ ràng nếu chưa áp migration.

`CookiePreferences` ở root layout giữ pop-up và nhóm đo lường; `csat.cookie-preferences.v1` trong localStorage lưu phiên bản, dấu đã hiện và lựa chọn optional, không chứa danh tính hoặc token. Mặc định hai nhóm bật theo DECISIONS; storage bị chặn giữ lựa chọn trong bộ nhớ trang, không chặn đăng nhập. Đồng bộ tab bằng storage event, thu hồi chặn ngay `beforeSend` của SDK đã tải. Analytics luôn bật trong nhóm cần thiết; Speed Insights theo optional. Chỉ tải SDK trên trang công khai Production, không gửi query/hash hoặc dữ liệu Portal. Không thay cookie/tuổi phiên Supabase, cookie bảo mật hoặc trạng thái thao tác nghiệp vụ.

Giữ Archivo; CSS public trong scope public, Portal có layout/palette riêng và nền phụ huynh trắng. Media tối ưu được chọn; prototype/log/ảnh QA ngoài runtime/Git. Listener/observer/rAF dọn khi unmount; giữ bàn phím/reduced motion/no-JS theo tính năng. [Design system](PUBLIC_UI_DESIGN_SYSTEM.md).

Form tư vấn xác minh `consultation_submit` trước RPC lưu đơn, giữ nguyên request ID khi thử lại cùng nội dung. Ở login, gate chung `login_page` chiếm khung trước khi mở form. `/api/auth/verification` kiểm Siteverify token/hostname/action; proof HMAC dẫn xuất khóa theo mục đích, gắn cookie HttpOnly phiên và sessionStorage tab. Hai API Auth kiểm proof, không gọi Cloudflare lại. Logout xóa binding của phiên xác minh đăng nhập. CSP Report-Only; Bot Protection Log theo quyết định hiện hành. Không tự enforce/nới quyền. [Bảo mật](../.github/SECURITY.md), [CAPTCHA và giới hạn phiên tab](LOGIN_CAPTCHA.md).

**Luồng đã phát hành 36:** trigger `registration_notification` trên đơn mới dựng payload văn bản với ba Gmail cố định, Reply-To khách nếu có; không backfill hoặc thay payload legacy. `/api/consultations` gọi `sendConsultationEmail` trong Next `after()` sau xác nhận lưu. Module server-only kiểm Production/cờ/key trước khi claim; RPC cũ giữ lease, payload/sender đóng băng, tối đa ba lần trong 23 giờ và khóa Resend ổn định. Lỗi gửi không thay kết quả tiếp nhận đơn.

Cron trong `vercel.json` giữ lịch tháng `0 1 28 * *` UTC và thêm `/api/cron/consultation-emails` lịch ngày `0 0 * * *`. Route mới tự kiểm Bearer `CRON_SECRET`, có ngoại lệ proxy đúng đường dẫn, chỉ lấy hàng có `registration_notification=true`, tối đa 20 ứng viên và 50 giây/lượt. Lịch ngày không bảo đảm retry nhanh trong cửa sổ 23 giờ; admin có thể retry qua API hiện có và đối soát thư mơ hồ. 37 bổ sung receipt và sửa MAIL-01/02; bật tháng bằng cấu hình DB sau deployment tương thích. [Runbook email](EMAIL_VERCEL_SETUP_20260914.md), [vận hành](FREE_TIER_OPERATIONS.md).

**Luồng schema 37 đã áp production:** `content/emails/templates.json` sở hữu lời văn của thông báo nhân sự, cảm ơn phụ huynh/học sinh và nhắc tháng/tổng hợp. Renderer private trong migration 37 thay biến một lượt, escape HTML và sinh cả HTML/văn bản với toàn bộ logo `public/images/csat-mark.png` căn giữa, rộng tối đa 280px, giữ tỷ lệ và nền trắng cho email. `claim_registration_email` đóng băng mẫu mới cùng lease đầu; retry dùng payload cũ và khóa nhà cung cấp cũ cho nhân sự, khóa riêng cho receipt. Trigger chỉ xếp receipt cho đơn mới có email, cùng transaction và khóa budget ba thư/địa chỉ/24 giờ. Không backfill; marker mới giữ nguyên thư nhân sự đã có trước 37. `registration_receipt_outbox` có RLS admin đọc và RPC service-only; `/api/admin/emails/reconcile` thêm kind `receipt`. API sau lưu có 50 giây/route 60 giây để thử hai thư độc lập; cron xen kẽ hai queue trong cùng ngân sách. `CONSULTATIONS_RECEIPT_ENABLED` tách khỏi cờ nhân sự; Local/Preview chặn cả hai.

Đợt tháng mới lưu bản mẫu trong `review_email_runs.templates`; danh sách lớp theo phân công hiệu lực, trạng thái gia sư/lớp và ngày bắt đầu/kết thúc. Preview token bao gồm cả lớp, email và phân công; claim kiểm lại người nhận/phân công, giữ snapshot và không sửa payload đã thử. Các run cũ `templates IS NULL` giữ nội dung/ngữ nghĩa cũ. 37 sửa MAIL-01 bằng tuổi riêng `review_email_outbox.created_at` cho tổng hợp admin; MAIL-02 ghi `next_attempt_at` khi claim và chờ ít nhất năm phút dù lease ba phút hết do crash. Cờ DB tháng đã bật sau khi mã tương thích Ready; không tạo run hoặc gửi sớm khi bật. `scripts/preview-emails.cjs` dùng database fixture để render đúng mẫu, chỉ xuất `scratch/email-preview`, không nạp env hoặc gửi thư.

Migration 38 dùng `current_tutor_id()` cho policy đọc và RPC ghi hồ sơ, kiểm vai trò/ban trực tiếp từ Auth hiện hành. Trigger nhận xét giữ bản công bố bất biến cho cả admin, chỉ cho phép xóa/gỡ danh tính qua context transaction riêng của operation 35. Danh sách và RPC thu tiền gia sư dùng chung `csat_internal.tutor_can_collect`, tính cả chứng từ tạo từ đính chính và kiểm mọi dòng khớp học sinh/lớp/kỳ. Kiểm số tiền hữu hạn ở RPC và CHECK bảng, giữ công thức/snapshot/ledger cũ.

39 bỏ hai nguồn V1 không tham chiếu. 40 giữ hai template V2 và thêm tổ hợp phân loại AC/BC/ABC bên cạnh AB. `source_parts` trong body lớp chọn A/B/C, `compose_curriculum` private dựng `source_snapshot` gồm nội dung và source ID/version. `save_learning_record` khóa lớp, dựng/giữ snapshot từ dữ liệu DB và bỏ snapshot giả từ client; lần lưu cùng nguồn giữ bản đã pin. `learning_history` giữ snapshot/actor/time theo revision và publication. RPC phụ huynh trả snapshot đã công bố trong trường template. UI K dùng `CurriculumSources`, nội dung riêng dùng trường content hiện có; E không gộp và chưa có danh mục riêng thì hiện placeholder đã duyệt. Quyền phụ huynh đọc bài vẫn kiểm mã chủ đề trong snapshot chuẩn và loại trừ của lớp. PREVOI giữ ở dữ liệu/nhãn lịch sử nhưng không là lựa chọn tạo/đổi mã mới.

Tạo lớp/tìm kiếm dùng chung `ClassProgramTags` và helper trong `lib/class-programs.ts`: năm tag A/B/C/E/K, A/B/C kết hợp; E/K độc lập. Tạo lớp chuẩn hóa tag thành mã nội bộ AB/AC/BC/ABC cho RPC hiện có. `getClasses` mở rộng tag tìm kiếm thành danh sách mã chứa ít nhất một tag rồi dùng `in(program_code, ...)`, kết hợp tên/trạng thái và reset trang khi đổi bộ lọc. Không thêm bảng/tag schema hoặc suy tag từ tên lớp; nguồn giáo trình K không biến thành tag phân loại.

Test/preview dùng dữ liệu giả, Edge local/Chromium CI. Script audit/maintenance/email/avatar phải đọc chế độ và môi trường trước chạy; preview/dry-run không thay quyền apply/send. Các đợt làm mới 04/11 và 09/11 đã xong, không là bước deploy; [bảo trì và dữ liệu lịch sử](../database/README.md#bảo-trì-và-dữ-liệu-lịch-sử) giữ giới hạn thực thi. Công cụ 09/11 không được nối vào runtime ứng dụng.

## Tài liệu và quy trình

DECISIONS giữ lựa chọn, PROJECT_STATUS giữ bằng chứng/backlog, tài liệu này giữ kiến trúc. [CONTRIBUTING](../.github/CONTRIBUTING.md) quy định nhánh, kiểm thử và bàn giao; [CI](CICD_SETUP.md) chạy kiểm tra, [RELEASES](RELEASES.md) quản lý version/gói/tag. Vercel Git có thể deploy độc lập CI; deployment không tự áp SQL hoặc chứng minh nghiệm thu nghiệp vụ.
