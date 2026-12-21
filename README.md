# CSAT UPDATE 2

Bản nâng cấp [CSAT Learning Portal](https://github.com/thiennhan13/CSAT-Learning-Portal/tree/73e4908) kết nối kết quả làm bài trên CSATOJ với buổi học, nhận xét của gia sư và hồ sơ phụ huynh.

**168 tệp Portal mới · 94 tệp sửa · 126 tệp CSATOJ và báo cáo**

[Đối chiếu đủ 388 tệp](CHANGES.md) · [Công thức v2](CSAT-Learning-Portal/docs/MODEL_V2.md) · [Hướng dẫn Portal](CSAT-Learning-Portal/README.md)

## Nhận xét tháng

Gia sư viết một đoạn ngắn, lưu nháp tự động và duyệt từng em. Có thể tạo gợi ý cho cả lớp, đối chiếu dữ kiện, viết lại, rút gọn, hoàn tác và kiểm tra trùng phần lời. Gợi ý tháng dùng mô hình cục bộ khi đã cài đặt. Gia sư vẫn có thể tự viết và gửi.

Giữ Qwen3-4B Instruct 2507 cho bản thử. Trên 9 ca biên tập có gọi mô hình, bản 4B tạo được 6 đoạn có thay đổi qua kiểm tra tự động, 8B có 5 và 14B có 2. Chưa có điểm độc lập của gia sư. Xem [số liệu](CSATOJ/reports/month-review-9/metrics.json) và [hướng dẫn chạy lại](CSATOJ/deploy/csat_v2/qa/REVIEW_BENCHMARK.md). Sau khi tải kho, mở [bảng chấm ẩn tên](CSATOJ/reports/month-review-9/blind.html) hoặc [báo cáo so sánh](CSATOJ/reports/month-review-9/index.html) bằng trình duyệt.

## Có gì mới so với bản gốc?

### 👪 Phụ huynh

| Khu vực | Thay đổi |
|---|---|
| Gia đình | Xem nhiều con đã liên kết, chuyển hồ sơ, theo dõi lịch chung, nhận xét mới và buổi vắng. Đánh dấu đã xem. |
| Đánh giá nhanh | Hiện tối đa 3 nhận xét, bấm **Chi tiết** để xem lý do. Lọc nhãn trùng ý hoặc mâu thuẫn. |
| Đồng hành cùng con | Gợi ý việc gia đình có thể làm. Phân biệt bài chưa nộp, chờ chấm, cần sửa, đã hoàn thành và nộp bù. |
| Kiến thức | Thay lộ trình bằng danh sách chủ đề và mức độ nắm vững. Đặt nhận xét gia sư ngay bên dưới. |
| Buổi học | Chọn tháng đã học bằng tiếng Việt. Xem bài trên lớp, bài về nhà, thứ hạng và nhận xét từng cuộc thi do gia sư liên kết. Mục **Khác** nằm riêng. |
| Tiến bộ | So sánh cùng kỳ theo tháng về chuyên cần, học bù, kiến thức, ngày luyện và bài tập đã đến hạn. |
| Thi chuyên Tin và HSG tỉnh | Theo dõi từng mục tiêu, điểm từng phần, thi thử, dự báo theo tuần, khoảng cách tới mốc và phần cần ôn. |
| Học phí | Xem chi tiết theo con, từng buổi, khoản tạm tính và khoản đã chốt. |

Hồ sơ gọn hơn nhờ bỏ các khối kết quả OJ tổng hợp, biểu đồ nhịp luyện tập và thống kê 14 ngày. Công thức và đồng hồ chạy ngầm.

### 👩‍🏫 Gia sư và quản trị viên

| Khu vực | Thay đổi |
|---|---|
| Lịch lớp | Đổi giờ và nội dung dự kiến cho nhiều buổi chưa học. Kiểm tra xung đột trước khi lưu. |
| Cuộc thi | Gắn nhiều cuộc thi theo nhóm, tách cuộc thi chung của lớp khỏi buổi học. Xem bảng điểm, thứ hạng và kết quả sau khi chấm lại. |
| [Nhận xét](CSAT-Learning-Portal/docs/REVIEW_PERIODS.md) | Viết theo buổi, ngày, tuần hoặc tháng. Gợi ý từ giáo trình và bài làm, hỗ trợ Gemini khi cấu hình. Gia sư duyệt trước khi gửi. |
| Kiến thức và thi thử | Đặt mức mục tiêu, xác nhận mức kiến thức, chọn đề từ thư viện, nhập kết quả từng phần và xem gợi ý dạy học. |
| Bài tập và thẻ | Trong bản thử, gia sư đổi hạn, miễn bài, chọn bài tự chọn, xác nhận học bù, ghim hoặc ẩn nhận xét kèm lý do. |
| Tài khoản | Quản lý liên kết nhiều con, chuyển hoặc gỡ liên kết, kiểm tra quyền xem theo từng học sinh. |
| [Học phí và thù lao](CSAT-Learning-Portal/docs/BILLING_LOGIC.md) | Buổi mới tính phí khi có mặt hoặc vắng không phép. Buổi cũ và buổi nhập hồi tố giữ quy tắc cũ. Bổ sung đối soát, đính chính và sổ thù lao theo ngày thực chi. |

### ⚙️ CSATOJ và đánh giá tự động

- **API v2** đồng bộ bài nộp, kết quả chấm, lịch sử cuộc thi và dữ liệu luyện tập theo quyền liên kết. Đồng hồ ẩn ghi thời gian làm bài để đánh giá tốc độ khi đủ dữ liệu.
- **Đánh giá song song** so sánh quy tắc cũ với mô hình v2 theo độ khó, độ chính xác, mức hỗ trợ và thời gian. AI có thể chọn trong các nhận xét đủ điều kiện.
- **Thẻ nhận xét** có [66 thẻ đồng hành](CSAT-Learning-Portal/lib/companion-cards.json) và [73 quy tắc cuộc thi](CSAT-Learning-Portal/lib/contest-feedback.ts). Bản thử chốt nhận xét lúc 22 giờ và đối soát lúc 0 giờ 15 theo giờ Việt Nam.
- **Dữ liệu và kiểm thử** bổ sung [22 migration từ 46 đến 67](CSAT-Learning-Portal/database/migrations), kiểm thử phân quyền, công thức, giao diện và luồng gia sư → phụ huynh.

## Chạy thử

| Thư mục | Cách dùng |
|---|---|
| [CSAT-Learning-Portal](CSAT-Learning-Portal/README.md) | Chạy lệnh npm tại đây với Node.js 24. Xem [hướng dẫn cơ sở dữ liệu](CSAT-Learning-Portal/database/README.md). |
| [CSATOJ](CSATOJ/deploy/csat_v2/README.md) | Phần mở rộng Django và bộ thử nghiệm. Cần site-vnoj, MariaDB và môi trường OJ riêng. Chạy từ thư mục CSATOJ, đặt CSAT_OJ_SITE và CSAT_OJ_RUNTIME theo máy. |

Giữ hai thư mục cạnh nhau. Các chức năng thử nghiệm cần dịch vụ local và dữ liệu mẫu. Kho không kèm máy ảo, dữ liệu thật hay khóa truy cập. Dự báo thi chỉ mang tính tham khảo.

[Giấy phép sử dụng nội bộ CSAT](CSAT-Learning-Portal/LICENSE.md)
