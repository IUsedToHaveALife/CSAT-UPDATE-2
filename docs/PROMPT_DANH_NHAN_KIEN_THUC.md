# Đánh nhãn kiến thức cho 198 buổi học mẫu

Tôi muốn bạn chuẩn hóa và đánh nhãn kiến thức cho toàn bộ lộ trình học mà trước đây bạn đã xây dựng, gồm 4 chương trình:

- A1 – Nhập môn cấp tốc: 25 buổi.
- A2 – Nhập môn tiêu chuẩn: 42 buổi.
- B – Lập trình thi đấu cơ bản: 60 buổi.
- C – Lập trình thi đấu nâng cao: 71 buổi.

Tổng cộng 198 buổi học, tương ứng 396 contest trên lớp và BTVN.

## 1. Mục đích

Hệ thống CSAT UPDATE 2 hiện có tính năng tự động điền kiến thức đã học khi gia sư chốt điểm danh, dựa trên kiến thức mục tiêu của từng buổi mẫu.

Bạn là người đã xây dựng lộ trình này, nên tôi muốn bạn tận dụng toàn bộ hiểu biết về ý đồ sư phạm, thứ tự giảng dạy và nội dung bài tập để thực hiện việc đánh nhãn chính xác nhất có thể.

## 2. Phân loại kiến thức

Mỗi buổi học có hai nhóm nhãn:

- **Kiến thức mới:** Kiến thức mà buổi học có mục tiêu trực tiếp giới thiệu, giảng dạy hoặc hoàn thiện lần đầu.
- **Kiến thức ôn tập:** Kiến thức đã được học trước đó và được chủ đích củng cố, luyện tập lại trong buổi này.

Sử dụng đúng danh mục 44 mã kiến thức hiện hành A01–A09, B01–B15, C01–C13, D01–D07. Không tự tạo mã mới.

## 3. Nguyên tắc đánh nhãn bắt buộc

- Phân biệt rõ **kiến thức được giảng dạy** với **kiến thức có thể được sử dụng để giải bài**.
- Tuyệt đối không đánh nhãn bằng cách lấy hợp tất cả tag của các bài tập trong contest.
- Không đánh nhãn một thuật toán chỉ vì tồn tại một lời giải sử dụng thuật toán đó.
- Không mặc định mọi kiến thức nền xuất hiện trong lời giải đều là kiến thức ôn tập.
- Không đánh dấu kiến thức nâng cao khi học sinh mới chỉ tiếp xúc với một trường hợp đơn giản, chưa được học bản chất.
- Không cố gắng gắn đủ nhãn cho mọi buổi. Buổi luyện tập, kiểm tra, thi thử hoàn toàn có thể không có kiến thức mới.
- Một kiến thức có thể được giảng dạy qua nhiều buổi. Không ép mỗi mã chỉ xuất hiện một lần trong toàn khóa.
- Một mã không được đồng thời thuộc nhóm Mới và Ôn tập trong cùng buổi.
- Contest trên lớp và BTVN cùng buổi dùng chung bộ nhãn. BTVN là căn cứ bổ sung để hiểu mục tiêu giảng dạy.
- Không sử dụng kết quả đánh nhãn của A1 để sao chép máy móc sang A2.
- Khi phân tích B và C, tính đến kiến thức đầu vào mà học sinh được kỳ vọng đã có.

**Ví dụ:** Một buổi học về toán tử số học, chia dư có bài tập mang tag Tham lam. Nếu mục tiêu sư phạm của bài chỉ là luyện phép chia nguyên và chia dư, tuyệt đối không đánh dấu lớp đã học thuật toán tham lam.

## 4. Quy trình thực hiện

Với từng buổi học, hãy đối chiếu:

1. Ý đồ thiết kế lộ trình ban đầu.
2. Tên và mô tả buổi học.
3. Nội dung thực tế của từng bài tập, đặc biệt là các bài bắt buộc.
4. Phương pháp giải dự kiến ở trình độ học sinh tại thời điểm đó.
5. Các buổi học trước và sau.
6. Định nghĩa, phạm vi thực tế của từng mã kiến thức.

Tag bài tập chỉ là tín hiệu tham khảo.

## 5. Yêu cầu tự phản biện

Sau khi đánh nhãn, hãy thực hiện một lượt rà soát độc lập toàn bộ lộ trình và tìm các sai sót:

- Kiến thức được đánh dấu quá sớm hoặc quá muộn.
- Kiến thức bị bỏ sót dù thực tế đã được giảng dạy.
- Kiến thức được đánh dấu mới lặp lại thiếu hợp lý.
- Buổi học có quá nhiều nhãn so với khối lượng giảng dạy thực tế.
- Kiến thức được ôn tập trước khi được giới thiệu mà không thuộc kiến thức đầu vào.
- Những mã kiến thức có phạm vi quá rộng khiến việc đánh dấu đã học dễ gây hiểu nhầm.
- Những nội dung thực tế của lộ trình chưa được danh mục 44 mã hiện tại bao phủ.

Đối với trường hợp không chắc chắn, hãy ghi rõ lý do để tôi duyệt. Không cố đưa ra kết luận chỉ để hoàn thành đủ danh sách.

**Ưu tiên độ chính xác hơn độ bao phủ. Thà thiếu một nhãn để gia sư bổ sung còn hơn đánh dấu sai rằng lớp đã được học một kiến thức.**

## 6. Tích hợp vào hệ thống

Thực hiện trên môi trường local của CSAT-UPDATE-2.

- Kho giáo trình: http://127.0.0.1:19765/api/csat/v2/studio/?tab=templates
- Danh mục kiến thức: `CSATOJ/deploy/csat_v2/lesson_topics.json`
- Cơ chế đánh nhãn: `CSATOJ/deploy/csat_v2/roadmap.py`
- Đọc `docs/PROJECT_CONTEXT.md` và `AGENTS.md` trước khi thực hiện.

Hãy tận dụng cơ chế duyệt kiến thức hiện có trên CSATOJ để cập nhật dữ liệu. Không sửa nội dung đề bài, thứ tự bài tập, cấu hình contest, cấu trúc lộ trình hoặc các contest đã giao cho lớp.

## 7. Kết quả bàn giao

- Bảng đánh nhãn đầy đủ 198 buổi, gồm mã buổi, tên buổi, kiến thức mới, kiến thức ôn tập, căn cứ và độ tin cậy.
- File Excel để tôi dễ dàng kiểm tra, chỉnh sửa.
- File JSON để có thể nhập lại và tái sử dụng.
- Danh sách riêng những trường hợp cần tôi quyết định.
- Báo cáo độ bao phủ của 44 mã kiến thức theo từng chương trình.
- Cập nhật trực tiếp những trường hợp có độ tin cậy cao vào CSATOJ local và kiểm tra đồng bộ sang Portal.
- Giữ những trường hợp còn nghi vấn ở trạng thái chưa duyệt.

Hãy thực hiện lần lượt từng chương trình A1 → A2 → B → C. Sau mỗi chương trình, tự rà soát trước khi chuyển sang chương trình tiếp theo.

Không cần hỏi lại tôi về những quyết định nghiệp vụ thông thường. Hãy chủ động thực hiện, nhưng không thay đổi dữ liệu trên hệ thống production.
