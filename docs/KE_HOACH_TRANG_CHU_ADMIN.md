# Trang chủ Admin · Đưa lịch toàn trung tâm về Trang chủ

**Đã triển khai trên local ngày 26/12/2026.** Xem [kết quả kiểm tra](PROJECT_CONTEXT.md). Phạm vi là Portal Admin của CSAT-UPDATE-2 khi bật `NEXT_PUBLIC_CSAT_LOCAL_LESSONS=1`, nơi có trang lịch riêng hiện nay.

**Mục tiêu** Giữ cách theo dõi và xử lý công việc hằng ngày. Admin xem và sửa lịch ngay trên Trang chủ. Thay đổi điều hướng duy nhất là bỏ trang lịch độc lập và chuyển các đường dẫn tương ứng về Trang chủ.

## 1. Bố cục Trang chủ

```text
Điều hành trung tâm
Tổng quan                                      Hôm nay · ngày · giờ    [Làm mới]

[Học sinh đang học]   [Gia sư hoạt động]   [Lớp đang học]   [Buổi hôm nay]

Công việc và tài chính  [Tháng theo dõi]
┌─────────────────────────────────────────────┬─────────────────────────────────┐
│ Việc cần xử lý            [Nhóm công việc]  │ Học phí và lương                │
│ Cảnh báo, số lượng và các thao tác hiện có  │ Số tiền, tiến độ và chốt sổ     │
└─────────────────────────────────────────────┴─────────────────────────────────┘
┌─────────────────────────────────────────────┬─────────────────────────────────┐
│ Lịch học hôm nay    Mở lịch toàn trung tâm ↓│ Thông báo            [Tạo mới]  │
│ Giờ     Lớp và gia sư           Trạng thái  │ Các thông báo hiện có           │
└─────────────────────────────────────────────┴─────────────────────────────────┘

Lịch học toàn trung tâm                                                [Tải lại]
[Gia sư]  [Lớp]  [Học sinh]  [Trạng thái]  [Đặt lại]
[←]  Khoảng ngày  [→]  [Hôm nay]  [Đến ngày]             [Ngày] [Tuần] [Tháng]
[Hiện 24 giờ]  Chú thích trạng thái
┌───────────────────────────────────────────────────────────────────────────────┐
│                       Lịch hiện có dùng toàn bộ chiều ngang                   │
└───────────────────────────────────────────────────────────────────────────────┘
```

**Vì sao giữ danh sách hôm nay?** Thẻ “Buổi hôm nay” và danh sách hiện bỏ qua buổi đã hủy, cho biết buổi sắp học, đang học, đã học hoặc thiếu điểm danh. Lịch đầy đủ mở theo tuần, còn hiển thị buổi đã hủy và xung đột. Giữ hai phạm vi này để Admin vẫn nhìn được hôm nay khi đang lọc lịch của một gia sư hoặc xem tháng khác. Chỉ có một lịch tương tác và một bộ popup.

## 2. Chỉnh giao diện, giữ thao tác

- **Đầu trang** Giữ tiêu đề, ngày giờ và nút Làm mới. Bốn thẻ chỉ số có cùng chiều cao, số nổi bật, nhãn và chú thích dễ đọc. Giữ nguyên giá trị, thứ tự và đích bấm.
- **Các khối nội dung** Dùng tỷ lệ hai cột hiện có. Đặt Thông báo vào cột đang trống bên cạnh Lịch học hôm nay. Căn thẳng các tiêu đề, giảm khoảng trắng giữa các dòng, căn phải số tiền và trạng thái. Không ẩn dòng, gộp nút hoặc thay đổi thứ tự thao tác.
- **Phong cách** Dùng màu, kiểu chữ và biểu tượng Portal. Đề xuất tiêu đề trang 26–28 px, tiêu đề khối 17 px, nội dung 14 px, khoảng cách khối 16 px. Nền thẻ theo giao diện sáng/tối, viền nhẹ, xanh ngọc cho thao tác chính. Màu nhắc việc và trạng thái lịch giữ nguyên, luôn có chữ đi kèm.
- **Lịch** Giữ vị trí tương đối của bộ lọc, chọn kỳ, chú thích và lưới. Dùng tiêu đề cấp hai cùng kiểu với các khối khác. Giữ chế độ Tuần mặc định, kéo thả, nhập giờ chính xác, hiện 24 giờ, xem trước và xác nhận. Không thêm tab, nút mở rộng hoặc lớp phủ cho toàn bộ lịch.
- **Màn hình hẹp** Giữ thứ tự đọc từ trên xuống. Chỉ số theo hai cột khi đủ chỗ, các khối còn lại xếp một cột. Bộ lọc xuống dòng, Tuần và Tháng tiếp tục xếp theo ngày. Không thu nhỏ vùng bấm, không tạo thêm vùng cuộn lồng hoặc để thanh điều hướng che tiêu đề.

## 3. Điều hướng sau khi gộp

| Điểm vào | Kết quả cần đạt |
|---|---|
| Trang chủ | Mở đầu trang như hiện tại. Chỉ Trang chủ được đánh dấu đang chọn khi xem lịch. |
| Menu Admin | Gỡ “Lịch toàn trung tâm” trong Lớp học ở menu gọn và “Lịch học” ở menu đầy đủ. Kiểm tra cả máy tính và điện thoại. |
| Thẻ Buổi hôm nay | Giữ `/admin/dashboard#today`, cuộn đến danh sách hôm nay. |
| Mở lịch toàn trung tâm ở danh sách hôm nay hoặc liên kết lịch ở đầu danh sách lớp | Đến `/admin/dashboard#calendar`, thấy ngay bộ lọc và lịch. Giữ lối tắt từ danh sách lớp. |
| Bấm một buổi hôm nay hoặc cảnh báo contest | Mở đúng popup thông tin buổi tại chỗ. Đóng trả về vị trí và phần tử đã bấm. Có thể mở lại cùng buổi. |
| Dấu trang cũ `/admin/schedule` | Chỉ chuyển hướng sang `/admin/dashboard#calendar`. Khi có tham số, giữ chuỗi truy vấn trước `#calendar`. Không hiển thị trang lịch thứ hai. |
| Liên kết có tham số | Giữ `room`, `tutor`, `student`, `session` và `action=move` theo quyền hiện có. Với `action=makeup` hoặc `view=makeup`, chỉ mở lịch, kể cả khi có mã buổi. |

## 4. Trình tự triển khai

1. **Ghi nhận trước khi sửa.** Dùng máy thử với dữ liệu giả. Chụp Trang chủ và lịch riêng ở các kích thước bên dưới. Ghi lại số liệu, bộ lọc, thao tác và kết quả của cùng một buổi khi mở từ lịch và hồ sơ lớp.
2. **Đưa lịch về Trang chủ.** Trong `features/billing/components/OperationsHome.tsx`, dùng lại `features/classes/components/CalendarDesk.tsx` với vùng `#calendar` ổn định và `Suspense` riêng. Giữ lịch ngoài điều kiện `data && f` của tổng quan. Đổi tháng tài chính đang xóa tạm dữ liệu tổng quan, không được làm mất ngày, bộ lọc, popup hay bản nháp của lịch. Lỗi tải một phần không khóa phần còn lại.
3. **Đồng bộ sau khi lưu.** Dùng lại luồng cập nhật của lịch và tổng quan. Sau khi đổi, hủy, điểm danh hoặc giao bài thành công, làm mới các số liệu và cảnh báo liên quan. Không lấy số buổi hôm nay từ lưới đã lọc. Không buộc tháng tài chính chạy theo lịch. Đo thời gian tải và số lần đọc vì `operations.overview` đã đọc dữ liệu điều phối. Tránh gọi lại khi chỉ đổi nhóm công việc hoặc định dạng hiển thị.
4. **Chuyển đường dẫn.** Cập nhật `components/layout/CsatNavbar.tsx`, `features/classes/components/TeachingAdmin.tsx`, `OperationsHome.tsx` và `app/admin/schedule/page.tsx`. Giữ điều kiện truy cập cũ. Ưu tiên đích rõ ràng trong URL khi tổng quan tải chậm, tránh `ops:scroll` kéo ngược trang sau khi tới lịch. Giữ hành vi Quay lại khi rời Trang chủ.
5. **Chỉnh CSS riêng cho Trang chủ.** Giới hạn các kiểu mới trong Trang chủ vì `Operations.module.css` còn dùng ở Tài chính và Báo cáo. Kiểm tra kiểu chữ, màu trạng thái và popup khi nhúng lịch. Giữ `ScheduleDialog`, `ClassMove` và chi tiết buổi dùng chung với lớp. Không sửa biểu mẫu, điều kiện khóa sổ hoặc nghiệp vụ.
6. **Nghiệm thu và bàn giao.** Cập nhật kiểm thử, đối chiếu ảnh trước/sau và ghi kết quả thật vào [ngữ cảnh dự án](PROJECT_CONTEXT.md) khi triển khai. Nếu cần quay lui, hoàn tác cùng đợt phần nhúng, liên kết, chuyển hướng, kiểu hiển thị và kiểm thử, giữ dữ liệu đã lưu.

## 5. Điều kiện nghiệm thu

- [x] Thử menu gọn và đầy đủ, hai đích cuộn, đường dẫn cũ có và không có tham số, tải lại, Quay lại, mở lại cùng buổi. Không còn liên kết nội bộ cần đi vòng qua trang lịch cũ.
- [x] Thử Ngày, Tuần, Tháng, đổi kỳ qua ranh giới tháng, 24 giờ, cả bốn bộ lọc và Đặt lại. Đổi tháng tài chính và nhóm việc không làm mất trạng thái lịch. Đổi lịch không làm thay đổi tháng tài chính.
- [x] Thử hôm nay không có buổi, nhiều buổi trùng giờ, buổi đã hủy, đã chốt, thiếu điểm danh, lỗi kết nối và tải chậm. Hủy một buổi hôm nay phải giảm số buổi hôm nay và vẫn tra được buổi đã hủy trên lịch.
- [x] Mở chi tiết, đổi giờ bằng kéo thả và nhập tay, thử giờ xung đột, xem trước, quay lại, hủy thao tác, xác nhận, điểm danh và giao bài trên dữ liệu giả. Kiểm tra bản nháp, bàn phím, nút cuối và vị trí sau khi đóng.
- [x] Kiểm tra lại các lối tắt công việc, tài chính, báo cáo, xem và tạo thông báo. Đối chiếu sáng/tối trên 1366×768, 390×844 và rộng 320 px. Không tràn ngang toàn trang, che nút hay đổi giao diện các trang dùng chung CSS.
- [x] Kiểm tra quyền Admin, Gia sư và Phụ huynh trên máy thử. Không đổi API, schema, quyền hoặc mã nghiệp vụ CSATOJ. Đã build cả hai cấu hình. Chưa thử Trang chủ với tài khoản Supabase thật khi tắt chế độ local.
- [x] Rà các bộ thử trong `CSATOJ/deploy/csat_v2/qa/` gồm `operations_browser.py`, `admin_class_workflow.py`, `compact_admin_browser.py`, `coordination_browser.py` và `admin_dialogs.py`. Đổi các kiểm tra đang đòi URL cũ thành kiểm tra kết quả trên Trang chủ, giữ ca riêng cho chuyển hướng. Chạy lint, typecheck, build và kiểm thử liên quan của Portal.

**Ghi nhận khi kiểm thử** Phiên riêng đã lưu đổi lịch, hủy, điểm danh và thông báo bằng dữ liệu mẫu. Xác nhận giao contest dùng phản hồi mô phỏng. Ở bản build với menu đầy đủ, mỗi lần mở hoặc bấm Làm mới gọi một lần cho mỗi phần tổng quan, cảnh báo OJ và lịch. Đổi chế độ xem trong cùng tháng, lọc trạng thái hoặc đổi nhóm việc không phát sinh lần đọc lịch mới. Kết quả này không đo tải của hệ thống thật.

Từ thư mục CSATOJ, chạy kiểm thử Trang chủ và hai lượt kiểm tra popup với thư mục ảnh riêng trên máy thử.

```powershell
python -B -X utf8 deploy/csat_v2/qa/dashboard_calendar.py
python -B -X utf8 deploy/csat_v2/qa/admin_dialogs.py .local/dialogs
python -B -X utf8 deploy/csat_v2/qa/admin_dialogs.py .local/dialogs-mobile --mobile
```

Từ gốc UPDATE 2, chạy `python -X utf8 scripts/check-portal-merge.py` theo [quy trình ghép Portal](KE_HOACH_MERGE_PORTAL.md). Phần giao diện thuộc Portal, bộ thử trình duyệt thuộc môi trường local. Không tích hợp hoặc triển khai trong đợt lập kế hoạch.
