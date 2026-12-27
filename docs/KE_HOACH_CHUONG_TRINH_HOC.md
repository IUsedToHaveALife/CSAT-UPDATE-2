# Làm lại trang Chương trình học của Admin

**Đã triển khai trên local ngày 27/12/2026** — [Trang Admin trên máy thử](http://127.0.0.1:3126/admin/programs) trong CSAT-UPDATE-2. Bản kế hoạch dưới đây ghi lại thiết kế, hiện trạng trước sửa và điều kiện nghiệm thu. Xem [kết quả và phụ thuộc](PROJECT_CONTEXT.md#chương-trình-học-của-admin--27122026).

- Đã thực hiện ba đợt. Tab Chương trình hiển thị số buổi theo phiên bản và cho tìm theo số buổi hoặc mã contest. Trên điện thoại, tên chương trình nằm trong ô chọn. Chỉ hiện thêm sơ đồ học phần nếu chương trình ghép.
- Bảng mốc giữ nháp theo phiên Admin. Khi xung đột, đối chiếu từng ô đang sửa rồi áp dụng nháp lên bản mới. Cần bấm Lưu để ghi. Gia sư xem trước cùng mục đối chiếu như phụ huynh trên phiên thử hỗ trợ báo cáo học tập.
- Đã bổ sung [migration 91](../CSAT-Learning-Portal/database/migrations/20270117_91_program_catalog.sql) và [API danh mục](../CSAT-Learning-Portal/app/api/admin/program-catalog/route.ts). Chỉ áp dụng trên cơ sở dữ liệu thử. Máy khác cần nạp lại bộ chạy Portal local để có RPC mới. Không sửa số liệu lịch sử hay tự công bố lên OJ.

## 1. Admin cần làm được gì khi mở trang?

Chọn một chương trình để biết học phần nào học trước, có bao nhiêu buổi mẫu, phụ huynh đang đọc gì và lớp nào đang học chương trình này. Mốc tham khảo phục vụ nhận xét là thiết lập chung, có mục riêng.

**Ví dụ khi chọn A2 + B** · Số buổi minh họa theo danh mục Portal ở migration 68. Bản triển khai đọc danh mục theo phiên bản.

```text
Chương trình học                                        [Kho contest mẫu ↗]
[Chương trình]    [Mốc tham khảo theo khối lớp]

Danh sách                 A2 + B                                [Xem lớp]
  A1   Nhập môn cấp tốc   102 buổi mẫu · 2 học phần
  A2   Nhập môn chuẩn     A2 · 42 buổi  →  B · 60 buổi       [Xem các buổi]
  B    Cơ bản
  C    Nâng cao           Định hướng phụ huynh đang thấy         [Chỉnh sửa]
  A1 + B                  Áp dụng cho tất cả lớp học A2 + B.
› A2 + B                  Nội dung đã lưu, giữ nguyên cách xuống dòng…
  B + C
```

- **Máy tính** — Danh sách bên trái hiển thị đủ bảy chương trình, dùng tên từ danh mục chung. Đánh dấu bằng chữ “Chưa có định hướng” ở dòng còn thiếu. Bên phải ưu tiên lộ trình, nội dung và thao tác. Mô tả dài có “Xem đầy đủ”. Không thêm biểu đồ hay dãy thẻ thống kê.
- **Điện thoại** — Thay cột trái bằng một ô chọn ở đầu, dưới là nội dung theo cùng thứ tự. Mỗi học phần một dòng khi hẹp. Đưa hành động lên cạnh tiêu đề mục. Tránh bảng rộng, cuộn lồng và nút chỉ có biểu tượng.
- **Trạng thái** — Mở lần đầu ở Chương trình, chọn A1 như hiện tại. Giữ mục, mã đang xem và nhóm khối khi quay lại. Chỉ ghi lựa chọn vào URL, không ghi nội dung nháp. Phân biệt đang tải, chưa có nội dung và tải lỗi. Từng phần có nút thử lại riêng.

## 2. Vì sao cần sắp xếp lại?

Đã xem mã và mở trang Admin local trên Edge với tài khoản mẫu. Không gửi thao tác lưu. Trang mở đầu bằng mục mốc tham khảo đang đóng. Muốn xem định hướng, Admin phải mở mục bên dưới liên kết contest rồi lần lượt chọn từng mã. Trang chưa hiển thị học phần hoặc buổi mẫu.

| Khi cả hai mục mở, đã tải xong, chọn A1 | 1366 × 768 | 390 × 844 | 320 × 640 |
|---|---:|---:|---:|
| Chiều cao tài liệu | 1.260 px | 1.316 px | 1.420 px |
| Mép trên nút Thêm định hướng tính từ đầu trang | 1.150 px | 1.206 px | 1.310 px |

Mốc tham khảo có 5 nhóm khối × 6 khoảng thời gian. Biểu mẫu chỉ cho xem một nhóm mỗi lần, nhưng nút lưu gửi cả bảng. Nếu sửa hai nhóm rồi quay lại nhóm đầu, Admin khó biết nhóm nào cũng sắp được lưu. Cần báo rõ phạm vi thay đổi trước khi ghi.

## 3. Luồng thao tác và giới hạn dữ liệu

### Chương trình

1. **Chọn chương trình** từ A1, A2, B, C, A1 + B, A2 + B, B + C. Mã lưu của ba chương trình ghép là `A1B`, `A2B`, `BC`. Định hướng của A2 + B được quản lý riêng. Sửa A2 không sửa A2 + B. Giữ mã cũ để đọc lịch sử tại lớp.
2. **Xem các buổi** mở ngay tại trang, nhóm theo học phần và đúng thứ tự danh mục. Mỗi dòng gồm số buổi, bài trên lớp và BTVN. Đếm một buổi cho một cặp. Nếu thiếu một vế, ghi rõ vế còn thiếu. Tên buổi chỉ hiển thị khi có nguồn. Với danh mục ví dụ, sau A2 buổi 42 là B buổi 1. Ghi rõ đây là mẫu cho khóa mới. Tiến độ và nội dung thực dạy của từng lớp vẫn ở hồ sơ lớp.
3. **Thêm hoặc chỉnh sửa định hướng** dùng chung một hộp thoại. Hiển thị tên chương trình, câu “Sau khi lưu, phụ huynh của tất cả lớp đang học chương trình này sẽ thấy nội dung mới”, bộ đếm 4.000 ký tự và bản xem trước giữ xuống dòng. Xem trước rồi quay lại vẫn giữ văn bản. Cho lưu trực tiếp khi hợp lệ và có thay đổi. Tải lại phần vừa lưu, báo thành công đúng chương trình.
4. **Xóa định hướng** đặt trong hộp sửa, tách khỏi Lưu. Xác nhận rõ tên chương trình và ảnh hưởng tới phụ huynh. Chỉ xóa mô tả. Văn bản trống không được coi là yêu cầu xóa. Hủy, Esc hoặc chuyển chương trình khi đang sửa phải bảo vệ nháp. Khi có xung đột phiên bản, giữ nháp để đối chiếu với bản mới, không tự ghi đè.
5. **Xem lớp** mở danh sách lớp lọc chính xác theo mã. Từ đó mở hồ sơ lớp → Học tập → Chương trình học để đổi chương trình, xem tiến độ hoặc nội dung từng buổi. Quay lại trả về đúng mục đang xem. Với mã chưa có lớp, hiển thị danh sách trống và nút bỏ lọc.
6. **Kho contest mẫu** mở Studio ở tab mẫu trong cửa sổ duyệt riêng để giữ trang Portal. Soạn, công bố, duyệt kiến thức mới và ôn tập vẫn do người có quyền trên CSATOJ thực hiện. Liên kết hiện tại mở toàn kho. Chỉ thêm liên kết đến từng mẫu khi đã xác minh chuyển đúng buổi và đúng quyền.

### Mốc tham khảo theo khối lớp

- Đặt lời giải thích ngay dưới tiêu đề. Mốc dùng chung cho nhận xét theo khối và thời gian học, không phụ thuộc mã chương trình, không đổi điểm hay mục tiêu kiến thức của lớp. Giữ lưu ý về dữ liệu minh họa.
- Máy tính hiển thị bảng đối chiếu, 6 hàng thời gian × 5 cột khối. Chọn tiêu đề khối để sửa 6 mốc bằng cùng biểu mẫu trên mọi thiết bị. Trên điện thoại chọn khối rồi xem 6 hàng. Giữ lựa chọn “Chưa đặt mốc”.
- Đánh dấu các ô đã sửa, báo số thay đổi và tên nhóm, ví dụ “3 mốc đã sửa ở khối 4–5 và 8–9”. Đổi khối hoặc đổi mục trong trang vẫn giữ nháp. Có “Hoàn tác thay đổi” và “Lưu mốc tham khảo” cho toàn bảng. Không gộp với nút lưu định hướng.
- Đối chiếu theo thời gian trong từng khối, bỏ qua mốc trống. Ví dụ 1.200 → trống → 1.000 phải báo lỗi tại 1.000. Mức bằng nhau hợp lệ. Khi lưu, gửi đủ bảng và phiên bản. Lỗi mạng giữ nguyên nội dung, lỗi phiên bản phải cho xem lại trước khi lưu.

## 4. Thứ tự triển khai

| Đợt | Công việc | Điều kiện hoàn thành |
|---|---|---|
| 1 · Sắp xếp trang và chỉnh định hướng | Tách hai mục, dựng danh sách và khung chi tiết, đưa sửa vào Dialog, xem trước, giữ nháp, liên kết Studio và Xem lớp. Dùng dữ liệu hiện có. | Nhìn thấy ngay chương trình đang chọn và thao tác thêm/sửa. Chọn A2 + B chỉ ra lớp A2 + B. Xem trước, lưu và xóa đúng phạm vi. |
| 2 · Mốc tham khảo | Bảng so sánh, biểu mẫu 6 mốc, báo ô sai, báo thay đổi ở nhiều khối, xử lý xung đột. | Sửa hai khối, đổi mục rồi quay lại không mất nháp. Lưu một lần, đọc lại đúng cả hai nhóm. |
| 3 · Học phần và buổi mẫu | Bổ sung quyền đọc danh mục cho Admin. Đưa tóm tắt và danh sách buổi vào vị trí minh họa. | Khớp phiên bản, thứ tự, tổng buổi và mã contest. Lớp đã mở giữ nguyên bản lưu cũ. |

Đợt 1 và 2 có thể nghiệm thu độc lập. Chỉ hiện số buổi và nút xem buổi sau khi có nguồn đọc ở đợt 3. Nếu ưu tiên tra cứu giáo trình, triển khai đợt 3 ngay sau đợt 1.

### Phụ thuộc kỹ thuật

- **Portal** — Giữ [đường dẫn trang](../CSAT-Learning-Portal/app/admin/programs/page.tsx), [danh mục mã](../CSAT-Learning-Portal/lib/class-programs.ts), [ProgramDirections](../CSAT-Learning-Portal/components/learning/ProgramDirections.tsx), [PathBenchmarks](../CSAT-Learning-Portal/components/learning/PathBenchmarks.tsx). Dùng Dialog, useConfirm, useAlert và quy ước hàng nút Admin. Tải bảng mốc khi mở mục lần đầu. Giữ trạng thái qua chuyển mục. Mốc vẫn qua `/api/admin/path-benchmarks` và RPC `path_benchmarks`.
- **Lọc lớp** — Đã thử `/admin/classes?program=A2` trên local, ô chương trình vẫn trống. [TeachingAdmin](../CSAT-Learning-Portal/features/classes/components/TeachingAdmin.tsx) khởi tạo bộ lọc rỗng. Đồng bộ tham số hợp lệ với chọn, bỏ lọc, Back/Forward và giữ các tham số khác. Nhánh [ClassesClient](../CSAT-Learning-Portal/app/admin/classes/page.tsx) đã đọc tham số, cần thử lại khi tắt local.
- **Chỉ local** — Khi bật `NEXT_PUBLIC_CSAT_LOCAL_LESSONS`, định hướng dùng [class-settings](../CSAT-Learning-Portal/scripts/local/class-settings.cjs) với `directions` và `direction`, kiểm tra phiên bản theo mã. Studio dùng chuyển hướng `/admin/oj/studio?tab=templates` của máy thử. Khi tắt, giữ mốc, danh mục và đường đến lớp, ẩn phần chưa được hỗ trợ. Cần API và quyền tương ứng trước khi đưa hai tính năng local sang Portal thật.
- **Danh mục** — [Migration 68](../CSAT-Learning-Portal/database/migrations/20261225_68_courses.sql) có `csat_internal.course_catalog` chỉ dùng nội bộ. Đợt 3 ưu tiên dùng lại qua hàm đọc dành cho Admin, kiểm tra vai trò phía máy chủ và chỉ trả trường cần hiển thị. Nếu cần RPC mới, thêm migration riêng, giữ nguyên migration cũ. Không lấy lớp bất kỳ làm chuẩn, không ghi cứng số buổi, không tự cập nhật khóa đã mở theo kho OJ.
- **CSATOJ** — Giữ nguyên dữ liệu, quyền Studio, bài nộp và contest đã giao. Không khôi phục trình soạn giáo án cũ trên Portal. Không yêu cầu đổi máy chủ OJ cho ba đợt trên.

## 5. Nghiệm thu khi triển khai

| Nhóm | Ca cần qua trên dữ liệu giả |
|---|---|
| Giao diện | Chụp trước/sau ở 1366×768, 390×844 và 320×640, sáng/tối. Thao tác chính nằm trong màn hình đầu với mô tả ngắn. Không cuộn ngang, không che nút khi bật bàn phím. Thử Tab, Esc, trả tiêu điểm và khóa cuộn nền. |
| Định hướng | Thử đủ bảy mã, chưa có mô tả, chỉ khoảng trắng, 4.000 và 4.001 ký tự, nhấn lưu hai lần, mất mạng, hai Admin cùng sửa, hủy xóa. Kiểm tra phụ huynh có hai con, nhiều lớp, lớp cùng mã và khác mã. Xóa mô tả vẫn giữ lộ trình lớp. |
| Mốc | Bỏ trống, bằng nhau, giảm sau khoảng trống, sửa rồi hoàn tác, chuyển khối, lỗi tải, phiên bản cũ. Đọc lại sau lưu. Gia sư và phụ huynh không được ghi. Điểm học viên không đổi. |
| Lớp và kho mẫu | Thử A2 và A2B, mã cũ, lớp trống, quay lại, OJ mất kết nối, thiếu quyền, buổi thiếu BTVN, phiên bản lớp khác danh mục. Khi tắt local không gọi API thử. |

Cập nhật `path_benchmarks.py` và `admin_dialogs.py` vì đang tìm phần tử `details`. Giữ các ca kiểm tra đổi khối và bỏ nháp. Bổ sung kiểm tra liên kết trong `admin_class_workflow.py`, chạy lại `compact_admin_browser.py`, `peer_context.py` và kiểm thử quyền, danh mục, phiên bản trong Portal. Chạy hai lượt `admin_dialogs.py` máy tính và `--mobile` theo [AGENTS.md](../AGENTS.md).

Trước bàn giao mã, kiểm tra TypeScript, lint, kho, kiểm thử Portal và cơ sở dữ liệu, build bật/tắt local và chạy `python -X utf8 scripts/check-portal-merge.py` theo [quy trình ghép](KE_HOACH_MERGE_PORTAL.md). Nếu có lỗi, hoàn tác riêng đợt liên quan, giữ dữ liệu đã lưu và ngừng gọi hàm đọc mới. Không tự ghép, đẩy Git hoặc triển khai.
