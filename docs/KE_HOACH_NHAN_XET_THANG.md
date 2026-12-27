# Nhận xét tháng · Kế hoạch điều chỉnh trang Admin

**Đã triển khai trên local ngày 26/12/2026.** Xem [kết quả kiểm thử và phạm vi bàn giao](PROJECT_CONTEXT.md). Phạm vi chính là [Nhận xét tháng của Admin](../CSAT-Learning-Portal/app/admin/learning/page.tsx) trong CSAT-UPDATE-2. Giữ luồng gia sư viết và duyệt từng bản, phụ huynh đọc theo con và lớp.

## 1. Admin cần làm được gì ngay khi vào trang?

- Biết tháng này còn bao nhiêu nhận xét chưa gửi, lớp nào còn thiếu và ai phụ trách.
- Tìm một học sinh, mở đúng nhận xét trong một lần bấm, xử lý xong vẫn ở dòng đang xem.
- Phân biệt việc gia sư đang làm với trường hợp Admin cần kiểm tra phân công hoặc tình trạng theo học.

**Vướng mắc hiện tại.** Trong [MonthlyQueue](../CSAT-Learning-Portal/components/learning/MonthlyQueue.tsx), mỗi lớp chiếm một nút. Ba ô số liệu và bộ chọn trạng thái tách rời. Mọi dòng đều có “Xem nhận xét”, kể cả khi chưa viết. Nút chỉ mang lớp và tháng nên Admin phải tìm lại học sinh trong lớp. Hồ sơ học viên có chức năng sửa và lịch sử, trong khi trang lớp có chuyển nháp và đính chính.

Đã mở trang Admin local bằng Edge với dữ liệu thử tháng 12/2026. Hai lớp, ba dòng, hai bản đã gửi và một chưa viết. Ba nút xem dẫn đến hai địa chỉ theo lớp. Mép trên nút xem đầu tiên ở khoảng 520 px trên 1366 × 768, 587 px trên 390 × 844 và 747 px trên 320 × 720. Ở khổ cuối phải cuộn mới tới nút đầu tiên. Đây là số đo trước khi sửa.

## 2. Bố cục

Ví dụ minh họa với 12 lượt học sinh trong hai lớp.

~~~text
Nhận xét tháng      [‹ Tháng 12/2026 ›]                Đã gửi 8/12

[Tìm học sinh…]     [Tất cả lớp ▾]    [Gia sư ▾]        [Đặt lại]
[Tất cả 12]   [Chưa viết 3]   [Bản nháp 1]   [Đã gửi 8]
□ Chỉ hiện trường hợp cần kiểm tra (1)

▾ A1 · Cô Hà                       Đã gửi 3/6       [Mở lớp]
  Minh Anh       Bản nháp   · Cần kiểm tra          [Xem nháp]
  Gia Bảo        Chưa viết                          [Xem phân công]
  Hải Nam        Chưa viết                          [Xem phân công]
  …
▾ B2 · Thầy An                     Đã gửi 5/6       [Mở lớp]
  Thanh Mai      Chưa viết                          [Xem phân công]
  Khánh Linh     Đã gửi                             [Xem nhận xét]
  …
~~~

- Mặc định hiện tất cả, xếp lớp có việc cần kiểm tra lên trước, tiếp đến lớp còn nhiều bản chưa gửi hơn. Trong lớp ưu tiên dòng cần kiểm tra, rồi chưa viết, nháp, đã gửi. Cùng nhóm xếp theo tên. Lớp đã xong có thể thu gọn và tự mở khi tìm thấy học sinh.
- Gộp số liệu và bộ lọc trạng thái thành một hàng nút. Tháng, lớp, gia sư và từ khóa xác định tập để đếm. Chọn trạng thái hoặc bật “Cần kiểm tra” chỉ lọc dòng hiển thị. Ví dụ chọn “Bản nháp 1” vẫn thấy “Đã gửi 8/12”. Cờ kiểm tra có thể đi cùng cả ba trạng thái, không cộng thêm vào tổng.
- Tìm tên có hoặc không dấu. Danh sách lớp vẫn có lớp chưa phát sinh lượt trong tháng. Chọn lớp đó có thể mở lịch sử. Phân biệt tháng trống, bộ lọc không khớp và lỗi tải. Cho đặt lại lọc hoặc tải lại tương ứng.
- Điện thoại đặt tháng và tiến độ trên cùng, tiếp đến tìm kiếm và nút “Bộ lọc” kèm số điều kiện đang dùng. Bốn trạng thái có thể xuống hai hàng. Mỗi dòng hiển thị tên, trạng thái và một nút chính. Hiện tên gia sư một lần ở đầu nhóm lớp. Không cuộn ngang.
- “Mở lớp” vẫn vào thẻ Nhận xét đúng tháng. Giữ tháng và mã bộ lọc khi quay lại, khôi phục từ khóa, nhóm đang mở, vị trí cuộn và tiêu điểm trong phiên. Không đưa tên học sinh hoặc nội dung nháp lên URL.

## 3. Thao tác tại chỗ

Dùng chung một hộp thoại của Portal cho từng nhận xét tháng. Tiêu đề luôn có học sinh, lớp và tháng. Hiện riêng gia sư đang phụ trách và người viết nếu khác nhau. Chỉ tải nội dung khi mở. Giữ tiêu đề và nút chính trong tầm nhìn, thu gọn lịch sử.

| Tình huống | Bấm trên danh sách | Trong hộp thoại |
|---|---|---|
| Chưa viết | Xem phân công | Hiện gia sư hiện tại và trạng thái. Nếu cần xử lý, cho mở đúng lớp để kiểm tra. Không mở trình soạn trống hay tự tạo nhận xét. |
| Bản nháp | Xem nháp | Ghi rõ phụ huynh chưa thấy. Cho sửa và xem lịch sử theo quyền hiện có. Nếu nháp thuộc gia sư cũ, cho chuyển nháp khi đủ điều kiện, xác nhận rõ người nhận. |
| Đã gửi | Xem nhận xét | Hiện đúng nội dung phụ huynh đọc, kèm các đính chính. Cho xem lịch sử nội bộ, sửa nội dung hoặc thêm đính chính theo quyền. |
| Cần kiểm tra | Giữ nút theo trạng thái | Nếu chỉ biết `actionable=false`, hướng dẫn kiểm tra phân công và tình trạng theo học. Chỉ nêu nguyên nhân cụ thể khi có dữ liệu xác nhận. Vẫn xem được bản đã gửi. |

**Hai thao tác dễ nhầm cần có lời giải thích ngay cạnh nút.**

- **Sửa nội dung** thay đoạn văn hiện tại, giữ tác giả, trạng thái và lịch sử chỉnh sửa nội bộ. Với bản đã gửi, cho xem trước và xác nhận vì phụ huynh sẽ thấy nội dung mới sau khi lưu.
- **Thêm đính chính** chỉ áp dụng cho bản đã gửi. Phụ huynh thấy thông tin bổ sung cùng nhận xét bên dưới. Giữ các đính chính cũ. Dùng xác nhận “Công bố đính chính”.

Khi bấm “Xem lại”, gặp lỗi hoặc có người vừa sửa, giữ nguyên chữ đang nhập. Khi đóng có thay đổi chưa lưu, cho tiếp tục soạn hoặc xác nhận bỏ. Không gửi hai lần khi bấm nhanh. Sau khi lưu, tải lại chi tiết và trạng thái liên quan. Nếu dòng rời bộ lọc, báo kết quả và chuyển tiêu điểm đến dòng kế tiếp. Nếu lưu thành công nhưng tải lại lỗi, cho tải lại riêng.

## 4. Phạm vi từng đợt

| Đợt | Phạm vi và điểm dùng chung | Điều kiện hoàn tất |
|---|---|---|
| **1 · Danh sách và xem tại chỗ** | Sửa nhánh Admin của `MonthlyQueue`. Dùng dữ liệu `GET /api/learning?month=…` cho tiến độ, nhóm, lọc. Khi mở nháp hoặc bản đã gửi, dùng `GET /api/admin/learning/reviews` theo lớp và tháng, chọn đúng bản rồi hiển thị bằng `ReviewContent`. Giữ đường mở lớp và các thao tác cũ ở đó. | Xem đúng em trong một lần bấm. Dòng chưa viết không có nút xem bài. Về từ lớp vẫn giữ bộ lọc. Hoàn thành riêng đợt này đã dùng được. |
| **2 · Thống nhất thao tác Admin** | Tách phần xem, chuyển nháp và đính chính đang có trong [AdminClassReviews](../CSAT-Learning-Portal/components/learning/AdminClassReviews.tsx). Dùng lại [PeriodReviewEditor](../CSAT-Learning-Portal/features/students/components/PeriodReviewEditor.tsx) và lịch sử của hồ sơ học viên. Áp dụng cùng hộp thoại cho bản tháng ở trang tổng, lớp, phần nhúng trong buổi và hồ sơ học viên. | Cùng một bản tháng cho cùng nội dung và nút theo quyền ở mọi điểm mở. Chuyển nháp, sửa, đính chính và xử lý xung đột đúng. Nhận xét ngày, tuần và lịch sử các kỳ vẫn truy cập được. |
| **3 · Kiểm thử liên vai trò** | Đối chiếu trước và sau trên dữ liệu giả, cả hai chế độ Portal, kiểm tra hồi quy và khả năng ghép. | Đạt các ca bên dưới, ghi kết quả thực tế vào tài liệu dự án trước khi bàn giao mã. |

### Dữ liệu và phụ thuộc

- **Portal** giữ `learning_month_queue` làm nguồn tính tiến độ. Mỗi lượt theo học sinh × lớp × tháng, một em học hai lớp có hai lượt. Giữ quy tắc danh sách theo buổi của hệ thống. “Đã gửi” tương ứng `published`, không suy ra phụ huynh đã đọc hay email đã đến.
- **Chi tiết** đối chiếu `review_id`, học sinh, lớp, tháng và `review_period='month'`. API lớp có thể trả cả kỳ khác. Nếu bản không còn khớp, yêu cầu tải lại. Không lấy bản đầu tiên theo tên. Hủy hoặc bỏ qua phản hồi cũ khi đổi tháng hay đổi học sinh. Không gọi API chi tiết cho từng dòng lúc tải trang.
- **Quyền ghi** giữ `correction` và `reassign_draft` qua API Admin hiện có. Máy chủ kiểm tra lại quyền, trạng thái, gia sư và học sinh khi chuyển nháp. Chỉ gia sư có quyền mới duyệt gửi. Bảo toàn nội dung cũ nhiều trường, thẻ nhận xét và lịch sử khi hiển thị hoặc chỉnh sửa.
- **Local** chức năng sửa và lịch sử của hồ sơ đang đi qua `scripts/local/student-admin.cjs`, RPC `admin_edit_period_review` và migration 83. API chi tiết nhận thêm mã học sinh và mã nhận xét. Thao tác local `review-info` đối chiếu phiên bản, đọc lịch sử và phân công cho đúng bản. Trình sửa chỉ tải dữ liệu của nhận xét đang xem. Khi ghép Portal phải có API chính thức tương ứng trước khi bật phần sửa này. Kiểm tra cả khi tắt `NEXT_PUBLIC_CSAT_LOCAL_LESSONS`. Đợt 1 không cần đổi cơ sở dữ liệu.
- **Gia sư, phụ huynh và OJ** giữ trình soạn một đoạn, viết tay, gợi ý AI, tạo nháp theo lớp, kiểm tra trùng và duyệt từng bản. Phụ huynh chỉ thấy bản đã công bố và đính chính đúng con, đúng lớp. Giữ email nhắc việc trong Cài đặt. Không thêm gửi hàng loạt, quy trình duyệt Admin hay thay đổi máy chấm.
- **Quay lui** tách thay đổi danh sách và thao tác ghi. Nếu phần ghi chưa đạt, giữ đợt 1 cùng các điểm xử lý hiện có ở lớp và hồ sơ. Không hoàn tác dữ liệu nhận xét đã lưu.

## 5. Nghiệm thu trên dữ liệu giả

1. **Đếm và tìm** — Thử hai em trùng tên, một em học hai lớp, lớp không có buổi, buổi hủy, chỉ có nhận xét tuần, đổi tháng liên tục, lọc không khớp và tải lỗi. Tổng ba trạng thái bằng số lượt trong phạm vi. Cờ kiểm tra không làm tăng tổng.
2. **Điều hướng** — Từ trang tổng, mở đúng bản, đóng, mở lớp, quay lại, tải lại và thử đường dẫn cũ. Giữ tháng và bộ lọc thích hợp. Không làm mất đường tới lịch sử ngoài danh sách tháng. Kiểm tra liên kết lớp khi bật và tắt chế độ local.
3. **Admin** — Thử soạn, xem trước, quay lại, hủy, lưu, lỗi mạng, hai người sửa cùng lúc, nhấn hai lần, chuyển nháp khi gia sư thay đổi và khi học sinh đã nghỉ. Kiểm tra tác giả, trạng thái, lịch sử trước và sau, đính chính không lặp.
4. **Gia sư và phụ huynh** — Thử AI không phản hồi vẫn viết tay được, dừng tạo nháp, duyệt từng em, gia sư cũ bị chặn theo quyền. Đổi con và lớp sau khi sửa hoặc đính chính. Phụ huynh không xem được nháp hay lịch sử nội bộ qua giao diện hoặc API.
5. **Hiển thị** — Đo lại cùng dữ liệu trên 1366 × 768, 390 × 844 và 320 × 720. Mục tiêu thấy trọn nút đầu tiên trước khi cuộn. Thử tên dài, văn bản dài, bàn phím, Escape, tiêu điểm khi đóng, nút cuối và cuộn nền. Lưu ảnh đối chiếu ngoài Git.
6. **Hồi quy khi có mã** — Cập nhật `compact_admin_browser.py` theo cách mở lớp mới. Chạy các ca liên quan trong `month_queue.py`, `month_review.py`, `student_browser.py`, `admin_dialogs.py` trên máy tính và với `--mobile`. Kiểm tra `month-queue.test.cjs`, `review-periods.test.cjs`, `period-review-editor.test.cjs`, phân quyền, lint, typecheck, build và `python -X utf8 scripts/check-portal-merge.py` theo [quy trình ghép Portal](KE_HOACH_MERGE_PORTAL.md).
