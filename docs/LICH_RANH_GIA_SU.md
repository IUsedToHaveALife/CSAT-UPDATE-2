# Lịch rảnh gia sư · kế hoạch và nghiệm thu

1. Đối chiếu hồ sơ hai vai trò, thêm gia sư, danh sách, lọc phân công, chuyển lớp và điều phối. Giữ nhập giờ tùy ý cho lịch lớp và truy vấn tìm người.
2. Sau migration 86, phân biệt chưa chọn với chủ động bận hết. Quy đổi lịch cũ theo ca nằm trọn trong giờ đã khai. Không đổi phiên bản migration đã chạy. Kiểm tra nâng cấp và dựng mới trên PGlite giả.
3. Lấy lịch cố định lớp active theo người phụ trách hiện tại ở Việt Nam mỗi lần đọc. Khóa cả hai đầu mút, cộng dồn nhiều lớp. Không ghi đè lựa chọn riêng. Đổi lịch, chuyển người hoặc bỏ lịch phải trả lại lựa chọn trước đó.
4. Dùng một bảng 23 ca ở hồ sơ và khi tạo gia sư. Cho phép chọn từng ca, bận hết và đặt lại. Kiểm tra bàn phím, chiều rộng điện thoại, tên trạng thái, lưu và tải lại. Giữ nhận thêm lớp độc lập.
5. Dùng cùng phép tính khi phân công. Lịch mẫu chỉ hỗ trợ gợi ý. Giữ kiểm tra va chạm buổi thực tế, kể cả buổi lẻ, quyền gia đình và kiểm tra phiên bản khi lưu.
6. Chạy kiểm thử nghiệp vụ và hồi quy, TypeScript, lint, kiểm tra ghép Portal và rà diff. Ghi rõ hạn chế. Chỉ bộ chạy QA trong cây OJ nạp migration. Không đẩy hoặc triển khai. Khi quay lui khôi phục bản sao trước migration và mã tương ứng.
