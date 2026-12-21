# Nhận xét theo kỳ và tóm tắt cho gia đình

## Nhận xét tháng

Mở lớp, chọn tháng rồi chọn học sinh. Gia sư viết một đoạn ngắn trong một ô, có thể tạo gợi ý, viết lại, rút gọn và hoàn tác. Nháp được lưu riêng. Gia sư xem trước và bấm gửi từng em. Khi tạo nháp cho cả lớp, trang cần được giữ mở. Hệ thống bỏ qua em đã có nhận xét.

Gợi ý ưu tiên ghi chú, quan sát đã công bố và bài tập của lớp. Gia sư có thể mở dữ liệu đối chiếu. Nếu chỉ có điểm danh hoặc dữ liệu mâu thuẫn, hãy bổ sung một quan sát hay kiểm tra lại số liệu. Mục tiêu là khoảng 40–80 từ và tối đa một hướng luyện tập. Bản rút gọn cần giảm ít nhất 20% số ký tự. Gia sư quyết định nội dung cuối cùng, kể cả khi có cảnh báo trùng phần lời.

Bản thử trên máy dùng Qwen3-4B Instruct 2507 qua dịch vụ nội bộ. Nếu chưa có mô hình, gia sư vẫn có thể viết và gửi thủ công. Giữ bản cũ đã công bố và nháp nhiều trường.

## Biểu mẫu nhiều trường và các kỳ khác

Mở nhận xét của học sinh trong lớp. Chọn tháng rồi chọn cả tháng, tuần, ngày hoặc buổi đã kết thúc. Chọn một ngày trong tuần để xem kỳ từ thứ Hai đến Chủ nhật. Tuần có ngày 01/01/2027 thuộc tháng 12/2026 vì bắt đầu vào 28/12/2026. Nhận xét sau buổi học tách riêng khỏi ghi chú điểm danh. Hệ thống kiểm tra buổi đã kết thúc, chưa bị hủy và học sinh có trong danh sách buổi khi lưu.

Mỗi ý tóm tắt dài tối đa 240 ký tự. Có thể lưu từng ý vào bản nháp. Khi gửi, hãy điền đủ ba ý hoặc để trống cả ba và dùng thẻ hoặc nhận xét bằng lời. Thẻ kỹ năng vẫn cần minh chứng và mức độ phù hợp. Bản đã gửi được giữ nguyên. Quản trị viên có thể công bố đính chính hoặc chuyển nháp của gia sư trước cho người đang phụ trách.

Trong phần **Nhận xét bằng lời**, gia sư có thể bấm **Tạo gợi ý** khi đã có thẻ kiến thức hoặc kỹ năng đủ minh chứng. Chức năng này chỉ đưa tên thẻ và mức độ từ danh mục duyệt sẵn vào mô hình có sẵn trên thiết bị qua `window.LanguageModel`. Ứng dụng không tải mô hình, không gửi ghi chú tự do, tên, mã học sinh hay thông tin liên hệ cho mô hình. Nếu mô hình chưa sẵn sàng hoặc gặp lỗi, giao diện dùng mẫu ghép tên thẻ và mức độ. Gia sư kiểm tra rồi bấm **Thêm vào đánh giá chung** để đưa gợi ý vào bản nháp. Chỉ nút **Gửi nhận xét** mới công bố nội dung.

Mục **Gợi ý theo kỳ và tài liệu tham khảo** dùng kết quả điểm danh, thẻ kỹ năng và chủ đề buổi đã công bố để tìm tối đa hai đoạn phù hợp trong giáo trình Portal và thư mục `review-knowledge/` bằng BM25. Thêm tệp Markdown đã duyệt có tiêu đề `###` cho từng bài. Máy chủ local đọc lại khi tạo gợi ý, không cần khởi động lại. Chỉ dùng học liệu được phép gửi cho mô hình, không đặt hồ sơ riêng tại đây. Khi gia sư chọn đọc CSATOJ, hệ thống đối chiếu lượt nộp, bài về nhà và kết quả contest theo quyền. Tùy chọn Gemini cần `CSAT_REVIEW_GEMINI_ENABLED=true`, `GEMINI_API_KEY` và `GEMINI_MODEL` trên máy chủ. Portal rút chủ đề từ các trường nhận xét đã công bố của chính học sinh trong lớp. Chỉ gửi dữ kiện tổng hợp, đoạn học liệu, tên thẻ, mức và các chủ đề khớp danh mục. Nội dung nhận xét cũ được giữ trong Portal. Gemini gợi ý ba ý tóm tắt và một đoạn nhận xét chung. Mỗi ý phải được gia sư chọn để đưa vào ô còn trống. Khi dịch vụ lỗi vẫn có thể xem căn cứ và tự viết.

## Phụ huynh

Sau đánh giá nhanh và danh sách kiến thức là tóm tắt đã công bố gần nhất có đủ ba ý của từng lớp, ưu tiên tháng mới nhất rồi đến lần cập nhật mới nhất trong tháng. Đính chính xuất hiện cùng bản gốc. Phần lịch sử vẫn chứa các nhận xét cũ chưa có tóm tắt và phân trang theo 12 nhận xét.

Mục **14 ngày gần đây** tính hôm nay và 13 ngày trước theo giờ Việt Nam. Số buổi có mặt hoặc vắng lấy theo kết quả điểm danh sau điều chỉnh, loại buổi đã hủy. Số nhận xét đã gửi dựa vào thời điểm cập nhật bản đã công bố. Tổng lượt nộp chỉ hiển thị khi CSATOJ trả đủ 14 ngày và cho phép xem đầy đủ.

## Vận hành và kiểm thử

Áp dụng [migration 47](../database/migrations/20261220_47_review_periods.sql) trong chuỗi nâng cấp của Portal trên cơ sở dữ liệu thử nghiệm. Bản cũ mặc định là nhận xét tháng. Hàng đợi và thư nhắc tháng chỉ xét kỳ tháng. Các kỳ khác không thay đổi trạng thái hoàn thành của tháng.

Chạy các lệnh sau từ thư mục Portal sau khi cài phụ thuộc kiểm thử. Đóng phiên Next.js phát triển của cùng checkout trước khi chạy trình duyệt. Trình kiểm tra tạo tuyến tạm chỉ trong chế độ phát triển, dùng dữ liệu giả và ghi ảnh vào `scratch/`.

```powershell
node --test database/tests/student-review-api.test.cjs database/tests/review-periods.test.cjs
$env:CSAT_REVIEW_UI_ONLY = '1'
try {
  node database/tests/browser/run-learning-ui.cjs
} finally {
  Remove-Item Env:CSAT_REVIEW_UI_ONLY
}
```
