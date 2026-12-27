# CSAT UPDATE 2

**Phát triển tại kho này.** [Ngữ cảnh hiện tại](docs/PROJECT_CONTEXT.md) · [Kế hoạch dọn dẹp và kiểm chứng](docs/KE_HOACH_DON_DEP.md). Portal và phần mở rộng OJ nằm cùng kho. Bản GDG đã ngừng phát triển. Các mốc của Portal gốc dưới đây chỉ dùng để đối chiếu.

CSAT UPDATE 2 kết nối bài làm trên CSATOJ với từng buổi học, nhận xét của gia sư và hồ sơ gia đình. Dưới đây là những thay đổi so với [CSAT Learning Portal gốc tại `73e4908`](https://github.com/thiennhan13/CSAT-Learning-Portal/tree/73e4908).

| Bạn muốn tìm hiểu | Thay đổi chính |
|---|---|
| [Gia sư](#gia-su) | Viết nhận xét tháng trong một ô, giao bài từ mẫu, cập nhật kiến thức và mục tiêu thi. |
| [Phụ huynh](#phu-huynh) | Xem lịch chung, mở hồ sơ từng con và biết con cần hỗ trợ việc gì. |
| [Quản trị viên](#quan-tri) | Quản lý liên kết gia đình, quyền CSATOJ, học phí và thù lao gia sư. |
| [Học sinh trên CSATOJ](#hoc-sinh) | Nhận bài theo lớp, nộp trên OJ và có kết quả cập nhật về đúng buổi học. |
| [Người vận hành](#van-hanh) | Xem phạm vi mã nguồn, điều kiện chạy thử và kết quả kiểm thử AI. |

> **Phạm vi bản thử** · Các thay đổi dưới đây được đối chiếu trên mã nguồn và môi trường cục bộ dùng dữ liệu mẫu. Một số tính năng cần bật riêng hoặc kết nối thêm dịch vụ. Trạng thái triển khai trên hệ thống thật chưa được xác nhận.

<a id="gia-su"></a>
## Gia sư

### Nhận xét tháng

Vào **Lớp giảng dạy → Vào lớp → Nhận xét tháng**, chọn tháng rồi chọn học sinh.

| Công việc | Portal gốc | CSAT UPDATE 2 |
|---|---|---|
| Viết nhận xét | Nhập trọng tâm tháng, chọn thẻ, điền mức độ và minh chứng cho từng ý. | Viết một đoạn ngắn trong một ô. Độ dài gợi ý là 40–80 từ, tập trung vào điều con làm được và một việc nên luyện tiếp. |
| Soạn cho cả lớp | Mở hồ sơ từng em để soạn và lưu nháp. | Lọc theo trạng thái, tạo nháp cho các em chưa có nhận xét và chuyển sang em tiếp theo. Giữ trang mở khi tạo nháp cả lớp. |
| Kiểm tra trước khi gửi | Gia sư lưu nháp và công bố từng bản. | Tự lưu nháp, xem dữ kiện của tháng, kiểm tra lời nhận xét trùng nhau và xem trước bản phụ huynh sẽ đọc. **Gia sư vẫn bấm gửi từng em.** |
| Nhận xét theo kỳ | Theo tháng. | Có thêm kỳ theo buổi, ngày và tuần. Bản đã công bố và nháp theo mẫu cũ được giữ lại. |

**Gợi ý AI là tùy chọn.** Gia sư có thể tạo gợi ý từ ghi chú, quan sát đã công bố và bài tập của đúng lớp trong tháng. Nếu chỉ có điểm danh hoặc dữ kiện mâu thuẫn, hệ thống đề nghị bổ sung thông tin. Gia sư có thể viết lại, rút gọn, hoàn tác hoặc tự viết và gửi khi chưa cài mô hình. [Xem cách soạn và gửi nhận xét](CSAT-Learning-Portal/docs/REVIEW_PERIODS.md).

### Dạy học và giao bài

| Công việc | Portal gốc | CSAT UPDATE 2 |
|---|---|---|
| Tìm chức năng | Thu học phí, bảng lương, OJ và nhận xét có các lối vào riêng. | Thanh chính còn **Trang chủ**, **Lớp giảng dạy**, **Tài chính**. Mở nhận xét và giao bài ngay trong lớp. |
| Quản lý buổi học | Xếp lịch, điểm danh và ghi nội dung buổi học. | Tạo buổi lẻ cho cả lớp, đổi hoặc hủy lịch, điểm danh, ghi lý do vắng và giao bài trên CSATOJ. Buổi lẻ tính phí độc lập theo quy định của lớp. Gia sư không cần nhập hoặc công bố nội dung từng buổi. |
| Giao bài trên CSATOJ | Liên kết các cuộc thi có sẵn với buổi học. | Gắn nhiều cuộc thi vào **Trên lớp** hoặc **Bài tập về nhà**. Giao riêng cho cả lớp ở mục **Khác**. Trong bản thử, có thể chọn mẫu theo chương trình, sửa rồi tạo và giao ngay. |
| Theo dõi kiến thức | Chỉnh lộ trình và chương trình của lớp. | Đặt mức mục tiêu cho nhiều chủ đề tại **Kiến thức của lớp**. Mở **Hồ sơ học tập** để đánh giá riêng từng em, xem trước, công bố hoặc thu hồi. |
| Chuẩn bị thi | Theo dõi lộ trình và trọng tâm học tập. | Đặt mục tiêu thi chuyên Tin hoặc HSG tỉnh, chọn đề thi thử từ thư viện, nhập điểm từng phần và xem phần cần ôn. |

Trong bản thử, gia sư có thể đổi hạn, miễn bài, đánh dấu bài tự chọn và ghi lý do khi ghim hoặc ẩn nhận xét. Khi bật cập nhật mục tiêu tuần, hệ thống chỉ nâng mức chủ đề nếu kết quả của lớp đáp ứng đủ điều kiện.

<a id="phu-huynh"></a>
## Phụ huynh

| Công việc | Portal gốc | CSAT UPDATE 2 |
|---|---|---|
| Theo dõi gia đình | Một tài khoản phụ huynh liên kết với một học sinh. | Xem lịch chung của các con, chuyển hồ sơ, kiểm tra buổi vắng và đánh dấu đã xem nhận xét mới. |
| Đọc nhận xét | Xem các thẻ và minh chứng gia sư đã công bố. | Đọc đoạn nhận xét tháng cùng tối đa 3 đánh giá nhanh. Mở **Chi tiết** để xem lý do và gợi ý cách hỗ trợ con. |
| Kiểm tra bài tập | Xem buổi học và kết quả CSATOJ đã liên kết. | Chọn tháng đã học, xem bài trên lớp và bài về nhà theo buổi, thứ hạng và nhận xét từng cuộc thi. Phân biệt bài chưa nộp, chờ chấm, cần sửa, đã hoàn thành hoặc nộp bù. |
| Theo dõi tiến bộ | Xem lộ trình, chuyên đề và trọng tâm học tập. | **Thử nghiệm** · Xem mức nắm vững từng chủ đề kèm nhận xét gia sư. So sánh cùng kỳ giữa hai tháng về chuyên cần, ngày luyện và bài tập đến hạn. |
| Theo dõi mục tiêu thi | Theo dõi nội dung học theo lớp. | **Thử nghiệm** · Xem điểm từng phần, kết quả thi thử, khoảng cách tới mục tiêu và phần cần ôn. Dự báo theo tuần chỉ mang tính tham khảo. |
| Kiểm tra học phí | Xem kỳ đã chốt và khoản tạm tính. | Đối chiếu từng buổi của từng con, số tiền còn phải đóng và hạn đóng nếu trung tâm đã đặt. |

<a id="quan-tri"></a>
## Quản trị viên

| Công việc | Portal gốc | CSAT UPDATE 2 |
|---|---|---|
| Quản lý tài khoản gia đình | Cấp và quản lý liên kết phụ huynh với một học sinh. | Thêm nhiều con vào một tài khoản, chuyển hoặc gỡ liên kết từng em và kiểm tra quyền xem hồ sơ tương ứng. |
| Quản lý CSATOJ | Quản lý liên kết tài khoản học sinh và cuộc thi của buổi học. | **Thử nghiệm** · Đối chiếu học sinh, gia sư và lớp với tài khoản, tổ chức trên OJ. Xem cảnh báo, ghi lý do thay đổi và kiểm tra quyền đã cấp hoặc thu hồi. |
| Theo dõi học tập | Xem chương trình, lộ trình lớp và nhận xét đã gửi. | Xem mức nắm vững, mục tiêu thi và kết quả từng phần của học sinh theo lớp. |

### Học phí và thù lao

- **Tính học phí.** Theo quy tắc mới, chỉ tính phí khi học sinh có mặt hoặc vắng không phép. Buổi vắng có phép hoặc chưa rõ lý do không tính phí. Buổi đã tạo trước khi nâng cấp và buổi nhập hồi tố giữ cách tính cũ.
- **Chốt kỳ và đính chính.** Quản trị viên có thể đặt hạn đóng, xem trước phần chênh lệch và đối soát cả thù lao khi sửa lý do vắng. Kỳ đã chốt vẫn giữ số liệu gốc.
- **Ghi nhận chi trả.** Ngoài bảng lương, quản trị viên có thể ghi từng lần trả một phần hoặc toàn bộ, kèm ngày thực chi và mã giao dịch. Sổ chi theo dõi số dư và cảnh báo chênh lệch. Tiền được chuyển bên ngoài Portal.

[Xem quy tắc tính phí, chốt kỳ và ghi chi](CSAT-Learning-Portal/docs/BILLING_LOGIC.md).

<a id="hoc-sinh"></a>
## Học sinh trên CSATOJ

Học sinh tiếp tục đăng nhập, đọc đề, nộp bài và xem kết quả trên **CSATOJ**. Portal vẫn có ba cổng dành cho gia sư, phụ huynh và quản trị viên.

- **Khi nhận bài**, học sinh tham gia cuộc thi được giao theo quyền của lớp. Gia sư có thể giao bài cho một buổi cụ thể hoặc giao riêng cho cả lớp.
- **Sau khi nộp**, kết quả và các thay đổi sau khi chấm lại được đồng bộ về Portal khi liên kết còn hiệu lực. Gia sư và phụ huynh có thể phân biệt bài đã nộp với bài đã giải đúng.
- **Khi bật đo thời gian**, phần mở rộng OJ ghi nhận thời gian làm bài ở chế độ nền. Hệ thống chỉ đánh giá tốc độ khi có đủ dữ liệu.

<a id="van-hanh"></a>
## Vận hành và kiểm thử

[Đối chiếu 388 tệp](CHANGES.md) gồm **168 tệp Portal mới**, **94 tệp Portal sửa đổi** và **126 tệp thuộc phần mở rộng CSATOJ cùng báo cáo**. Con số 126 chỉ tính phần bổ sung trong kho này, chưa bao gồm mã nguồn máy chủ OJ gốc.

| Thành phần | Tài liệu và điều kiện |
|---|---|
| [Portal](CSAT-Learning-Portal/README.md) | Node.js 24, [hướng dẫn cơ sở dữ liệu](CSAT-Learning-Portal/database/README.md) và [22 bản cập nhật cơ sở dữ liệu từ 46 đến 67](CSAT-Learning-Portal/database/migrations). |
| [CSATOJ](CSATOJ/deploy/csat_v2/README.md) | Phần mở rộng Django bổ sung API v2. Cần site-vnoj, MariaDB và máy ảo thử nghiệm riêng. Đặt `CSAT_OJ_SITE` và `CSAT_OJ_RUNTIME` theo môi trường cục bộ. |
| [Đánh giá năng lực v2](CSAT-Learning-Portal/docs/MODEL_V2.md) | Đối chiếu độ khó, độ chính xác, mức hỗ trợ và thời gian. Hệ thống lưu riêng kết quả để giữ nguyên điểm thi và đánh giá đã công bố. |
| Nhận xét tự động | [66 thẻ đồng hành](CSAT-Learning-Portal/lib/companion-cards.json) và [73 quy tắc nhận xét cuộc thi](CSAT-Learning-Portal/lib/contest-feedback.ts). Bản thử chốt nhận xét lúc 22 giờ và đối soát lúc 0 giờ 15 theo giờ Việt Nam. |

Giữ hai thư mục cạnh nhau. Sau khi chuẩn bị môi trường theo hướng dẫn trên, chạy `npm run dev:update2` trong `CSAT-Learning-Portal`. Kho không kèm máy ảo, dữ liệu thật hoặc khóa truy cập.

<details>
<summary>Kết quả thử AI viết nhận xét tháng</summary>

Bản thử dùng **Qwen3-4B Instruct 2507** trên máy cục bộ. Trong 9 ca biên tập có gọi mô hình, số bản có thay đổi và vượt qua kiểm tra tự động là **6/9** với 4B, **5/9** với 8B và **2/9** với 14B. Chưa có điểm đánh giá độc lập của gia sư.

Xem [số liệu](CSATOJ/reports/month-review-9/metrics.json) và [hướng dẫn chạy lại](CSATOJ/deploy/csat_v2/qa/REVIEW_BENCHMARK.md). Sau khi tải kho, mở [bảng chấm ẩn tên](CSATOJ/reports/month-review-9/blind.html) hoặc [báo cáo so sánh](CSATOJ/reports/month-review-9/index.html) bằng trình duyệt.

</details>

[Giấy phép sử dụng nội bộ CSAT](CSAT-Learning-Portal/LICENSE.md)
