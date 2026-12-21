# Đánh giá học sinh theo công thức v2

Đối chiếu [tài liệu ngày 11/12/2026](https://drive.google.com/file/d/1Tk4OMTadcw09OTSkFtFmJEZfZtbM-v2s/view) với [mã tính](../lib/student-model.ts) và [kiểm thử](../scripts/tests/student-model.test.cjs). Đây là mô hình riêng với thang đo θ. Kết quả chỉ để đối chiếu. Điểm thi và các đánh giá đã công bố không bị ghi đè.

## Cách dùng

1. Trong tài khoản gia sư hoặc quản trị, mở lớp, chọn học sinh rồi mở **Kiến thức và mục tiêu thi** → **Đánh giá năng lực theo công thức v2**.
2. Tải [tệp mẫu 32 bài](../public/examples/du-lieu-danh-gia-v2.json) rồi chọn lại tệp trong biểu mẫu. Tệp tối đa 4 MB được đọc trên trình duyệt. Không lưu vào hồ sơ hoặc gửi cho AI. Mở **Đối chiếu từng bài** để xem chi tiết.
3. Khi trường dữ liệu OJ đã sẵn sàng và quyền đọc được bật, dùng **Đọc dữ liệu v2 từ CSATOJ**. Phụ huynh mở **Kiến thức của con** để xem báo cáo tổng hợp. Không chuyển lịch sử nộp hoặc dữ liệu người đối chứng sang trang gia đình.

## Ánh xạ với tài liệu

| Công thức | Cách kiểm tra |
|---|---|
| 1–5 | Sắp thời gian tăng dần. Tìm điểm cao nhất và lần đầu đạt điểm đó. Tính mốc mới, số lần sau mốc, thời gian từ lúc mở và khoảng cách giữa các lần nộp. Nộp dồn cần cùng kết quả và cách nhau dưới 60 giây. Mẫu số gồm cả lần đầu. |
| 6–10 | Dùng trung bình và phương sai tỷ lệ đạt trọn điểm của các bài cũ cùng mức. Giới hạn κ ở 10. Ví dụ 8/20 cho κ bằng 7 và xác suất hậu nghiệm 40%. Không ước lượng khi phương sai không cho prior hợp lệ. |
| 11–15 | Dùng độ khó đã hiệu chuẩn hoặc khởi tạo từ nhóm ít nhất 10 người, chặn điểm chuẩn hóa trung bình trong khoảng 0,05–0,95. Tính sai số độ khó, tỷ lệ qua phần con có làm trơn, kỳ vọng điểm và phần dư. |
| 16–22 | Mỗi bài cập nhật một lần theo Elo, đồng thời tính thông tin, khoảng tin cậy, bách phân vị có xử lý đồng hạng, xác suất so sánh, độ lệch từng kiến thức và chênh lệch theo điểm phần trăm. |
| 23–25 | Nhóm so sánh theo cùng bài và cùng điểm tốt nhất. Chỉ tính bách phân vị quá trình khi có ít nhất 5 giá trị. Nếu trung vị dự phòng bằng 0 hoặc thiếu, bỏ trống tỉ số. |
| 26–31 | Cần ít nhất 8 bài và sai số chuẩn ≤ 0,5 để kết luận về năng lực. Mỗi kiến thức cần ít nhất 5 bài và độ lệch tuyệt đối lớn hơn 1,96 lần sai số để gắn nhãn mạnh hoặc yếu. Chỉ báo tiến bộ khi cận dưới hiện tại cao hơn cận trên của 4 tuần trước. So sánh hai học sinh dùng ngưỡng 90% và chỉ hiện ở luồng nhân sự. |
| 32 | P003, θ ban đầu 0,85 và độ khó 1,65 cho 31,00255/100, làm tròn 31. |

## Quy ước triển khai và dữ liệu

- Mỗi đối tượng JSON ứng với một học sinh. Thời gian là ISO 8601 có múi giờ. Mỗi bài có mã duy nhất, điểm tối đa dương, danh sách mã chủ đề không lặp và các lần nộp hợp lệ đã chấm chính thức. Nguồn phải loại chấm thử, lỗi hệ thống, lượt bị hủy và cập nhật điểm sau khi chấm lại. Thiếu dữ liệu thì bỏ trống. Không suy thời điểm nộp từ số lượt.
- PDF chưa ấn định thứ tự cập nhật giữa các bài. Portal sắp theo thời điểm lần đầu đạt điểm tốt nhất, sau đó theo mã bài. Lần đầu n bằng 0. θ ban đầu mặc định 0, độ lệch chủ đề ban đầu 0. Các cập nhật trên cùng bài dùng cùng giá trị trước bước cập nhật. Không ghi độ khó mới trở lại OJ.
- `difficulty` là độ khó logit, khác mức OJ 800–2000. `difficultyIndex` là chỉ số 0–100 do nguồn cung cấp. PDF chỉ cho ngưỡng 25, 50, 80 nên Portal không tự quy đổi độ khó logit sang chỉ số này. Các ngưỡng phần dư là ±0,15. Nếu không có độ khó đã hiệu chuẩn và thiếu nhóm hợp lệ, bài vẫn có thống kê lượt nộp nhưng không cập nhật θ.
- `reference` gồm mảng năng lực ẩn danh, tỷ lệ điểm trung bình, số người đạt trọn điểm, tham số bài cũ và số người qua từng phần. `group` là phân phối năng lực tham chiếu. `fourWeeksAgo` là lần ước lượng cách đúng 28 ngày. `comparison` chỉ chứa θ, sai số và số bài của đối chứng. `process` có thể khai báo các đại lượng số lần nộp, lượt sau mốc, số giây, tỷ lệ nộp dồn. Không dùng tên hay mã người học trong tệp.
- Với API OJ, đặt đối tượng như tệp mẫu trong `data.model_v2` của phản hồi `mastery` 56 ngày. `asOf` trùng thời điểm `as_of` của phản hồi. Không đưa lượt nộp ngoài kỳ vào tập tính. Hai mốc so sánh cần cùng thang đo. Tất cả kết quả tự động cần hiệu chuẩn trên dữ liệu được phép trước khi áp dụng thực tế.
- Để chọn nhận xét, mặc định chỉ gửi các câu có đủ căn cứ khi đã bật Gemini. Nếu đặt thêm `CSAT_MODEL_RANKING_ENABLED=true`, hệ thống gửi thêm số bài, θ, sai số, trạng thái tiến bộ và số chủ đề mạnh hoặc yếu khi đủ dữ liệu. Không chuyển bài nộp, mã tài khoản, tham số của từng người đối chứng hay ghi chú riêng. AI chỉ chọn các mã đã qua bộ lọc.

## Đối chiếu thẻ trên local

Chỉ bật khi NODE_ENV là development, APP_ORIGIN dùng 127.0.0.1 và CSAT_SHADOW_LOCAL_DIR trỏ tới thư mục riêng ngoài web root. Bộ chạy QA thiết lập các biến này trên ổ D. Đường dẫn mặc định /parents giữ nguyên kết quả cũ. Thêm ?preview=new hoặc ?preview=compare để xem kết quả mới trên cùng dữ liệu đã kiểm tra quyền.

- Trong 56 ngày, mỗi bài có độ khó hợp lệ chỉ đóng góp một lần, tại lần đầu đạt điểm tốt nhất. Bản thử nhân phần cập nhật và lượng thông tin với 1 nếu tự giải hoặc thiếu khai báo, 0,7 khi dùng gợi ý, 0,4 khi gia sư hỗ trợ và 0,1 khi xem lời giải. Thiếu khai báo không được tính là minh chứng tự giải. Công thức gốc cho gia sư được giữ nguyên.
- Cần tối thiểu 8 bài và SE không quá 0,5. Lưu θ, SE và số bài vào ngày có lượt xem đủ điều kiện, tách theo liên kết và phiên bản quyền. Chỉ so với mốc đúng 28 ngày trước. Không có mốc thì bỏ các thẻ xu hướng. Áp dụng các ngưỡng thử trong lib/learning-insights.ts và giới hạn một thẻ mỗi nhóm năng lực, thói quen, hướng cải thiện. Thiếu 5 bài gần đây thì dùng nhận xét hiện tại.
- Thử nghiệm ước lượng độ khó mục tiêu bằng trung vị của ít nhất 5 bài có hệ số b cùng mức OJ trong tập đã làm. Thiếu mức tương ứng hoặc thang không đơn điệu thì giữ cách cũ. Đây là ước lượng phụ thuộc mẫu của học sinh. Trước khi triển khai thật cần hiệu chuẩn theo bộ đề tham chiếu chung, kiểm tra lịch sử cùng thang đo, thống nhất thời hạn lưu và so với đánh giá của gia sư.
- Từ 5 bài có hệ số trong chủ đề, dùng logistic(θ + độ lệch chủ đề − b mục tiêu). Trọng số lần lượt là 30 cho kỳ vọng, 15 cho tỉ lệ đúng, 10 cho bài nâng cao, 10 cho độ đều, 5 cho tốc độ, 5 cho số lượt sai, 5 cho trợ giúp và 20 cho quan sát. Bỏ trọng số khi thiếu tiêu chí. Đã vững yêu cầu điểm và kỳ vọng cùng đạt 70%, đúng ít nhất 2 bài từ mức mục tiêu. Thành thạo yêu cầu cả hai đạt 85%, tự giải đúng ít nhất 2 bài nâng cao và đúng 70% nhóm này. Giữ mức gia sư xác nhận đúng lớp và phiên bản đã công bố.
