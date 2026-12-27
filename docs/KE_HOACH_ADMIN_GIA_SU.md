# Admin Portal · Gia sư

24/12/2026 · Đã triển khai cho /admin/tutors trong CSAT-UPDATE-2 local.

## 1. Email đăng nhập và liên hệ

Trước thay đổi, TeachingForm khóa email khi có auth_uid và scripts/local/teaching.cjs từ chối sửa kể cả khi email trống. Cờ connected chỉ phản ánh tài khoản Portal, độc lập liên kết CSATOJ.

- Admin chọn Hồ sơ → Sửa thông tin liên hệ, điền email, kiểm tra địa chỉ cũ và mới ở Xem trước rồi Xác nhận. Có thể bổ sung hoặc thay thế. Không cho xóa email đăng nhập đã có để tránh mất đường đăng nhập.
- Kiểm tra định dạng và trùng địa chỉ không phân biệt hoa thường trên cả hồ sơ và Auth. Đối chiếu email ban đầu, vai trò tài khoản, mã xác nhận và phiên bản dữ liệu trước khi ghi. Ghi auth.users, tutors, thông tin liên hệ và teaching_events trong cùng giao dịch PGlite. Nếu có lỗi ghi thì hoàn tác. Lịch sử ghi người thao tác, thời điểm, lý do và email trước/sau.
- Kho thử bắt buộc auth_uid, kể cả gia sư chưa có email. Không thay đổi lược đồ để tạo hồ sơ thiếu tài khoản. Chưa tích hợp Supabase Auth thật. Khi ghép Portal cần thiết kế riêng bước cập nhật và khôi phục qua API quản trị Auth, không dùng SQL local cho dịch vụ thật.

## 2. Danh sách và thao tác

Dùng DirectoryControls, TutorDirectory.module.css, bảng và menu như Admin Học viên. Giữ Thêm gia sư, khôi phục và quản lý CSATOJ. Bỏ hẳn dòng “Tuần từ … · Việc trong 30 ngày”, giữ số kết quả. Không đổi kỳ tính. Đặt đơn vị tuần và khoảng xét việc trong mô tả truy cập được của tiêu đề.

| Tên | Liên kết CSATOJ | Liên lạc | Khối lượng dạy | Cần kiểm tra | Thao tác |
|---|---|---|---|---|---|
| An | an01 | 090… · a@example.test | 2 lớp · 3 học viên / 4 buổi · 5 giờ | 6 việc | … |

- Tên mở hồ sơ. Username hoặc “Liên kết CSATOJ” dùng linkOJ đúng owner. Điện thoại và email tối đa hai dòng, thiếu cả hai dùng dấu gạch. Không lặp trạng thái nhận lớp, chuyên môn hoặc lịch rảnh dưới tên.
- Giữ mở rộng lớp, học viên và cảnh báo hạn lớp trong khối lượng. Số việc mở tab quality đúng người. Giữ cách tính điểm danh, bài tập và nhận xét theo teachingModel.ts.
- Đưa Phân công lên đầu TutorActions của danh sách, giữ các mục cũ và nút ở trang chi tiết. Truyền đúng tutor, ngày hiệu lực và điều kiện khóa hiện có. Kiểm tra lại quyền, tài khoản và lịch khi xem trước. Đóng menu trước khi mở hộp thoại, trả focus khi hủy.
- Dùng màu, khoảng cách, kiểu chữ và trạng thái focus sẵn có. Trên điện thoại xếp nhãn và giá trị theo mẫu Admin, giữ nút … cạnh tên. Email dài xuống dòng, menu không bị cắt.

## 3. Bộ lọc

1. Cơ bản giữ tìm tên, email, điện thoại, username OJ, chọn lớp đang hoạt động theo ID và nhóm Tất cả / Chưa có lớp / 1–2 lớp / Từ 3 lớp. Tách trạng thái hoạt động khỏi nhận lớp để không trộn tài khoản ngừng hoạt động với người tạm ngừng nhận. Giữ phân biệt chưa khai báo với từ chối. Thêm lựa chọn Đã liên kết / Chưa liên kết CSATOJ theo liên kết OJ, không dùng connected.
2. Nâng cao thay ô chuyên môn tự do bằng các lựa chọn tutorChoices của TutorWorkFields. Khớp đúng từng giá trị, một trong các lựa chọn cùng nhóm và đủ các nhóm đã chọn. Đối chiếu dữ liệu cũ trước khi bỏ tìm chuỗi. Không tự xóa giá trị hồ sơ ngoài danh mục.
3. Thay nhập khoảng giờ tự do bằng chọn nhiều ca chuẩn theo thứ từ lib/tutor-week.ts. Không chọn ca nghĩa là không lọc giờ. Theo migration 87, thiếu slots mặc định rảnh, [] là bận hết. Trừ busy từ lớp đang dạy kể cả chạm biên. Đối chiếu riêng các buổi thực tế từ ngày hiệu lực, bỏ buổi hủy. Dùng terms cho ngày tương lai. Không ghi ngược lựa chọn lịch.
4. Giữ ưu tiên kết quả phù hợp rồi số giờ dạy. Khi bật “Chỉ hiện phù hợp”, yêu cầu đang hoạt động, có tài khoản Portal, nhận lớp, đúng chuyên môn và đủ mọi ca, không xung đột. Không bắt buộc liên kết OJ để nhận lớp. Báo rõ tiêu chí mâu thuẫn hoặc ngày quá khứ. Không cho phân công với ngày lỗi.
5. Thu gọn vẫn hiện tóm tắt tiêu chí. Đặt lại nâng cao giữ lọc cơ bản. Xóa bộ lọc phục hồi ngày hiện tại, thứ tự và toàn bộ danh sách. Kết quả rỗng có nút xóa lọc.

## 4. Trình tự triển khai và dọn mã

- Ghi lại thao tác, URL, số liệu và lỗi nền trên cùng bộ dữ liệu giả. Kiểm tra nhánh hiển thị local và Portal độc lập trong app/admin/tutors/page.tsx. Không xóa đường dự phòng còn được gọi.
- Tách thay đổi theo bộ lọc, bảng/menu, đồng bộ email. Giữ Slots cho gia hạn lớp. Xóa cách nhập giờ cũ của bộ lọc, so khớp chuỗi, state, logic xếp hạng trùng, cột, nhãn mobile, CSS, import, selector và fixture lỗi thời. Không ẩn bằng CSS. Giữ thành phần còn dùng ở Hồ sơ, Lớp và lịch dạy. Không sửa migration lịch sử.
- Phạm vi Portal. scripts/local/teaching.cjs và tài khoản mẫu thuộc local. CSATOJ chỉ dùng liên kết và quyền hiện có. Không đổi máy chấm, dữ liệu thật hay ghép Portal gốc.

## 5. Danh sách kiểm thử hồi quy

| Nhóm | Ca kiểm thử và điều kiện đạt |
|---|---|
| Lọc | Tìm có/không dấu, trùng tên khác ID, giao nhiều bộ lọc, nhóm 0/1/2/3 lớp, trạng thái chưa khai báo, hai trạng thái Portal và OJ độc lập. Kiểm số dòng, thứ tự, đặt lại từng phần và toàn bộ. |
| Lịch | Thiếu slots, rỗng, nhiều ca, chạm biên, buổi lẻ, hủy, chuyển gia sư tương lai, hai phiên đổi lịch. Đối chiếu hồ sơ, danh sách và xem trước trên cùng ngày. |
| Bảng và menu | Mở đúng hồ sơ, lớp, học viên, hạn lớp, 0/n việc và OJ. Thử mọi mục … bằng chuột, bàn phím, cảm ứng. Phân công, hủy, xác nhận, tải lại, kiểm lịch sử lớp cũ/mới, không ghi hai lần. |
| Email | Tài khoản có email và chưa có email. Thử email sai, sửa tên/điện thoại, thử ghi sai quyền, phiên cũ, hủy và lưu. Đọc lại hồ sơ, Auth, lịch rảnh, quyền OJ. Không đổi trường ngoài yêu cầu. |
| Hồi quy | Tạo, gỡ và khôi phục tài khoản giả. Admin, gia sư, phụ huynh dùng phiên riêng. Kiểm tra quyền truy cập chéo, điểm danh, giao bài, nhận xét, tính giờ, liên kết/thu hồi OJ, contest riêng và nộp bài thử. |
| Giao diện | 320, 390 và 1360 px, tên dài, email dài, dữ liệu thiếu, tải lỗi, danh sách rỗng. Không tràn ngang, không còn dòng kỳ tính, cột cũ hoặc nút Phân công ngoài menu trên danh sách. |

Kết quả thực chạy ghi tại [ngữ cảnh dự án](PROJECT_CONTEXT.md). Phạm vi quay lui gồm TeachingAdmin, TutorDirectory.module.css, TutorWorkFields, TeachingForm, teachingModel, scripts/local/teaching.cjs cùng các ca kiểm thử tương ứng. Không cần đảo migration. Hoàn tác mã không thay đổi các địa chỉ đã lưu.
