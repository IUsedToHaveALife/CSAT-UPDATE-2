# Kế hoạch theo dõi lớp và báo cáo học tập · UPDATE 2

Bản đề xuất để triển khai từng phần trên local. Các ngưỡng dưới đây cần thử bằng dữ liệu giả và đối chiếu với nhận xét của gia sư trước khi áp dụng. Không tự thay đổi lớp hiện có.

## 1. Tách loại lớp và chuẩn hóa chương trình

Portal quản lý loại lớp (đề xuất Thông thường, Chủ lực, Kèm riêng) độc lập với chương trình. Cập nhật tạo, sửa, lọc, xếp lớp, xuất báo cáo và hiển thị ở cả ba vai trò. Thay cách tách từng ký tự trong lib/class-programs.ts bằng danh sách học phần rõ ràng.

| Chương trình mở mới | Danh sách buổi mẫu theo thứ tự |
|---|---|
| A1 · Nhập môn – Cấp tốc | A1 |
| A2 · Nhập môn – Tiêu chuẩn | A2 |
| B · Lập trình thi đấu – Cơ bản | B |
| C · Lập trình thi đấu – Nâng cao | C |
| A1 + B | A1 rồi B |
| A2 + B | A2 rồi B |
| B + C | B rồi C |

Đối chiếu bốn danh sách contest mẫu OJ với thứ tự và mã buổi. Một buổi có thể gồm nhiều contest trên lớp và về nhà. Đếm một lần theo mã buổi trong học phần. Báo thiếu, trùng hoặc chưa ghép được để admin xác nhận trước khi dùng. Số buổi chuẩn bằng tổng số buổi mẫu bắt buộc của các học phần. Không nhập lại bảy danh sách riêng.

Lập bảng xem trước chuyển đổi. B, C, BC có thể ghép trực tiếp sau khi kiểm tra phiên bản. A, AB cần chọn A1 hay A2. E/K chỉ cho biết loại lớp, cần xác nhận chương trình riêng. Giữ mã và lịch sử AC, ABC, PreVOI cho lớp cũ. Không mở mới tổ hợp ba học phần. Giữ nguyên dữ liệu chưa xác định, cho phép hoàn tác theo từng lớp.

**Nghiệm thu** — Tạo lớp Kèm riêng học B + C, đổi loại lớp vẫn giữ nguyên lộ trình. Không có lớp cũ nào tự đổi nhánh nhập môn.

## 2. Mỗi khóa của lớp có lịch sử riêng

Giữ mã lớp, danh sách thành viên theo thời gian và liên kết tổ chức OJ. Khi bắt đầu khóa, lưu phiên bản chương trình, danh sách buổi chuẩn, mã kiến thức và ngày hiệu lực. Chỉnh mẫu chung chỉ áp dụng cho khóa mới, trừ khi admin xem trước và duyệt thay đổi. Gắn buổi thực tế, đánh giá, kết quả và thay đổi phạm vi với đúng khóa. Học sinh vào muộn chỉ được đánh giá từ ngày tham gia.

Trang Kiến thức của lớp dùng nhóm thu gọn theo tiền tố mã lấy từ danh mục, sắp số tự nhiên, có tìm kiếm, bộ lọc Trong khóa / Bổ sung / Tất cả và số mục đã dạy trên từng nhóm. Mặc định mở nhóm đang học. Thêm E, F trong danh mục sẽ tự có nhóm.

- A1 và A2 chọn sẵn A01–A09. B + C chọn các mã hiện có từ B01 đến D07. Với B, C riêng, đối chiếu mã gắn từng buổi mẫu, duyệt ranh giới trước khi bật. Tổ hợp lấy hợp các mã, loại trùng.
- Lớp bắt đầu ở B để A trong mục Kiến thức nền, mặc định thu gọn và bỏ chọn. Gia sư có thể ghi nhận từng em đã nắm qua kiểm tra đầu vào hoặc chọn một số mục để ôn. Không tự ghi đã dạy hay đã nắm. Kiến thức nền không làm giảm tiến độ khóa B.
- Dấu chọn chỉ có nghĩa là thuộc phạm vi khóa. Tách trạng thái đã dạy của lớp và mức nắm bài của từng em. Lưu chỉnh sửa thủ công, không đặt lại khi tải trang. Lớp cũ xem phần chênh lệch trước khi áp dụng.

**Nghiệm thu** — Mở lại lớp sau khi thêm A03 để ôn vẫn giữ lựa chọn và kết quả cũ. Thêm mã E01 thử nghiệm không cần sửa giao diện.

## 3. Gia sư đánh dấu buổi mẫu

Trong màn hình tạo hoặc gắn contest, đề xuất buổi tiếp theo và cho tìm theo mã, tên, học phần. Hai bộ lọc độc lập gồm Chưa giao / Đã giao và Chưa học / Đang học / Đã xong / Bỏ qua. Hiện ngày và liên kết tới buổi thực tế đã dùng.

1. OJ xác nhận tạo hoặc gắn thành công thì ghi đã giao theo nguồn mẫu và nhóm contest. Gắn thủ công cần chọn nguồn nếu thiếu mã. Không suy đoán từ tên. Gỡ liên kết cuối thì cập nhật trạng thái giao, giữ lịch sử dạy.
2. Khi chốt buổi thực tế, gia sư xác nhận đã xong, học tiếp hoặc chỉ ôn. Cho đánh dấu thủ công khi dạy ngoài OJ. Một buổi mẫu có thể trải qua nhiều buổi thực tế và ngược lại. Chỉ tính một lần khi hoàn tất.
3. Bỏ qua phải ghi lý do. Admin duyệt loại khỏi phạm vi hoặc từ chối đề nghị bỏ qua. Nội dung thay thế tương đương cần xác nhận đã đáp ứng mục tiêu trước khi tính xong. Cho mở lại, lưu người sửa, thời điểm và lý do.
4. Lớp đang học được gợi ý ghép từ dữ liệu cũ có nguồn rõ ràng. Gia sư kiểm tra các buổi thiếu liên kết. Tạm ẩn tốc độ khi lịch sử chưa đủ. Thử gửi lại yêu cầu, gắn hai contest, hủy buổi và mất kết nối OJ để kiểm tra không đếm trùng hoặc báo xong sai.

## 4. Một phép tính dùng chung cho admin, gia sư và phụ huynh

Portal tính theo khóa. Admin giữ chỉ số lịch học hiện có (done/live trong TeachingAdmin.tsx) với tên riêng và bổ sung tiến độ chương trình, tốc độ, số buổi bỏ qua, mục chờ duyệt và lần cập nhật cuối. Cho mở danh sách giải thích từng số.

- N là số buổi chuẩn ban đầu. X là số buổi được duyệt miễn. D là số buổi mẫu đã xong trong phạm vi còn lại. Thanh tiến độ bằng D / (N − X). Chờ duyệt vẫn nằm trong mẫu số. Nếu mẫu số bằng 0 thì yêu cầu kiểm tra. Chỉ hiển thị 100% khi hoàn tất. Ghi rõ “Theo lộ trình đã điều chỉnh” khi có miễn.
- Ví dụ khóa 20 buổi, học xong 12, xin bỏ 2. Trước duyệt đạt 60%, sau duyệt đạt 66,7%. Không ghi đã dạy 14 buổi. Khi mở lại một mục đã miễn, tính lại từ danh sách hiện hành.
- Tốc độ so lượng nội dung hoàn tất với thời lượng dạy thực tế quy đổi về buổi chuẩn. Nếu các buổi dài khác nhau, dùng tổng phút chuẩn của các mục đã xong chia tổng phút thực dạy trong khóa. Nếu đồng thời lượng, dùng D chia số buổi thực dạy. Không đủ chuẩn thời lượng để quy đổi thì ẩn nhận định.
- Tính cả buổi ôn, củng cố và học lại trong khóa vì có sử dụng thời gian. Loại buổi hủy, nghỉ, lịch tương lai, bản ghi trùng và hoạt động ngoài khóa. Buổi lẻ tính đúng một lần. Miễn nội dung không tăng tốc độ. Không suy từ ngày khai giảng.
- Đề xuất chờ ít nhất 4 buổi quy đổi. Từ 0,85 đến 1,15 là “Đúng nhịp dự kiến”, trên mức này là “Nhanh hơn dự kiến”, dưới mức này là “Chậm hơn dự kiến”. Chỉ đổi nhãn sau hai lần chốt liên tiếp cùng vùng để tránh dao động khi đang học dở. Nếu có lý do đã xác nhận, thêm câu cụ thể như “Lớp đang dành thêm thời gian luyện vòng lặp”. Không tự gán nguyên nhân.
- Khi D = N − X > 0 và hết mục chờ duyệt, đề nghị gia sư chọn hướng, admin xác nhận. **Kết thúc** đóng khóa. **Đang ôn tập** giữ mốc hoàn thành và dừng tính tốc độ, vẫn ghi buổi ôn. **Lên chương trình khác** đóng khóa cũ và tạo khóa mới cùng lớp. Cho xem lại từng khóa, giữ đánh giá, bài nộp và kiến thức. Nếu chuyển sớm, lưu tỷ lệ thực và lý do, không ép thành 100%. Không tự đổi lịch, học phí hay quyền OJ.

**Nghiệm thu** — Chạy thử học gộp, học tách, học trái thứ tự, buổi lẻ, miễn, quay lại học, đổi mẫu giữa khóa, chuyển A2 + B lên C. Ba vai trò cùng tỷ lệ. Phụ huynh chỉ thấy phần trăm và mô tả tốc độ.

## 5. Sắp lại trang gia sư theo ba ảnh

- Đầu trang ghi tên lớp, loại lớp, chương trình, học phần đang học và buổi kế tiếp. Đưa Đổi chương trình vào menu quản lý, phân biệt sửa nhầm với lên khóa mới.
- Đặt bốn mục Kiến thức của lớp, Buổi học, Nhận xét tháng, Thu học phí trên nền đặc có viền. Mục hiện tại có nền xanh lam và chữ đậm, có trạng thái bàn phím. Dùng cùng màu xanh lam cho tạo, gắn contest và nhóm Khác. Xanh lá dành cho trạng thái thành công.
- Danh sách học sinh mỗi em một dòng gồm tên, liên kết OJ, việc cần xử lý và nút Hồ sơ. Mở rộng để xem liên hệ, học phí và quản lý liên kết theo quyền. Trên điện thoại chuyển thành thẻ gọn.
- Danh sách lớp chỉ hiển thị lớp và bộ lọc. Trong từng lớp, chọn **Buổi học** để xem lịch sử, điểm danh hoặc mở **Nhận xét** của buổi đã dạy. Gia sư xem nội dung và bài tập còn vướng, ghi nhận xét nội bộ và cập nhật tình trạng tập trung của học sinh có mặt.

**Nghiệm thu** — Kiểm tra máy tính và điện thoại với lớp đông, lớp chưa có lịch sử, tên dài, thiếu liên kết OJ. Gia sư chỉ thấy lớp đang phụ trách và không nhận thông tin tài chính ngoài quyền.

## 6. Portal phụ huynh

**Định hướng của lớp** hiển thị tên lớp, chương trình, mô tả định hướng đã công bố và trạng thái ôn tập cuối khóa nếu có.

**Kiến thức của con** đặt thanh mảnh ngay dưới danh sách, ghi “Tiến độ chương trình lớp · 67%” và nhịp học. Tách khỏi mức nắm bài cá nhân. Giữ lịch sử trong dữ liệu và ẩn bộ chọn khóa tại đây.

**Ba nhóm nhận xét** dùng chung dữ liệu đã kiểm tra. Rà lib/learning-insights.ts, lib/companion.ts, lib/companion-cards.json và lib/month-review.ts để câu cũ không xuất hiện lại. Mỗi nhóm tối đa hai ý, không lặp. Giữ quyền gia sư duyệt, sửa có lý do và lịch sử nhận xét đã gửi.

| Đánh giá nhanh trong 28 ngày | Điều kiện đề xuất | Gợi ý cho gia đình |
|---|---|---|
| Con học đều và đạt yêu cầu của lớp | Đi học và làm đạt từ 90% mục tiêu trở lên, không có cảnh báo | Gia đình có thể yên tâm và động viên con tiếp tục phát huy. |
| Con thường xuyên nghỉ học | Nghỉ không phép ít nhất 2 buổi và từ 25% số buổi cần học | Gia đình chú ý nhắc con đi học đầy đủ. |
| Con thường xuyên bỏ bài tập về nhà | Không nộp ít nhất một nửa số đợt đã đến hạn | Gia đình nhắc con dành thời gian làm bài sau mỗi buổi học. |
| Con hay dồn bài vào sát hạn | Ít nhất 3 trong 4 đợt gần nhất có từ 70% bài nộp lần đầu trong 24 giờ cuối, mỗi đợt cho ít nhất 3 ngày | Gia đình nhắc con chia bài ra làm trong tuần. |
| Con thường làm được ít bài hơn yêu cầu của lớp | Dưới 70% mục tiêu bài đạt ở ít nhất 3 trong 4 buổi có mặt | Gia đình nhắc con ôn bài đều và trao đổi với gia sư nếu con còn gặp khó khăn. |
| Con thường mất tập trung trong giờ | Gia sư ghi nhận trực tiếp ở ít nhất 2 buổi khác nhau và xác nhận | Gia đình chú ý nhắc con tập trung trong giờ học. |

Điều kiện chung cho tỷ lệ là ít nhất 4 quan sát hợp lệ của đúng loại. Loại bài tùy chọn, đợt miễn, thời gian trước nhập học, buổi nghỉ được phép và lỗi đồng bộ. Không coi thiếu tài khoản là bỏ bài. Dùng mục tiêu đã giao cho lớp hoặc mục tiêu riêng đã duyệt. Ưu tiên chuyên cần, bỏ bài, kết quả, rồi thói quen. Không vừa cảnh báo vừa trấn an. Thiếu căn cứ thì chờ gia sư nhận xét, không sinh câu cho đủ ô.

**Tiến bộ của con** chỉ nói thay đổi. So hai tháng trọn vẹn hoặc cùng số ngày đã qua khi xem giữa tháng, trong cùng khóa. So tỷ lệ đi học, tỷ lệ đạt mục tiêu, tỷ lệ làm BTVN và hạng contest. Đề xuất chênh ít nhất 10 điểm phần trăm với các tỷ lệ và đủ 4 quan sát mỗi kỳ. Chỉ nói “liên tục” nếu có ba kỳ liên tiếp cùng hướng. Không có thay đổi rõ thì ẩn nhãn, giữ số liệu.

- Chỉ lấy contest Trên lớp đã chốt, có bảng xếp hạng hợp lệ của học sinh lớp tại thời điểm thi. Loại tài khoản thử, gia sư, khách, lượt luyện lại, người vắng và contest cá nhân. Dùng quy tắc đồng hạng của OJ. Có mặt nhưng không có hạng thì ghi thiếu, không tự xếp cuối. Theo dõi độ phủ để tránh chỉ lấy lần làm tốt.
- Hạng trung bình là tổng thứ hạng chia số contest hợp lệ, mỗi contest tính một lần. Hiển thị một chữ số thập phân. Cần ít nhất 3 contest mỗi kỳ, có hạng ở ít nhất 75% số contest đủ điều kiện. Lớp một em ẩn hạng.
- Với nhóm thi ổn định, ví dụ “Tháng này, thứ hạng trung bình của con tăng từ 4,2 lên 2,8 trong các contest trên lớp”. Đề xuất ngưỡng một bậc. Khi sĩ số đổi, dùng trung bình (số người − hạng) / (số người − 1) để kiểm tra vị trí tương đối. Chỉ nhận xét theo vị trí tương đối khi chênh từ 10 điểm phần trăm và nhóm còn đủ tương đồng (ít nhất 70% thành viên chung trên tổng hai nhóm). Nếu đổi nhóm lớn, chỉ hiện số liệu từng kỳ. Không công khai tên bạn học.
- Kiểm tra OJ có cung cấp đủ hạng, thành viên và kết quả sau chấm lại. Nếu thiếu, bổ sung dữ liệu tổng hợp theo quyền lớp. Tính lại bản nháp sau chấm lại, giữ nguyên báo cáo đã duyệt cho đến khi gia sư duyệt bản sửa.

## 7. Đa dạng hóa nhãn và giải thích bằng số liệu

Dùng chung quy tắc trong `lib/study-report.ts` cho phụ huynh và bản xem của gia sư. Đánh giá nhanh có 26 nhãn. Mỗi lần chọn tối đa hai ý theo bằng chứng trong 28 ngày. Ưu tiên chuyên cần, nộp bài, kết quả rồi thói quen. Mỗi cảnh báo có gợi ý riêng cho gia đình. Khi có nhiều điểm mạnh, chỉ đưa ra một lời động viên.

| Nhóm | Dấu hiệu chính | Hồ sơ local |
|---|---|---|
| Đi học và tập trung | Nghỉ không phép nhiều hoặc được gia sư xác nhận mất tập trung từ hai buổi riêng biệt | 1, 4 |
| Nộp bài về nhà | Phân biệt bỏ ít nhất nửa số đợt, bỏ xen kẽ từ hai đợt và nộp đủ từ hai đợt, hoặc chỉ nộp một phần từ ba đợt và ít nhất nửa số đợt | 12–14 |
| Thời điểm nộp | Nộp sát hạn theo phần 6 hoặc ít nhất tám bài từ bốn đợt trở lên tập trung trong một đến hai ngày. Chỉ xét đợt dài từ ba ngày | 3, 19 |
| Kết quả | Dưới mục tiêu, thường không nộp trong giờ, kết quả không đều, thường thiếu một phần bài trên lớp, theo kịp lớp hoặc nộp gần đủ bài về nhà nhưng đúng dưới 70% | 2, 15–16, 18, 29–30 |
| Khi gặp bài khó | Phân biệt dừng sau lần sai đầu tiên, thử từ ba lần vẫn sai, xem lời giải, dùng gợi ý và được gia sư hướng dẫn | 2, 17, 20–21, 33 |
| Điểm mạnh | Học đều, tự giải, sửa lỗi trên lớp, đúng ngay lần đầu, nhóm dẫn đầu, hoàn thành sớm, chia bài ra nhiều ngày hoặc sửa bài ở nhà | 9, 22–28 |

Tính tỷ lệ theo từng buổi hoặc từng hạn nộp trước khi lấy trung bình. Các nhãn về cách giải cần ít nhất bốn buổi, mỗi buổi có ghi nhận cho ít nhất hai bài và từ 75% số bài đã thử. Một bài không có ghi nhận không được tính là tự giải. Khi chưa đủ căn cứ, để trống nhận xét tương ứng.

Tiến bộ chỉ so hai kỳ cùng khóa. Sau hạng, chuyên cần, mục tiêu và tỷ lệ nộp, xét thêm tỷ lệ giải đúng hạn trong số bài đã nộp, đúng ngay lần đầu, sửa sai trên lớp và ở nhà, nộp sát hạn và tự giải. Thay đổi từ 10 điểm phần trăm mới hiện nhận xét về tỷ lệ. Giảm nộp sát hạn là tiến bộ khi tỷ lệ nộp không giảm. Các chỉ số bổ sung có hàng đối chiếu khi được chọn.

## Trình tự bàn giao

1. Portal làm phần 1 và 2, OJ đối chiếu bốn danh sách mẫu. Chốt bảng chuyển đổi và mã kiến thức bằng lớp giả trước.
2. Làm phần 3 và 4 trên một lớp B + C, kiểm tra xuyên suốt từ giao bài tới chuyển khóa. Dùng bộ chạy và dữ liệu giả local của UPDATE 2. Tách thay đổi API thật khỏi mô phỏng local.
3. Phần 5 có thể làm sớm các mục bố cục và màu. Ghép lịch sử buổi học sau phần 3. Phần 6 có thể thử nhãn độc lập, ghép thanh tiến độ sau phần 4.
4. Kiểm tra phân quyền, đối chiếu ba vai trò, thử khôi phục lịch sử, chạy kiểm tra ghép Portal trước bàn giao mã. Chưa triển khai hoặc ghi dữ liệu thật.
