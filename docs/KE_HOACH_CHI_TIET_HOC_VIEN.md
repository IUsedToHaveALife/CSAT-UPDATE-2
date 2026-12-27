# Tinh gọn hồ sơ học viên · Admin UPDATE 2

**Đã triển khai và kiểm tra trên local ngày 23/12/2026.** Chỉ áp dụng cho /admin/students/[id]. Giữ dữ liệu lịch sử, nghiệp vụ lớp, học phí, phân quyền và chức năng của gia sư, phụ huynh. Không thay đổi danh sách học viên ngoài các liên kết trỏ vào hồ sơ.

## 1. Bố cục đề xuất

Ví dụ minh họa theo ảnh, phù hợp khi học viên chỉ có một lớp và chưa nhập mục tiêu.

```
← Học viên    Minh Anh  ·  Đang học                       Lịch học    ⋯
Luyện thi chuyên Tin ↗

Tổng quan      Lớp học      Điểm danh      Nhận xét      Học phí
───────────────────────────────────────────────────────────────────
Có mặt  80%                Vắng  1 buổi             Còn nợ  0 đ
───────────────────────────────────────────────────────────────────
Thông tin học viên                      Kế hoạch học       Chỉnh sửa
Khối 9 · 12/05/2012                     Trình độ       + Cập nhật
CSATOJ   hocvien_v2 ↗                   Mục tiêu       + Cập nhật
Phụ huynh mẫu · 0912345678 ↗

Ghi chú nội bộ                                           + Ghi chú
▸ Lịch sử thao tác
```

- Một dòng tên và trạng thái. Mỗi lớp hiện tại là một liên kết có tên rõ ràng. Không lặp trạng thái Đang học cạnh từng lớp. Chỉ thêm chú thích khi lớp tạm dừng hoặc có lịch bắt đầu trong tương lai.
- Năm thẻ hiển thị trực tiếp. Trên điện thoại cho cuộn riêng thanh thẻ, không tạo menu Thêm. Giữ nút ⋯ cho thao tác nghiệp vụ. Không thay đổi ProfileTabs dùng chung trên trang Gia sư và Lớp học.
- Dùng một khung nội dung, đường phân cách mảnh, nhãn phụ màu dịu, số liệu nổi bật vừa phải. Hai cột trên máy tính, một cột trên điện thoại. Không đặt chiều cao cố định hoặc tạo thẻ trống. Mục tiêu dài tự xuống dòng.
- Thanh chỉ số cao khoảng 44 px trên máy tính. Có mặt và Vắng mở Điểm danh, Còn nợ mở Học phí. Giữ công thức hiện hành và phân biệt chưa có dữ liệu với 0%. Không hiển thị BTVN đạt AC.

## 2. Tổng quan và cách cập nhật

- **Thông tin học viên** gồm khối, trường, địa phương, ngày sinh, liên hệ và liên kết tài khoản OJ nếu có. Ẩn dòng tùy chọn trống. Không thay đổi quyền liên kết OJ.
- **Phụ huynh** đặt dưới thông tin học viên, chỉ hiển thị một lần tên, số điện thoại và trạng thái liên kết. Giữ lối vào Quản lý liên kết phụ huynh. Chỉ hiện danh sách học viên cùng tài khoản khi có người khác. Nếu chưa liên kết, hiển thị hành động liên kết.
- **Kế hoạch học** chỉ còn Trình độ và Mục tiêu. Hiện Admin nhập văn bản khi thêm học viên hoặc vào ⋯ → Sửa hồ sơ. Cập nhật chung cho phép sửa Trình độ, không sửa Mục tiêu. Dữ liệu lưu ở student_cards.extra.level và extra.goal. Hai giá trị không tự lấy từ lớp, khối hay kết quả chấm.
- Thêm Chỉnh sửa ngay tại Kế hoạch học. Nếu giá trị trống dùng + Cập nhật. Mở biểu mẫu hồ sơ hiện có, đưa con trỏ vào đúng trường. Giữ toàn bộ giá trị khác và kiểm tra revision. Tránh gửi biểu mẫu chỉ gồm hai trường vì bộ ghi hồ sơ hiện xử lý cả các trường còn lại. Lưu xong cập nhật ngay, hủy không đổi dữ liệu.
- Bỏ Buổi tới và nội dung trùng với trang lớp. Giữ nút Lịch học. Ghi chú ghim ưu tiên trước, khi trống chỉ giữ tiêu đề và nút thêm. Giữ quyền xem, sửa và chuyển ghi chú cho gia sư.
- **Lịch sử thao tác** cuối Tổng quan, mặc định thu gọn. Khi mở hiển thị mới nhất trước, người thực hiện, thời gian, thao tác và các thay đổi. Hiện 5 bản ghi đầu, có Xem thêm. Giữ toàn bộ nhật ký, không hiển thị mã nội bộ.

## 3. Lớp học và ý nghĩa dữ liệu

Đổi tiêu đề bảng Quá trình học thành **Ghi danh theo lớp**. Phân biệt lịch dự kiến với lần ghi danh thực tế. Học viên quay lại cùng lớp vẫn có các lần ghi danh riêng.

| Cột hiện tại | Cơ chế hiện tại | Đề xuất |
|---|---|---|
| Bắt đầu | joined_on của lần ghi danh. Với lịch chưa thực hiện lấy ngày dự kiến của tác vụ | Đổi thành Ngày vào lớp. Dòng tương lai ghi Dự kiến kèm ngày |
| Hiệu lực thay đổi | Ưu tiên ngày sự kiện student_departures.day, nếu thiếu lấy left_on. Khi rời lớp, left_on có thể là ngày trước ngày hiệu lực | Ghi rõ Tạm dừng từ, Chuyển từ, Nghỉ từ hoặc Hoàn thành ngày tùy sự kiện. Nếu chỉ có left_on ghi Ngày cuối ghi danh. Không dùng ngày cuối để suy ra ngày hiệu lực |
| Chi tiết | Lý do, ngày dự kiến học lại, ngày kết thúc tạm dừng, giữ hoặc gỡ quyền OJ theo lớp. Lịch tương lai hiển thị lý do | Chỉ cho mở Xem chi tiết khi có nội dung. Hiển thị ngay dưới dòng tương ứng |

- Trên bảng chính giữ Lớp, Trạng thái, Ngày vào lớp, Phí/buổi và thông tin thay đổi khi có. Dòng đang học bình thường không cần hai ô gạch ngang. Dấu — hiện tại chỉ cho biết thiếu giá trị hiển thị. Không tự suy đoán ngày từ buổi đầu hoặc ngày tạo lớp.
- Dùng chung liên kết /admin/classes/[id] cho tên lớp ở đầu trang, ghi danh, điểm danh, nhận xét, học phí và lịch sử. Chỉ tạo liên kết khi có lớp hợp lệ và được phép truy cập. Với lớp không còn tồn tại, giữ tên lịch sử nếu có. Không suy đoán lớp cho khoản thu tổng hợp.
- Giữ lịch chờ, chức năng hủy lịch, trạng thái lỗi và quy trình xem trước trước khi xác nhận. Điều hướng quay lại đúng thẻ và bộ lọc trước đó.

## 4. Điểm danh, Nhận xét và Học phí

- **Điểm danh** giữ lọc lớp, tháng, từ ngày và đến ngày. Dùng bộ tìm lớp không dấu theo ID như danh sách Học viên. Căn đáy các trường và nút Đặt lại bằng lưới, cùng chiều cao điều khiển. Trên điện thoại xếp thành hai cột, nút đặt lại có hàng riêng khi cần. Xóa đồng thời tháng và khoảng ngày khi đặt lại.
- **Nhận xét** bỏ bảng sáu cột. Mỗi kỳ hiển thị ngày hoặc tháng, tên lớp, nhãn Bản nháp hoặc Đã công bố và một đoạn văn. Ưu tiên nguyên văn general_assessment đã lưu. Nếu trống, nối các phần có nội dung của summary_done, summary_blocker và summary_next theo thứ tự, xử lý dấu câu, không tự sinh nhận xét. Kiểm tra mẫu có cả hai định dạng để tránh lặp hoặc mất ý riêng. Không sửa bản gốc hoặc tự công bố.
- **Học phí** giữ số nợ, kỳ thu, số tiền, số còn lại, trạng thái, buổi chưa chốt và đường dẫn quản lý. Chỉ thay cách hiển thị tên lớp và thanh lọc. Không đổi cách tính, kỳ khóa hoặc chứng từ.
- Dùng cùng cách căn chỉnh bộ lọc ở cả ba thẻ. Không để bộ lọc ngày của một thẻ làm thay đổi thanh chỉ số Tổng quan.

## 5. Gỡ Quá trình học khỏi hồ sơ Admin

1. Xóa thẻ oj, nội dung, bộ lọc và lối tắt đến kết quả bài nộp trong hồ sơ Admin. Gỡ mục này khỏi kiểm thử điều hướng. Giữ nguyên phần liên kết và quản lý quyền CSATOJ.
2. Tách đường đọc hồ sơ chi tiết khỏi truy vấn student-results trong scripts/local/student-admin.cjs. Bỏ tính tỷ lệ AC, duyệt contest và bài nộp trong studentModel.ts cho hồ sơ này. Không hiện cảnh báo lỗi kết quả OJ khi chủ động bỏ truy vấn.
3. Kiểm tra bên gọi dùng chung trước khi tách. Giữ truy vấn cần cho danh sách, bộ lọc bài nộp, xuất Excel, các trang lớp, gia sư và phụ huynh. Không đụng máy chấm hay xóa dữ liệu OJ.
4. Đổi liên kết Phụ huynh trong DirectoryControls.tsx sang Tổng quan tại khối phụ huynh. URL cũ tab=parents cuộn đến đúng khối, tab=history mở nhật ký, tab=oj về Tổng quan. Giữ các URL hợp lệ và điều hướng quay lại.

## 6. Quy trình thực hiện và nghiệm thu

1. Chụp mốc hồ sơ Admin ở 1360, 768, 390 và 320 px. Ghi số liệu, số lần gọi OJ và các đường dẫn. Đọc lại StudentProfile.tsx, StudentAdmin.tsx, DirectoryControls.tsx, studentModel.ts và scripts/local/student-admin.cjs. Tách kiểu giao diện riêng để không ảnh hưởng bảng và thẻ thống kê dùng chung.
2. Làm năm thẻ, Tổng quan, liên kết lớp, bộ lọc và đoạn nhận xét. Sau đó tách tác vụ OJ, kiểm tra phản hồi khi OJ không sẵn sàng. Dự kiến không cần migration. Phần đọc dữ liệu local cần được chuyển sang API Portal khi ghép.
3. Mở rộng qa/student_browser.py bằng hồ sơ giả không có lớp, nhiều lớp, học lại, thiếu ngày ghi danh, đang tạm dừng và có lịch tương lai. Kiểm tra hai định dạng nhận xét, nhiều con cùng tài khoản, có nợ và chưa có hóa đơn. Kiểm tra sửa, hủy, tải lại, xung đột phiên bản và bảo toàn liên hệ.
4. Đạt khi chỉ còn năm thẻ, không còn Thêm hoặc BTVN đạt AC trong hồ sơ, không gọi kết quả OJ từ trang này, các lớp hợp lệ mở đúng lớp, các mốc ngày đúng nghĩa và nút Đặt lại thẳng hàng. Kiểm tra sáng/tối, bàn phím, cảm ứng và không tràn ngang. So số liệu và quyền truy cập trước sau.
5. Chạy kiểm thử danh sách, hồ sơ, gia đình, học phí, lớp và OJ trên dữ liệu giả. Chạy TypeScript, ESLint và scripts/check-portal-merge.py. Rà Ponytail Review, cập nhật PROJECT_CONTEXT.md và mở hồ sơ mẫu cho Admin kiểm tra sau khi triển khai. Không sửa GDG hoặc Portal gốc.
