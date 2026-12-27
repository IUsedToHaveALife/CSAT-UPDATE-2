# CSAT UPDATE 2 · Kế hoạch dọn dẹp và kiểm chứng

**Ngày rà soát 22/12/2026 · Phạm vi cục bộ · Mốc Git 3a3bed9**

CSAT UPDATE 2 nối lớp, buổi học và tài chính của Portal với contest và bài nộp trên CSATOJ. Bản thử dùng nhiều phiên quản trị, gia sư và phụ huynh, một hàng đợi PGlite, một máy ảo OJ và các tác vụ chạy nền. Các phép đo dưới đây dùng dữ liệu giả trên một máy, chưa đại diện cho tải thực tế của trung tâm.

**Quyết định** — Chỉ phát triển trong kho [CSAT-UPDATE-2](../README.md). Kho GDG dừng phát triển, Portal gốc giữ để đối chiếu. Cả hai kho cũ đều có thay đổi chưa commit. Không xóa lịch sử hoặc đồng bộ đè mã giữa các kho. 153 mục đã thay đổi trong kho gộp trước khi kiểm tra, vì vậy `git diff HEAD` gồm cả việc của những đợt trước.

## 1. Kết quả rà soát theo mức ưu tiên

Các đường dẫn bắt đầu bằng `Portal/` chỉ [CSAT-Learning-Portal](../CSAT-Learning-Portal), `OJ/` chỉ [CSATOJ/deploy/csat_v2](../CSATOJ/deploy/csat_v2).

### Cần sửa trước

| # | Vị trí và trường hợp | Hậu quả nếu giữ nguyên | Xử lý và bằng chứng |
|---|---|---|---|
| 1 | Hai thư mục `node_modules` của Portal và `database/tests` là liên kết thư mục sang kho gốc. KaTeX có trên máy nhưng thiếu trong tệp khóa. | Cài lại phụ thuộc có thể tác động cả hai kho. Bản cài mới thiếu tài nguyên hiển thị công thức OJ. | Đã cài độc lập vào thư mục tạm, thay đúng hai liên kết và xác nhận đường dẫn thật. Khóa KaTeX 0.16.47 cho môi trường phát triển. Đã thử đóng gói KaTeX và SheetJS. |
| 2 | [Lệnh mở Portal](../CSAT-Learning-Portal/scripts/start-update-2.ps1#L5), [máy chủ thử](../CSATOJ/deploy/csat_v2/qa/parent.cjs#L4) và các bài kiểm tra còn dùng 3116, 53668. Hai bản chạy cục bộ còn khác nhau ở cổng proxy. | Có thể mở nhầm kho, gọi sai dịch vụ nhận xét hoặc gửi yêu cầu thử vào phiên cũ. | Đã thống nhất Portal 3126, API 53678, proxy 19766. Python dùng chung `portal_login.ORIGIN`. Kiểm tra tệp đăng nhập, tiến trình và cổng trước khi dùng lại. Hai bản chạy tạm chỉ còn gọi một tệp nguồn. |
| 3 | [Tác vụ đồng hành](../CSATOJ/deploy/csat_v2/qa/family.cjs#L50) gửi khóa tác vụ nhưng thiếu phiên mà [API](../CSAT-Learning-Portal/app/api/local/companion/route.ts#L5) yêu cầu. | Lệnh chốt lúc 22 giờ và đối soát lúc 0 giờ 15 có thể bị từ chối rồi lặp mỗi phút. | Đã cấp phiên riêng cho phụ huynh giả lập, làm mới khi hết hạn. Vẫn kiểm tra khóa, máy cục bộ và quyền xem con. Đã thử giờ biên, phiên hết hạn sau 8 tiếng và tình huống 503 rồi 204 bằng phản hồi giả lập. Còn thử trọn chu trình khi mở lại phiên. |
| 4 | [Thiết lập kiểm thử](../CSAT-Learning-Portal/database/tests/portal-upgrade-helper.cjs#L17) có nhiều bản sao. Bốn ca quản trị gọi `student_grade` trước khi nạp cấu hình lớp. | 4/411 ca ban đầu lỗi. Kiểm thử cũ còn xem khối lớp là dữ liệu nhập tay. | Dùng một hàm dựng PGlite cho Portal và năm bộ kiểm thử, nạp cấu hình lớp khi cần. Kiểm tra ngày sinh quyết định khối và cập nhật hàng loạt bị hoàn tác khi phiên bản sai. Sau khi thêm một ca, 412/412 đạt. |
| 5 | [Kiểm tra Git](../CSAT-Learning-Portal/scripts/check-repository.cjs#L49) và [đóng gói](../CSAT-Learning-Portal/scripts/package-release.cjs#L11) từng đọc đường dẫn từ gốc kho trong khi Portal nằm ở thư mục con. Workflow cũng nằm trong thư mục con. | Đọc sai tệp đã đưa vào vùng chờ commit, không tìm thấy package.json hoặc bỏ lỡ kiểm tra tự động. | Đã sửa phạm vi theo thư mục Portal, chuyển [CI](../.github/workflows/ci.yml) về gốc kho và thêm kiểm thử OJ. Kho Git giả xác nhận phát hiện tệp lỗi trong vùng chờ, gói Portal không chứa tệp kho bên cạnh. Chưa chạy GitHub Actions. |
| 6 | Next.js 16.4.1 dừng lần build đầu và báo cần cập nhật bảo mật. | Chạy tiếp phiên cũ sẽ giữ phiên bản đã nạp. | Đã nâng Next.js và eslint-config-next lên 16.4.6, giữ nguyên các gói ngoài nhóm Next.js. Cài sạch và build đạt 98/98 trang, không còn cảnh báo đó trong lần build cuối. |

### Nên sửa để tránh chậm và tích rác

| # | Vị trí và trường hợp | Hậu quả nếu giữ nguyên | Xử lý và bằng chứng |
|---|---|---|---|
| 7 | [Quyền OJ](../CSATOJ/deploy/csat_v2/access.py#L51) tra năm quan hệ cho từng contest và kiểm tra lặp cùng người ở nhiều quyền. | Thêm ba contest làm số truy vấn của một lần đồng bộ tăng từ 69 lên 84. | Đã nạp theo nhóm, giữ nguyên cảnh báo quyền riêng và chỉ thu hồi phần do Portal quản lý. Cùng phép đo cho kết quả 54 và 54. Đã thử trên MariaDB và hoàn tác. |
| 8 | [Đồng bộ giao bài](../CSAT-Learning-Portal/scripts/local/assignments.cjs#L308) truy vấn riêng từng lớp mỗi vòng chạy. | Với N lớp, riêng bước tìm hồ sơ tham gia cần N truy vấn. | Đã gộp còn một truy vấn, nhóm theo lớp và contest. Ca PGlite ba lớp kiểm tra contest trùng mã, thành viên trùng, tài khoản ngừng hoạt động, khác máy chấm và buổi hủy. |
| 9 | [Đối soát tài khoản](../CSAT-Learning-Portal/scripts/local/oj-access.cjs#L185) tìm tuyến tính từng hồ sơ. Lúc khởi động chưa kết nối được, mỗi lần thử lại đều thêm sự kiện. | Khi OJ mất kết nối lâu, nhật ký lặp và tệp lưu bị ghi lại nhiều lần. | Dùng bảng tra theo mã hồ sơ. Hai lần thử nền liên tiếp khi mất kết nối chỉ thêm một sự kiện. Vẫn thử lại, ghi nhận thao tác có người thực hiện và kiểm tra trạng thái sau phục hồi. |
| 10 | [PostgreSQL tạm](../CSAT-Learning-Portal/database/tests/isolated-postgres.cjs#L19) và [kiểm thử đồng thời](../CSAT-Learning-Portal/database/tests/portal-concurrency.test.cjs#L88) giữ cả dữ liệu và chương trình sau khi dừng. | Nhiều lượt kiểm tra để lại hàng GB, có cả mật khẩu thử. | Đã dọn thư mục riêng sau khi đóng kết nối, dừng máy chủ và kiểm tra thư mục cha. Không còn thư mục PostgreSQL của lần chạy cuối. |
| 11 | [Khởi động máy ảo](../CSATOJ/deploy/csat_v2/qa/start-local.ps1#L42) chạy trước khi đóng gói và thiếu hai phụ thuộc Django có sẵn trong bộ nhớ đệm cũ. | Có thể để lại VM chiếm cổng khi chuẩn bị tài nguyên thất bại. Bài thử giao diện cũ còn chạy và chỉnh dữ liệu mẫu mỗi lần mở. | Đã đưa chuẩn bị phụ thuộc lên trước QEMU, khai báo đủ tám gói, tách bộ đối chiếu đầy đủ sang `-Verify`. Mặc định giữ kiểm tra đăng nhập và quy trình tạo 25 lượt nộp mẫu. Chưa thử khởi động từ trạng thái tắt hẳn. |

## 2. Phạm vi đã dọn

| Nhóm | Dung lượng tệp đã xóa | Điều kiện |
|---|---:|---|
| 20 ảnh ghi tạm QEMU cũ | 6.204.757.504 byte | Đúng định dạng, cũ hơn phiên hiện tại và mở độc quyền được. Giữ hai tệp máy ảo đang dùng. |
| 18 thư mục PostgreSQL thử của GDG | 2.925.500.864 byte | Có cấu trúc bộ thử, không còn tiến trình riêng, tệp PID hoặc liên kết thư mục. |
| Trọng số 8B và 14B dùng đối chiếu | 14.029.538.496 byte | Đã kiểm tra SHA-256. Giữ mô hình 4B và báo cáo cũ. Chỉ cần tải lại nếu [chạy lại so sánh ba mô hình](../CSATOJ/deploy/csat_v2/qa/REVIEW_BENCHMARK.md). |
| 13 thư mục PostgreSQL thử cũ trong Temp | 1.910.814.376 byte | Đúng mẫu bộ kiểm thử CSAT, có dữ liệu PostgreSQL tạm, không có tiến trình, liên kết hay tệp PID. |
| **Tổng** | **25.070.611.240 byte** | Khoảng **25,07 GB** theo kích thước tệp. Dung lượng trống tăng thực tế còn phụ thuộc các gói đã cài độc lập và tệp thưa của QEMU. |

- Đã bỏ tệp trung gian `scripts/local/studio.cjs` sau khi tra mã nguồn, kiểm thử và hai bản chạy cục bộ. Trang giao bài dùng `assignments.cjs`. Giữ chặn ghi qua đường dẫn cũ, lịch sử công bố, migration, giấy phép và thông tin nguồn.
- Đã chuyển mô hình 4B, bộ xếp hạng đề và thư viện đi kèm sang `CSATOJ/.local`. Đã sao chép và đối chiếu gói giáo trình, giữ bản đang gắn vào máy ảo ở chế độ chỉ đọc. Đường dẫn site-vnoj và QEMU của máy này nằm ở `.local/paths.json` ngoài Git.
- Không xóa kho cũ, dữ liệu học sinh, hồ sơ tài chính, bản sao cơ sở dữ liệu, bộ chấm Debian hoặc tệp đăng nhập của phiên mở. Không đụng dữ liệu thật. Không tự chuyển quyền tổ chức hoặc contest.

## 3. Trình tự thực hiện và nghiệm thu

### Hợp nhất Portal Admin · 24/12/2026

**Đã triển khai trên bản local UPDATE 2.** Đã đối chiếu hồ sơ lớp với Portal gốc `73e4908` trên cùng dữ liệu mẫu. Dùng lại các thành phần thẻ, bảng, biểu mẫu và hộp thoại của Portal. Không thay đổi cách tính học phí, lương, phân quyền hay cách OJ chấm bài.

| Thứ tự | Phần đã hợp nhất | Vị trí sau khi sửa |
|---|---|---|
| 1 | Bỏ trang cây gia sư và truy vấn dựng cây | Mở thông tin lớp trong danh sách Gia sư để xem học sinh và lớp sắp hết hạn |
| 2 | Một danh sách và một hồ sơ cho mỗi gia sư | Thêm gia sư ở danh sách. Tab Hồ sơ chứa phần nội bộ, phần công khai và tài khoản với thao tác xóa có xác nhận. Thù lao và lịch sử phân công có mục riêng |
| 3 | Gộp chi tiết và thiết lập lớp | Một hồ sơ tại `/admin/classes/[id]`. Xem bảng thao tác bên dưới |
| 4 | Tách Chương trình học và Nhận xét tháng | Menu Lớp học. Chương trình có mốc chuẩn, định hướng và liên kết mẫu contest. Nhận xét tháng có hàng đợi và bộ chọn lớp. Email nội bộ và nhật ký ở Cài đặt chung. Mở lớp để xem hoặc đính chính |
| 5 | Gộp các trang tra cứu tài chính | Tài chính → Lịch sử tài chính → Nhật ký, Buổi đã chốt, Khoản dư, Kỳ hóa đơn & Excel |
| 6 | Điều hướng báo cáo và liên kết OJ | Báo cáo có mục riêng. Liên kết CSATOJ theo lô ở danh sách Học viên, Gia sư và Lớp học. Đối soát quyền và nhật ký vẫn ở Thiết lập CSATOJ |

#### Đối chiếu thao tác trong hồ sơ lớp

| Thao tác Admin | Vị trí trong hồ sơ | Điều kiện cần giữ |
|---|---|---|
| Đổi tên, xuất báo cáo | Đầu trang, mọi tab | Cùng lớp, đủ ba trang tính gồm học sinh, buổi học và thông tin lớp |
| Xem gia sư, lịch, tiến độ, việc cần xử lý | Tổng quan | Phân biệt lớp đã kết thúc, chưa có lịch và chưa có dữ liệu OJ |
| Đổi gia sư, đổi phí CSAT, gia hạn, kết thúc hoặc hủy lịch kết thúc | Tổng quan → Điều chỉnh lớp và hạn lớp | Giữ hiệu lực theo ngày, quyền OJ và dữ liệu đã chốt. Tách nút kết thúc khỏi thao tác theo buổi |
| Ghi danh, lọc, sửa phí, chuyển lớp, dừng học | Học sinh | Chuyển lớp theo đúng học sinh và lớp nguồn. Giữ cảnh báo tạm dừng, các đợt học cũ nằm trong Lịch sử |
| Tạo lịch lẻ, cố định, sửa và hủy | Buổi học → Xếp lịch học hoặc chọn dòng | Sửa lịch từ dòng và chi tiết đều mở Lịch học của trung tâm. Giữ nút chọn nhiều buổi, phạm vi lịch và khóa kỳ |
| Điểm danh, đối soát, giao contest, xem điểm | Buổi học → Chọn buổi | Giữ bộ lọc khi đóng. Mở bảng xếp hạng trên OJ theo mã contest, OJ kiểm tra quyền |
| Đổi loại lớp, chương trình, theo dõi tiến độ | Học tập → Chương trình học | Nạp lại tiến độ sau khi đổi chương trình |
| Xem và đính chính nhận xét | Học tập → Nhận xét | Đường dẫn nhận xét cũ giữ lớp và tháng. Giữ lịch sử và trạng thái công bố |
| Tổ chức OJ, quyền, contest theo buổi và contest khác | Học tập → Contest của lớp | Giữ phạm vi tổ chức và liên kết giao bài |
| Tra cứu học phí, công nợ, thù lao và lịch sử | Thêm → Tài chính hoặc Lịch sử | Buổi đã chốt lọc theo lớp, hoặc theo lớp và buổi nếu vào từ chi tiết buổi. Lịch sử gồm thay đổi lớp, các đợt học cũ, quyền OJ và hoạt động giảng dạy |

Xem [kết quả kiểm tra và giới hạn bản local](PROJECT_CONTEXT.md). Mốc này chỉ áp dụng cho Portal Admin trong UPDATE 2.

### Đã xong trên máy này

- [x] Xác định đúng kho, phiên bản Node 24, dịch vụ và bản lưu đang dùng. Ghi dấu nội dung tệp trước khi sửa. Tách hai thư mục phụ thuộc, bộ chạy, tài nguyên và hướng dẫn.
- [x] Kiểm tra lệnh mở lại `npm run dev:update2` với phiên sẵn có. Kiểm cú pháp hai tệp PowerShell, đường dẫn site-vnoj, runtime, thư viện và gói hiển thị đề.
- [x] Chạy 318 kiểm thử Portal, 412 kiểm thử cơ sở dữ liệu và API, 6 kiểm thử OJ bằng Node. TypeScript, ESLint nghiêm ngặt và kiểm tra kho Portal đạt. Đã gặp lỗi thiếu bộ nhớ khi chạy đồng thời Edge và PostgreSQL. Chạy riêng từng nhóm đã đạt.
- [x] Chạy [ca kiểm tra quyền Django](../CSATOJ/deploy/csat_v2/qa/access_check.py) trên máy ảo có số sê-ri thử và cơ sở dữ liệu csatqa. Nạp bản sửa vào tiến trình kiểm tra riêng. Xác nhận quyền trực tiếp 200/403, chuyển gia sư, thu hồi, tài khoản khóa, contest riêng tư, quyền thủ công, hết hạn và phục hồi.
- [x] Chạy thêm sáu bộ Django có hoàn tác trong csatqa. Kiểm tra lịch sử thi, quyền xem danh mục và nhân bản contest, đổi lịch, chấm lại có kiểm soát, kho đề và tạo contest từ mẫu. Mỗi bộ đều ghi nhận 12 contest và 25 lượt nộp trước và sau.
- [x] Chạy [kiểm tra Edge](../CSATOJ/deploy/csat_v2/qa/learning_cleanup_browser.py) với ba vai trò trên phiên 3126 đang mở ở 320, 390 và 1360 px. 288 tệp TSX/CSS có từ đầu giữ nguyên từng byte. Trong mẫu HTML chỉ sửa địa chỉ quay về Portal.
- [x] Rà lại thay đổi theo Ponytail Review. Các bản kiểm tra dùng dữ liệu giả. Kết quả cục bộ nằm trong `CSATOJ/.local/cleanup-*.log`. Không dùng log này để chứng nhận môi trường thật.
- [x] Cài sạch và build tách biệt với cấu hình giả trên 16.4.6. So với 16.4.1, cả 111 tuyến trang, 138 chuyển hướng, quy tắc viết lại URL và tiêu đề HTTP khớp. Kiểm tra 17 trang công khai và 206 lượt truy cập bằng tài khoản giả trên bản build đều đạt.
- [x] Sau khi nâng lên 16.4.6, đã chạy lại đủ 736 ca gồm 318 ca Portal, 6 ca OJ bằng Node và 412 ca cơ sở dữ liệu và API. Tất cả đạt, không bỏ qua ca nào. Kiểm tra kho, TypeScript và ESLint cũng đạt.

### Còn lại khi có thể đóng phiên thử

| Thứ tự | Việc thực hiện | Điều kiện đạt hoặc dừng |
|---|---|---|
| 1 | Ghi lại số lớp, contest, bài nộp, quyền, điểm danh, học phí và bản đã công bố cần giữ. Phân biệt dữ liệu chỉ có trong bộ nhớ với bản lưu đã ký. | Nếu còn dữ liệu cần giữ chưa sao lưu, giữ nguyên Node và VM. Khởi động VM mới tạo dữ liệu giả mới. |
| 2 | Thử khởi động từ đầu trong môi trường cô lập với một VM mới, hai thư mục cùng kho và khóa thử mới. Mở lần lượt các tệp đăng nhập của từng vai trò. | Portal 3126, API 53678, OJ 19765, proxy 19766 và công cụ 3118 hoạt động. Không cần thư mục Portal gốc hoặc dự án GDG. Kiểm tra 25 lượt nộp mẫu và danh mục bài. |
| 3 | Chạy lại ca đầy đủ bằng `-Verify` khi dựng phiên kiểm thử riêng. Thử giao cùng contest ở nhiều lớp, chấm lại giảm rồi tăng điểm, chuyển gia sư và đổi con. | Điểm đúng theo từng con, từng buổi và cả ba vai trò. Học sinh ngoài lớp bị từ chối. Kiểm tra thêm lớp có giáo án cũ và nhận xét đã công bố. |
| 4 | Giả lập mốc 21 giờ 59, 22 giờ, 0 giờ 14 và 0 giờ 15 trên dữ liệu thử. Ngắt rồi nối lại OJ và cho phiên phụ huynh hết hạn. | Tác vụ thành công trả 204, không ghi trùng, không đọc con ngoài quyền. Thử thiếu khóa và sai phiên phải bị từ chối. |
| 5 | Khi được giao phát hành, kiểm tra luồng CI Linux và Windows trên commit đã chốt. Xác nhận tiến trình mới nạp Next.js 16.4.6 và kiểm tra lại cảnh báo trước khi cho phép truy cập từ ngoài máy thử. | Không đưa khóa, mô hình, bản lưu hay dữ liệu thật vào gói. Nếu sai giao diện hoặc kết quả, dừng phát hành, hoàn nguyên riêng thay đổi gây lỗi và thử lại. |

## 4. Cách kiểm lại

Chạy lần lượt trong PowerShell tại gốc CSAT-UPDATE-2. Khi máy ít bộ nhớ, chạy xong phần cơ sở dữ liệu rồi mới mở Edge.

```powershell
Set-Location CSAT-Learning-Portal
npm run check:repo
npm run test:repo
npm run test:db
npm run typecheck
npm run lint:strict
Set-Location ../CSATOJ
node --test deploy/csat_v2/qa/*.test.cjs
# Hai lệnh dưới cần phiên thử đã chạy và dữ liệu mẫu phù hợp.
python -X utf8 deploy/csat_v2/qa/portal_login.py
python -X utf8 deploy/csat_v2/qa/learning_cleanup_browser.py
```

**Kết luận** — Có thể tiếp tục phát triển cục bộ tại kho gộp. Phiên đang mở vẫn giữ mã máy chủ đã nạp trước đợt này. Không khẳng định đã kiểm thử mọi màn hình, mọi dòng mã kế thừa hoặc tải đồng thời của hệ thống thật. Chưa chạy lại mô hình sinh nhận xét, dựng lại VM, chạy GitHub Actions, đẩy Git hay triển khai.
