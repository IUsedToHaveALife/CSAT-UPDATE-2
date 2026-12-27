# Hồ sơ phụ huynh · Kế hoạch cải tiến /admin/parents

Đã triển khai local trong UPDATE 2. Xem kết quả kiểm thử và phạm vi bộ chạy thử tại [ngữ cảnh dự án](PROJECT_CONTEXT.md). Giả định admin thường tìm một gia đình để kiểm tra hoặc cập nhật quyền xem. Chưa có số liệu tần suất.

## Căn cứ

- Edge, phiên quản trị mẫu tại 3126, 1366 × 768. Hai liên kết đối soát và nhập danh sách dính chữ. Một gia đình hai con có tên con lặp ở dòng tổng hợp và từng dòng OJ. Nút sửa ở khoảng y=594, ngang hàng với Xóa hoàn toàn. Trong lúc tải, chân trang đã báo 0 hồ sơ.
- Ở chiều rộng 390 px, phần đầu không tràn ngang khi tải. Cần đo lại khi đã có đủ dữ liệu và mở biểu mẫu.
- CSAT-Learning-Portal/app/admin/parents/page.tsx, dòng 92–137 và 144–201. Biểu mẫu sửa nằm trước ô tìm. Tạo con mới lần lượt hỏi tên, ngày sinh, xác nhận và lý do. Thêm con có sẵn lại nằm trong nút sửa. Liên kết học sinh mở trang OJ chung, không mang theo mã con.
- Mốc đối chiếu khi triển khai gồm ParentIdentityEditor, AccountRemovalActions, AccountRemovalRecovery và /api/admin/parents. Kiểm kê đủ thao tác và điều kiện quyền trước khi di chuyển nút.

## 1. Tra cứu trước, chi tiết sau

1. Tiêu đề Hồ sơ phụ huynh, nút chính Thêm phụ huynh và menu Công cụ chứa Đối soát liên hệ, Nhập từ danh sách học sinh và lối vào khôi phục hiện có nếu khả dụng. Đưa hướng dẫn đăng nhập Google vào chỗ quản lý đăng nhập.
2. Một ô Tìm theo tên hoặc số điện thoại, có xóa nhanh. Giữ tìm phía máy chủ, phân trang 25 và đưa về trang đầu khi đổi từ khóa. Chỉ hiện tổng khi nhận kết quả. Phân biệt đang tải, lỗi có Thử lại, chưa có dữ liệu và không tìm thấy. Không đề nghị tạo mới khi truy vấn lỗi.
3. Dùng kiểu danh sách Học viên hiện có. Mỗi dòng gồm tên và số điện thoại, tên con, quyền xem, tình trạng Google và nút Chi tiết. Hiện tối đa hai tên, phần dư ghi +N. Dùng chữ kèm màu, không gộp trạng thái Google với khóa quyền xem. Tên mở cùng chi tiết. Không đặt nút xóa trên danh sách.
4. Mục tiêu ở 1366 × 768 thấy ít nhất 5 dòng khi đủ dữ liệu. Ở 390 px xếp tên và số trên hai dòng, trạng thái và con phía dưới, chạm cả thẻ để mở. Không ép bảng cuộn ngang.

## 2. Làm việc trong một gia đình

- Mở bảng bên phải, toàn màn hình trên điện thoại. Giữ tên và số phụ huynh ở đầu. Đóng trả lại từ khóa, trang, vị trí cuộn và tiêu điểm. Hỏi trước khi bỏ bản nháp có thay đổi.
- Thông tin liên hệ có nút Sửa. Mục Học sinh có một nút Thêm con. Mỗi con hiện một lần cùng ngày sinh, lớp đang học nếu có, tài khoản OJ và menu thao tác riêng. Dùng nhãn Mở quản lý OJ khi đích vẫn là trang chung. Không tự liên kết.
- Mục Đăng nhập hiển thị email, trạng thái và chức năng hiện có của ParentIdentityEditor. Tách khóa quyền xem khỏi xóa tài khoản. Đặt xóa trong mục riêng cuối chi tiết, giữ nguyên xác nhận, quyền và điều kiện khôi phục của từng loại thao tác.
- Chỉ mở một biểu mẫu tại một thời điểm. Lỗi hiển thị tại trường hoặc ngay trên nút lưu. Giữ dữ liệu khi lỗi, chống gửi hai lần, báo thành công và tải lại đúng gia đình. Nếu sửa làm hồ sơ ra khỏi kết quả, thông báo rõ và cho phép xóa bộ lọc.

## 3. Thống nhất luồng thay đổi

| Việc | Thao tác đề xuất | Điều kiện cần giữ |
|---|---|---|
| Đăng ký | Nhập số trước, chuẩn hóa và tìm khớp chính xác. Có hồ sơ thì mở đúng gia đình và đề nghị Thêm con. Chưa có thì nhập tên và chọn học sinh | Không kết luận số mới từ một trang kết quả gần đúng. Giữ kiểm tra trùng phía máy chủ và yêu cầu ít nhất một con khi tạo |
| Thêm con | Mặc định tìm học sinh có sẵn theo tên hoặc số. Hiện lớp, ngày sinh để phân biệt. Nhánh Tạo học sinh mới nhập tên và ngày sinh trong cùng bảng | Không chọn lại con đã có. Nếu thuộc gia đình khác, dẫn sang chuyển có xác minh. Giữ giới hạn tạo con mới cho hồ sơ đang hoạt động |
| Sửa hoặc gỡ | Hiện phần thay đổi và danh sách đầy đủ sau lưu. Cho hoàn tác gỡ trước khi gửi | Gỡ con cuối phải báo rõ mất quyền xem trước xác nhận |
| Chuyển | Chọn từ dòng con, tìm số đích, đối chiếu con và hai gia đình trên cùng màn hình | Chặn cùng gia đình, sai hoặc chưa rõ đích. Kiểm tra cả hai phiên bản dữ liệu, cảnh báo nếu nguồn mất con cuối |

Thay chuỗi prompt và confirm bằng bước rà soát ngay trong biểu mẫu. Hiện căn cứ xác minh, lý do bắt buộc theo nghiệp vụ hiện hành và một nút xác nhận ghi rõ hành động. Giữ kiểm tra quyền, revision và lịch sử phía máy chủ. Khi xung đột, yêu cầu tải lại để đối chiếu, không tự gửi lại. Không tự tạo gia đình rỗng để chạy luồng tạo con.

## 4. Thứ tự triển khai và nghiệm thu

1. Chụp mốc với dữ liệu giả 0, 1, 26 gia đình, tên dài, trùng tên, nhiều con, chưa liên kết và đã khóa. Đo số lần bấm và thời gian tìm một số, thêm con có sẵn và chuyển con. Kiểm tra hợp đồng API, đặc biệt tìm số chính xác và quyền thao tác trên hồ sơ khóa.
2. Làm thanh công cụ, danh sách và chi tiết trước. So từng thao tác cũ với vị trí mới, kể cả quản lý Google, đối soát, nhập, xóa và khôi phục. Từ kết quả mở gia đình trong một lần bấm, vào tìm con trong hai lần. Không mất vị trí khi quay lại.
3. Thay từng luồng ghi, dùng lại API hiện có. Nếu thiếu tra cứu chính xác, tách thay đổi API Portal riêng và kiểm thử trước khi dùng. Không đổi schema hoặc tích hợp OJ trong đợt giao diện.
4. Kiểm thử Edge ở 1366 và 390 px sau khi tải xong. Kiểm tra bàn phím, Esc, tiêu điểm, tên dài, mạng chậm, lỗi lưu, bấm đúp, hai admin cùng sửa, hết kết quả trang cuối. Không còn hộp thoại trình duyệt khi tạo con. So thời gian với mốc đầu.
5. Dùng hai phiên phụ huynh giả kiểm tra trước và sau chuyển, gỡ con cuối và khóa. Gia đình cũ mất đúng quyền, gia đình mới chỉ thấy đúng con, anh chị em còn lại không bị ảnh hưởng. Kiểm tra người ngoài vai trò admin không ghi được.
6. Trước bàn giao mã chạy kiểm thử Portal và python -X utf8 scripts/check-portal-merge.py. Ghi kết quả vào PROJECT_CONTEXT. Tách thay đổi Portal khỏi đường dẫn OJ local và dữ liệu QA. Không sửa GDG, Portal gốc hay triển khai.
