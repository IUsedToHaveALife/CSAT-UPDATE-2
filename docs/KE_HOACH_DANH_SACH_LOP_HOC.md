# Danh sách lớp học của Admin

**Đã triển khai trên local · 27/12/2026**

[Xem trang Admin trên máy thử](http://127.0.0.1:3126/admin/classes) · [Kết quả và phụ thuộc](PROJECT_CONTEXT.md#danh-sách-lớp-học-của-admin--27122026)

Bảng và thẻ đều dùng lịch cố định theo tuần, menu Thao tác và bộ lọc trong phiên Admin. Ở màn hình hẹp, các điều kiện theo dõi nằm trong Bộ lọc. Phiên bản Portal phân trang dùng [migration 92](../CSAT-Learning-Portal/database/migrations/20270118_92_admin_class_weeks.sql) để đọc lịch một lần cho mỗi trang. Giao diện local tiếp tục đọc lịch qua `teaching`.

Phạm vi là trang Lớp học `/admin/classes` trong Portal Admin của CSAT-UPDATE-2. Ưu tiên phiên local đang dùng. Giữ nguyên nghiệp vụ tạo lớp, phân công, ghi danh, gia hạn, kết thúc lớp, điểm danh và liên kết OJ.

## 1. Trải nghiệm sử dụng

Admin tìm lớp, xem lịch học cố định trong tuần và mở **Thao tác** ngay trên dòng lớp. Ví dụ, chọn **Gia hạn** để xem trước và xác nhận trong popup. Sau khi lưu, danh sách cập nhật và giữ bộ lọc cùng vị trí vừa xem.

**Máy tính** · Minh họa bằng dữ liệu giả, giữ khung và màu của danh sách Gia sư, Học viên.

```text
Lớp học                                   Lịch toàn trung tâm   Tổ chức CSATOJ   [+ Tạo lớp]
[Tìm mã, tên lớp, học sinh, gia sư…]  [Trạng thái ▾]  [Bộ lọc · 1]  Đặt lại
[Chương trình A2 ×]    8 lớp           [Thiếu điểm danh 3]   [Chưa có buổi tiếp theo 2]   [Sắp kết thúc 4]

Lớp                  Gia sư và sĩ số     Lịch học cố định      Tiến độ                  Thao tác
Nhập môn 02          Minh Anh            Thứ 3 · 19:00–20:30   Đã học 8/10 buổi         [Thao tác ▾]
A2 · Thông thường    6 học sinh          Thứ 5 · 18:00–19:30   Chương trình 65%
Đang hoạt động
```

**Điện thoại** · Giữ tìm kiếm và nút Bộ lọc ở đầu. Đưa liên kết lịch và tổ chức vào menu phụ. Mở bộ lọc bằng Dialog của Portal, có Đặt lại, Hủy và Xem kết quả. Hủy giữ lựa chọn đã áp dụng.

```text
Lớp học                 [+ Tạo lớp]  ⋯
[Tìm lớp…]                  [Lọc · 2]
[A2 ×] [Thiếu điểm danh ×]   3/8 lớp

Nhập môn 02              Đang hoạt động
A2 · Thông thường · Minh Anh · 6 HS
Lịch học cố định
Thứ 3 · 19:00–20:30
Thứ 5 · 18:00–19:30
Đã học 8/10 buổi · Chương trình 65%
                     [Thao tác ▾]
```

Mỗi lớp dùng một thẻ trên màn hình hẹp. Tên dài xuống dòng. Nút **Thao tác** mở cùng menu như trên máy tính. Tên truy cập của nút kèm tên lớp để người dùng bàn phím và trình đọc màn hình phân biệt từng lớp. Hỗ trợ cả giao diện sáng và tối.

## 2. Vì sao cần sửa

Đã thử chỉ đọc trên Edge tại máy thử 3126 với tài khoản Admin và hai lớp mẫu. Các số đo tính từ mép trên màn hình khi vừa mở trang.

| Màn hình | Vị trí đầu dòng lớp thứ nhất | Chiều rộng bảng và vùng chứa |
|---|---:|---|
| 1366 × 768 | 399 px | Vừa khung |
| 390 × 844 | 637 px | 654 px trong 340 px |
| 320 × 640 | 682 px | 654 px trong 270 px |

- Tìm `nhap mon` còn một lớp. Mở lớp rồi dùng Quay lại của trình duyệt hoặc **← Lớp học** đều mất từ khóa và hiện lại hai lớp.
- Chọn A2 + B cho 0 kết quả, các ô thống kê vẫn đếm cả hai lớp. Mã cũ AB có trong dữ liệu mẫu nhưng ô chọn chỉ có bảy mã hiện hành.
- Trong [Classes](../CSAT-Learning-Portal/features/classes/components/TeachingAdmin.tsx), trạng thái và cảnh báo dùng chung một lựa chọn. Khi lớp đã hẹn kết thúc, ngày hẹn thay toàn bộ cảnh báo trên dòng. Cột “Lịch học” hiển thị tỷ lệ buổi như 2/4, còn cột “Chương trình” có thể hiện “Chưa có khóa” dù lớp có mã.

## 3. Quy tắc hiển thị và thao tác

| Thành phần | Cách xử lý |
|---|---|
| Tìm và lọc | Mặc định tất cả lớp. Giữ tìm không dấu theo mã, tên lớp, gia sư và học sinh đang ghi danh. Tách trạng thái khỏi cảnh báo để lọc đồng thời. Bộ lọc mở rộng gồm gia sư, loại lớp, chương trình và các điều kiện theo dõi lớp. Giữ các nút lọc nhanh ở đầu trang, bỏ danh sách cảnh báo trên từng dòng và thẻ lớp. Mã cũ có dữ liệu chỉ dùng để lọc và đọc. |
| Số đếm | Lọc theo từ khóa, trạng thái, gia sư, loại và chương trình trước. Trên tập này đếm từng cảnh báo theo **số lớp**. Chọn một cảnh báo để thu hẹp kết quả, bấm lại để bỏ. Nút nhanh và ô chọn dùng cùng giá trị. Ví dụ, chọn “Thiếu điểm danh” sẽ hiện “3/8 lớp” và giữ số của các nhóm khác để dễ chuyển. Một lớp có thể thuộc nhiều nhóm nên không cộng các nhóm thành tổng. |
| Giữ vị trí | Giữ `?program=A2B`, lịch sử đổi mã và Đặt lại. Dùng [ViewState](../CSAT-Learning-Portal/components/layout/ViewState.tsx) theo phiên Admin như bộ lọc Học viên. Giữ từ khóa trong bộ nhớ của phiên điều hướng, tránh ghi tên người vào URL hoặc bộ nhớ lâu dài. Tải lại trang chỉ khôi phục tham số trên URL. Mở từ Chương trình học ưu tiên mã vừa chọn, bỏ bộ lọc cũ gây nhiễu. |
| Quay về | Cả hai cách quay lại đều giữ mã, bộ lọc và dòng đang xem, kể cả khi đổi tab trong lớp. Khi dòng đã rời kết quả, đưa tiêu điểm về dòng kế hoặc thông báo hết kết quả. Đọc lại dữ liệu sau thay đổi. |
| Lớp và sĩ số | Tên mở hồ sơ lớp. Hiện trạng thái, loại lớp và mã ngắn. Hiện “Chưa phân công” khi thiếu gia sư. Sĩ số dùng cùng danh sách thành viên với chi tiết lớp. |
| Lịch học cố định | Dùng `fixedWeek` của lớp và [nhãn lịch tuần](../CSAT-Learning-Portal/lib/class-week.ts) như Chi tiết lớp. Mỗi khung giờ một dòng, hiện thứ và giờ bắt đầu – kết thúc. Nếu có hơn hai khung giờ, hiện hai dòng đầu và nút “Xem thêm” để mở đủ lịch tại chỗ. |
| Trạng thái lịch | Chưa lưu lịch thì hiện “Chưa thiết lập”. Đã lưu danh sách rỗng thì hiện “Lớp không có lịch cố định”. Nếu tải lỗi, hiện “Không tải được lịch cố định”. Dời hoặc hủy một buổi riêng lẻ không làm đổi lịch tuần. |
| Tiến độ | “Đã học 8/10 buổi” tính trên lịch chưa hủy. Khi chưa xếp buổi nào, ghi “Chưa xếp lịch”. Phần trăm chương trình lấy từ `pace`, giữ số chờ duyệt và chưa chốt. Phân biệt “Chưa gắn chương trình” với “Chưa có tiến độ”. Liên kết tới `?tab=program`. |
| Thao tác | Menu **Xem chi tiết · Buổi học · Học sinh · Đổi gia sư · Gia hạn · Kết thúc lớp**. Đặt mục kết thúc ở cuối, tách khỏi các mục khác. Khi đã hẹn kết thúc, hiện ngày hẹn cạnh trạng thái và thay mục cuối bằng **Hủy lịch kết thúc**. Lớp đã kết thúc chỉ còn ba mục xem. |
| Thao tác tại chỗ | Dùng lại [TeachingForm](../CSAT-Learning-Portal/features/classes/components/TeachingForm.tsx) của Chi tiết lớp cho đổi gia sư, gia hạn, kết thúc và hủy lịch kết thúc. Truyền đúng ID lớp, hiện tên lớp khi xác nhận, giữ bước xem trước và kiểm tra quyền. Hủy không ghi dữ liệu. Lỗi giữ nháp. Sau khi lưu, cập nhật danh sách và trả tiêu điểm về nút vừa mở nếu lớp còn trong kết quả. |
| Điểm mở | Xem chi tiết mở Tổng quan. Buổi học mở đúng lớp tại `?tab=schedule`. Khi đang lọc Thiếu điểm danh, mở sẵn `?tab=schedule&status=missing`. Học sinh mở `?tab=students`. Giữ Tạo lớp, Lịch toàn trung tâm và Tổ chức CSATOJ ở đầu trang. |

Giữ [quy tắc hiện hành](../CSAT-Learning-Portal/features/classes/components/teachingModel.ts) về sắp kết thúc cho lớp hoạt động còn tối đa hai buổi theo lịch hoặc còn tối đa 14 ngày đến hạn. Lớp đang hoạt động có thể đã thiết lập lịch cố định nhưng chưa xếp buổi tiếp theo. Khi đó vẫn hiển thị lịch tuần và tính lớp vào bộ lọc **Chưa có buổi tiếp theo**. Tránh suy diễn rằng lớp đã kết thúc. Không tự đổi ngưỡng hoặc trạng thái lớp.

Phân biệt chưa có lớp, không khớp bộ lọc, đang tải, tải lỗi và mất kết nối OJ. Mỗi trường hợp có thao tác phù hợp như Tạo lớp, Đặt lại hoặc Tải lại. Mất kết nối OJ vẫn xem được lịch và sĩ số.

## 4. Thứ tự thực hiện và nghiệm thu

| Đợt | Việc cần làm | Điều kiện qua |
|---|---|---|
| 1 · Tìm và quay lại | Sửa bộ lọc, cách đếm và khôi phục vị trí. Dùng cùng kết quả tính toán cho bảng, thẻ và số đếm. | Tìm không dấu, lọc đồng thời trạng thái và cảnh báo, đổi A2B → A2 → Quay lại, Đặt lại, mở lớp rồi quay về bằng cả hai cách. Không khớp thì hiện 0 lớp và nút xóa lọc. |
| 2 · Đọc và xử lý | Thu gọn phần đầu, bảng năm cột, thẻ điện thoại và menu Thao tác. Giới hạn CSS trong danh sách lớp vì bảng cũ dùng chung ở nhiều trang. | Ở 320 × 640 và 390 × 844 thấy tên lớp, lịch học cố định hoặc trạng thái lịch, nút Thao tác mà chưa cần cuộn với mẫu trên. Không cuộn ngang bên trong bảng hay toàn trang. 1366 × 768 thấy ít nhất ba dòng đầy đủ khi có đủ dữ liệu mẫu thông thường. |
| 3 · Hồi quy | Thử dữ liệu giả với 0, 1 và nhiều lớp, lớp trùng tên, tên dài, nhiều cảnh báo, lịch hủy, hẹn kết thúc, thiếu OJ, mã cũ, chưa có khóa. | Kiểm tra 0/1/2/3 buổi và 13/14/15 ngày riêng từng điều kiện. Đối chiếu lịch tuần với Chi tiết lớp khi chưa thiết lập, không có lịch cố định, có 1, 2 hoặc nhiều khung giờ. Thử dời và hủy một buổi, kiểm tra lịch tuần vẫn giữ nguyên. Mở đúng lớp và buổi. Thử menu của lớp đang hoạt động, đã hẹn kết thúc và đã kết thúc. Kiểm tra xem trước, hủy, xác nhận và tải lại đúng lớp trong từng popup. Thử lỗi mạng, đóng bằng Esc, giữ tiêu điểm, quay lại sau khi xử lý. Gia sư và phụ huynh không truy cập được trang Admin. |

**Phụ thuộc và cách kiểm tra**

- [Trang Portal](../CSAT-Learning-Portal/app/admin/classes/page.tsx) bật `NEXT_PUBLIC_CSAT_LOCAL_LESSONS` dùng `TeachingAdmin` và dữ liệu `teaching` local. Dùng lại `stats`, `fixedWeek` có sẵn trong [dữ liệu lớp](../CSAT-Learning-Portal/scripts/local/student-admin.cjs) và các biểu mẫu hiện có. Luồng local này không cần gọi RPC mới hoặc sửa dịch vụ OJ.
- Khi tắt cờ, [ClassesClient](../CSAT-Learning-Portal/features/classes/components/ClassesClient.tsx) dùng truy vấn phân trang 20 lớp. Đồng bộ bố cục, thẻ di động và nhãn cho dữ liệu sẵn có. Giữ tìm tên, trạng thái, loại, chương trình và phân trang. Menu Thao tác ở cấu hình này chỉ dùng các chức năng sẵn có gồm Chi tiết và Dừng dạy có xác nhận với lớp đang hoạt động. Không tính thống kê toàn trung tâm từ một trang hoặc đưa phụ thuộc local vào Portal. Chạy migration 92 sau 91 trước khi dùng bảng phân trang. Chỉ Admin có quyền đọc lịch theo nhóm mã lớp qua `admin_class_weeks`. Nếu truy vấn lỗi, cột lịch báo lỗi riêng. Không suy lịch tuần từ các buổi đã xếp.
- Chạy [class_directory.py](../CSATOJ/deploy/csat_v2/qa/class_directory.py) và [admin_class_workflow.py](../CSATOJ/deploy/csat_v2/qa/admin_class_workflow.py), đối chiếu `teaching_browser.py`, `path_benchmarks.py`, `class-search.test.cjs`. Kiểm tra trước và sau ở ba kích thước, sáng/tối, cả hai cấu hình. Chạy `admin_dialogs.py` trên máy tính và với `--mobile` ở thư mục riêng. Giữ ảnh thử ngoài Git.
- Trước bàn giao mã, chạy kiểm thử Portal, kiểm tra kiểu, lint, build hai cấu hình và [kiểm tra ghép Portal](KE_HOACH_MERGE_PORTAL.md). Khi quay lui, khôi phục giao diện và truy vấn danh sách cùng nhau. Có thể giữ RPC chỉ đọc và dữ liệu lịch cũ.
