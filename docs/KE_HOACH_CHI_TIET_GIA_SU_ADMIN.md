# Admin Portal · Chi tiết gia sư

Đã triển khai ngày 25/12/2026 trên /admin/tutors/[id] của UPDATE 2 local. Mục 1 ghi hiện trạng trước sửa, số dòng tham chiếu thuộc phiên bản cũ. Mục 5 là tiêu chí kiểm thử. Kết quả thực tế được ghi dưới đây.

## Kết quả thực hiện

| Phần | Đã kiểm chứng |
|---|---|
| Giao diện | TutorDetail dùng khung Classroom.module.css, bảng có nhãn trên điện thoại, năm mục chính và bốn mục con Giảng dạy. Edge kiểm tra 320, 390, 768 và 1360 px. Đã tái hiện nhãn cũ bị cắt ở 390 px và đổi tuần làm sai số giờ từ 6,5 xuống 0. Sau sửa không tràn, giữ giờ tuần hiện tại và giữ tìm kiếm khi quay lại. |
| Điều hướng | Thử Back, Forward, tải lại, tab lạ, account, expertise, view=accounts, ID không có, liên kết lịch và chủ OJ. Học sinh dùng các lớp hiện tại. Chất lượng lọc theo từng loại việc. Thử tên dài, mất kết nối OJ, gia sư ngừng hoạt động, lỗi đọc và thử lại lịch sử. |
| Bàn giao | Chrome hủy rồi xác nhận chuyển một lớp giả. Chỉ sinh một sự kiện đúng hai ID, kiểm tra lại lịch sử hai phía, học sinh và việc của lớp đã chuyển, các buổi hoàn thành, kỳ lương và lớp còn lại. Ca DB bổ sung thất bại trước sửa do thiếu oldTutorId và đạt sau sửa. Nhật ký lớp giữ các sự kiện cũ chưa đủ bằng chứng để quy cho một gia sư. |
| Hồ sơ | Chrome thử đổi email, email trùng, cập nhật ảnh, gỡ ảnh, sửa từ phiên cũ, 23 ca và kiểm tra phần phụ huynh được thấy. Edge thử lịch tuần giữa gia sư, Admin và phụ huynh. Thử bàn phím và trả tiêu điểm sau khi hủy. |
| Portal và OJ | Edge kiểm tra danh sách, xem trước, gia hạn, kết thúc lớp, buổi học, điểm danh và đường dẫn giao contest. assignments_browser kiểm tra xem trước theo dải buổi, chọn contest có sẵn và quyền. VM riêng chạy access_check và studio_check trong giao dịch hoàn tác. Đã thử nộp sai và đúng trên bài mẫu. Sau khi nạp kho mẫu, phiên kiểm tra cuối đồng bộ OJ thành công. |
| Khối lượng | Mô phỏng dữ liệu trả về cho 60 lớp, 1.200 buổi, 24 kỳ. Tổng quan hiển thị 3 lớp, mở khoảng 1,58 giây trên Edge máy này. Hai yêu cầu đọc teaching khi mở ở chế độ dev, giữ nguyên khi chuyển qua lớp, chất lượng, thù lao. Chưa đo tải máy chủ thực. |
| Tự động | 335/335 kiểm thử mã nguồn Portal, 432/432 DB và 6/6 Node QA OJ. Build, TypeScript, lint:strict, check:repo và thử ghép 455 tệp với Portal main 73e4908 đều đạt. Ba lỗi Excel cũ được sửa trong test bằng cách gọi đúng ClassDetail và kiểm tra tệp riêng của gia sư không lộ học phí hoặc phí CSAT. Sửa hai bộ nạp test không nối thêm .ts khi đã có đuôi này. Không sửa nghiệp vụ xuất Excel. |

**Giới hạn.** Máy chủ QA chỉ hỗ trợ xóa tài khoản phụ huynh qua Auth. Trên trình duyệt đã kiểm tra hủy, lỗi, thử lại đúng mã yêu cầu và trở về danh sách bằng phản hồi mô phỏng cho bước xóa gia sư. Kiểm thử API và DB chạy riêng. Chưa chạy xóa xuyên hệ thống với Auth thật, đăng nhập dịch vụ thật hoặc nghiệm thu UI nhánh tắt local. Chưa tích hợp, đẩy Git hay triển khai lên máy chủ.

**Chạy lại.** Dùng máy thử riêng với dữ liệu mẫu gia đình, kho bài mẫu, CSAT_PROFILE_TEST=disposable, QA Portal và OJ. Chạy teaching_browser.py, profile_browser.py, class_week_browser.py và assignments_browser.py trong CSATOJ/deploy/csat_v2/qa theo hướng dẫn từng tệp. Dùng phiên mới cho kịch bản thay đổi dữ liệu. Không chạy các kịch bản ghi trên phiên đang lưu dữ liệu.

## 1. Các vấn đề cần xử lý trước

Đường dẫn mã tính từ CSAT-Learning-Portal. Trang app/admin/tutors/[id]/page.tsx chọn TeacherProfile trong features/classes/components/TeachingAdmin.tsx khi bật NEXT_PUBLIC_CSAT_LOCAL_LESSONS. Nhánh OriginalTutorDetail vẫn phục vụ chế độ còn lại. Đối chiếu cả hai trước khi ghép.

| Ưu tiên | Bằng chứng trong mã | Tình huống và cách xử lý |
|---|---|---|
| 1 | TeachingAdmin.tsx dòng 782–783, scripts/local/teaching.cjs dòng 190 và 608 | Sự kiện chuyển lớp so old với tên. Trùng tên có thể hiện nhầm, đổi tên có thể mất dấu. Ghi ID gia sư cũ theo phân công có hiệu lực khi chuyển, giữ tên để hiển thị. Với bản ghi cũ chỉ gán khi lịch sử lớp xác minh được duy nhất. Nếu mơ hồ, giữ trong nhật ký lớp. Kiểm tra riêng RPC admin_class_history. |
| 2 | teachingModel.ts dòng 230–261 và TeachingAdmin.tsx dòng 717–747 | Tổng việc lấy buổi theo gia sư được ghi trên buổi, bảng lại duyệt lớp hiện tại. Sau bàn giao lớp, một buổi thiếu điểm danh có thể được tính mà không tìm thấy trong bảng. Dựng danh sách từ chính các mục được tính, đánh dấu lớp đã bàn giao, giữ quyền truy cập hiện có. |
| 3 | TeachingAdmin.tsx dòng 557–580 và 664–682 | Số lớp đếm lớp đang dạy, bảng liệt kê từng đợt phân công. Cột vắng và nhận xét còn xét cả lớp từng dạy. Tách hiện tại khỏi lịch sử, ghi rõ phạm vi từng cột. Dùng chung enroll cho danh sách lớp của học sinh. Không suy ra người viết nhận xét từ tên lớp. |
| 4 | TeacherProfile dùng một biến day cho loadTutor và bộ chọn tuần | Đổi sang tuần sau rồi về Tổng quan có thể thấy giờ tuần sau dưới nhãn chung. Cố định chỉ số đầu trang theo tuần hiện tại, chỉ đổi bảng buổi và tổng giờ trong Lịch dạy. Ghi ngày đầu và cuối tuần cạnh số giờ. |
| 5 | TeachingAdmin.tsx dòng 590–638 và 1630–1649 | Tên lặp lại, tám tab ngang, Tổng quan ít thông tin để xử lý. Tab lạ có thể cho phần thân trống. Dùng một tiêu đề, năm mục và quy tắc URL bên dưới. |

## 2. Bố cục đề xuất

Mục tiêu khi mở từ danh sách là biết ngay gia sư có nhận lớp không, đang dạy bao nhiêu và còn việc gì. Giữ khung Admin, cỡ chữ, khoảng cách, viền, màu trạng thái và nút của danh sách Gia sư và chi tiết lớp. Dùng lại thành phần UI có sẵn. Không thêm biểu đồ, nền trang trí hoặc bộ màu riêng.

    ← Gia sư
    Họ tên   [Trạng thái Portal]   [Nhận lớp]        Lịch gia sư   Phân công
    Email · Điện thoại · Liên kết CSATOJ
    Lớp đang dạy    Học sinh    Giờ tuần này (ngày–ngày)    Việc cần kiểm tra
    Tổng quan     Giảng dạy     Hồ sơ     Thù lao     Lịch sử
    Việc cần kiểm tra trong 30 ngày                  Xem chi tiết
    Lớp đang phụ trách                               Xem tất cả

- Chỉ Phân công dùng nút chính. Lịch gia sư mở /admin/schedule?tutor=<id>. Phân biệt trạng thái Portal, ý định nhận lớp và liên kết OJ. Giữ điều kiện active và kiểm tra phía máy chủ. Tạm ngừng nhận không tự động đồng nghĩa khóa tài khoản.
- Chỉ số là liên kết tới đúng danh sách. Một dải bốn cột trên máy tính, 2 × 2 trên điện thoại. Dưới 390 px cho phép xuống dòng, dùng bộ chọn mục nếu thanh tab không đủ chỗ. Bảng dài chuyển thành các hàng có nhãn, không lặp hai bản DOM. Tiền căn phải, ngày theo định dạng Portal.
- Thứ tự bàn phím theo thứ tự đọc. Có tiêu điểm rõ, nhãn văn bản cho trạng thái, trả tiêu điểm về nút mở sau khi đóng hộp thoại. Phân biệt đang tải, chưa có dữ liệu, lỗi có nút thử lại, không có quyền và ID không tồn tại. OJ lỗi không được hiển thị như chưa liên kết.

## 3. Giữ đủ tám điểm vào hiện tại

Giữ nguyên giá trị tab trong URL và menu TutorActions. Chỉ đổi cách nhóm điều hướng. Một nơi khai báo ánh xạ, dùng cho chọn mục, tiêu đề và liên kết. Back, Forward, tải lại và mở trực tiếp phải cho cùng nội dung.

| Mục chính | URL và thao tác |
|---|---|
| Tổng quan | overview hoặc thiếu tab. Ba nhóm việc dẫn tới quality theo loại. Hiện tối đa ba lớp hiện tại dẫn tới trang lớp. Giữ đại học, số buổi hoàn thành và tổng thù lao đã chốt, dẫn tới pay. |
| Giảng dạy | Mặc định classes. Bốn mục con gồm Lớp phụ trách, Học sinh (students), Lịch dạy (schedule), Chất lượng (quality). Chọn mục từ menu danh sách phải mở đúng mục con. |
| Hồ sơ | profile. Dùng TutorProfileEditor, PublicFields, TutorProfileCard và AccountRemovalActions hiện có. Giữ liên hệ, hồ sơ phụ huynh và xem trước, thông tin phân công nội bộ, 23 ca, tài khoản đăng nhập. Xóa hoàn toàn nằm trong phần tài khoản có xác nhận. |
| Thù lao | pay. Tách kỳ chốt có điều chỉnh, tiền đã thanh toán và lịch sử đơn giá theo lớp. Không gọi tổng kỳ chốt là đã trả. Không tính ngược kỳ cũ từ phí mới. |
| Lịch sử | history. Phân biệt lịch sử phân công từ TutorChanges và nhật ký thao tác từ Timeline. Đối chiếu nguồn trước khi gộp bản ghi, không loại hai sự kiện chỉ vì trùng giờ. |

Chuyển account, expertise và view=accounts về profile ngay tại bước đọc URL theo hợp đồng QA hiện tại. Không dựng tab hoặc biểu mẫu cũ. Tab không hợp lệ về overview. Không đổi quy tắc tab trang lớp.

### Chi tiết Giảng dạy

1. Lớp phụ trách mặc định hiển thị mỗi lớp đang dạy một lần. Cho xem sắp nhận và các đợt đã kết thúc kèm lý do. Ngày hết hạn lớp tách khỏi thời điểm bàn giao. Xử lý gia sư quay lại cùng lớp.
2. Học sinh tính một người một lần, liệt kê đủ lớp hiện tại và liên kết hồ sơ. Đối chiếu dữ liệu vắng và nhận xét với Admin Học viên. Ghi rõ nếu là thông tin của lớp, không quy trách nhiệm cho gia sư mới. Phân biệt nháp và công bố.
3. Lịch dạy tách lịch cố định, buổi thực tế theo tuần và ca rảnh hiện tại. Dùng lib/tutor-week.ts, không suy ca rảnh tương lai từ busy hiện tại. Mở buổi bằng lessonPage, giữ session đúng lớp.
4. Chất lượng dùng nguyên quy tắc loadTutor. Một buổi thiếu điểm danh và BTVN là hai việc. Nhận xét tính theo học sinh, không nhân theo lớp. Dẫn tới đúng buổi hoặc tab nhận xét học sinh. Ghi riêng tiến độ toàn lớp và việc trong 30 ngày. Không khôi phục nhận xét từng buổi.

## 4. Trình tự thực hiện và dọn mã

- [x] Ghi ảnh và số liệu trước sửa trên dữ liệu giả. Lập danh sách URL từ menu, lịch, lớp, học sinh và liên kết OJ. Viết ca tái hiện các vấn đề 1–5 trước khi sửa. Đo số yêu cầu và thời gian mở với gia sư nhiều lớp, nhiều kỳ.
- [x] Tách việc sửa nhận diện lịch sử local khỏi thay đổi UI. Xác minh ID theo ngày hiệu lực trong giao dịch. Không đổi nhật ký thật. Kiểm tra quyền đọc và dữ liệu cũ trước khi đưa vào giao diện.
- [x] Sửa phạm vi dữ liệu và điều hướng trong TutorDetail. Tái sử dụng loadTutor, liên kết, biểu mẫu và bộ định dạng. Không thêm truy vấn theo từng dòng. Kiểm tra ảnh hưởng lên danh sách và trang lớp vì dùng chung TeachingAdmin.
- [x] Thay trực tiếp phần hiển thị cũ. Xóa tiêu đề lặp, điều hướng cũ, phép lọc trùng, state, import, CSS, callback và fixture chỉ phục vụ phần đã thay. Rà cả nơi gọi, đường dẫn, API, tài liệu và test. Không giữ bản cũ ẩn bằng CSS hoặc thêm cờ chuyển giao diện.
- [x] Tìm tham chiếu tutors-tree, lưu trữ gia sư, dạy thay theo buổi, nhận xét buổi, tab tài khoản và chuyên môn riêng. Xóa phần chạy thừa nếu còn. Giữ kiểm thử chống tái xuất hiện, chuyển hướng URL có người dùng, migration đã áp dụng và dữ liệu lịch sử. Không xóa Slots của gia hạn lớp hay nhánh Supabase còn phục vụ khi tắt local.
- [ ] Khi ghép Portal, tách rõ PGlite, teaching_events, local_avatars và Auth giả lập. Cần đối chiếu API thật trước khi thay nhánh còn lại. Không đưa SQL Auth local lên dịch vụ thật. Không sửa OJ, GDG hoặc Portal gốc trong đợt UI.

## 5. Ma trận nghiệm thu dự kiến

Dùng DB dùng một lần, OJ thử, phiên Admin, gia sư, phụ huynh và học sinh riêng. Chạy trước và sau trên cùng bộ mẫu. Không thao tác ghi trên máy chủ đang dùng.

| Ca | Thao tác và kết quả bắt buộc |
|---|---|
| 01 | Từ danh sách có bộ lọc mở tên, từng mục menu, URL cũ, tab sai, ID sai, tải lại, Back và Forward. Đúng gia sư, đúng mục, không trống trang. Kiểm tra giữ bộ lọc khi quay lại. |
| 02 | Không lớp, nhiều lớp, học sinh học hai lớp, lớp kết thúc, sắp nhận, nhận lại. Đếm khớp danh sách và mở đúng hồ sơ. Kiểm tra hai gia sư trùng tên và đổi tên sau bàn giao. |
| 03 | Phân công, xem trước, hủy, xác nhận, lịch trùng, tài khoản ngừng, thay đổi ở phiên thứ hai. Hủy hoặc lỗi không ghi. Thành công chỉ ghi một lần, cập nhật danh sách, lịch, quyền và nhật ký. |
| 04 | Đổi tuần qua tháng, buổi hủy, bù, ca chạm biên, chưa khai lịch, bận hết. So với lịch điều phối và trang gia sư. Đổi tab không làm lệch giờ đầu trang. |
| 05 | Buổi thiếu cả hai việc, lớp đã chuyển, nhận xét nháp và công bố, dữ liệu sát mốc 30 ngày. Từng tổng truy ra đủ mục, hoàn tất rồi tải lại phải giảm đúng. |
| 06 | Thêm và sửa liên hệ, email trùng khác hoa thường, bỏ email đã có, hủy, lỗi sau bước Auth, phiên cũ. Kiểm tra hoàn tác, đăng nhập tài khoản thử và lịch sử. Đổi email Portal không đổi chủ OJ. |
| 07 | Hồ sơ trống, ảnh hợp lệ, ảnh lỗi, gỡ ảnh, niên khóa thiếu, lưu lịch và tải lại. So xem trước với phụ huynh đúng lớp. Không lộ liên hệ nội bộ, ca rảnh, thù lao hay nhật ký. Thử truy cập trực tiếp sai vai trò. |
| 08 | Xóa trên bản ghi giả, thử hủy và xác nhận sai trước. Kiểm tra chặn theo ràng buộc, điều hướng sau thành công, luồng khôi phục hiện có ở danh sách và quyền sau thay đổi. |
| 09 | Kỳ chưa chốt, đã chốt có điều chỉnh, trả một phần, thay đơn giá, lỗi tải. So từng dòng với tài chính Admin và gia sư. Không biến lỗi thành số 0. |
| 10 | OJ chưa liên kết, đã liên kết và mất kết nối. Kiểm tra owner, chuyển lớp, quyền cũ và mới theo ngày, quyền thủ công, contest riêng tư, người ngoài, giao bài và nộp bài mẫu. Nếu tắt đồng bộ phải ghi rõ chưa kiểm chứng xuyên hệ thống. |
| 11 | Kiểm tra 320, 390, 768, 1360 px, tên và email dài, bàn phím, đóng bằng Escape, phóng to 200%. Không tràn trang, che nút, mất tiêu điểm hay mất nội dung đang sửa khi báo lỗi. |
| 12 | Hồi quy thêm gia sư, lọc và phân công từ danh sách, gia hạn lớp, điểm danh, nhận xét, học phí, lịch gia sư, hồ sơ phụ huynh và giao contest. Thử cả hai chế độ định tuyến khi có môi trường tương ứng. |

Mở rộng CSATOJ/deploy/csat_v2/qa/teaching_browser.py và profile_browser.py. Đối chiếu access_check.py trên OJ thử. Chạy test DB, test:repo, check:repo, lint:strict, typecheck, build và python -X utf8 scripts/check-portal-merge.py từ thư mục phù hợp. Đo lại lỗi Excel từng được ghi nhận trước khi quy kết hồi quy.

Chỉ nghiệm thu khi không mất thao tác, số liệu đối chiếu khớp, không phát sinh lỗi mới, ca quyền và tài chính đạt. Lưu ảnh, log, số ca đạt, thất bại và chưa chạy riêng. Nếu sai quyền hoặc sai tiền, dừng bàn giao và hoàn tác phần thay đổi tương ứng. Cập nhật PROJECT_CONTEXT.md sau triển khai thực tế.
