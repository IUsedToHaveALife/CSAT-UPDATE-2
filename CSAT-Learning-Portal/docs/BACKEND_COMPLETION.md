# Backend: tiếp nhận đơn, chương trình và phụ huynh

Tài liệu giữ hợp đồng ba luồng đã duyệt và tiêu chí nghiệm thu. Bản triển khai, registry và kết quả kiểm chứng ở [PROJECT_STATUS](PROJECT_STATUS.md); không coi tên tài liệu là chứng nhận backend đã hoàn tất.

## Tiếp nhận đăng ký và tư vấn

`PublicConsultation` → `/api/consultations` → `submit_registration` (migration 24, cần 18).

- Hai form lưu chung `consultation_requests`, phân biệt nguồn bằng `data.source_path`. Schema v2 có consent, source path và khóa quan tâm; API/RPC kiểm tra dữ liệu, Origin/body, honeypot, rate limit và request ID chống trùng.
- Nút **Đăng kí ngay** gửi trực tiếp, không bước xem lại; lỗi giữ dữ liệu để thử lại. Chỉ thông báo tiếp nhận khi database xác nhận lưu thành công.
- `/admin/consultations` là mục “Đăng ký & tư vấn”: tổng hợp ba trạng thái, tìm tên/số, lọc khóa/nguồn/ngày theo giờ Việt Nam, phân trang 50 đơn. Dialog có liên hệ, sao chép số và lịch sử.
- Admin đổi Mới → Đã liên hệ → Đã hoàn tất bằng revision và `consultation_status_history`; conflict buộc tải lại. Lỗi truy vấn không hiển thị thành số 0.
- Từ migration 36, đơn v2 mới và hàng đợi thông báo tới ba Gmail trung tâm được lưu trong cùng giao dịch. Bản 37 bổ sung hàng đợi thư cảm ơn riêng cho đơn mới có email hợp lệ, tối đa ba thư mỗi địa chỉ trong 24 giờ. Khi đạt giới hạn này, đơn và thông báo cho trung tâm vẫn được lưu. API xác nhận tiếp nhận sau khi lưu rồi mới thử gửi thư.
- Màn hình tiếp nhận chưa có ghi chú nội bộ hoặc phân công người xử lý. Admin tạo hồ sơ và xếp lớp qua nghiệp vụ riêng. Học liệu giữ bước xem lại, sao chép và liên hệ.

Lỗi gửi thư sau khi lưu không làm mất đơn. Môi trường ở bản 24/34 chỉ lưu đơn v2. Cấu hình gửi và cách phục hồi hàng đợi ở [runbook email](EMAIL_VERCEL_SETUP_20260914.md). Trạng thái từng môi trường ở [PROJECT_STATUS](PROJECT_STATUS.md).

## Phân loại chương trình

`classes.program_code` giữ mã nội bộ A/B/AB/C/AC/BC/ABC/E/K và PREVOI lịch sử. Tạo/tìm lớp dùng năm tag A/B/C/E/K, phối A/B/C; E/K độc lập. Tag không hợp lệ vẫn hiện mờ. Bộ lọc dùng OR theo tag, kết hợp tên/trạng thái và reset trang khi đổi điều kiện. `program_revision`, RPC `admin_set_class_program` và `class_program_history` bảo vệ thay đổi admin có xác nhận.

| Mã | Mặc định giáo án |
|---|---|
| A/B/AB | Phần tương ứng khung basic; Cơ bản mặc định AB |
| C | advanced, giữ đầy đủ C01–D07/scope CD |
| AC/BC/ABC | custom với snapshot phối nguồn V2, giữ đủ mã và thứ tự |
| PREVOI | Chỉ đọc lịch sử voi/giáo án riêng; không chọn mới hoặc dùng E thay thế |
| E | custom riêng, không gộp; phụ huynh thấy placeholder đã duyệt khi chưa có nội dung |
| K | custom chọn/phối A/B/C hoặc viết nội dung riêng |

Migration 25 đối soát loại lớp đã nhận diện để bổ sung mã, trường chưa rõ giữ null cho admin xác nhận. 39 giữ nguồn V2, 40 bổ sung phối nguồn được duyệt, 41 chặn đổi sang E khi còn nội dung A/B/C. Quản lý hiện hành dùng mã, không tiếp tục suy từ tên. Đổi mã không đổi tên/ID lớp, giáo án đã công bố, giá hoặc lịch sử; không tách lớp Cơ bản thành hai lớp vật lý. Tạo lớp giữ request ID khi thử lại cùng nội dung để không tạo trùng sau lỗi mạng.

## Truy cập phụ huynh

Google qua Supabase Auth/PKCE → nhập số chuẩn hóa khớp → liên kết một tài khoản/một số/một học sinh. Bước claim dùng phiên đã đăng nhập. Admin/tutor dùng Google vẫn vào cổng nhân sự; không cấp quyền parent bổ sung cho nhân sự.

Migration30/33 kiểm nhận số, chuyển/khóa và reader hiện hành. Lookup27/provisioning26 là lịch sử đã thu hồi; không chạy lại để triển khai Google. Mã OJ độc lập với liên kết phụ huynh. [Danh tính/database](PARENT_IDENTITY_DATABASE_DESIGN.md), [CAPTCHA](LOGIN_CAPTCHA.md).

Google không xác minh sở hữu số tự khai; SEC-02 là giới hạn đã được chấp nhận, không tự thêm OTP/admin duyệt.

## Phụ thuộc và nghiệm thu

Intake dùng18 →24 và URL mới34; phân loại lớp dùng23 →25 và phối nguồn39–41; danh tính hiện hành dùng30/33 và các dependency theo database README. Không dùng chuỗi lookup27 để dựng hệ thống hiện hành. Không chạy lại migration đã có. Xem [database README](../database/README.md) và [setup](SETUP_VERCEL_SUPABASE.md).

| Luồng | Tiêu chí nghiệm thu còn cần trên môi trường thật được phép |
|---|---|
| Đơn đăng ký | Đơn hợp lệ tới admin, lỗi lưu giữ bản nhập. Gửi lại hoặc gửi đồng thời cùng ID chỉ tạo một đơn và một hàng cho mỗi loại thư đủ điều kiện. Kiểm quyền đọc, xung đột revision và trường hợp lỗi gửi thư sau khi đã lưu đơn. Đối soát thực nhận ở ba Gmail trung tâm (36) và hộp thư người điền khi đủ điều kiện (37). |
| Chương trình | Tag A/B/C/E/K, gộp và lọc OR đúng; E riêng, K chọn nguồn/riêng, PREVOI chỉ đọc lịch sử; đổi mã giữ giáo án nháp/công bố, C/D, học phí và lịch sử |
| Phụ huynh | CAPTCHA và login hai vai trò; phiên hết hạn/thu hồi, hồ sơ khóa, một con/nhiều lớp, bài ngoài quyền bị từ chối |
| Vận hành | Staging, kiểm chuỗi đầy đủ/tối thiểu, backup và phục hồi; fixture không thay Supabase thật |

Mọi kết quả mới cập nhật vào PROJECT_STATUS, không nối biên bản triển khai lặp trong tài liệu này.
