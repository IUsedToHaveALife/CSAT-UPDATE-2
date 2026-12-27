# Danh tính học sinh, phụ huynh và CSATOJ

Tài liệu mô tả **cấu trúc đang có trong mã**, thay bản nghiên cứu trước triển khai. Quyết định ở [DECISIONS](DECISIONS.md), trạng thái môi trường ở [PROJECT_STATUS](PROJECT_STATUS.md). Đọc SQL hiện hành trước khi đổi schema; không chạy lại migration/reset.

## Hai liên kết độc lập

```mermaid
flowchart LR
    G[Google qua Supabase Auth] --> I[parent_identity_links]
    I --> P[parent_accounts: phone chuẩn hóa]
    P --> L[parent_student_links: một phụ huynh có nhiều con]
    L --> S[students: student_id]
    S --> C[Lớp, nhận xét, điểm danh, học phí Portal]
    S --> M[student_oj_accounts: instance/profile/grant]
    M --> O[CSATOJ accounts]
```

Admin nhập học sinh/liên hệ tại Portal, admin OJ tạo mã, admin Portal đổi mã cho học sinh. Phụ huynh Google nhận quyền qua số khớp, không dùng mã OJ/mã mời Portal. Học sinh không có đăng nhập Portal riêng.

## Bảng và nguồn quyền

| Bảng | Vai trò hiện hành |
|---|---|
| `students` | Hồ sơ học sinh, student ID ổn định; tên/số/username không thay khóa |
| `parent_accounts` | Hồ sơ phụ huynh, phone chuẩn hóa unique; nguồn khớp số |
| `parent_student_links` | Từ migration 57, mỗi phụ huynh có thể có nhiều con. Mỗi học sinh chỉ có một phụ huynh, mỗi cặp chỉ xuất hiện một lần |
| `parent_identity_links` | Auth UID/parent unique, trạng thái/revision, nguồn phone_match/admin_transfer và audit |
| `tutors` | Auth UID và trạng thái gia sư; không tự cấp vai trò cho Google mới |
| `student_oj_accounts` | Một mapping theo student, unique instance/profile; grant revision OJ tách revision Portal |
| `oj_connection_operations` | UUID/digest trước HTTP, trạng thái exchange/receipt; không lưu mã bản rõ |
| `oj_class_organizations`, `oj_session_contests` | Mapping lớp/buổi do Portal quản lý |
| `parent_lookup_sessions`, provisioning/bindings cũ | Giữ lịch sử schema; quyền/reader cũ đã bị thu hồi, không phục hồi để chữa lỗi |

Migration 30 tạo identity và RPC nhập liệu atomic; 31 bổ sung certificates/thu tiền gia sư; 32 bổ sung grants/accounts; 33 siết ba vai trò và RLS; 34 hỗ trợ URL đăng ký. [Dependency/registry](../database/README.md).

## Ghi liên hệ và nhận số

- Thêm/sửa học sinh dùng `admin_save_student`; sửa hồ sơ phụ huynh dùng `admin_save_family`. Tạo con mới dùng `admin_new_child`, chuyển riêng một con dùng `admin_move_child`. Hàm cũ `admin_save_parent` từ chối ghi đè danh sách nhiều con. Giữ đồng bộ parent/student/link, kiểm revision/audit; không ghi trực tiếp để bỏ qua transaction.
- Google phụ huynh gọi API `/api/parents/link` → `claim_parent_phone`. Không nhận student ID từ client để tự cấp quyền.
- Chuẩn hóa số nội địa/`+84`/`0084` về cùng số đầy đủ. Cùng Auth thử lại nhận kết quả hiện có; Google khác gặp số đã có chủ nhận `409 PHONE_ALREADY_LINKED`, không lộ Gmail/học sinh.
- Mỗi tài khoản Google gắn với một hồ sơ phụ huynh. Chỉ quản trị viên có thể xác minh và thêm con vào hồ sơ đó. Không khớp chỉ thấy bước liên kết, không tự tạo học sinh hoặc liệt kê tên gần đúng.
- Admin chuyển/khóa qua `admin_transfer_parent`, yêu cầu revision/lý do, Google đích từng đăng nhập và đủ điều kiện phụ huynh. Thu hồi quyền cũ/cấp quyền mới trong transaction, giữ audit.

Google không chứng minh sở hữu số tự khai. Đây là giới hạn SEC-02 đã được chấp nhận; không tự thêm OTP hoặc admin duyệt.

## Đọc dữ liệu và vai trò

`portalRole`/`portalHome` dùng chung tại điều hướng/callback/login. Admin và tutor được ưu tiên trước Google; parent chỉ hợp lệ khi Google và không có role nhân sự. Gia sư phải còn hồ sơ hoạt động.

Migration 57 đã được thử trên cơ sở dữ liệu tách biệt của GDG. `parent_access` trả `children` và chỉ đặt `student_id` mặc định khi có đúng một con. `parent_family` trả thẻ tóm tắt. Mọi truy vấn chi tiết phải xác định được một con đang có quyền. Đổi số chung khóa danh tính để xác minh lại. Nhật ký thay đổi gia đình lưu ở `csat_internal.family_changes`.

`parentSession()` xác thực Auth rồi đọc `parent_access`; `parent_portal` kiểm liên kết hiện hành trước trả projection. Trang chính, chuyên đề, bản đồ lớp và OJ đều kiểm quyền lại ở server/RPC. Không cấp quyền parent như vai trò bổ sung cho nhân sự; giữ bản ghi liên kết lịch sử để admin xử lý, không xóa Auth.

API trả 401 khi chưa Auth, 403 khi sai quyền; trang sai cổng về cổng đúng. RLS và helper migration 33 đối chiếu danh tính/trạng thái hiện hành. OJ của admin/gia sư vẫn có phạm vi nghiệp vụ riêng.

## OJ và học phí

Exchange lưu operation trước HTTP; timeout phục hồi bằng receipt cùng UUID. Pending không cấp dữ liệu; không nâng grant revision để thử mù. Reader kiểm quyền trước/sau fetch; grant thu hồi hoặc revision không khớp thì dừng trả dữ liệu mapping. Thu hồi phụ huynh độc lập grant OJ của học sinh. [Contract](CSATOJ_PARENT_DATA_CONTRACT.md), [vận hành](PORTAL_GOOGLE_GRANTS_ROLLOUT.md).

Lớp/roster, phân công/giá theo ngày và ledger nằm tại Portal, không suy từ membership/ranking OJ. Gia sư dùng `tutor_payment_accounts`/`tutor_record_receipt` để thu toàn bộ dư nợ dương của chứng từ đã chốt trong lớp hiện phụ trách; admin giữ chốt/đính chính/hoàn/đảo. [Học phí](BILLING_LOGIC.md).

Hồ sơ gia sư dùng `tutor_public_profiles` với achievements/certificates nhiều dòng, university/introduction và avatar registry; đã có migration 22/31. [Hồ sơ](TUTOR_PROFILES_20260923.md). Không thêm cột trùng hoặc upload chứng chỉ.

## Lưu trữ, xóa hoàn toàn và đối soát

Theo [quyết định 06/11](DECISIONS.md#lưu-trữ-và-xóa-hoàn-toàn--quyết-định-06112026), từ migration 77 API không còn hỗ trợ `archive`. Học viên và gia sư có API `hard_delete`; phụ huynh gửi `delete` và luôn xóa cứng. Không dùng action `delete` mơ hồ của học sinh/gia sư cũ. Từ migration 57, xóa học sinh chỉ gỡ liên kết của em đó. Giữ tài khoản phụ huynh, danh tính, số và quyền của các con còn lại. Khi hết con, khóa tra cứu cho tới khi có liên kết hợp lệ. Gia sư đã lưu trữ được chuyển sang ngừng hoạt động và giữ nguyên hạn chế đăng nhập. Xóa hoàn toàn gia sư xóa Auth và avatar. Dữ liệu dùng chung của người khác được giữ. Số đã giải phóng có thể được đăng ký lại; không bỏ ràng buộc một–một hoặc cho nhận số vẫn đang có chủ.

API admin kiểm Origin/phiên và gọi `admin_start_account_removal` bằng phiên admin với kind, ID, mode, request ID và revision hiện có. RPC lưu operation, thu hồi quyền và xử lý dữ liệu nghiệp vụ trong một transaction. Lệnh riêng dọn lịch sử được giới hạn theo operation và target; không tắt trigger toàn cục. Tài khoản nhân sự hoặc UID không thuộc riêng hồ sơ không bị xóa qua liên kết phụ huynh. Giá trị tác giả trong lịch sử dùng chung là UUID snapshot, không buộc Auth phải tồn tại.

Module server-only `lib/account-removal.ts` tiếp tục dọn Storage theo đường dẫn đã lưu, khóa hoặc xóa Auth bằng UID đã cố định, rồi gọi `finish_account_removal`. Không tra email/số để chọn tài khoản xóa. Trong lúc pending, UID phụ huynh không được claim/transfer lại. Auth và database không cùng transaction: lỗi/timeout có thể để dữ liệu nghiệp vụ đã xử lý nhưng Auth/Storage chưa xong; không được báo hoàn tất hoặc đổi UID để thử mù.

Trên web, thao tác chưa xác nhận xong nằm trong bảng **Thao tác tài khoản chưa hoàn tất**. **Thử lại** dùng cùng operation/request ID; mã thao tác được giữ trong trình duyệt, không lưu tên, số hoặc token. `removal_status` chỉ đọc trạng thái; `resume_removal` tiếp tục thao tác qua API có quyền admin. Nếu trình duyệt không còn mã, admin tra `csat_internal.account_removal_operations` trong môi trường được phép bằng truy vấn chỉ đọc rồi tiếp tục đúng request ID. Không dùng reset, provisioning hoặc ghi bảng trực tiếp để chữa.

Đối soát: xác nhận operation complete; Auth mục tiêu đã vắng mặt hoặc bị khóa đúng mode; Storage đã dọn với tutor hard-delete; số có thể được đăng ký lại. Khi báo quyền tài khoản đã đổi, giữ pending để admin kiểm UID/vai trò, không bỏ kiểm quyền. Các phụ huynh còn gắn học sinh đã xóa trước migration được dọn riêng bằng cùng nút/API; migration không tự xóa các hồ sơ cũ.

Danh sách học sinh/gia sư có nút xem hồ sơ đã lưu trữ (`?view=archived`); ở đó vẫn có **Xóa hoàn toàn**. Khi cần tiếp tục operation ngoài bảng recovery, admin đã đăng nhập gửi POST đến API quản lý đúng loại với `{ "action": "removal_status", "operationId": "UUID-thao-tac" }` để đọc trạng thái, hoặc `{ "action": "resume_removal", "operationId": "UUID-thao-tac" }` để tiếp tục. Dùng Origin của ứng dụng và UUID lấy từ operation; không kèm Auth UID hoặc sửa target.

Migration 35 đã áp production ngày 07/11/2026 theo quyền người dùng, sau backup/phục hồi/diễn tập và đối soát dữ liệu/quyền. Không chạy lại 30–35 hoặc reset 04/11. Migration không xóa hồ sơ thật; phát hành ứng dụng tương thích và nghiệm thu Auth/Storage trên môi trường thử vẫn là các bước riêng. Với môi trường khác, kiểm registry và backup, diễn tập trước khi áp đúng migration còn thiếu.

## Kiểm chứng khi thay đổi

Kiểm một và nhiều con, hai Google tranh số, request lặp, form revision cũ, chuyển/khóa giữa request, thay ID trên URL và Google trùng nhân sự. Với OJ kiểm receipt/revision/roster/429/cursor; với thu tiền kiểm phân công hiện tại, expected balance và request UUID.

Test fixture/PostgreSQL không thay phiên Supabase/OJ thật. Các đợt làm mới đã kết thúc; không chạy lại để sửa liên kết. Xem [bảo trì và dữ liệu lịch sử](../database/README.md#bảo-trì-và-dữ-liệu-lịch-sử).
