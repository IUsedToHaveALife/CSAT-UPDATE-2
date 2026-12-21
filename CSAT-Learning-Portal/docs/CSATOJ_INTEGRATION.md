# Bàn giao tích hợp Portal ↔ CSATOJ

Đối chiếu ngày **12/11/2026**. Nguồn Portal: [thiennhan13/CSAT-Learning-Portal](https://github.com/thiennhan13/CSAT-Learning-Portal), nhánh `main`. Tài liệu này dành cho phía OJ; [PROJECT_STATUS](PROJECT_STATUS.md#repository-và-môi-trường) sở hữu bằng chứng CI/deployment mới nhất.

## Tiến độ và thay đổi cần biết

- Portal đã có exchange/receipt, đọc accounts, kết quả buổi và lịch lượt nộp. Bản `8b6c31a` bổ sung nhập **tên/slug tổ chức**, đã push main, CI Node 24/PostgreSQL 17 và Vercel Production **success**; bằng chứng tại PROJECT_STATUS.
- Contest nhận ID số hoặc mã chữ. Tổ chức chỉ nhận tên đầy đủ/slug ở giao diện; cả hai vẫn lưu **ID số OJ có sẵn** làm khóa nội bộ. Giữ mapping cũ, không tạo ID mới hoặc đối tượng trên OJ.
- Thay đổi này dùng API accounts/grants hiện có: **không yêu cầu endpoint, migration, cờ hoặc biến môi trường OJ mới**.
- Mã OJ local đã có `data.activity` tại `judge/csat_portal/activity.py`, gọi từ `accounts.py`, đặc tả `docs/PORTAL_ACTIVITY.md`. Chưa xác nhận commit/cờ đang chạy trên VPS hoặc nghiệm thu hai hệ thống bằng dữ liệu thử được phép.

## Ranh giới trách nhiệm

| Portal | CSATOJ |
|---|---|
| Hồ sơ học sinh, lớp, buổi, roster lịch sử; mapping student/profile, class/organization, session/contest | Tài khoản OJ, tổ chức/membership, contest, bài nộp, điểm và hạng |
| Phụ huynh đăng nhập Google → nhận một hồ sơ qua số điện thoại; một phụ huynh/một số/một học sinh | Admin OJ cấp mã một lần cho tài khoản học sinh; quản lý grant/revision và thu hồi |
| Kiểm quyền phụ huynh/nhân sự và mapping trước–sau HTTP | Kiểm grant và phạm vi công bố trước–sau tổng hợp dữ liệu |

Không dùng mã OJ làm mã đăng nhập phụ huynh. Mô tả mã mời phụ huynh trong tài liệu OJ cũ đã được Portal thay bằng Google/phone claim. Không chia sẻ phone, Gmail, học phí hoặc Google Auth sang OJ. Không tự tạo tài khoản, membership hay đăng ký contest; không gọi bindings/parent-batch legacy.

## Kết nối máy chủ

Base URL: `https://csatoj.vn/api/csat/v2/`. Env Portal hiện có: `CSAT_OJ_ENABLED`, `CSAT_OJ_ORIGIN`, `CSAT_OJ_INSTANCE_ID`, `CSAT_OJ_READ_KEY`, `CSAT_OJ_MANAGE_KEY`. Read/manage là hai key riêng, chỉ lưu server; không đưa vào browser, URL, Git hoặc log.

Mọi request có `X-CSAT-OJ-Instance`, `X-CSAT-Portal-Key`; route accounts có profile ID thêm `X-CSAT-Grant-Revision`. POST dùng JSON. Giữ HTTPS, không redirect, timeout upstream 8 giây, `private, no-store`; tôn trọng quota/`Retry-After`. Envelope: `api_version="csat-portal-v2"`, `instance_id`, `as_of`, `data`.

| API OJ | Portal sử dụng |
|---|---|
| `POST connections/exchange/` | Manage key; `{code, request_id}`. Mã 43 ký tự, một lần/10 phút. Portal lưu UUIDv4 và digest trước HTTP |
| `GET connections/exchanges/<request_id>/` | Đối soát cùng UUID khi timeout; không tự tăng grant revision. 404 receipt không đủ kết luận exchange thất bại |
| `GET accounts/<profile_id>/` | Summary và `data.activity`; chọn năm qua `from`/`until` hiện có. Tổng tích lũy không bị thay bởi lịch năm |
| `GET accounts/<profile_id>/organizations/?limit=20&cursor=…` | `items` gồm `organization_id`, `slug`, `name`, `url`; `next_cursor: null` là hết danh sách |
| `GET accounts/<profile_id>/contests/` và `contests/<key>/` | ID số và mã `key` là hai trường khác nhau; chỉ đọc contest trong phạm vi tài khoản có grant |
| `POST accounts/<profile_id>/class-results/` | Chỉ đọc; gửi contest IDs, roster lịch sử, `roster_complete` và grant revision từng thành viên. Kết quả gồm hạng/tổng theo quyền |

## Cách mapping hoạt động

**Contest của buổi:** tối đa 20 ID số/mã, phân cách bằng dấu phẩy. Tra mã cần chọn học sinh có liên kết OJ active và đã đăng ký/tham gia contest. Mọi mã phải đổi được thành ID an toàn, không trùng trước khi lưu một lần. ID số vẫn lưu trực tiếp, chưa kiểm tồn tại từ xa. Để trống và lưu để gỡ tất cả contest của buổi.

**Tổ chức của lớp:** chọn học sinh có grant và thuộc tổ chức. Nhập tên đầy đủ hoặc slug sau `/organization/`, không nhập số/URL. Portal đọc hết membership, ưu tiên slug chính xác; tên so sánh Unicode NFC, không phân biệt hoa thường/khoảng trắng nhưng giữ dấu. Tên trùng phải dùng slug. Giới hạn 25 trang × 20 mục/20 giây; lỗi, danh sách chưa đủ, cursor lặp hoặc tài khoản thay đổi đều không lưu, giữ bản nhập để thử lại.

Mapping thuộc Portal và ghi qua RPC có kiểm quyền/revision. Organization chỉ để đối chiếu, không quyết định roster hoặc hạng lớp. Phụ huynh không thấy phần quản lý organization; contest được hiển thị tại **Kết quả CSATOJ → Kết quả và xếp hạng theo buổi** khi có quyền đọc/công bố.

## Nội dung cần phía OJ xác nhận

1. Commit/cờ grants đang chạy trên môi trường đích, instance đúng và hai key hoạt động; chỉ báo trạng thái, không gửi secret.
2. Với tài khoản thử được phép: organization tên/slug/ID và cursor; contest key/ID đã đăng ký; hai contest cùng roster, hạng lớp và toàn contest. Kiểm trùng tên, đổi membership, revoked/revision 409, quota 429 và thu hồi giữa request.
3. Bản đang chạy có `data.activity`: đối chiếu từng ngày/tổng lượt, ngày Việt Nam, năm nhuận, 0 khác null và frozen/withheld theo [contract dữ liệu phụ huynh](CSATOJ_PARENT_DATA_CONTRACT.md). Không suy số bài AC hoặc mức thành thạo từ lượt nộp/hạng.
4. Exchange timeout → đối soát receipt cùng UUID; không reset operation hoặc đổi UUID để thử lại mù. Pilot một học sinh/nhiều lớp và một lớp/hai contest ở cả hai hệ thống.

Bằng chứng bàn giao: môi trường, commit hai phía, thời điểm/múi giờ, endpoint đã ẩn định danh, HTTP/error code và UUID nếu là exchange. Không gửi mã kết nối, key, cookie hoặc payload học sinh thật. Build/fixture/CI/Vercel success chưa thay nghiệm thu này.

## Điểm nối mã và kiểm thử

[OJWorkspace](../components/oj/OJWorkspace.tsx) → [API mapping](../app/api/oj/links/route.ts) / [reader có kiểm quyền](../lib/oj-account-api.ts) → [transport grants](../lib/oj-grants-server.ts), [schema/resolver](../lib/oj-grants.ts) → RPC trong [migration 32](../database/migrations/20261031_32_oj_account_grants.sql).

Local Node 24.22.1: **59/59 repo, 353/353 database/API**, không skip; typecheck/lint/build và Edge 320–1440px đạt. Ca kiểm tại [OJ API tests](../scripts/tests/oj-api.test.cjs), [grant/RPC tests](../database/tests/portal-grants.test.cjs), [Edge fixture](../scripts/run-oj-ui.cjs). Không ghi OJ/Supabase thật trong đợt sửa này. Phía OJ đọc `PORTAL_HANDOFF.md` → `PORTAL_CONNECTION_API.md` → `PORTAL_ACCOUNT_API.md` → `PORTAL_ACTIVITY.md` cùng tài liệu này.

## Phân nhóm contest và báo cáo chi tiết trên nhánh thử nghiệm

### Liên kết buổi học

Áp dụng migration `20261220_46_oj_contest_groups.sql` sau bản 45. Gia sư phụ trách lớp hoặc quản trị viên nhập ID hoặc mã contest cho từng nhóm **Trên lớp**, **Bài tập về nhà**, **Khác**. Cùng một ID được dùng ở nhiều nhóm. Một buổi có tối đa 20 ID khác nhau. Các ID cũ hiện trong **Chưa phân loại**. Nhập lại ID vào một nhóm rồi lưu để gắn nhãn. Xóa ID ở tất cả các ô để gỡ khỏi buổi.

`POST /api/oj/links` với `kind=session` nhận thêm `groups`, mảng các cặp `{contest_id, category}`. Ba giá trị hợp lệ lần lượt là `classwork`, `homework`, `other`. Mỗi ID phải có trong `values`. Hàm `oj_save_session_groups` dùng cùng quyền, khóa và phiên bản với `oj_save_local_mapping`. Gửi mảng rỗng để bỏ toàn bộ nhãn. Bỏ qua trường này khi dùng giao diện cũ để giữ nhãn của ID còn lại. Đọc điểm vẫn gửi danh sách ID duy nhất. Điểm, hạng và tổng do OJ trả. Một contest xuất hiện ở hai nhóm vẫn chỉ đóng góp một lần vào tổng.

### Dữ liệu đề xuất cho O1–O3

**Mặc định tắt**. Chỉ đặt `CSAT_OJ_DETAILS_ENABLED=true` trên máy chủ sau khi xác nhận hai phần mở rộng bên dưới trên OJ thử nghiệm. Chưa kiểm chứng với CSATOJ trực tuyến. Giữ nguyên envelope v2, khóa đọc và phiên bản quyền. Không lưu phản hồi. Thiếu quyền, mất kết nối hoặc tài khoản thay đổi thì bỏ kết quả cũ. Đặt lại cờ về `false` để quay về điểm tổng và lịch lượt nộp, vẫn giữ nhãn trên Portal.

1. `POST accounts/<profile_id>/class-results/` giữ nguyên yêu cầu. Mỗi contest đã công bố có thể thêm `problems`. Mỗi dòng gồm `problem_id`, `name`, `status`, `score`, `max_score`, `submission_count`, `updated_at` có múi giờ. Trạng thái `available` có điểm kể cả 0. Ba trạng thái `pending`, `not_submitted`, `withheld` có điểm null và số lượt tương ứng dương, 0, null. OJ chỉ gửi thông tin được phép công bố của đúng hồ sơ. Portal không trả chi tiết khi bảng điểm đóng băng, bị ẩn, chưa tham gia hoặc bị loại.
2. `POST accounts/<profile_id>/practice/` nhận `from_date` (null nếu xem toàn bộ), `until_date` và `contest_ids`. Khoảng ngày gồm cả hai đầu theo giờ Việt Nam. Phản hồi phải trả đúng khoảng ngày, `account`, `status`, `contests` và `submissions`. Mỗi contest có `contest_id` và danh sách đầy đủ `problem_ids`, kể cả bài chưa làm. Mỗi lượt có ID duy nhất, thời điểm nộp có múi giờ, ID bài, ID contest hoặc null, cờ chấm chính thức, trạng thái, điểm hiện hành sau chấm lại và điểm tối đa. Xem [lược đồ](../lib/oj-practice.ts) và [dữ liệu giả trong kiểm thử](../scripts/tests/oj-api.test.cjs). OJ phải trả `limited` hoặc `unavailable` nếu không đọc đủ. Portal ẩn báo cáo nếu trạng thái khác `available`, thiếu một contest hoặc có lượt bị ẩn. Giới hạn một lần đọc là 1.000 contest, 500 bài mỗi contest, 100.000 lượt, thân yêu cầu tối đa 16 KiB. Vượt giới hạn sẽ báo lỗi.

Học sinh có điểm danh ở buổi chưa hủy nhận bài theo ngày học, kể cả khi vắng. Chỉ giờ có mặt mới dùng để phân loại bài không có nhãn. Gia sư chỉ dùng lịch và nhãn của lớp mình phụ trách. Phụ huynh xem theo hồ sơ con đã liên kết. Bài đã gắn nhóm **Khác** và **Chưa phân loại** có thống kê riêng. Mỗi bài tính một lần trong tổng kỳ. Chỉ lần chấm chính thức đạt đủ điểm mới được tính đúng. Tỷ lệ bài về nhà lấy số bài đúng từ ngày giao đầu tiên trong kỳ tới hết kỳ chia cho số bài khác nhau được giao trong kỳ.

Kiểm thử cô lập dùng `node --test scripts/tests/oj-api.test.cjs` và `node --test database/tests/portal-grants.test.cjs database/tests/oj-concurrency.test.cjs`. Hai ca đồng thời cần Windows với PostgreSQL nhúng. Trước khi bật cờ trên môi trường thử, kiểm tra thêm một hồ sơ học hai lớp, hai contest trùng bài, một contest riêng tư và một lần thu hồi quyền.

### Bảng điểm lớp và biểu đồ luyện tập

Migration `20261220_51_oj_scoreboard.sql` bổ sung danh sách buổi qua `oj_session_roster`. Ở trang Kết nối CSATOJ của quản trị viên hoặc gia sư, chọn lớp và buổi đã gắn contest, bấm **Xem bảng điểm**. Gia sư chỉ xem học sinh còn ghi danh trong lớp đang phụ trách và có trong danh sách buổi. Quản trị viên đọc danh sách buổi, kể cả học sinh đã rời lớp, trừ hồ sơ đã xóa. Buổi đã hủy không có bảng điểm lớp. Phụ huynh không được đọc danh sách này.

Mỗi trang tối đa 8 học sinh, đọc lần lượt khi người dùng yêu cầu. Mỗi tài khoản có quyền đọc riêng. Portal đối chiếu danh sách và phiên bản trước và sau khi tải trang. Thay đổi quyền hoặc liên kết trong lúc đọc có thể khiến cả trang cần tải lại. Bấm **Đồng bộ ngay** để lấy lại điểm, kể cả điểm đã giảm. Điểm tổng có thể xem với v2 hiện hành. Các cột theo bài cần phần mở rộng O1. Khi đang hiển thị bảng đã mở, trình duyệt tự tải lại mỗi phút và kiểm tra quyền từng lượt.

Với máy chủ Node chạy liên tục, áp dụng migration 53 rồi bật `CSAT_OJ_SYNC_ENABLED=true` cùng `CSAT_OJ_ENABLED=true`. Tác vụ nền chạy ngay khi khởi động và mỗi phút, tối đa 60 cặp học sinh và buổi học mỗi lượt, ưu tiên bản chưa đồng bộ hoặc cũ nhất. Tối đa bốn lượt đọc đồng thời và vẫn tuân thủ hạn ngạch OJ. Kết quả lưu riêng trong `csat_internal.oj_sync`, không chứa tên hay khóa. Khi mất quyền hoặc lỗi, tác vụ xóa kết quả tương ứng và không nhận phản hồi từ lượt đã cũ. Giao diện luôn đọc lại theo quyền hiện hành. Cờ mặc định tắt ở môi trường khác.

Trong báo cáo luyện tập, bật hoặc tắt bài về nhà và bài trên lớp độc lập. Tự luyện luôn được tính. Biểu đồ nhóm theo ngày trong tuần, theo tuần trong tháng, theo tháng khi xem toàn bộ. Khoảng tùy chọn tối đa 14 ngày chia theo ngày, tối đa 84 ngày chia theo tuần, dài hơn chia theo tháng. Mỗi cột loại trùng bài riêng. Tổng kỳ loại trùng lần nữa nên cộng số bài của các cột có thể lớn hơn tổng kỳ. Các ngày tương lai trong tuần hiển thị “Chưa tới”.
