# Kế hoạch hoàn thiện Hồ sơ của tôi · Gia sư

Phạm vi CSAT-UPDATE-2, Portal local tại /tutor/profile. Đây là kế hoạch triển khai và nghiệm thu. Chưa sửa ứng dụng, dữ liệu hay OJ.

## 1. Luồng sử dụng và quyền

Dùng cùng biểu mẫu và bản xem trước cho Gia sư và Admin. Giữ ảnh đại diện và thông tin học tập. Hiểu “chỉ bao gồm thành tích” là chỉ có một vùng nội dung tự viết, gộp chứng chỉ vào thành tích. Phụ huynh tiếp tục xem hồ sơ theo lớp. Mặc định không công bố thông tin dùng để phân công.

| Nhóm | Gia sư | Admin | Phụ huynh đúng lớp |
|---|---|---|---|
| Họ tên, email, điện thoại | Chỉ đọc, ghi nhỏ “Liên hệ admin để thay đổi thông tin này” | Sửa theo luồng quản lý hiện có, giữ giới hạn email đăng nhập | Chỉ họ tên |
| Ảnh | Giữ, đổi, gỡ | Như gia sư | Xem |
| THPT, niên khóa, đại học, ngành | Sửa | Sửa | Xem phần đã khai |
| Thành tích | Sửa, xuống dòng theo từng thành tích | Sửa | Xem |
| Ngôn ngữ, Có thể dạy | Chọn nhiều, bỏ chọn | Cùng bộ lựa chọn | Ẩn |
| Nhận lớp, lịch rảnh | Bật/tắt, thêm/sửa/xóa giờ | Cùng dữ liệu | Ẩn |

1. Đầu trang hiển thị ảnh, danh tính và liên hệ. Tách rõ “Thông tin phụ huynh nhìn thấy” và “Thông tin phân công lớp”. Nút xem trước dùng đúng thẻ phụ huynh. Trên điện thoại xếp một cột, nút lưu không che dòng cuối.
2. Trường THPT cho chọn THPT chuyên Phan Bội Châu hoặc Trường khác. Khi chọn khác, nhập tên, cắt khoảng trắng, không lưu chữ “Khác”. Cho để trống nếu chưa khai. Niên khóa tùy chọn gồm năm vào và năm kết thúc, ví dụ 2020–2023. Kiểm tra đủ hai năm nếu nhập, năm kết thúc lớn hơn năm vào, cho phép năm dự kiến. Không mặc định mọi gia sư là cựu học sinh chuyên Tin.
3. Tái dùng nhóm ô chọn C++ / Python / Scratch và Tỉnh / Dự tuyển / Quốc gia. Lịch theo thứ và giờ địa phương của Portal, cho nhiều ca cùng ngày. Chặn giờ đảo, trùng, chồng lấn, cho phép hai ca liền kề. Tắt nhận lớp giữ lịch, không hủy lớp đã nhận. Giữ trạng thái chưa khai riêng với tạm ngừng.
4. Lưu trực tiếp, không có yêu cầu duyệt. Sau lưu hiển thị kết quả từ máy chủ. Báo lỗi ngay tại trường, giữ bản nháp khi lỗi, cảnh báo khi rời trang. Khi hai người cùng sửa, cho đối chiếu thay đổi trước khi lưu lại.

## 2. Trình tự thay đổi

### A. Ghi nhận hiện trạng và chuẩn bị dữ liệu

- Kiểm tra dịch vụ 3126 và nguồn dữ liệu trước khi chạy thử. Dùng bản thử riêng với Admin, hai gia sư, hai gia đình, hai lớp trùng tên nhưng khác ID, một gia đình nhiều lớp. Ghi số lớp, buổi, tài khoản, quyền OJ và trạng thái liên kết ban đầu.
- Lần theo app/tutor/profile/page.tsx, hai API profile, lib/tutor-profile-api.ts, lib/tutor-profile.ts và các migration 22, 31. Kiểm tra định nghĩa SQL thực tế sau tất cả migration, cả luồng khởi tạo PGlite trong QA. Kiểm kê hồ sơ trống, ảnh, trường mặc định, văn bản tự do, chứng chỉ, giá trị phân công cũ.
- scripts/local/teaching.cjs tạo csat_internal.teacher_cards và ghi đè body. Đối chiếu tên/email với tài khoản, điện thoại với hồ sơ nội bộ. Loại bỏ bản sao danh tính có thể hiển thị sai. Giữ luồng Admin tạo tài khoản mẫu và sửa liên hệ.

### B. Thống nhất dữ liệu và phân quyền

- Thêm migration kế tiếp chưa dùng. Giữ tutor_public_profiles cho ảnh, trường, niên khóa, đại học, ngành, thành tích. Dùng một bảng nội bộ theo tutor_id cho lựa chọn dạy, trạng thái nhận lớp và lịch, chuyển dữ liệu từ teacher_cards một lần. Chuyển cả bộ đọc/ghi Admin sang cùng nguồn. Không để bảng do script local tạo trở thành điều kiện chạy trên Portal gốc.
- Chuyển giá trị nhận diện chắc chắn. Không tự gán “HSG” thành “Tỉnh”, không suy ra trường đã học từ giá trị mặc định. Với dữ liệu mơ hồ, lập danh sách đối soát ngoài Git, xử lý trước khi bỏ trường cũ. Nối chứng chỉ vào thành tích, bỏ dòng trùng, kiểm tra độ dài, không cắt mất nội dung. Không chuyển lời giới thiệu thành thành tích.
- Cập nhật RPC, schema và hai API. Gia sư đang hoạt động lấy tutor_id từ phiên, từ chối ID người khác, tên, liên hệ, quyền, trạng thái tài khoản và trường lạ kể cả khi gửi thẳng. Kiểm tra quyền tại SQL, không mở API teaching của Admin cho Gia sư. Dùng cùng quy tắc kiểm tra lựa chọn, thời gian và giới hạn số ca ở cả hai phía.
- Lưu các nhóm đã đổi trong một giao dịch, so phiên bản từng nhóm. Admin đổi điện thoại không được ghi lại lịch cũ. Cùng sửa lịch thì báo xung đột. Giữ cơ chế đăng ký và dọn ảnh, không xóa ảnh đang dùng khi lỗi hoặc mất phản hồi. Ghi lịch sử người sửa và thời điểm, không thêm hàng chờ duyệt.
- Phụ huynh chỉ nhận các trường được phép từ truy vấn máy chủ. Kiểm tra liên kết phụ huynh – học viên – lớp – gia sư theo chính sách hiện hành, lọc theo ID lớp đang chọn trước khi gộp gia sư. Không gửi dữ liệu nội bộ xuống trình duyệt rồi chỉ ẩn bằng CSS.

### C. Đồng bộ giao diện và dọn mã

- Tách phần lựa chọn và lịch từ TeachingForm.tsx, teachingModel.ts thành phần dùng chung với TutorProfileEditor.tsx. Giữ Slots cho các nghiệp vụ lớp khác và kiểm tra nơi gọi trước khi đổi. TeachingAdmin.tsx dùng dữ liệu mới cho chi tiết, tìm kiếm, xếp lịch và lịch sử. Không để hai nơi cùng sửa một trường qua hai bộ quy tắc.
- Cập nhật TutorProfileCard.tsx, ParentTutors.tsx, ParentPortalView.tsx, lib/parent-learning.ts và truy vấn cấp dữ liệu. Xóa mục giới thiệu, nội dung mẫu, gợi ý viết, trường chứng chỉ riêng và thông tin nền cũ. Ẩn dòng trống. Làm mới khi tải lại hoặc quay về trang sau khi lưu, không dùng dữ liệu của tài khoản trước.
- Sau đối soát, bỏ cột, mặc định, khóa JSON, RPC cũ, quyền thừa, kiểu dữ liệu, nhánh tương thích, bản mẫu, selector và test lỗi thời. Kiểm tra cả level, audience và programs cũ trong hồ sơ phân công. Giữ migration lịch sử đã áp dụng và nhật ký cần bảo toàn. Không sửa nội dung marketing, hồ sơ học sinh hay trường cùng tên ngoài phạm vi.
- Kiểm tra khởi tạo mới và nâng cấp từ bản cũ đều cho cùng schema. Trước khi xóa dữ liệu thực cần có bản sao riêng và thử khôi phục. Nếu đối soát lệch, dừng bước xóa, khôi phục bản thử và sửa migration.

## 3. Ma trận nghiệm thu

| Luồng | Thao tác và kết quả cần đạt |
|---|---|
| Gia sư → Admin | Thử đủ 64 tổ hợp lựa chọn, bỏ hết, đổi nhận lớp, thêm/sửa/xóa ca, tải lại. Danh sách, bộ lọc, xếp lịch và hồ sơ Admin khớp, không cần duyệt. |
| Admin → Gia sư | Tạo mới, sửa từng nhóm, đổi liên hệ, làm mới phiên gia sư. Không mất thông tin nhóm khác. Kiểm tra cả gia sư chưa liên kết và đã liên kết. |
| Hai người sửa | Mở hai phiên, lưu khác nhóm rồi cùng nhóm, nhấn lưu hai lần và giả lập mất mạng. Không ghi đè âm thầm, nhân đôi lịch hoặc mất ảnh. |
| Gia sư → Phụ huynh | Đổi trường, niên khóa, thành tích, ảnh rồi đổi lớp, học viên, gia đình, chuyển gia sư. So thẻ với xem trước, kiểm tra cả JSON trả về và sau tải lại. |
| Quyền | Thử phiên hết hạn, gia sư ngừng hoạt động, sửa chéo, sửa tên/liên hệ qua API và RPC, phụ huynh ngoài lớp. Phải từ chối và dữ liệu không đổi. |
| Dữ liệu biên | Hồ sơ rỗng, tên trường dài, năm thiếu/đảo, tiếng Việt, thành tích dài và ký tự HTML, ảnh sai định dạng/quá 3 MB, ca thứ hai và chủ nhật, giờ trùng, hết chỗ. |
| Giao diện | Chrome 1360, 390 và 320 px, bàn phím, nhãn đọc màn hình, trạng thái tải/lỗi, đổi trường qua lại, xem trước, hủy và lưu. Không tràn ngang hoặc che nút. |
| Portal và OJ | Chạy lại thêm/sửa gia sư, phân công, đổi gia sư, lịch lớp, điểm danh, nhận xét, học phí, lương. So tài khoản OJ, thành viên tổ chức, quyền xem contest riêng, bài nộp trước/sau. Không thay quyền OJ khi chỉ sửa hồ sơ. |

## 4. Kiểm tra và bàn giao

- Cập nhật database/tests/tutor-profile-api.test.cjs, tutor-profiles.test.cjs, teaching-local.test.cjs, kiểm thử quyền, đồng thời và phụ huynh. Cập nhật scripts/check-tutor-profile-ui.cjs và CSATOJ/deploy/csat_v2/qa/teaching_browser.py vì đang tìm #tutor-introduction. Kiểm tra các kịch bản khác dùng selector cũ.
- Chạy TypeScript, ESLint, bộ kiểm thử Portal liên quan, Chrome với ba phiên đăng nhập riêng và OJ thử nghiệm. Chạy python -X utf8 scripts/check-portal-merge.py ở gốc kho. Rà lại mã bằng Ponytail Review.
- Đối chiếu danh sách trường đã bỏ trên schema hiện hành, phản hồi API và giao diện. Ghi số kiểm thử đạt, lỗi, phần chưa chạy và phụ thuộc local vào docs/PROJECT_CONTEXT.md. Không đẩy Git, ghép Portal gốc hay triển khai khi chưa được giao.
