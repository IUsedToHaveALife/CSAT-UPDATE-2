# Giao bài trên Portal và quản trị nội dung trên CSATOJ local

## Xem thử

1. Mở `.local/quan-tri.html`, vào **Lớp học → Luyện thi chuyên Tin → Buổi học → Lịch học**, chọn buổi sắp tới và bấm **Giao theo lộ trình**. Có thể mở [trang giao bài](http://127.0.0.1:3126/admin/oj/assign) sau khi đăng nhập.
2. Chọn A1 và buổi giáo trình 1 để xem hai mẫu. Kiểm tra ngày, nhóm và người chưa liên kết. Khi xác nhận, mỗi lớp nhận bản nội bộ riêng. Portal ghi nhớ lộ trình của lớp và số buổi giáo trình đã chọn cho từng buổi. Khi thêm buổi lẻ hoặc đổi lịch, kiểm tra lại số buổi trước khi giao. Giới hạn truy vấn hiện tại là 100 buổi gần nhất.
3. Muốn giữ nguyên một contest của tổ chức, chọn **Gắn contest có sẵn**. Lịch contest này do OJ quản lý. Mục **Khác** dùng danh sách lớp lúc giao. Gỡ một liên kết không xóa contest, lượt nộp hay các nhóm khác.
4. Mở [Kho bài và contest trên OJ](http://127.0.0.1:19765/api/csat/v2/studio/) hoặc chọn mục này trong menu tài khoản nhân viên OJ. Dùng hai dòng trong `.local/studio-login.txt` của máy chạy thử, lần lượt là tên đăng nhập và mật khẩu. Tệp được tạo lại theo máy ảo. Không đưa tệp vào Git hay gửi qua tin nhắn.
5. Vào **Giáo trình** để soạn, lưu nháp, công bố hoặc ngừng dùng mẫu. Có thể xóa bản nháp chưa từng công bố. Khi soạn lại, bản đã công bố vẫn dùng được đến lúc công bố phiên bản mới hoặc ngừng dùng. Sửa bài hoặc bộ test dùng chung có thể ảnh hưởng nhiều contest. Kiểm tra tác động trước khi lưu.

## Portal Admin sau đợt 3 và 4

- **Trang chủ** có lối tắt xếp lịch, tư vấn và báo cáo. Khi có lỗi, chọn tên học sinh để sửa liên kết hoặc mở buổi cần kiểm tra. Khi mất kết nối, đối soát lại trước khi giao.
- **Học viên** gồm danh sách học sinh, tư vấn, tra cứu phụ huynh và liên kết theo lô. Sửa liên kết của một người trong Tổng quan. Kết quả ở Quá trình học.
- **Gia sư** có danh sách lớp và học sinh, phân công, lịch, chất lượng và thù lao. Dùng Thêm gia sư để tạo hồ sơ và tài khoản mẫu. Vào Hồ sơ để sửa riêng thông tin nội bộ và phần giới thiệu dành cho phụ huynh. Lịch sử hồ sơ nằm trong Thêm.
- **Lớp học** có lịch toàn trung tâm, chương trình học, nhận xét tháng và kiểm soát giảng dạy. Trong lớp, vào Buổi học để điểm danh, giao bài và mở bảng xếp hạng từng contest trên OJ. Học tập chứa giáo trình, nhận xét và contest của lớp. Tài chính và lịch sử nằm trong Thêm.
- **Tài chính** có chốt kỳ, học phí, lương và lịch sử tài chính. Nhật ký, buổi đã chốt, khoản dư và Excel theo kỳ nằm trong lịch sử tài chính.
- Để xuất dữ liệu OJ, chọn **Báo cáo** → Học sinh hoặc Lớp học rồi bấm Xuất Excel. Trang Học sinh có bảng Hoạt động CSATOJ. Trang Lớp học có bảng Đồng bộ lớp hiện tại.
- Trong menu tài khoản, **Thiết lập CSATOJ** quản lý liên kết, quyền và nhật ký. **Cài đặt chung** quản lý liên kết liên hệ trên hồ sơ học sinh, email nhắc gia sư, tổng hợp Admin và nhật ký gửi. **Lớp học → Nhận xét tháng** mở danh sách của tháng đã chọn.

Ở **Lịch dạy** của gia sư, xem số cuộc thi hoặc “chưa giao bài” dưới Trực tuyến. Bấm thẻ để mở Điểm danh và chọn **CSATOJ** để giao hoặc gỡ bài.

## Chuyển đổi trên máy thử

Mặc định cả hai tính năng đều bật. Đặt biến môi trường trong PowerShell trước khi khởi động lại riêng tiến trình Portal bằng cấu hình đang dùng. Giữ nguyên máy ảo, dữ liệu và các cờ QA khác.

| Biến | Khi đặt bằng `0` |
| --- | --- |
| `NEXT_PUBLIC_CSAT_COMPACT_ADMIN` | Trở về menu 10 mục. Các lệnh quản trị nội dung trên Portal vẫn bị khóa. |
| `CSAT_QA_ASSIGNMENTS` | Chặn xác nhận giao mới của admin ở máy chủ. Vẫn xem trước, gỡ liên kết và đồng bộ. Luồng gia sư giữ nguyên. |

Nếu quyền, điểm hoặc số bản giao sai, tạm dừng giao mới. Đối chiếu nhật ký Portal và CSATOJ theo lớp, buổi, nhóm và nguồn. Sau khi khắc phục, đặt lại cờ bằng `1`, khởi động lại Portal và xem trước cùng yêu cầu để dùng lại bản đã tạo. Không xóa contest đã có người tham gia.

## Ranh giới quyền

| Nhóm nhân viên OJ | Thao tác |
| --- | --- |
| `OJ:editor` | Xem chi tiết bài, kiểm tra dữ liệu và soạn nháp mẫu |
| `OJ:publisher` | Quản lý kho bài, contest, phiên bản mẫu, công bố và khôi phục |
| `OJ:operator` | Theo dõi máy chấm và thao tác chấm |

Tài khoản thử có cả ba nhóm. OJ kiểm tra phiên Django, quyền và CSRF. Các lệnh của Portal đi qua `connections/assignments/` và `connections/student-results/` bằng kết nối máy chủ. Trang OJ dùng danh sách lớp đồng bộ từ Portal cho bộ lọc chấm theo lớp. Nếu dữ liệu này cũ từ 90 giây, cần khôi phục kết nối trước khi dùng bộ lọc. OJ tự theo dõi tác vụ chấm trong `access_watch`.

## Kiểm tra

- Chạy `qa/start-local.ps1` theo README. Cần `.local/lesson-sheets/lessons.tar`, phụ thuộc Node của Portal và máy ảo thử. Bộ dựng gắn gói giáo trình vào máy ảo dưới dạng thiết bị chỉ đọc.
- Trên Windows, từ thư mục chứa `deploy`, chạy `python -X utf8 deploy/csat_v2/qa/assignments_browser.py`, `python -X utf8 deploy/csat_v2/qa/compact_admin_browser.py` và `python -X utf8 deploy/csat_v2/qa/studio_browser.py`. Trong Portal chạy `node --test database/tests/assignments-local.test.cjs`.
- Trong máy ảo thử, chạy `manage.py shell` với đầu vào lần lượt là các tệp `csat_v2/qa/studio_check.py`, `studio_ops_check.py`, `schedule_check.py`, `builder_check.py`. Các ca ghi dữ liệu này dùng giao dịch hoàn tác.

Phạm vi chỉ gồm bản thử `csatqa`, Portal PGlite và mã tích hợp trong CSAT UPDATE 2. Bản site-vnoj đang dùng có migration judge 0246. Kho GitHub `dyzets/csat-oj` tại `e8d189c` đã có API v2 và module kết nối riêng. Khi tích hợp vào bản đó, cần giữ các đường dẫn đã có và đăng ký phần mở rộng riêng.
