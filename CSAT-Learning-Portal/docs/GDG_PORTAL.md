# Cải tiến quản lý lớp và học tập từ GDG

> Tài liệu kế thừa. Các mốc Git, phát hành và môi trường cũ chỉ dùng để đối chiếu. Khi làm CSAT UPDATE 2, xem [hướng dẫn hiện hành](../README.md).

Bản phát triển dựa trên Portal `73e4908`. Dùng lại giao diện, vai trò và dữ liệu Portal. Cơ sở dữ liệu thử mới dùng [hướng dẫn dựng schema](../database/README.md). Với bản đang ở 45, thử lần lượt các migration từ 46 đến 53 trên bản sao cô lập. Chạy kiểm tra trước khi phát hành ứng dụng. Không đưa hồ sơ học sinh hoặc thông tin đăng nhập GDG vào Portal.

## Các thay đổi theo màn hình

| Màn hình | Cách dùng |
|---|---|
| Quản trị hoặc gia sư → CSATOJ | Chọn buổi, xếp contest vào Trên lớp, Bài tập về nhà và Khác. ID cũ chưa gắn nhãn vẫn có kết quả. Cùng một contest có thể thuộc hai mục. Mỗi buổi vẫn tối đa 20 ID khác nhau. |
| Quản trị → Lớp → Lịch | Chọn các buổi chưa học để đổi giờ hoặc nội dung dự kiến. Kiểm tra danh sách trước khi lưu. Một buổi xung đột sẽ hủy toàn bộ lần sửa. Nội dung dự kiến nội bộ khác với bài học đã công bố cho gia đình. |
| Điểm danh và kế toán | [Quy định mới về vắng không phép, chốt sổ, đính chính và ghi chi](BILLING_LOGIC.md). |
| Gia sư → Nhận xét | [Nhận xét theo buổi, ngày, tuần, tháng và gợi ý trên thiết bị](REVIEW_PERIODS.md). |
| Gia sư hoặc quản trị → Lộ trình lớp → Học sinh | Chọn học sinh và mở **Kiến thức và mục tiêu thi**. Lưu mục tiêu chung cho lớp, xác nhận đã dạy và công bố. Sau đó ghi mức đạt của riêng học sinh và minh chứng. Đánh giá chưa công bố chỉ có trong phần nhân sự. |
| Phụ huynh → Hồ sơ con | Xem ba ý tóm tắt, hoạt động 14 ngày, chủ đề, mục tiêu thi, buổi tiếp theo và các bài cần xem lại. Lịch sắp tới độc lập với tháng đang xem. Chỉ hiện tên nội dung buổi đã công bố. |

Portal giữ ba cổng và một hồ sơ học sinh cho mỗi tài khoản phụ huynh. Học sinh tiếp tục luyện bài trên CSATOJ.

## Đánh giá nhanh và kiến thức trên trang phụ huynh

Ngay dưới tên con là **Đánh giá nhanh** và **Kiến thức của con**. Danh sách 44 chủ đề được chia thành 8 nhóm theo bản GDG mở rộng. Chỉ các chủ đề lớp đã công bố mới hiện. Nhấn tên kiến thức để xem số bài đúng, bài nâng cao, mục tiêu và lời gia sư. Kết luận gia sư công bố cho đúng phiên bản được ưu tiên. Khi hai mức khác nhau, gia đình thấy cả mức tự động và lý do điều chỉnh. Điểm quan sát 0, 50, 80 hoặc 100 của gia sư được dùng với trọng số 20 khi có dữ liệu. Gia sư có thể điều chỉnh mức kèm minh chứng. Đổi thứ tự hiển thị từ 1 đến 99 không làm mất đánh giá đã có. Bài đọc và bài luyện nằm trong **Tài liệu và bài luyện**. Đường dẫn cũ đến bản đồ lớp vẫn hoạt động cho người có quyền.

[Bộ quy tắc](../lib/learning-insights.ts) lọc 21 mẫu nhận xét theo kết quả của 28 ngày gần nhất và đối chiếu 28 ngày trước ở cùng độ khó. [Bộ chọn](../lib/insight-ranker.ts) chỉ gọi Gemini khi có hơn ba lựa chọn và đã cấu hình cả `GEMINI_API_KEY` và `GEMINI_MODEL` trên máy chủ. Dữ liệu gửi đi gồm mã, câu mẫu và số liệu tổng hợp, không kèm định danh, lịch sử nộp hay lời gia sư. Chỉ chấp nhận ba mã khác nhau trong tập hợp lệ. Nếu thiếu cấu hình, phản hồi lỗi hoặc quá 4 giây, hệ thống chọn theo quy tắc. Migration 53 lưu ba mã hợp lệ theo dấu vân tay của mô hình và các lựa chọn. Bộ nhớ một giờ giúp giảm lượt đọc. Khi máy chủ khởi động lại, Portal kiểm tra lại mã trong cơ sở dữ liệu với các lựa chọn hiện tại. Giao diện hiển thị nguồn chọn nhận xét. AI không quyết định mức kiến thức.

[Luồng đọc](../lib/parent-assessment.ts) kiểm tra quyền và đối chiếu liên kết cùng dữ liệu lớp trước và sau khi chọn. Trường tùy chọn `data.openings` cho biết các bài từng mở, kể cả bài chưa nộp. Khi không có dữ liệu đủ về thời điểm mở, chuyển bài, quay lại và lần nộp cuối, hệ thống không suy đoán con bỏ bài để chọn bài dễ hơn. Thử bằng tài khoản giả trên môi trường tích hợp trước khi bật. Hệ thống vẫn hiển thị nhận xét của gia sư khi thiếu dữ liệu OJ.

## Đánh giá v2, kho đề và bảng điểm

- **Đánh giá năng lực theo công thức v2** hỗ trợ tệp cục bộ và dữ liệu OJ đã cấp quyền. Xem [quy ước, công thức và tệp mẫu](MODEL_V2.md). Mô hình chỉ hỗ trợ đối chiếu.
- **Tra cứu đề và điểm chuẩn** dùng 1.145 đầu mối đề và 92 mốc trong chỉ mục GDG `data/exam-research/nationwide.json` ngày 14/12/2026. Chọn tỉnh, loại kỳ thi, năm hoặc nhập từ khóa. Các đường dẫn chưa được kiểm chứng lại. Cần xác nhận nguồn và điều kiện áp dụng trước khi dùng. Không tự nhập mốc, không tự suy điểm từ tỉ lệ số test.
- **Kho phiên bản đã duyệt** cho phép gia sư lưu mẫu đề từ một mục tiêu đã công bố trong lớp và quản trị viên lưu mẫu toàn trung tâm. Chỉ sao chép cấu trúc, nguồn và quy tắc chấm. Chủ động loại bỏ thông tin riêng khỏi tên các phần trước khi chia sẻ. Ngừng dùng mẫu sẽ ẩn các báo cáo liên kết khỏi trang phụ huynh, giữ lịch sử và mục tiêu gốc độc lập.
- Trong một phần điểm, mọi chủ đề bắt buộc phải đạt mức yêu cầu. Nếu thiếu căn cứ thì tách điểm chưa rõ. Phần chưa gắn chủ đề cũng thuộc nhóm này. Điểm Tin chuyên nhân hệ số và cộng điểm các môn khác đã quy đổi khi có. Điểm HSG so trực tiếp với mốc cùng bảng. Chỉ dùng mốc đã có nguồn, năm và điều kiện. Ưu tiên luyện phần đã biết còn yếu, thu hẹp trọng tâm trong 14 ngày và 7 ngày cuối. Kết quả đối chiếu OJ là bản xem thử, điểm công bố dùng xác nhận của gia sư.
- Để dùng Gemini tìm nguồn, tách đề công khai hoặc tạo nhận xét mục tiêu, đặt `CSAT_EXAM_AI_ENABLED=true` kèm khóa và tên mô hình trên máy chủ. Mỗi thao tác cần bấm nút, xem lại kết quả và xác nhận trước khi thay nội dung. Không đưa dữ liệu riêng vào ô tìm kiếm hay đề công khai.
- Trong chi tiết buổi học, mở từng contest bằng **Xem trên OJ**. CSATOJ kiểm tra quyền của tài khoản đang đăng nhập. Báo cáo luyện bài trên Portal vẫn phân biệt bài trên lớp và bài về nhà.

## Đánh giá kiến thức

Danh sách gồm 43 chủ đề theo chương trình hiện có và C13 về xử lý xâu bằng thuật toán băm từ bản mẫu GDG. Mức mục tiêu OJ là 800, 1000, 1200, 1500, 1800 hoặc 2000. Thay đổi chủ đề tạo phiên bản mới cho cả lớp. Gia sư cần xác nhận lại đánh giá khi mục tiêu đổi. Quyền xem hoặc ghi được kiểm tra tại cơ sở dữ liệu theo phân công hiện hành. Lịch sử ghi người sửa, thời gian, minh chứng, mức và trạng thái công bố.

Tại **Mục tiêu thi**, chọn thêm phiên bản đề. Ghi trường, kỳ thi, năm, nguồn tài liệu, phiên bản và các phần điểm độc lập. Mỗi chủ đề xuất hiện một lần trong đề. Khi đổi cấu trúc điểm, tạo phiên bản khác để giữ lịch sử. Mỗi lần lưu tính lại theo đánh giá đã công bố của gia sư ở đúng mức OJ. Các chủ đề Đã vững hoặc Thành thạo được cộng vào phần điểm có minh chứng. Phần thiếu căn cứ được tách riêng. Khi tất cả đều chưa rõ, số điểm để trống. Bản theo tháng lưu lần duyệt gần nhất theo giờ Việt Nam. Ẩn mục tiêu sẽ ẩn cả lịch sử mục tiêu ở trang phụ huynh. Kết quả chỉ là mốc tham khảo cho việc ôn tập.

## Dữ liệu OJ tùy chọn

Hai cờ sau mặc định tắt. Chỉ bật từng cờ sau khi xác minh API tương ứng trên CSATOJ thử nghiệm. Kiểm tra bằng tài khoản giả có quyền, thiếu quyền và vừa bị thu hồi quyền. Không dùng dữ liệu học sinh thật để kiểm thử.

- `CSAT_OJ_DETAILS_ENABLED` điều khiển điểm từng bài và báo cáo tự luyện, bài về nhà. Xem [hợp đồng tích hợp](CSATOJ_INTEGRATION.md).
- `CSAT_OJ_MASTERY_ENABLED` bật nút đối chiếu chủ đề cho nhân sự và đánh giá tự động cho phụ huynh. API dự kiến là `GET accounts/<profile_id>/mastery/?from_date=YYYY-MM-DD&until_date=YYYY-MM-DD` theo hợp đồng grant v2. Tính cả ngày đầu và cuối, tổng cộng 56 ngày Việt Nam. Đối chiếu ID tài khoản, kỳ, phiên bản quyền và dữ liệu lớp trước và sau khi đọc. Phản hồi phải đầy đủ. Nếu không, gia sư vẫn có thể viết đánh giá thủ công.

Dữ liệu `data` mẫu cho một bài của tài khoản thử được mô tả dưới đây. [Lược đồ và phép tính](../lib/oj-mastery.ts) giới hạn hai cửa sổ 28 ngày. Mỗi cửa sổ có tối đa một dòng cho mỗi bài, kết quả lấy tại lần đúng chính thức đầu tiên hoặc lần thử gần nhất nếu chưa đúng. Bài xuất hiện ở cả hai kỳ lấy kết quả kỳ mới khi tính mức. Số giây và mức trợ giúp thiếu dữ liệu được để null.

```json
{
  "profile_id": 4, "complete": true,
  "from_date": "2026-10-26", "until_date": "2026-12-20",
  "problems": [
    { "problem_id": 1, "day": "2026-12-20", "tags": ["A01"], "difficulty": 1200,
      "solved": true, "wrong": 1, "help": "solo", "seconds": 900 }
  ]
}
```

Cần tối thiểu năm bài khác nhau để gợi ý. Hệ thống dùng tỷ lệ đúng, bài nâng cao, số lần thử, mức hỗ trợ tự khai, thời gian và nhịp luyện tập khi có dữ liệu. Mức trợ giúp có bốn giá trị `solo`, `hint`, `tutor`, `solution`. Thời gian chỉ được tính khi có ít nhất ba bài tự giải đúng với từng thời lượng từ 60 giây. Các mốc này cần hiệu chỉnh với gia sư. Điểm gợi ý chưa ghi vào hồ sơ. Gia sư xác nhận độc lập và ghi minh chứng trước khi công bố. Việc thu thập thời gian, xử lý nhiều tab và xác định thời lượng hợp lệ thuộc CSATOJ.

## Kiểm tra và khôi phục

- Dùng Node 24 và lệnh trong [README](../README.md). Kiểm tra riêng bằng `node --test scripts/tests/learning-progress.test.cjs scripts/tests/learning-insights.test.cjs` và `node --test database/tests/learning-progress.test.cjs`. Chạy `node scripts/run-oj-ui.cjs` với dữ liệu giả.
- Trước khi áp dụng cho môi trường có dữ liệu, sao lưu, thử khôi phục và so sánh một kỳ cũ cùng một kỳ mới. Nếu API OJ chưa sẵn sàng, giữ cờ tắt. Khi hoàn tác bản ứng dụng, giữ lịch sử mới. Sau khi đã có điểm danh vắng không phép hoặc phiếu chi, cần tạm dừng việc ghi liên quan và đối soát trước khi quay về phiên bản chưa hiểu quy tắc mới.
