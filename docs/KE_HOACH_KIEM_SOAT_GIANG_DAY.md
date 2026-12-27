# Kiểm soát giảng dạy · Kế hoạch điều chỉnh Portal Admin

**Đã triển khai cả ba đợt trên local ngày 27/12/2026.** Xem [kết quả nghiệm thu](#7-kết-quả-nghiệm-thu-local). Áp dụng cho [trang /admin/quality](../CSAT-Learning-Portal/app/admin/quality/page.tsx) của CSAT-UPDATE-2 khi bật `NEXT_PUBLIC_CSAT_LOCAL_LESSONS=1`.

**Mục tiêu** — Admin mở trang là biết việc nào cần làm trước, có thể kiểm tra căn cứ và xử lý ngay tại dòng. Khi quay lại, Admin vẫn thấy đúng danh sách vừa lọc. Giữ ba góc nhìn hiện có và toàn bộ 12 loại cảnh báo.

## 1. Căn cứ điều chỉnh

Đã đo trên Edge, dữ liệu thử tháng 12/2026 gồm 2 dòng gia sư × lớp và 4 việc gia sư. Chọn một lớp còn 2 việc nhưng tab vẫn ghi 4. Tab Theo dõi xử lý hiện cả ô chọn tháng và ghi chú áp dụng cho mọi tháng.

| Khung nhìn | Mép trên nút Xử lý đầu tiên tính từ đầu trang | Phần bảng phải cuộn ngang |
|---|---:|---:|
| 1366 × 768 | 753 px | 0 px |
| 390 × 844 | 1.055 px | 276 px |
| 320 × 720 | 1.152 px | 346 px |

Trang không tràn ngang. Bảng theo lớp có vùng cuộn riêng. Ở 320 px, lần bấm tự động vào tab Theo dõi bị thanh tài khoản và thông báo cookie che. Sau khi tắt cookie tùy chọn theo cấu hình QA, chuyển tab thành công. Số đo lặp lại không đổi.

| Hiện trạng | Điều chỉnh đề xuất |
|---|---|
| Ở tab gia sư, năm ô thống kê và bảng theo lớp đứng trước danh sách. Bảng còn có cả lớp không có cảnh báo. | Đưa việc cụ thể lên trước. Giữ đủ bảng trong mục **Theo lớp**, mở khi cần đối chiếu. |
| Số trên tab lấy toàn bộ dữ liệu. Danh sách bên dưới mới lọc theo gia sư và lớp. | Đếm trên cùng tập đã lọc. Ghi đơn vị là việc, tách số học sinh. |
| Theo dõi lấy mọi tháng, kể cả việc đã xử lý và cảnh báo đã hết. Trang vẫn hiện ô tháng và xếp theo mức độ, ngày cảnh báo. | Hiện **Mọi tháng** và ngày hẹn. Ưu tiên việc quá hạn, đến hạn hôm nay. Tách việc đã xử lý bằng bộ lọc. |
| Từ cảnh báo, Admin thường phải đi sang lớp hoặc hồ sơ. Liên kết nhận xét chỉ mở tab nhận xét của học sinh. | Mở đúng buổi hoặc đúng bản nhận xét. Giữ liên kết đầy đủ để mở riêng khi cần. |
| Báo cáo gia sư đếm cả hai nhóm cảnh báo. Liên kết “Mở công việc” chỉ truyền tháng và gia sư, trang mặc định mở nhóm gia sư. | Khi đến từ Báo cáo, nêu rõ số việc từng nhóm và tổng. Nếu chỉ có cảnh báo học sinh, mở đúng tab đó. |
| Lịch sử hiện lấy tối đa 300 lượt mới nhất của cả trung tâm, sau đó mới lọc từng việc. | Truy vấn theo mã việc khi mở lịch sử, có nút xem thêm. Không kết luận “chưa từng xử lý” từ danh sách bị giới hạn. |

## 2. Màn hình đề xuất

Ví dụ minh họa, số liệu giả. Trong 8 việc gia sư có 2 việc đã được hẹn kiểm tra. Hai việc đó cũng xuất hiện trong Theo dõi.

```text
Kiểm soát giảng dạy                         [Tháng 12/2026 ▾] [Tiêu chí cảnh báo]
[Công việc gia sư · 8]   [Học sinh cần lưu ý · 5]   [Theo dõi xử lý · 4]
[Tìm học sinh, lớp, gia sư…] [Gia sư ▾] [Lớp ▾] [Loại việc ▾] [Đặt lại] [Tải lại]
[Tất cả 8]  [Điểm danh 2]  [Nhận xét 3]  [BTVN 1]  [Tiến độ 1]  [Lịch học 1]

8 việc · 5 lớp                                     [Theo lớp ▸]
Việc cần làm           Lớp · Gia sư    Căn cứ           Hẹn kiểm tra      Thao tác
Thiếu điểm danh        A2 · Thầy An    24/12, 19h       Quá hạn 1 ngày    [Mở buổi] [Cập nhật]
Chưa giao BTVN         B1 · Cô Hà      25/12, 18h       Chưa hẹn         [Giao bài] [Xử lý]
Thiếu nhận xét tháng   A1 · Cô Mai     Minh · Có nháp   Hôm nay          [Xem nháp] [Cập nhật]
```

- **Máy tính** — Một dòng cho mỗi việc. Tên việc và căn cứ ngắn đặt cạnh nhau. Ghi chú dài, lịch sử và nội dung nhắc chỉ mở khi cần. Bấm số trong bảng Theo lớp để lọc đúng gia sư, lớp và loại. Có nút trở về bộ lọc trước đó.
- **Điện thoại** — Mỗi việc là một thẻ. Hiện tên việc, học sinh nếu có, lớp, gia sư, ngày và hai nút. Thu bộ lọc phụ vào nút có số điều kiện đang dùng. Theo lớp xếp dọc, vẫn chọn được từng loại và xem lớp có 0 việc.
- **Mục tiêu đo** — Với dữ liệu mẫu, thấy trọn nút thao tác của việc đầu trong màn hình đầu ở 1366 × 768, 390 × 844 và 320 × 720 khi bộ lọc phụ đóng. Không thu nhỏ chữ, không cuộn ngang cả trang. Khi phóng to hoặc tên dài, ưu tiên đọc đủ và cuộn một chiều.

## 3. Quy tắc đếm và điều hướng

1. Hai tab đầu xét **tháng được chọn**. Việc đang theo dõi vẫn nằm ở nhóm gốc nếu cảnh báo còn hiệu lực. Việc đã xử lý chỉ ẩn khi mã và dấu nhận diện nội dung còn khớp. Một buổi thiếu cả điểm danh và BTVN là hai việc. Một em có ba cảnh báo trong cùng lớp là **3 việc · 1 học sinh**. Không cộng ba tab.
2. Áp dụng tìm kiếm không dấu, gia sư và lớp trước khi đếm từng tab. Loại việc và trạng thái chỉ lọc trong tab đang mở. Khi lọc tiếp, ghi rõ “2/5 việc” cùng điều kiện đang chọn. Các nút loại việc đếm trước khi lọc loại. Giữ tên loại cố định, đưa số buổi riêng vào từng dòng.
3. **Theo dõi xử lý** dùng mọi tháng, hiện số việc đang theo dõi trên tab. Bên trong có Đang theo dõi, Đến hạn, Đã xử lý và Tất cả. Đến hạn là tập con có ngày hẹn không sau hôm nay, theo giờ Việt Nam. Phân biệt gia sư dạy với người phụ trách xử lý. Cho phép lọc theo người phụ trách. Ghi tháng gốc trên mỗi dòng, ẩn bộ chọn tháng và khôi phục tháng khi quay lại hai tab đầu.
4. Xếp việc đang mở theo thứ tự **quá hạn → hẹn hôm nay → chưa tiếp nhận mức cao → chưa tiếp nhận mức vừa → hẹn sắp tới**. Cùng nhóm có hẹn thì ngày hẹn sớm hơn lên trước, sau đó xét mức độ và ngày phát sinh. Việc đã xử lý xếp theo lần cập nhật gần nhất. Dùng nhãn chữ đi cùng màu.
5. Liên kết có sẵn từ Trang chủ và Báo cáo được ưu tiên hơn bộ lọc đã lưu. Giữ `month`, `group`, `type`, `tutor`. Khi vào từ tổng số việc gia sư trên Báo cáo, hiển thị phân bổ hai nhóm, ví dụ **5 việc = 2 việc gia sư + 3 việc học sinh**. Phân biệt với chỉ số 30 ngày trong hồ sơ gia sư và số học sinh duy nhất trên Báo cáo.
6. Giữ bộ lọc, nhóm mở và vị trí theo tài khoản trong thẻ trình duyệt. Đổi tháng không để dữ liệu cũ mang nhãn tháng mới nếu tải chậm hoặc lỗi. Có Tải lại, Xóa bộ lọc và thông báo riêng khi không có cảnh báo hoặc không có kết quả khớp. Không đưa tên học sinh hay ghi chú vào URL.

## 4. Bấm vào mỗi cảnh báo sẽ thấy gì?

| Loại việc | Căn cứ và thao tác chính tại chỗ |
|---|---|
| Thiếu điểm danh | Lớp, ngày giờ, số em chưa điểm danh. **Mở buổi** dùng chung chi tiết buổi và quyền sửa điểm danh. Buổi đã chốt giữ luồng điều chỉnh tài chính hiện có. |
| Thiếu nhận xét tháng | Học sinh, tháng, hạn, tình trạng chưa viết hoặc đã có nháp. **Xem nhận xét** mở đúng học sinh × lớp × tháng, có mã bản ghi thì đối chiếu thêm mã. Giữ quyền duyệt gửi của gia sư. |
| Chưa giao BTVN | **Giao bài** mở sẵn lớp và buổi. Kiểm tra ngoại lệ miễn BTVN. Sau khi giao thành công, tính lại cảnh báo. |
| Chậm tiến độ | **Xem tiến độ** hiển thị số buổi hoàn thành, mục tiêu đến ngày xét và mục tiêu tháng. Cho xem các buổi liên quan. |
| Thiếu lịch học | **Xem lịch lớp** mở đúng lịch, dùng lại chức năng xếp lịch hiện có. Không tự tạo buổi. |
| Nghỉ liên tiếp · Chuyên cần thấp | **Xem điểm danh** hiển thị chuỗi ngày nghỉ hoặc số buổi có mặt trên tổng đã xác định, đúng lớp và kỳ. Cho mở từng buổi. |
| Chưa nộp BTVN · Tỷ lệ giải đúng giảm | **Xem kết quả** liệt kê đúng chuỗi buổi có căn cứ, mở chi tiết từng buổi và liên kết OJ. Phân biệt chưa nộp với đã nộp nhưng chưa AC. |
| Đề nghị hỗ trợ | **Xem đề nghị** trỏ tới nhận xét đã công bố làm phát sinh cảnh báo. Nếu nhiều bản, liệt kê đúng các bản liên quan. Giữ bản cũ theo kỳ gốc, không tự chuyển sang nhận xét tháng khác. |
| Đến hạn học lại · Sắp kết thúc chương trình | **Xem ghi danh** hiển thị học sinh, lớp, ngày dự kiến hoặc ngày kết thúc có hiệu lực. Giữ giới hạn tháng hiện tại, không tự đổi trạng thái học viên. |

Ưu tiên dùng lại `Lesson`, `AdminAssignment`, `SessionReconciliation`, `MonthReviewDialog` và phần xem lịch của Portal. Nếu chưa có biểu mẫu nhúng phù hợp, mở phần căn cứ ngay tại dòng và giữ liên kết đến đúng hồ sơ, lớp hoặc buổi cho thao tác chuyên sâu. Khi thiếu mã hoặc sai lớp, báo rõ và cho tải lại. Không chọn bản gần nhất để thay thế.

## 5. Hai hộp thoại cần chỉnh

**Xử lý / Cập nhật**

- Đầu hộp thoại ghi việc, đối tượng, lớp, ngày và căn cứ. Phần nhập gồm hướng xử lý, người phụ trách, trạng thái. Chỉ yêu cầu ngày kiểm tra lại khi đang theo dõi. Giữ mặc định sau 3 ngày nếu chưa có hẹn hợp lệ. Đã xử lý vẫn cần lý do.
- Thu gọn lịch sử và phần soạn lời nhắc. Cho sửa, sao chép thủ công, không tự gửi. Việc giao người phụ trách chỉ là ghi nhận nội bộ. Nếu người cũ ngừng hoạt động, hiển thị người cũ và yêu cầu chọn lại khi cần, không âm thầm chuyển về Admin.
- Đánh dấu đã xử lý chỉ cập nhật việc theo dõi. Không tự điểm danh, giao bài hay công bố nhận xét. Ngược lại, khi dữ liệu nguồn đã được sửa, bỏ cảnh báo hết hiệu lực khỏi nhóm gốc, vẫn giữ lịch hẹn đã lưu để Admin tự kết thúc.
- Khi nội dung thay đổi, hiện cảnh báo mới cùng lịch sử trước đó. Không dùng hẹn hoặc quyết định cũ cho nội dung mới. Khi mở từ lịch sử, phân biệt bản đã lưu với căn cứ hiện tại. Máy chủ kiểm tra phiên bản và đối chiếu đúng cảnh báo trước khi ghi, kể cả trường hợp cập nhật việc cũ khi cảnh báo đã hết.
- Lưu xong cập nhật số lượng và đưa tiêu điểm về dòng vừa mở hoặc dòng kế tiếp. Lỗi tải sau lưu phải báo “Đã lưu, chưa tải lại được danh sách”. Tránh gửi lặp. Lỗi lưu hoặc xung đột giữ phần đã nhập và cho đối chiếu trước khi thử lại.

**Tiêu chí cảnh báo**

- Cho biết quy định đang lấy từ trung tâm, loại lớp hay lớp riêng. Chỉ có yêu cầu BTVN được đặt riêng cho một buổi. Giữ cách kế thừa, bỏ quy định riêng và giới hạn nhập hiện có.
- Nhóm đủ 9 ngưỡng và 2 tùy chọn theo chuyên cần, bài tập và kết quả, lịch và tiến độ, nhận xét tháng. Nêu rõ hạn 0 là cuối tháng, mục tiêu 0 là bỏ kiểm tra tiến độ. Giữ mặc định hiện hành.
- Xem trước hiển thị phạm vi, giá trị cũ → mới, nguồn kế thừa sau khi bỏ ngoại lệ và lý do. Chỉnh lại giữ nguyên dữ liệu. Chặn xác nhận khi cấu hình đã thay đổi. Đổi phạm vi hoặc đóng khi có sửa dở phải bảo vệ bản nháp.

Hai hộp thoại dùng quy ước chung của Portal. Mỗi lúc chỉ hiện một hộp thoại, giữ nội dung khi quay lại, hỗ trợ bàn phím, Escape và xác nhận bỏ sửa. Nội dung dài chỉ cuộn ở phần thân. Tiêu đề và nút chính luôn trong tầm nhìn.

## 6. Thứ tự triển khai và điều kiện nghiệm thu

| Đợt | Việc thực hiện | Điều kiện chuyển đợt |
|---|---|---|
| **1 · Danh sách và bộ lọc** | Trong [QualityDesk](../CSAT-Learning-Portal/features/classes/components/QualityDesk.tsx), đưa danh sách lên trước, thu bảng, thống nhất cách đếm và thứ tự ưu tiên. Đối chiếu trạng thái tải trong [deskModel](../CSAT-Learning-Portal/features/classes/components/deskModel.ts), liên kết ở OperationsHome và ReportsDesk. | Dữ liệu 4 việc lọc còn 2 thì tab hiện 2. Lọc theo loại còn 1 thì hiện 1/2. Không lẫn tháng khi tải lỗi. Cả ba cỡ màn hình đạt mục tiêu. Bảng theo lớp vẫn mở và lọc được. |
| **2 · Căn cứ và xử lý tại chỗ** | Dùng chung hộp thoại với lịch, lớp và nhận xét tháng. Rà cả 12 loại, tải lại sau mỗi thao tác thành công. Kiểm tra nhận diện buổi trong [quality.cjs](../CSAT-Learning-Portal/scripts/local/quality.cjs), chỉ bổ sung mã căn cứ còn thiếu. | Mở đúng học sinh học hai lớp, đúng buổi có cùng ngày, đúng gia sư trước và sau bàn giao, đúng kỳ nhận xét. Lưu và hủy đều trở về đúng bộ lọc. Thiếu dữ liệu OJ không bị tính thành chưa nộp hay 0%. |
| **3 · Theo dõi và tiêu chí** | Hoàn thiện lịch hẹn, lịch sử theo từng việc và xem trước quy định. Rà xác nhận trong [coordination.cjs](../CSAT-Learning-Portal/scripts/local/coordination.cjs) và số việc trong [operations.cjs](../CSAT-Learning-Portal/scripts/local/operations.cjs), [reports.cjs](../CSAT-Learning-Portal/scripts/local/reports.cjs). | Việc tháng trước hẹn hôm nay vẫn thấy. Cảnh báo hết vẫn còn lịch sử. Căn cứ mới không bị ẩn bởi quyết định cũ. Hai Admin cùng sửa không ghi đè. Thử trên 300 lượt lịch sử, ngoại lệ từng buổi, bỏ quy định riêng, lỗi mạng và nhấn lưu hai lần. |

### Kiểm tra xuyên suốt

- Dùng máy thử UPDATE 2 và dữ liệu giả. Thử từ menu, Trang chủ, Báo cáo, đường dẫn trực tiếp, quay lại, tiến tới và tải lại. Chụp trước và sau ở ba cỡ màn hình. Thử tên dài, bàn phím, đóng và mở lại, xem trước, chỉnh lại, hủy, xác nhận, lỗi, nháp và nút cuối. Kiểm tra cả khi thông báo cookie đang mở và sau khi đóng.
- Thử Admin đọc, sửa, mở lịch sử. Gia sư và phụ huynh không được đọc danh sách nội bộ, sửa tiêu chí hay lưu theo dõi qua API. Không lộ nháp cho phụ huynh. Thử quyền lớp, buổi đã hủy và kỳ tài chính đã chốt.
- Bổ sung ca cho `coordination_browser.py`, `admin_dialogs.py`, `coordination-local.test.cjs` và `operations-report.test.cjs`. Khi bảng thu gọn mặc định, bài thử phải mở Theo lớp rồi mới bấm ô số. Thử lại luồng Trang chủ, giao bài và nhận xét tháng.
- Từ CSATOJ chạy `python -B -X utf8 deploy/csat_v2/qa/admin_dialogs.py .local/dialogs` và lượt riêng với `.local/dialogs-mobile --mobile`. Chạy kiểm thử kho và cơ sở dữ liệu, lint, TypeScript và build khi bật, tắt chế độ local. Trước bàn giao mã chạy `python -X utf8 scripts/check-portal-merge.py` từ gốc UPDATE 2 và ghi kết quả thực tế vào [ngữ cảnh](PROJECT_CONTEXT.md).

### Phụ thuộc và giới hạn

**Portal** giữ đường dẫn, quyền và nguồn dữ liệu hiện tại. Chưa đề xuất đổi ngưỡng, thêm trạng thái lưu, sửa lược đồ hay cho phép tự động gửi tin. **CSATOJ** giữ nguyên bộ chấm và quyền contest, chỉ dùng kết quả đã xác minh và bộ thử. **Local** đang cung cấp dữ liệu qua `/api/local/coordination`, các bảng nội bộ và mã trong `scripts/local`. Khi ghép Portal cần API chính thức tương đương về phân quyền, lịch sử và chống ghi đè theo [quy trình ghép](KE_HOACH_MERGE_PORTAL.md). Nếu một đợt lỗi, hoàn tác riêng phần mã của đợt ấy, giữ dữ liệu theo dõi và quy định đã lưu.

**Đã kiểm tra khi lập kế hoạch** — Đọc mã hiện hành, đo trang thử và chạy 9 ca trong `operations-report.test.cjs` cùng 1 ca “Quality uses…” trong `coordination-local.test.cjs`. Cả 10 ca đạt trên mã hiện có. Đây là mốc trước khi sửa.

## 7. Kết quả nghiệm thu local

| Màn hình | Mép trên nút Xử lý trước → sau | Kết quả |
|---|---|---|
| 1366 × 768 | 753 → 388 px | Hiện được cả 4 việc mẫu. Hộp thoại xử lý và tiêu chí thông thường vừa màn hình. |
| 390 × 844 | 1.055 → 439 px | Thấy trọn hai nút của việc đầu. Bảng lớp chuyển sang từng nhóm dọc. |
| 320 × 720 | 1.152 → 457 px | Không tràn ngang. Có thể cuộn phần thân khi chỉnh tiêu chí dài, nút xác nhận ở cuối vẫn hiện. |

Dữ liệu mẫu tháng 12/2026 có 2 lớp và 4 việc gia sư. Nút đầu hiển thị khi bộ lọc thu gọn và đã đóng thông báo cookie. Ảnh đối chiếu trong `CSATOJ/.local/quality-qa/index.html` chỉ dùng trên máy thử.

- Đợt 1 dùng `qualityModel.ts` cho bộ lọc, bảng và ưu tiên. Thử lọc lớp còn 2 việc, lọc loại, tìm không dấu, tải lại, quay lại, tiến tới, lỗi khi chuyển tháng và liên kết từ Trang chủ, Báo cáo. Tên và ghi chú không đi vào URL.
- Đợt 2 dùng chung `DeskLessonDialog` với lịch và `MonthReviewDialog` với Nhận xét tháng. Hộp thoại căn cứ giữ liên kết chuyên sâu đến lớp, lịch, hồ sơ. Đã thử chuyển qua lại khi đang nhập. Dùng cảnh báo mô phỏng để bao phủ các loại không phát sinh trong dữ liệu mẫu, kết hợp trường hợp học sinh có nhận xét ở lớp khác. Không gửi tin nhắn hay tự thay đổi phân công.
- Đợt 3 kiểm tra ghi thật trên PGlite riêng, gồm lưu và kết thúc theo dõi, hai Admin sửa cùng lúc, bấm lưu hai lần, lịch sử, ngoại lệ BTVN, bỏ cấu hình và đủ bốn cấp. Mô phỏng lỗi ghi, lỗi tải sau khi ghi, người cũ ngừng hoạt động và hẹn từ tháng trước. Kiểm thử cơ sở dữ liệu tách lịch sử từng việc qua hơn 300 lượt của việc khác.

Để chạy lại, dùng máy thử P1 có học phí mẫu, `CSAT_PROFILE_TEST=disposable`, `CSAT_QA_FAMILY=1`, `CSAT_QA_TUITION=1` và phiên tháng 12/2026 chưa lưu theo dõi. Từ CSATOJ chạy `python -B -X utf8 deploy/csat_v2/qa/admin_quality.py`. Bài thử ghi dữ liệu mẫu. Khởi động lại riêng Portal thử sau khi chạy. Bài `operations_browser.py` dùng phiên kỳ mở, `CSAT_QA_TUITION=0`. Kết quả các bộ kiểm tra khác và giới hạn ghép nằm trong [ngữ cảnh](PROJECT_CONTEXT.md).
