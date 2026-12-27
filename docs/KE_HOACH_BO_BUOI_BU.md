# Kế hoạch bỏ buổi bù trong CSAT UPDATE 2

**Đã triển khai trong mã local ngày 26/12/2026.** Kết quả và phạm vi tương thích dữ liệu cũ được ghi trong [ngữ cảnh dự án](PROJECT_CONTEXT.md). Phạm vi gồm Portal trong kho gộp, máy chủ local và công cụ gia đình đi kèm CSATOJ. Không sửa GDG, Portal gốc hoặc dữ liệu thật.

## Trải nghiệm sau thay đổi

| Tình huống | Cách xử lý |
|---|---|
| Chỉ đổi giờ hoặc ngày | Sửa lịch buổi hiện có. Giữ mã buổi và các liên kết. |
| Hủy buổi | Nhập lý do và xác nhận như hiện tại. Kết thúc tại đây, không sinh việc chờ xếp bù. |
| Học sinh vắng | Điểm danh và áp dụng quy định phí vắng hiện hành. Không tạo nghĩa vụ học bù. |
| Gia sư muốn dạy thêm | Vào lịch lớp, chọn ngày và giờ, bấm **Tạo buổi lẻ**. Dùng quyền, danh sách lớp theo ngày, kiểm tra trùng lịch, điểm danh và tính phí thông thường. |
| Muốn bù riêng hoặc ghép sang lớp khác | Bỏ cả hai lựa chọn trong luồng xếp bù. Không thêm bộ chọn học sinh, lớp nhận, buổi gốc hoặc mức phí riêng vào buổi lẻ. |

**Hệ quả cần biết** — Buổi lẻ là buổi độc lập của lớp. Nếu một học sinh đã chịu phí vắng, hệ thống không tự miễn phí buổi lẻ tiếp theo. Khi tạo, hiển thị một dòng ngắn về phạm vi cả lớp và cách tính phí. Nếu cần điều chỉnh phí, dùng nghiệp vụ đối soát hiện có theo đúng quyền. Không tự ghép hai buổi dựa trên ngày, tên hoặc nội dung.

## Thứ tự triển khai

### 1. Chốt dữ liệu cũ trước khi gỡ

- Trên bản sao thử nghiệm, thống kê theo lớp, trạng thái và kỳ khóa. Đối chiếu sessions, csat_internal.makeups, lesson_guests, điểm danh, học phí, phí CSAT, thù lao và contest. Bao gồm chuỗi hủy rồi xếp lại, học ghép, buổi riêng và buổi đã có điểm danh. Lưu mốc đối chiếu và bản khôi phục ngoài Git.
- Buổi đã dạy, hủy hoặc khóa giữ nguyên mã, danh sách, tiền, lịch sử thao tác, nội dung và liên kết OJ. Không tính lại kỳ cũ. Giữ kiểm tra chống thu trùng cho giao dịch cũ còn được phép điều chỉnh.
- Với buổi sắp tới, chỉ chuyển sang buổi thường tại chỗ nếu danh sách, quyền, mức phí và liên kết đều tương đương. Buổi riêng, ghép hoặc có miễn phí cần đối soát từng trường hợp. Ưu tiên giữ lịch đã hẹn đến khi hoàn thành bằng dữ liệu cũ, chặn tạo liên kết mới. Không tự hủy, mở rộng ra cả lớp hoặc ghi danh khách vào lớp.
- Nếu không có bản ghi phụ thuộc thì bỏ ngay phần tương thích. Nếu còn, cô lập phần đọc và kiểm tra lịch sử. Chỉ gỡ bảng, hàm, trigger và quyền ngoại lệ khi đã chứng minh không còn phụ thuộc hoặc đã bảo toàn lịch sử ở dữ liệu chuẩn. Không để khởi động lại tự tạo cấu trúc đã gỡ.

### 2. Đóng đường tạo và dọn giao diện trong cùng bản phát hành

Các đường dẫn dưới đây tính từ CSAT-Learning-Portal trừ khi ghi rõ.

| Khu vực | Việc phải làm |
|---|---|
| Gia sư | Trong ClassScheduleSection, bỏ nút và hộp chọn buổi gốc. Thống nhất nhãn **Tạo buổi lẻ** ở local và Portal. Giữ changeClass('add_sessions') qua /api/tutor/classes, tạo hàng loạt, lịch cố định, sửa và hủy. |
| Admin | Rà TeachingAdmin, CalendarDesk, AdminLesson, deskModel, teachingModel và CSS. Bỏ lối tắt, số đếm, danh sách Cần xếp bù, trạng thái extra dành cho bù, liên kết hai chiều, gợi ý sau hủy, biểu mẫu chọn người, ghép lớp, phí, nội dung và xem trước riêng. URL cũ có view/action=makeup mở lịch bình thường, không tự bật thao tác khác. |
| API và local | Gỡ /api/tutor/makeup sau khi kiểm tra nơi gọi. Trong scripts/local/coordination.cjs, chặn cả makeup và join ở đọc lựa chọn, xem trước, xác nhận, gửi lại yêu cầu cũ và ghi lịch. Giữ move, cancel, kiểm tra quyền, xung đột và đồng bộ OJ cho nghiệp vụ còn lại. |
| Danh sách và vận hành | Dọn markMakeups, makeupStudents, cảnh báo buổi hủy chưa bù và dữ liệu trả về trong roster, teaching, student-admin. Kiểm tra session_roster và take_attendance_safe để khách cũ chỉ có quyền đúng buổi. Không làm mất kiểm tra trùng lịch hoặc danh sách theo ngày. |
| Tài chính | Rà journal, operations, funds, reports và giao diện billing. Bỏ nhãn, bộ đếm, cột xuất và cảnh báo riêng cho bù/ghép. Vẫn tính đủ giao dịch lịch sử trong tổng chung, giữ đối soát trùng phí cũ đến khi an toàn. |

### 3. Dọn luồng học tập và phụ huynh

- Bỏ đánh dấu giao phần bù và hoàn thành theo buổi vắng trong CSATOJ/deploy/csat_v2/qa/family-staff.html và family.cjs. Chặn ghi cờ cũ, ngừng đưa trạng thái này vào đánh giá mới.
- Rà companion-local, companion, companion-cards, ParentPortalView, ParentAttendance và attendance-labels. Bỏ thẻ nhắc và khen học bù, không để cờ cũ che nhận xét vắng. Giữ mã các thẻ khác, làm mới bộ nhớ đệm và bảo toàn nhận xét đã phát hành.
- Rà lời gợi ý trong contest-feedback, tài liệu nhận xét và assignments.html. Giữ nộp bài muộn, chữa bài, ôn tập. Trong CourseProgress đổi “Yêu cầu dạy bù” thành “Không duyệt bỏ qua” vì thao tác reject xử lý đề nghị bỏ qua kiến thức. Giữ quyền duyệt và tiến trình.
- Cập nhật tài liệu vận hành, PROJECT_CONTEXT, dữ liệu mẫu và kiểm thử. Phân biệt nội dung lịch sử với hướng dẫn đang dùng.

## Nghiệm thu trước khi bàn giao

1. **Gia sư** thử hủy rồi tạo buổi lẻ, điểm danh vắng rồi tạo buổi mới, đổi lịch, tạo hàng loạt, trùng giờ, sai lớp, kỳ khóa và bấm hai lần. Kiểm tra danh sách khi học sinh vào hoặc rời lớp giữa hai ngày.
2. **Admin** thử từ lịch tổng, chi tiết lớp và buổi học, kết thúc lớp, liên kết cũ và trình duyệt giữ biểu mẫu cũ. Gọi trực tiếp cả hai loại yêu cầu cũ phải bị từ chối, không tạo lịch, ghi phí hoặc cấp quyền OJ.
3. **Phụ huynh và OJ** kiểm tra đúng con, đúng lớp, không còn thẻ bù mới. Contest, bài nộp, quyền thành viên và nhận xét đã phát hành không thay đổi ngoài phạm vi.
4. **Dữ liệu** thử máy trắng và nâng cấp bản giả có lịch cũ, khởi động lại và chạy chuyển đổi lần hai. Đối chiếu từng học sinh, buổi, lớp và kỳ cùng tổng tiền, thù lao, bản xuất, quyền xem và lịch sử. Nếu lệch, dừng chuyển đổi và khôi phục bản thử trước khi tiếp tục.
5. **Hồi quy** cập nhật api-permissions, coordination-local, teaching-local, companion, growth và các bộ QA coordination_browser, unified, admin_dialogs. Chạy test repo, test DB, typecheck, lint, build, kiểm thử trình duyệt 1366×768, 390×844 và 320 px. Thử hủy, quay lại, giữ bộ lọc và bản nháp. Chạy python -X utf8 scripts/check-portal-merge.py từ gốc kho.
6. **Điều kiện đóng** tìm lại makeup, makeups, lesson_guests, join trong điều phối, extra trong lịch và các nhãn tiếng Việt. Mọi tham chiếu còn lại phải thuộc lịch sử, kiểm thử chặn luồng cũ hoặc nghiệp vụ độc lập. Ghi rõ số buổi còn phụ thuộc trước khi tuyên bố đã gỡ toàn bộ.
