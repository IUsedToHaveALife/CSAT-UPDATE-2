# Chẩn đoán đăng nhập gia sư

## Thông báo và điểm kiểm tra

`app/api/auth/login/route.ts` kiểm Origin/body → proof xác minh trang đăng nhập → budget → Supabase Auth → `app_metadata.role` → hồ sơ gia sư hoạt động. Turnstile Siteverify chỉ chạy ở gate trước form; gửi mật khẩu không xác minh Turnstile lần nữa. [Vòng đời gate/cookie và log CF110200](LOGIN_CAPTCHA.md).

| Thông báo | Điểm cần kiểm |
|---|---|
| Quy trình đăng nhập đã cập nhật. | UI cũ gửi captchaToken; tải lại trang, không sửa whitelist/Auth |
| Email hoặc mật khẩu không chính xác. | Supabase Auth không xác thực được |
| Tài khoản chưa được cấp quyền. | Auth thành công nhưng role không phải admin/tutor; phiên vừa tạo bị đăng xuất local |
| Hồ sơ gia sư chưa được cấp quyền hoạt động. | Role tutor nhưng hồ sơ thiếu/khóa/xóa hoặc truy vấn lỗi; 403 cho trạng thái hồ sơ, 503 cho lỗi dịch vụ |
| Đã vượt quá số lượt đăng nhập… | Budget chung đã từ chối; giữ bản nhập, theo Retry-After và hướng dẫn chờ, không gửi lặp |

## Trình tự chẩn đoán

1. Ghi thời điểm/múi giờ, URL, browser/phiên bản, máy/mạng bị ảnh hưởng, mã hỗ trợ/HTTP và bước gate hay gửi đăng nhập. Không gửi mật khẩu, cookie, token hoặc HAR chưa lọc secret.
2. Tách lỗi widget/gate khỏi lỗi thông tin đăng nhập, vai trò và hồ sơ. Với CF110200 chỉ một máy: theo [runbook CAPTCHA](LOGIN_CAPTCHA.md); chưa kết luận lỗi toàn Portal hoặc lỗi tài khoản khi chưa có log.
3. Khi có quyền đọc môi trường đích, kiểm Auth liên kết duy nhất với hồ sơ, role trong app_metadata và trạng thái hồ sơ hiện hành. Không xác thực thử bằng mật khẩu người dùng; không in email/UUID/toàn metadata ra log.
4. Admin chỉ lấy quyền từ app_metadata.role; tutor cần hồ sơ đang hoạt động. Không lấy user_metadata, email cố định hoặc tên để cấp quyền. Vai trò staff lịch sử không nằm trong whitelist, không tự nới whitelist để chữa.
5. Sửa role/Auth chỉ qua luồng admin được phép và đúng UID; giữ metadata khác, trạng thái khóa và phân công. Sau sửa, lấy phiên mới rồi kiểm vai trò/phạm vi. Không chạy lại công cụ sửa role hoặc reset tài khoản lịch sử.

Nhật ký sửa role 18/10 đã kết thúc và dữ liệu đã được thay ở đợt 09/11; không dùng số lượng hồ sơ cũ làm trạng thái hiện tại. Bằng chứng triển khai/nghiệm thu ở [PROJECT_STATUS](PROJECT_STATUS.md); quyền thao tác theo [SECURITY](../.github/SECURITY.md).
