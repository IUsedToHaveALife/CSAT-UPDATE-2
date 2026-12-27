# Audit tổng thể CSAT-UPDATE-2

Ngày kiểm tra 2026-12-25 UTC

## Kết luận ngắn

Bộ logic Portal và dữ liệu thử đang ở trạng thái tốt trong phạm vi fixture. Không có lỗi chạy được xác nhận qua các bộ tự động đã chạy. Hệ thống chưa đủ điều kiện để gọi là ổn định trước khi phát triển tính năng mới vì bản audit hiện là working tree chưa chốt, kiểm thử browser phụ thuộc dịch vụ local chưa chạy được, và các hợp đồng với Supabase, Storage, Auth, email và CSATOJ thật chưa được xác nhận trong đợt này.

Mức sẵn sàng hiện tại là **vàng, chưa được phát triển tính năng mới**. Có thể tiếp tục phân tích hoặc sửa theo kế hoạch sau khi chốt một commit kiểm tra. Chỉ mở lại phát triển sau khi các cổng ở phần nghiệm thu cuối cùng đều đạt.

## Phạm vi và bản đồ hệ thống

Kho được kiểm tra là `CSAT-UPDATE-2`. Bản GDG và Portal gốc không được sửa.

| Thành phần | Vai trò | Nguồn dữ liệu và đường đi chính |
| --- | --- | --- |
| `CSAT-Learning-Portal/app` | Route Portal cho Admin, gia sư, phụ huynh và API | UI → route API → Supabase/PGlite → RPC và RLS |
| `CSAT-Learning-Portal/lib`, `features` | Quy tắc học tập, lịch, điểm danh, học phí, nhận xét, OJ và báo cáo | Được gọi từ route, Server Component và Client Component |
| `CSAT-Learning-Portal/database/migrations` | Lược đồ, RPC, RLS, trigger, lịch sử và dữ liệu tài chính | Các migration hiện có từ 01–43 và 45–90, trong đó 68–90 là phần mới nhất trong working tree |
| `CSAT-Learning-Portal/database/tests` | Kiểm tra lược đồ, quyền, giao dịch, đồng thời, nâng cấp và dữ liệu giả | PostgreSQL/PGlite fixture cô lập |
| `CSATOJ/deploy/csat_v2` | API và màn hình mở rộng OJ, đồng bộ contest, bài nộp, khóa học và quyền | Django extension → site-vnoj và máy chấm qua môi trường thử |
| `CSATOJ/deploy/csat_v2/qa` | Kịch bản HTTP, browser, lịch, review, OJ và phụ huynh | Cần Portal local, dữ liệu mẫu, tài khoản thử và một số trường hợp cần VM OJ |
| `.github/workflows/ci.yml` | Quality gate cho Portal, Node QA OJ, build và browser smoke công khai | Chạy trên checkout sạch của GitHub |

Các luồng có rủi ro cao đã được đọc theo chuỗi đầu vào → xác thực phạm vi → RPC hoặc giao dịch → snapshot lịch sử → projection cho vai trò khác. Phần được ưu tiên gồm đăng nhập, phân quyền, gia đình, ghi danh, lịch và học bù, điểm danh, học phí và chốt kỳ, nhận xét đã gửi, OJ access, đồng bộ contest, báo cáo và tiến trình chạy nền.

## Bằng chứng đã chạy

| Kiểm tra | Kết quả |
| --- | --- |
| `npm run check:repo` | Đạt, 1.045 mục, không có finding |
| `npm run typecheck` | Đạt, exit code 0 |
| `npm run lint:strict` | Đạt, exit code 0 |
| `npm run build` | Đạt, compile và sinh 101 trang tĩnh |
| `npm run test:repo` | 345 đạt, 0 lỗi |
| `npm run test:db` | 440 đạt, 0 lỗi |
| `python -B -m compileall -q deploy/csat_v2` | Đạt |
| Các file `qa/*.test.cjs` của CSATOJ | 8 bài đạt, gồm checkpoint, scheduler và review offline |
| `python -X utf8 scripts/check-portal-merge.py` | Đạt, 1.045 mục, không có finding |
| `git diff --check` | Có 1 lỗi hygiene tại `CSAT-Learning-Portal/features/classes/components/ClassScheduleSection.tsx:310`, dòng trống ở cuối tệp |
| `admin_dialogs.py .local/dialogs` | Không chạy được vì `127.0.0.1:3126` không có dịch vụ, trả `ConnectionRefusedError` |

Các bài database có nhiều ca đồng thời PostgreSQL và rollback. Chúng chứng minh tốt các invariant trong fixture. Chúng không chứng minh được hành vi của Supabase project thật, Storage, Auth provider, site-vnoj, máy chấm, email provider hoặc browser với dữ liệu đã cấu hình.

## Phát hiện đã xác nhận

### 1. Bản audit không có một mốc mã nguồn tái lập

**Tình huống**

Working tree đang có 440 dòng trạng thái Git, gồm 229 tệp sửa, 17 tệp xóa và 194 tệp untracked. Diff đã theo dõi có 246 tệp, 6.087 dòng thêm và 5.359 dòng xóa. Các migration 68–90 cùng nhiều route, component và QA mới chưa nằm trong commit hiện tại.

**Nguyên nhân gốc**

Nhiều đợt Portal và OJ được thực hiện trong cùng working tree mà chưa tách commit theo nghiệp vụ. Đây là đúng tình trạng đã ghi trong `docs/KE_HOACH_DON_DEP.md`.

**Hậu quả**

Kết quả test vừa chạy là kết quả của tập tệp hiện tại, không phải một commit có thể checkout lại. Một tệp mới bị bỏ quên khi commit sẽ làm bản phát hành khác với bản vừa audit.

**Mức độ**

P1, cổng phát hành.

**Cách tái hiện**

Chạy `git status --short` tại gốc kho. Sau đó xem `CSAT-Learning-Portal/scripts/package-release.cjs`. Script đóng gói dùng `git archive` từ `HEAD`, vì vậy nó cố ý bỏ working tree chưa commit.

**Xử lý tận gốc**

Đóng băng danh sách tệp cần giữ, tách commit theo năm nhóm nghiệp vụ, checkout commit mới trên bản sao sạch và chạy lại toàn bộ gate. Manifest phát hành phải ghi đúng commit đã audit.

**Kiểm thử và phòng ngừa**

Thêm bước `git diff --exit-code` sau khi chốt commit. Không cho phát hành nếu commit trong manifest khác commit đã kiểm thử. Không dùng kết quả chạy trên working tree để nghiệm thu release.

### 2. Kiểm thử browser nghiệp vụ và OJ chưa có bằng chứng trong đợt này

**Tình huống**

Không có listener tại các cổng 3100, 3126, 19765 hoặc 19222. Chạy bộ bắt buộc `python -B -X utf8 deploy/csat_v2/qa/admin_dialogs.py .local/dialogs` dừng ngay tại bước đăng nhập vì `127.0.0.1:3126` từ chối kết nối. Thư mục `.local` của kho chỉ có thư mục `dialogs`, không có phiên đăng nhập vai trò.

**Nguyên nhân gốc**

Môi trường Portal, dữ liệu mẫu, trình duyệt và VM OJ không được dựng trong phiên audit. Một số ca trước đây đã ghi rõ thiếu `.local/quan-tri.html` hoặc `.local/phu-huynh.html`.

**Hậu quả**

Chưa xác nhận được mở popup, giữ bản nháp, Back/Forward, tải lại, nhấn lặp, mất mạng, trạng thái mobile, quyền ba vai trò và giao contest qua UI. Vì vậy không thể xác nhận các sửa UI gần đây đã giữ nguyên chức năng.

**Mức độ**

P1, cổng nghiệm thu.

**Cách tái hiện**

Khởi động bộ local theo `CSATOJ/deploy/csat_v2/qa/start-local.ps1`, tạo phiên dữ liệu giả mới và chạy lại các bộ `admin_dialogs`, `admin_class_workflow`, `teaching_browser`, `profile_browser`, `tutor_schedule_profile`, `study_browser`, `growth`, `assignments_browser`, `operations_browser`, `journal_browser` và `funds_browser` ở 320, 390 và 1366 px.

**Xử lý tận gốc**

Tạo một lệnh dựng disposable environment có health check cho Portal, PGlite, MariaDB/VM OJ, ba tệp đăng nhập và chứng thư local. Bộ browser phải dừng với lỗi môi trường rõ ràng trước khi ghi kết quả đạt.

**Kiểm thử và phòng ngừa**

Lưu JSON kết quả và ảnh chụp ở thư mục local bị Git bỏ qua. Nghiệm thu mỗi vai trò bằng ít nhất một luồng đọc, một luồng ghi, một lỗi quyền, một retry sau mất mạng và một lần tải lại.

### 3. Hợp đồng với dịch vụ thật chưa được kiểm chứng

**Tình huống**

Các bài đã chạy dùng PGlite, PostgreSQL fixture, phản hồi giả và OJ mô phỏng. Tài liệu hiện hành ghi rõ chưa kiểm tra Supabase thật, chưa thử mật khẩu thật hoặc thi riêng trên máy chủ thật, chưa gửi email thật và chưa triển khai.

**Nguyên nhân gốc**

Kho tách môi trường thử khỏi dữ liệu thật, đúng nguyên tắc an toàn, nhưng chưa có một môi trường staging có quyền giới hạn và dữ liệu tổng hợp tương ứng toàn bộ tích hợp.

**Hậu quả**

Chưa biết các khác biệt về RLS, Auth session, Storage, timeout, Retry-After, schema OJ, kết quả chấm lại, khóa riêng, TLS, email lease và clock drift có làm thay đổi kết quả khi chạy ngoài fixture hay không.

**Mức độ**

P1, rủi ro phát hành chưa được chứng minh.

**Xử lý tận gốc**

Dựng staging disposable với schema 01–90, tài khoản giả ba vai trò, Storage bucket giả, email sink, OJ test organization và máy chấm snapshot. Giữ mọi khóa trong `.local`, không dùng dữ liệu thật.

**Kiểm thử và phòng ngừa**

Đối chiếu schema, policy, RPC, quyền đọc/ghi và dữ liệu trước/sau. Chạy lại đăng nhập, cấp và thu hồi quyền OJ, upload avatar, giao contest, chấm lại, đóng kỳ, rollback và khôi phục sau lỗi provider.

### 4. Bộ regression đang nghiêng mạnh về fixture, còn một số browser suite đã lệch hợp đồng

**Tình huống**

`test:repo`, `test:db`, build và typecheck đạt toàn bộ. Tuy nhiên `PROJECT_CONTEXT.md` ghi các bộ `attendance_content_browser.py` và `tutor_phase2_browser.py` còn kỳ vọng nhãn hoặc fixture cũ, bộ `admin_dialogs` không chạy được vì thiếu phiên đăng nhập, và một số đợt gần đây chỉ mới chạy TypeScript/ESLint. Vì vậy số test xanh không đại diện cho toàn bộ màn hình và hợp đồng người dùng.

**Nguyên nhân gốc**

Các thay đổi UI và nghiệp vụ được cập nhật nhanh hơn bộ fixture browser. Bộ test cũ chưa được phân loại rõ thành còn hiệu lực, cần cập nhật hoặc đã nghỉ.

**Hậu quả**

Một regression UI có thể vẫn lọt dù test tự động đạt. Người phát triển sau dễ dùng nhầm bộ cũ hoặc hiểu sai số lượng test nghiệm thu.

**Mức độ**

P1 trước khi mở rộng tính năng, P2 trong giai đoạn local.

**Xử lý tận gốc**

Lập ma trận vai trò × màn hình × thao tác × kích thước. Mỗi suite phải có trạng thái `active`, `stale` hoặc `retired`, fixture và commit dữ liệu rõ ràng. Cập nhật hoặc bỏ hẳn suite stale, không để chúng nằm trong tài liệu như bằng chứng đạt.

**Kiểm thử và phòng ngừa**

CI cần chạy ít nhất một browser flow Admin, gia sư và phụ huynh trên fixture disposable. Mỗi popup phải thử mở, nhập, xem trước, Back, hủy, xác nhận, lỗi và giữ nháp.

### 5. README đang mô tả thiếu migration hiện hành

**Tình huống**

README gốc nói Portal có 22 bản cập nhật cơ sở dữ liệu từ 46 đến 67. Working tree hiện có migration đến `20270116_90_review_publication.sql`, gồm 16 migration từ 75 đến 90.

**Nguyên nhân gốc**

Số liệu inventory được ghi tay sau các đợt thay đổi và không có bước sinh lại từ thư mục migration.

**Hậu quả**

Phiên Codex sau có thể khôi phục sai thứ tự, bỏ qua migration mới hoặc tưởng rằng schema hiện hành đã được mô tả đầy đủ.

**Mức độ**

P2, lỗi tài liệu có thể dẫn đến lỗi triển khai.

**Xử lý tận gốc**

Sinh bảng migration và trạng thái ứng dụng từ registry thật. Cập nhật README, `database/README.md`, `PROJECT_CONTEXT.md` và runbook phát hành trong cùng một commit với migration cuối.

**Kiểm thử và phòng ngừa**

CI kiểm tra số migration, phiên bản cuối và danh sách tài liệu không được lệch. Thử dựng schema sạch và nâng cấp schema có dữ liệu giả từ một bản cũ.

### 6. Chưa có kiểm thử tải toàn hệ thống

**Tình huống**

Có nhiều ca đồng thời ở PostgreSQL fixture, nhưng chưa có phép đo tải cho browser session, API OJ, hàng đợi email, worker đồng bộ mỗi phút, danh sách lớp lớn hoặc nhiều gia sư thao tác cùng lúc. `KE_HOACH_DON_DEP.md` cũng ghi các phép đo hiện tại dùng dữ liệu giả trên một máy và chưa đại diện cho tải trung tâm.

**Nguyên nhân gốc**

Kiểm thử tập trung vào đúng/sai và quyền. Chưa có ngưỡng tải hoặc mô hình số lớp, học sinh, contest, bài nộp và worker đồng thời.

**Hậu quả**

Không biết khi nào timeout, memory pressure, lock contention hoặc đồng bộ OJ làm chậm hay bỏ sót dữ liệu.

**Mức độ**

P2, rủi ro vận hành.

**Xử lý tận gốc**

Định nghĩa tải tối thiểu theo quy mô trung tâm và chạy benchmark có dữ liệu tổng hợp. Đo p95 latency, lỗi, lock wait, queue age, memory và số lần retry.

**Kiểm thử và phòng ngừa**

Đặt ngưỡng nghiệm thu cho từng nhóm. Chạy lại khi thay đổi RPC, query, worker hoặc contract OJ.

### 7. Có một lỗi hygiene nhỏ trong tệp UI

**Tình huống**

`git diff --check` báo dòng trống thừa ở cuối `CSAT-Learning-Portal/features/classes/components/ClassScheduleSection.tsx:310`.

**Mức độ**

P3.

**Xử lý**

Xóa dòng trống khi chạm tệp này và giữ `git diff --check` là gate bắt buộc.

## Những gì chưa phải lỗi đã xác nhận

Không có lỗi runtime nào được xác nhận trong 345 bài Portal, 440 bài database, build production, typecheck, lint strict, compile Python hoặc 8 bài Node QA OJ đã chạy. Các nguy cơ sau chưa có đủ bằng chứng để gọi là lỗi

- Phân quyền trên Supabase project thật và Auth thật.
- Storage avatar thật, email provider thật và Google OAuth thật.
- Contest riêng tư, chấm lại và đồng bộ kết quả trên máy OJ thật.
- Browser flow của ba vai trò trong phiên local đầy đủ.
- Thiết bị thật, mạng chập chờn thật và tải đồng thời ngoài fixture.
- Khôi phục bản lưu thật hoặc migration trên dữ liệu thật.

## Phân loại số lượng

| Nhóm | Số lượng | Diễn giải |
| --- | ---: | --- |
| Lỗi nghiệp vụ/runtime đã xác nhận | 0 | Không có bài tự động hoặc build nào thất bại trong phạm vi đã chạy |
| P1 cần chặn nghiệm thu | 4 | Mốc mã nguồn chưa tái lập, browser QA chưa chạy, tích hợp thật chưa xác nhận, regression browser lệch hợp đồng |
| P2 cần xử lý trước phát hành | 2 | Inventory migration sai và thiếu benchmark tải |
| P3 | 1 | Dòng trống cuối tệp |
| Rủi ro chưa xác nhận | 6 | Các tích hợp thật, tải, thiết bị, phục hồi và dữ liệu cũ nêu ở phần trên |

Các P1 là cổng chất lượng và bằng chứng. Chúng không được tính là lỗi nghiệp vụ đã xảy ra trên dữ liệu người dùng.

## Kế hoạch xử lý theo thứ tự phụ thuộc

### Nhóm 0 — Chốt baseline và bảo toàn

- Sao chép working tree và các tệp `.local` vào khu vực riêng ngoài Git.
- Lập manifest toàn bộ tệp thay đổi, migration, fixture và kết quả test.
- Tách commit theo Portal UI/API, database, CSATOJ, QA và tài liệu.
- Không xóa hoặc reset working tree đang có dữ liệu trước khi có bản lưu kiểm tra.

**Nghiệm thu**

Có một commit sạch, checkout được trên máy khác, manifest trỏ đúng commit và `git status` sạch trên bản audit.

### Nhóm 1 — Dựng môi trường kiểm thử browser và OJ

- Dựng disposable Portal, PGlite/PostgreSQL fixture, MariaDB/VM OJ và ba phiên đăng nhập.
- Chạy các suite active ở 320, 390 và 1366 px.
- Cập nhật hoặc loại suite stale trước khi ghi kết quả nghiệm thu.

**Nghiệm thu**

Ba vai trò hoàn tất luồng đọc, ghi, từ chối quyền, retry, tải lại và giữ nháp. Không có kết quả `pass` nào nếu health check hoặc fixture thiếu.

### Nhóm 2 — Xác minh contract và quyền

- Kiểm staging disposable với schema 01–90.
- Kiểm Auth, RLS, Storage, email sink, OJ organization, contest riêng tư, chấm lại và thu hồi quyền.
- Kiểm lỗi provider, timeout, Retry-After, duplicate request và recovery sau restart.

**Nghiệm thu**

Dữ liệu trước/sau khớp snapshot, quyền ba vai trò đúng, không lộ dữ liệu chéo, thao tác lặp không tạo bản ghi hoặc giao dịch trùng, provider lỗi không báo thành công giả.

### Nhóm 3 — Dữ liệu lịch sử, tài chính và concurrency

- Dựng dữ liệu cũ trước migration 68, giữa 68–89 và sau 90.
- Kiểm nâng cấp, rollback, chốt kỳ, hoàn/đảo, học bù, đổi gia sư, ghi danh chờ và review đã gửi.
- Chạy concurrency theo tải đã định nghĩa cho billing, attendance, OJ grants, email leases và background sync.

**Nghiệm thu**

Không mất bản ghi lịch sử, chứng từ đã chốt không bị sửa trực tiếp, số dư không âm giả, retry idempotent và mọi xung đột trả lỗi có thể xử lý.

### Nhóm 4 — Đồng nhất tài liệu và release gate

- Sửa inventory migration và các trạng thái kiểm thử trong README, `PROJECT_CONTEXT.md` và runbook.
- Sinh inventory từ nguồn thật.
- Chạy `check:repo`, `diff --check`, typecheck, lint, build, test Portal, test DB, Node QA OJ, browser QA và merge check trên cùng commit.

**Nghiệm thu**

Tài liệu nói đúng số migration và test. Archive, manifest và checksum đều sinh từ commit đã audit. Không có thay đổi untracked bị bỏ khỏi gói.

### Nhóm 5 — Audit độc lập và mở khóa phát triển

- Đọc lại các luồng có tiền, quyền, dữ liệu riêng, chốt kỳ, OJ và background jobs từ đầu vào đến projection.
- Đối chiếu danh sách phát hiện của vòng đầu với log và kết quả vòng hai.
- Chỉ mở khóa tính năng mới sau khi tất cả P1 đóng và P2 có quyết định xử lý được ghi lại.

**Nghiệm thu cuối**

- Commit sạch và có checksum.
- 100% suite active đạt trên fixture tái lập.
- Browser ba vai trò đạt trên ba kích thước.
- Staging contract đạt cho Auth, RLS, Storage, OJ và email sink.
- Dữ liệu cũ nâng cấp và rollback đạt.
- Không có lỗi P1 hoặc P2 chưa có chủ sở hữu, bằng chứng và phương án hoàn tác.
- Có benchmark tải và ngưỡng p95, error rate, lock wait, queue age đã đạt.

## Quy trình ngắn cho các lần phát triển sau

1. Tạo branch hoặc commit nhỏ theo một nghiệp vụ.
2. Ghi rõ phụ thuộc Portal, OJ, migration, fixture và dữ liệu cần giữ.
3. Chạy unit/database và browser flow của đúng vai trò trước khi mở rộng phạm vi.
4. Chạy toàn bộ gate trên checkout sạch của commit.
5. Lưu manifest, log, ảnh và dữ liệu giả ở thư mục local bị bỏ qua.
6. Cập nhật `PROJECT_CONTEXT.md` bằng kết quả đã kiểm chứng và giới hạn còn lại.
7. Chỉ phát hành từ commit đã audit, không phát hành trực tiếp từ working tree.

## Quyết định cuối đợt

Hiện chưa nên quay lại phát triển tính năng mới. Có thể quay lại sau khi hoàn tất Nhóm 0–2 và đóng bốn P1. Nhóm 3–5 là điều kiện để tuyên bố ổn định dài hạn trước khi phát hành hoặc nhận dữ liệu thật.

Báo cáo này không sửa code, không đổi dữ liệu thật, không đẩy GitHub và không triển khai máy chủ.

## Phạm vi chưa kiểm tra được

Chưa dựng lại VM OJ hoặc Portal local trong phiên này. Chưa chạy browser QA với dữ liệu mẫu, Supabase/Auth/Storage thật, email thật, Google OAuth thật, máy chấm thật, thiết bị thật, tải ngoài fixture, khôi phục dữ liệu thật hoặc migration trên production. Vì vậy báo cáo không khẳng định các phạm vi đó đã an toàn.

## Cập nhật ngày 26/12/2026

Kết quả sau đợt kiểm tra ban đầu nằm trong [báo cáo P1 local](P1_LOCAL.md). Các nhận định bên trên phản ánh tình trạng ngày 25/12.
