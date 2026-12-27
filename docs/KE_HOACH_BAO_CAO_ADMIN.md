# Báo cáo Admin · Từ tổng quan đến từng trường hợp

**Đã triển khai cả 3 đợt trên CSAT-UPDATE-2 local ngày 27/12/2026.** Cả 5 trang tại `/admin/reports` dùng giao diện mới, có xuất Excel và JSON cho Codex. Giữ báo cáo của gia đình, gia sư, tệp Excel của hồ sơ lớp và các màn hình ghi sổ như hiện tại.

**Mục tiêu** — Mở trang là thấy tình hình tháng này, biết điều gì cần kiểm tra và có thể mở đúng danh sách trong một lần bấm. Muốn phân tích sâu hơn, Admin tải một tệp có sẵn số liệu, cách tính và phạm vi để đưa vào Codex.

## 1. Màn hình đề xuất

Ví dụ minh họa bằng số liệu giả của hai tháng đã kết thúc.

```text
Báo cáo                         Tháng 11/2026   So với 10/2026   [Xuất dữ liệu ▾]
Tổng quan     Học viên     Gia sư     Lớp học     Tài chính

Đang học          Buổi đã học         Chuyên cần          Dòng tiền thuần
128 học viên      216 buổi            91,2%               +24,5 triệu đ
+6 học viên       +12 buổi            −3,1 điểm %         +2,4 triệu đ

Chuyên cần giảm từ 94,3% xuống 91,2% so với tháng 10.

Học viên đang học · 6 tháng  ▾             Cần xem
                                128        7 học viên chuyên cần thấp     ›
                   121    122              3 lớp chậm tiến độ             ›
            116                            5 buổi chưa chốt               ›
  110  112
  T6   T7   T8     T9     T10   T11        [Xem thêm chỉ số]

[Diễn biến từng tháng]   [Buổi chưa chốt]                     [Xem bảng số liệu]
```

Bấm **7 học viên chuyên cần thấp** mở Học viên, giữ hai tháng và lọc sẵn đúng 7 em. Hàng đầu tiên có thể hiển thị như sau.

```text
Học viên     [Chuyên cần thấp ×]      7 kết quả        [Tìm học viên…]
Học viên 014       Lớp 03       Có mặt 3/6 buổi       50%       [Chi tiết ▾]
  Ngưỡng của lớp 70%  ·  Đã đủ số buổi để đánh giá  ·  [Xem các buổi liên quan]
```

Nếu một em học nhiều lớp, dòng mở rộng nêu rõ lớp và các buổi tạo cảnh báo. Tỷ lệ của lớp được ghi riêng với tỷ lệ chung của em. Trở về Tổng quan giữ đúng vị trí đang xem.

## 2. Mỗi trang trả lời một câu hỏi

Trước đợt 1, Tổng quan có 8 ô, Học viên 16, Gia sư 4, Lớp học 6 và Tài chính 12. Riêng Tài chính còn xếp liên tiếp 5 bảng. Giữ toàn bộ thông tin, ưu tiên các nội dung dưới đây khi mở trang.

| Trang và câu hỏi | Chỉ số hiện ngay | Một biểu đồ mặc định | Chi tiết mở khi cần |
|---|---|---|---|
| **Tổng quan** · Trung tâm thay đổi thế nào? | Đang học, buổi đã học, chuyên cần, dòng tiền thuần | Đường 6 tháng về số học viên. Chuyển sang số buổi hoặc dòng tiền bằng bộ chọn | Diễn biến 6 tháng, buổi chưa chốt. Chọn một vấn đề để sang trang tương ứng |
| **Học viên** · Nhóm nào cần hỗ trợ? | Đang học, chuyên cần, hoàn thành BTVN, số em cần lưu ý | Thanh ngang theo 4 trạng thái học viên. Bấm thanh để lọc | Hồ sơ hoặc Hoạt động CSATOJ. Xem lớp, bài tập, hoạt động 7/30 ngày, nợ theo kỳ và căn cứ cảnh báo |
| **Gia sư** · Công việc còn ở đâu? | Gia sư thực dạy, buổi đã dạy, số gia sư còn việc, thù lao phát sinh | Tối đa 5 gia sư có nhiều việc còn mở nhất, ghi cả số buổi đã dạy bên cạnh | Số lớp, học viên, điểm danh đúng giờ, nhận xét tháng, các khoản tiền và liên kết Mở công việc |
| **Lớp học** · Lớp nào đang chậm? | Lớp đã học, buổi đã học, chuyên cần, lớp chậm tiến độ | Tối đa 5 lớp chậm nhiều buổi nhất, so số buổi đã học với mốc cần đạt đến ngày báo cáo | Theo lớp hoặc Đồng bộ CSATOJ. Xem sĩ số, tăng giảm, xếp lịch, hủy, mục tiêu tháng, contest, tài chính |
| **Tài chính** · Tiền thực về và còn phải thu bao nhiêu? | Thực thu sau hoàn, thực chi lương, dòng tiền thuần, còn phải thu theo kỳ | Cột thu và chi theo 6 tháng. Chuyển sang dòng tiền thuần có trục 0 hoặc nhóm phát sinh | Chọn 1 trong 5 bảng hiện có gồm Thu chi thực tế, Theo lớp, Theo gia sư, Diễn biến 6 tháng, Buổi chưa chốt |

- **Bố cục** — Một hàng chỉ số, một câu mô tả thay đổi có thể kiểm chứng, biểu đồ chiếm khoảng 2/3 chiều rộng, cạnh đó tối đa 3 nhóm cần xem. Phần dưới chỉ mở một bảng. Khi không có việc tồn, dành chỗ cho biểu đồ hoặc bảng. Không dựng biểu đồ trống.
- **Trình bày** — Theo kiểu chữ và màu của Portal. Dùng một màu chính cho số liệu, màu hổ phách cho việc cần kiểm tra, đỏ cho lỗi hoặc quá hạn. Số căn phải, hiện đơn vị, có giá trị chính xác khi chạm hoặc dùng bàn phím. Tránh ghép số người với số buổi trên cùng trục. Có bảng số liệu thay thế cho biểu đồ.
- **Điện thoại** — Chỉ số xếp 2 × 2, tiếp đến nhóm cần xem, biểu đồ rồi danh sách dạng thẻ. Thu gọn tùy chọn so sánh nhưng vẫn hiện mốc đã chọn. Ở 320 px cho phép xuống dòng. Nút xuất luôn dễ tìm. Không cuộn ngang cả trang.
- **Đọc thêm** — “Xem thêm chỉ số” mở tại chỗ theo nhóm. Bảng mặc định 10 dòng, ưu tiên 4–5 cột, cho tìm không dấu, sắp xếp và mở chi tiết từng dòng. Luôn có “Xem tất cả” khi biểu đồ chỉ hiện 5 dòng. Giữ nút tải lại, tháng này, tháng trước và liên kết hồ sơ hiện có.

## 3. Nhãn có thể bấm và kiểm tra được

Dùng lại điều kiện trong **Kiểm soát giảng dạy** và dữ liệu báo cáo. Nhãn tự cập nhật, không buộc Admin gắn thủ công. Chỉ hiển thị tối đa 2 nhãn trên một dòng, phần còn lại nằm trong “+N”. Bấm nhãn để lọc, bấm vào số liệu để xem căn cứ.

| Nhãn | Căn cứ | Khi bấm |
|---|---|---|
| Chuyên cần thấp · Cần hỗ trợ · Sắp kết thúc | Cảnh báo còn mở theo lớp, quy tắc số buổi tối thiểu và thời hạn đã cấu hình | Học viên tương ứng và lớp phát sinh. Sắp kết thúc chỉ áp dụng cho tháng hiện tại |
| Chưa nộp 30 ngày | Đã xác minh tài khoản và có dữ liệu OJ, không có lượt nộp trong 30 ngày tính đến mốc báo cáo | Hoạt động CSATOJ của đúng nhóm học viên |
| Thiếu điểm danh · Thiếu nhận xét tháng | Đúng loại việc còn mở, đúng hạn và người phụ trách theo quy tắc hiện có | Danh sách gia sư kèm lớp, buổi hoặc học viên liên quan |
| Chậm tiến độ | Có mục tiêu, số buổi đã học thấp hơn mốc cần đạt theo ngày và cảnh báo còn mở | Đối chiếu đã học, mốc đến hôm nay hoặc cuối tháng và mục tiêu cả tháng |
| Cần kiểm tra đồng bộ | Trạng thái đồng bộ lớp **hiện tại** đã xác định | Bảng đồng bộ và liên kết đối soát đúng lớp |
| Buổi chưa chốt · Hoàn học phí | Buổi hoàn thành chưa khóa hoặc giao dịch hoàn thực tế hợp lệ | Đúng buổi trong lịch hoặc đúng giao dịch trong Nhật ký |
| Còn phải thu | Số dư dương của hóa đơn học phí có ngày cuối kỳ thuộc tháng chọn | Mở sổ học phí đúng kỳ. Nếu có nhiều kỳ, cho chọn kỳ trước khi mở. Giữ nguyên số dư tại thời điểm tải báo cáo để đối chiếu |
| Chưa đủ dữ liệu | Thiếu nguồn, chưa xác minh, thiếu mẫu hoặc chưa đặt mục tiêu | Nêu lý do và phạm vi bị ảnh hưởng. Không gán lỗi cho học viên hay gia sư |

**Cách chọn nội dung nổi bật** — Ưu tiên việc quá hạn, tiếp đến yêu cầu hỗ trợ và việc còn mở. Mỗi nhóm chỉ xuất hiện một lần. Câu tóm tắt chọn một thay đổi theo chủ đề của trang, ghi rõ hai giá trị, không tự suy đoán nguyên nhân. Nếu nguồn thiếu, ưu tiên báo phần chưa thể đánh giá. Không so độ lớn giữa tiền, số người và tỷ lệ để chọn biến động.

**Quy tắc đếm và lọc**

1. Đếm theo đơn vị ghi trên nhãn. Một em bị cảnh báo ở hai lớp vẫn tính là một học viên. Số việc có thể khác số người. Các nhóm có thể giao nhau, không cộng các nhãn để suy ra tổng. Số việc của gia sư chỉ phục vụ phân công, tránh suy diễn chất lượng dạy.
2. Giữ tháng và tháng đối chiếu chung. Từng trang nhớ riêng từ khóa, nhãn, bảng, thứ tự và trang đang xem. Khi đi từ Tổng quan, mở đúng bộ lọc mới, không để từ khóa cũ làm mất kết quả. Hiện số dòng và nút xóa lọc. Dùng mã đối tượng khi mở hồ sơ.
3. Ghi **Toàn trung tâm** trên chỉ số tổng. Ghi **Kết quả lọc** trên bảng và số dòng. Từ khóa và nhãn chỉ thu hẹp danh sách chi tiết. Nếu không có kết quả, phân biệt với chưa có dữ liệu hoặc lỗi tải.
4. So sánh tỷ lệ bằng điểm phần trăm. Với tháng đang diễn ra, ghi rõ ngày chốt số liệu theo giờ Việt Nam và mốc của cả hai kỳ. Khi một bên là tháng chưa đủ ngày, không tự kết luận tăng giảm cho số cộng dồn. Dữ liệu tức thời như đồng bộ và số dư phải có nhãn thời điểm. Không so sánh hai bản sao của trạng thái hiện tại.

## 4. Xuất dữ liệu để phân tích bằng Codex

**Xuất dữ liệu** mở hai lựa chọn ngay trên trang.

| Lựa chọn | Nội dung |
|---|---|
| **Excel** | Giữ trang tính So sánh và đủ các bảng hiện có của trang, kể cả bảng đang thu gọn. Ghi rõ phạm vi từng bảng, lọc được áp dụng và số dòng. Giữ số tiền dạng số, thứ tự và tên trang tính đang dùng. |
| **Tệp cho Codex (.json)** | Một tệp UTF-8 tự mô tả, không cần ghép thủ công. Mặc định xuất trang đang xem, ưu tiên kết quả lọc khi có lọc. Có thể chọn toàn bộ 5 trang nếu cần phân tích liên quan nhiều nhóm. |

**Trước khi tải** — Hộp thoại Portal cho xem tháng, kỳ đối chiếu, ngày lấy số, phạm vi, số dòng từng nhóm, tình trạng OJ và loại thông tin đã ẩn. Ví dụ “7 học viên đã lọc · 11/2026 · Có số liệu tổng để đối chiếu”. Khi chọn toàn bộ 5 trang, ghi rõ sẽ bỏ lọc và bao gồm cả thông tin tài chính. Tải xuống máy, không tự gửi đi.

**Quy ước cho tệp Codex**

| Phần | Dữ liệu cần có |
|---|---|
| `meta` | Phiên bản, giờ xuất, múi giờ Việt Nam, kỳ và ngày cắt số liệu của từng bên, phạm vi, mã nhãn, có áp dụng tìm kiếm hay không, số dòng, tình trạng nguồn. Không ghi nguyên từ khóa có thể chứa tên người |
| `definitions` | Tên tiếng Việt, đơn vị, công thức, cách đếm, mẫu số, điều kiện loại trừ và quy tắc nhãn. Phân biệt dữ liệu theo tháng với trạng thái hiện tại |
| `summary`, `trend` | Chỉ số toàn trung tâm liên quan đến trang, giá trị kỳ đối chiếu và chuỗi 6 tháng có sẵn. Ghi rõ phạm vi riêng của từng phần. Không điền giả dữ liệu chi tiết từng người ở kỳ trước |
| `rows` | Tất cả dòng thuộc phạm vi đã chọn, kể cả ngoài trang đang hiển thị. Mỗi nhóm ghi rõ một dòng đại diện cho ai hoặc việc gì. Dùng mã thay thế thống nhất trong cùng tệp để nối những nhóm có quan hệ đã xác minh |
| `labels`, `quality` | Mã nhãn, căn cứ định lượng, số mẫu đủ điều kiện, phần bị thiếu hoặc chưa xác minh. Dùng `null` kèm lý do khi thiếu. Giữ số 0 khi thực tế bằng 0 |

- **Chọn đúng dữ liệu** — Nếu đang lọc một bảng, chỉ xuất chi tiết phù hợp của bảng đó và phần tổng đối chiếu đã thông báo. Ví dụ lọc “Hoàn học phí” không kèm danh sách lương gia sư. Chế độ toàn bộ dùng một bản dữ liệu chung, tránh xuất trùng bảng gia sư và lớp ở nhiều trang. Không suy ra quan hệ bằng cách tách chuỗi tên lớp.
- **Giảm thông tin nhận diện** — Chỉ dùng danh sách trường được phép xuất. Thay tên và mã gốc bằng mã ngẫu nhiên riêng cho mỗi tệp, kể cả lớp, gia sư, học viên và giao dịch. Loại tài khoản OJ, liên hệ, người ghi, mã tham chiếu, đường dẫn, ghi chú, nhận xét tự do và bảng ánh xạ. Chỉ xuất dữ kiện cần thiết. Tệp vẫn có thể chứa số tiền hoặc nhóm nhỏ dễ nhận ra, cần xem phạm vi trước khi chia sẻ.
- **Định dạng** — Tiền là số VND, giữ độ chính xác gốc. Tỷ lệ theo thang 0–100, ngày theo `YYYY-MM-DD`. Kèm tử số và mẫu số khi có. Chuyên cần tính trên các lượt điểm danh, BTVN tính trên tổng bài phải làm đủ điều kiện. Không lấy trung bình các tỷ lệ đã làm tròn.
- **Kiểm tra trước khi lưu** — Dùng cùng lần tải với màn hình, không tải lại ngầm. Khóa nút khi chuyển tháng hoặc đang tải. Nếu lỗi, giữ nguyên bộ lọc và cho thử lại. Không xuất tệp rỗng dưới tên “thành công”.

**Ví dụ câu hỏi sau khi nạp tệp đã lọc**

> Kiểm tra số dòng, kỳ đối chiếu và dữ liệu còn thiếu trước. Trong nhóm 7 học viên này, em nào vừa có chuyên cần thấp vừa chưa nộp bài 30 ngày? Nêu mã thay thế, căn cứ và lớp liên quan nếu có. Tách riêng những em chưa xác minh được OJ. Đừng suy rộng kết quả của nhóm này cho cả trung tâm.

## 5. Triển khai theo 3 đợt

| Đợt | Công việc | Điều kiện hoàn tất |
|---|---|---|
| **1 · Tổng quan và bộ lọc** | Chụp hiện trạng, đối chiếu chỉ số và đường dẫn. Làm khung chung, Tổng quan, Học viên, tháng đối chiếu, bảng gọn và nhãn mẫu. Thống nhất “Học viên” giữa menu và nội dung | Nhìn thấy 4 số chính và nhóm cần xem. Bấm 7 học viên thấy đúng 7 em, kể cả khi một em học nhiều lớp. Quay lại không mất trạng thái |
| **2 · Gia sư, Lớp học, Tài chính** | Dùng lại khung, thêm biểu đồ và nhãn từng trang, giữ toàn bộ bảng và đường dẫn xử lý hiện có | Đối chiếu được từ số tổng đến hồ sơ, việc, lớp, buổi, chứng từ. Mở Nhật ký và quay lại đúng dòng thu chi |
| **3 · Xuất dữ liệu và nghiệm thu** | Giữ Excel, thêm JSON, kiểm tra tệp tải thật trên dữ liệu giả và đọc lại độc lập theo câu hỏi mẫu | Số lượng, tổng tiền, tỷ lệ và nhãn khớp màn hình trong cùng phạm vi. Không lộ trường bị loại. Hoàn thành kiểm thử các vai trò, thiết bị và ghép thử Portal |

### Phụ thuộc và giới hạn

- **Portal** — [ReportsDesk](../CSAT-Learning-Portal/features/billing/components/ReportsDesk.tsx) đang quản lý cả 5 trang, biểu đồ và Excel. Dùng lại bộ chọn tháng, lưu trạng thái theo trang, thành phần Dialog, kiểu bảng và thư viện Excel có sẵn. Đối chiếu [menu](../CSAT-Learning-Portal/components/layout/CsatNavbar.tsx), Trang chủ, Kiểm soát giảng dạy và [Nhật ký](../CSAT-Learning-Portal/features/billing/components/JournalDesk.tsx). Giữ `tab=oj` mở Học viên, `tab=finance` và `#cash` mở đúng bảng. Giữ chế độ tắt cờ local.
- **Chỉ có trên local** — Trang dùng `NEXT_PUBLIC_CSAT_LOCAL_LESSONS=1`, quyền Admin và `POST /api/local/operations` với `op=journal`, `action=reports`. [Nguồn tổng hợp](../CSAT-Learning-Portal/scripts/local/reports.cjs) đã có số tổng hai kỳ và diễn biến 6 tháng cho một số chỉ tiêu. Nhiều cảnh báo hiện chỉ trả tên. Bổ sung mã loại, mã liên kết, số đếm và căn cứ tối thiểu từ [quy tắc hiện có](../CSAT-Learning-Portal/scripts/local/quality.cjs). Không lọc bằng cách dò chữ trong nội dung cảnh báo. Chỉ vẽ chuỗi mà nguồn thực sự trả về.
- **CSATOJ** — Dùng kết quả đã xác minh, giữ quy tắc bài được giao, miễn và mục tiêu riêng. Không đổi máy chấm, quyền OJ hay gửi dữ liệu tài chính sang OJ. Không dự kiến thêm bảng dữ liệu. Khi ghép về Portal cần nguồn đọc tương đương có kiểm tra quyền. Không mang bộ chạy thử vào môi trường thật.
- **Quay lui** — Tách thay đổi theo từng đợt. Giữ các trường cũ của dữ liệu đọc để có thể trả giao diện và Excel về bản trước. Không ghi lại số liệu, sửa cảnh báo hay thay đổi chứng từ khi mở và xuất báo cáo.

### Các ca phải qua trước khi bàn giao giao diện

1. **Bảo toàn nghiệp vụ** — So từng chỉ số, bảng và Excel trước/sau với cùng dữ liệu. Hai gia sư trùng tên vẫn mở đúng công việc theo mã. Nhận xét đã công bố tính cho người viết. Hồ sơ đã xử lý không bị đếm lại nếu chưa có yêu cầu mới.
2. **Dữ liệu thiếu** — OJ mất kết nối, mới liên kết nhưng chưa xác minh, miễn toàn bộ bài, lớp chưa có mục tiêu, điểm danh thiếu mốc giờ, tháng trống, tháng chưa kết thúc và so cùng tháng. Không gán nhãn sai hoặc biến thiếu dữ liệu thành 0.
3. **Tài chính** — Buổi học tháng 6 đã chốt, thu tháng 7 thì phát sinh thuộc tháng 6 và dòng tiền thuộc tháng 7. Có điều chỉnh, hoàn, bù trừ, đảo, thiếu ngày thực hiện, thu vượt và dòng tiền âm. Giữ cách tính ngày ghi sổ dự phòng, loại bù trừ và giao dịch đã đảo khỏi dòng tiền. Công nợ lấy số dư hiện tại của hóa đơn có ngày cuối kỳ thuộc tháng. Phần trung tâm chưa trừ chi phí vận hành.
4. **Xuất tệp** — Thử 0, 1, 10, 11 và nhiều dòng. Đọc lại Excel và JSON, tính lại ít nhất một tỷ lệ và dòng tiền thuần. Kiểm tra tên giả cài trong từ khóa, lớp, nhận xét và tham chiếu đều vắng mặt ở JSON. Thử đổi tháng nhanh, lỗi tải, hết phiên và truy cập bằng gia sư, phụ huynh, khách.
5. **Thiết bị** — Chụp trước/sau ở 1366 × 768, 390 × 844 và rộng 320 px. Thử chạm, bàn phím, mở chi tiết, quay lại, hủy và tải lại. Không tràn ngang, che nút hoặc cuộn lồng. Kiểm tra các điểm mở từ menu, Trang chủ và Nhật ký.
6. **Hồi quy** — Mở rộng [operations-report.test.cjs](../CSAT-Learning-Portal/scripts/tests/operations-report.test.cjs), `journal_browser.py`, `journal_phase4.py`, `finance_browser.py` và `compact_admin_browser.py`. Chạy kiểm tra hộp thoại cả hai chế độ theo AGENTS.md, kiểm tra kiểu, lint, build và [ghép thử Portal](KE_HOACH_MERGE_PORTAL.md) khi thay đổi mã.

## 6. Kết quả đợt 1

- **Tổng quan** có 4 chỉ số chính và 4 chỉ số mở rộng. Biểu đồ đường cho chọn từng chỉ số, chạm hoặc dùng bàn phím để đọc số theo tháng. Hai chế độ cột so sánh Tài chính và Đào tạo vẫn có trong bộ chọn. Danh sách buổi chưa chốt dẫn về đúng buổi. Nhãn lớp chậm mở Kiểm soát giảng dạy theo tháng và loại việc trong lúc chờ trang Lớp học của đợt 2.
- **Học viên** có 4 chỉ số chính và 12 chỉ số mở rộng, lọc theo 4 trạng thái, cảnh báo còn mở và tình trạng OJ. Mở Chi tiết để đối chiếu lớp và buổi. Tìm không dấu, sắp xếp và phân trang 10 dòng. Hồ sơ và Hoạt động CSATOJ lọc theo cùng mã học viên. Excel giữ các trang tính cũ, xuất cả những dòng đã lọc ngoài trang đang xem. Chỉ số tổng vẫn tính trên toàn trung tâm.
- **Kiểm thử** bằng [Edge](../CSATOJ/deploy/csat_v2/qa/reports_phase1.py) và [ca dữ liệu](../CSAT-Learning-Portal/scripts/tests/operations-report.test.cjs). Trên dữ liệu mô phỏng 23 học viên, nhãn chuyên cần thấp mở đúng 7 em, trong đó một em có căn cứ ở hai lớp. Đã kiểm tra 3 kích thước, lọc theo lớp ở bảng OJ, quay lại từ hồ sơ và Nhật ký, điều hướng cũ, lỗi tải, thiếu nguồn, phân quyền và đọc lại Excel. Xem [kết quả và phụ thuộc](PROJECT_CONTEXT.md).

## 7. Kết quả đợt 2

- **Gia sư** hiển thị tối đa 5 người còn nhiều việc nhất kèm số buổi đã dạy. Bấm thanh để lọc theo mã gia sư, mở Chi tiết để xem căn cứ, lớp, buổi và công việc. Mỗi nhóm đếm số người, mỗi thanh đếm số việc.
- **Lớp học** so số buổi đã học với mốc cần đạt đến ngày báo cáo. Nhãn chậm tiến độ ở Tổng quan mở thẳng danh sách này. Chỉ tính cảnh báo còn mở. Tách lớp chưa đặt mục tiêu và tình trạng đồng bộ OJ hiện tại khỏi tiến độ tháng.
- **Tài chính** mặc định so thu và chi thực tế trong 6 tháng. Chọn từng tháng để đọc số chính xác hoặc chuyển sang dòng tiền thuần, phát sinh và đào tạo. Mở khoản phải thu theo kỳ, buổi chưa chốt hoặc giao dịch trong Nhật ký. Khi quay lại từ Nhật ký, giữ tháng, từ khóa và đưa con trỏ về giao dịch nếu dòng đó còn trong kết quả.
- **Tra cứu và xuất Excel** chọn từng bảng, lọc theo nhãn hoặc tìm không dấu. Trên điện thoại dùng danh sách chọn cho 5 bảng Tài chính. Excel giữ các trang tính cũ. Từ khóa áp dụng cho các bảng trong trang, nhãn và sắp xếp áp dụng cho bảng đang xem. Xuất toàn bộ dòng khớp kể cả ngoài trang hiện tại. Trang So sánh vẫn tính toàn trung tâm.
- **Kiểm thử** dùng [Edge](../CSATOJ/deploy/csat_v2/qa/reports_phase2.py) với dữ liệu mẫu và phản hồi giả lập cho người và lớp trùng tên, thiếu mục tiêu, nhiều kỳ công nợ và thiếu kết nối OJ. Dùng `--before` trước khi thay giao diện để đối chiếu từng ô Excel khi chạy lại. Xem [kết quả và phụ thuộc](PROJECT_CONTEXT.md).

## 8. Sử dụng tính năng xuất dữ liệu của đợt 3

1. Trong **Báo cáo**, chọn tháng, kỳ đối chiếu và trang cần phân tích. Lọc bảng nếu cần.
2. Chọn **Xuất dữ liệu → Codex (.json)**. Kiểm tra số dòng, ngày cắt và tình trạng CSATOJ.
3. Chọn phạm vi, nhấn **Tải JSON** và tự đính kèm tệp trong Codex. Portal chỉ tải tệp xuống máy.

| Phạm vi | Chi tiết trong tệp |
|---|---|
| Kết quả lọc | Mặc định khi có tìm kiếm, nhãn hoặc chọn một đối tượng. Lấy mọi dòng khớp của bảng hiện tại, kể cả trang sau. Không tải được khi có 0 dòng. |
| Cả trang | Bỏ bộ lọc. Gộp thông tin hồ sơ và OJ theo từng học viên, tiến độ và đồng bộ theo từng lớp. Trang Tài chính có thêm số dư cần thu theo kỳ. |
| Toàn bộ 5 trang | Bỏ mọi bộ lọc, bao gồm tài chính và lương. Mỗi nhóm chỉ xuất một lần. |

**Đọc đúng tệp.** `meta` ghi phạm vi và số dòng. `rows` chứa chi tiết đã chọn. `summary` và `trend` luôn là số toàn trung tâm, có thể khác tổng nhóm đang lọc. Dùng `definitions`, `labels` và `quality` để kiểm tra công thức, mẫu số, tình trạng thiếu dữ liệu và nhãn. Tệp chỉ chứa số tổng cho kỳ so sánh. Khi phân tích, có thể dùng câu hỏi mẫu tại mục 4.

**Trước khi chia sẻ.** JSON dùng mã ngẫu nhiên mới cho mỗi tệp. Chỉ nối các nhóm bằng mã trong cùng tệp. Không có bảng tra ngược. Số tiền, ngày và nhóm ít người vẫn có thể gợi danh tính. Nên chọn phạm vi hẹp nhất đủ cho câu hỏi.

Chọn **Xuất dữ liệu → Excel** để xem số dòng và bộ lọc từng trang tính, rồi nhấn **Tải Excel**. Excel giữ tên và dữ liệu gốc. Cả hai định dạng kiểm tra lại quyền Admin trước khi lưu, dùng cùng dữ liệu đang hiển thị. Chọn **Tải lại** nếu cần số liệu mới hơn.

Xem [kiểm thử xuất tệp](../CSATOJ/deploy/csat_v2/qa/reports_phase3.py) và [kết quả bàn giao](PROJECT_CONTEXT.md).
