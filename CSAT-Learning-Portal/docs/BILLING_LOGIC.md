# Logic học phí và chốt sổ hiện hành

Đối chiếu `app/api/admin/billing/generate/route.ts`, migrations 05–10 và read models. Tài liệu cũ mô tả fallback về giá hiện hành/0 đồng đã được thay thế vì không còn đúng với yêu cầu bảo toàn lịch sử.

## Điểm danh và thù lao từ migration 48

- Buổi đã tạo trước khi áp migration giữ cách tính cũ, kể cả khi điểm danh sau đó. Buổi mới có ngày học từ ngày tạo theo giờ Việt Nam tính học phí khi học sinh có mặt hoặc vắng không phép. Buổi nhập bù cho ngày trước ngày tạo giữ quy tắc cũ. Vắng có phép và chưa rõ lý do đều không tính phí. Lượt vắng có thu phí vẫn được thống kê là vắng.
- Kỳ đã chốt giữ số liệu gốc. Khi cần chỉnh, xem trước thay đổi, kiểm tra lý do vắng, số tiền và ghi đính chính riêng. Kiểm tra cả phần thù lao sau khi điều chỉnh.
- Tại bảng lương đã chốt theo sổ mới, quản trị viên mở dòng gia sư để ghi số tiền đã chi và mã giao dịch. Có thể ghi từng phần. Hệ thống kiểm tra số dư và chống ghi trùng. Sổ chi chỉ ghi nhận khoản đã trả bên ngoài. Nếu đính chính làm giảm thù lao xuống dưới số đã chi, đối soát phần chênh lệch hiển thị trên bảng lương.

Từ migration 52, khi ghi chi nhập ngày thực chi theo giờ Việt Nam và có thể thêm ghi chú tối đa 160 ký tự. Ngày thực chi không được ở tương lai. Khoản cũ thiếu ngày giữ nguyên trạng thái chưa ghi ngày thực chi, không dùng thời điểm nhập sổ để thay thế.

## Gia sư thu học phí từ migration 93

Trong **Thu nhập → Thu học phí**, chọn lớp, kỳ hoặc tìm theo tên và mã HP. Gia sư có thể sao chép lời nhắc để tự gửi cho phụ huynh. Sau khi nhận đủ số tiền còn thiếu, chọn **Đánh dấu đã thu**, đối chiếu tên, lớp, kỳ, mã hóa đơn và số tiền rồi xác nhận. Nếu chỉ nhận một phần, chuyển thông tin cho Admin ghi nhận. Việc thu không thay đổi thù lao.

Chỉ hiển thị hóa đơn đã chốt có dòng đối chiếu, thuộc lớp đang hoạt động và học sinh đang học trong chính lớp gia sư phụ trách. Kiểm tra lại phân công, ghi danh và số dư khi ghi sổ. Khi đã bàn giao lớp, gia sư cũ vẫn xem được lương các buổi mình dạy. Admin phụ trách chốt, điều chỉnh, hoàn và đảo giao dịch. Hồi quy ở `database/tests/tutor-receipts.test.cjs`.

## Luồng xử lý

1. Admin xem báo cáo bằng RPC, kiểm tra dữ liệu/đơn giá và các trường hợp cần đối soát.
2. Khi chốt: API nhận khoảng ngày, nhãn kỳ, preview token, request ID và danh sách xác nhận học phí bằng 0; gọi `close_billing_period` trong transaction.
3. Database kiểm tra quyền, bản xem trước còn hợp lệ, yêu cầu trùng và điều kiện buổi học; lưu kỳ, buổi và các dòng học phí trước khi trả kết quả.
4. Thu/hoàn là sự kiện ghi nhận giao dịch bên ngoài, không tự chuyển tiền. Điều chỉnh có lý do và audit; giữ chứng từ/điểm danh gốc.

Migration 38 dùng chung quan hệ phân quyền cho danh sách và ghi nhận thu: hóa đơn có thể liên kết qua dòng chốt gốc hoặc khoản đính chính (kể cả học sinh ban đầu vắng/chưa có hóa đơn). Tất cả dòng liên quan phải khớp học sinh, lớp và kỳ của chứng từ, gia sư vẫn phải đang phụ trách lớp. Giữ kiểm expected balance, request ID, khóa giao dịch và khả năng retry. RPC và 19 CHECK trên cột tiền từ chối NaN/Infinity, giữ phí bằng 0, snapshot NULL và dấu âm hợp lệ của các khoản điều chỉnh/hoàn.

## Các điều không được thay đổi tùy tiện

- Giá/gia sư lấy từ snapshot hoặc nguồn lịch sử đã xác minh, không lấy giá hôm nay áp ngược vào lịch sử. Thiếu giá cần đối soát; không đổi thành 0 để chốt được.
- Học sinh đã nghỉ vẫn có thể có buổi đã học cần tính phí. Không lọc bỏ lịch sử theo trạng thái active hiện tại.
- Buổi đủ điều kiện chốt mà tất cả học sinh vắng vẫn được đánh dấu kỳ để không lặp trong lần xem sau.
- Phiên bản dữ liệu thay đổi sau preview phải yêu cầu tải lại; request ID bảo vệ gửi trùng, không bỏ token/lock cho tiện.
- Buổi/kỳ đã chốt không sửa trực tiếp. Dùng luồng đính chính/điều chỉnh; các kỳ lịch sử chưa đủ căn cứ cần xử lý riêng.
- Ngoại lệ admin **Xóa hoàn toàn học sinh** theo [quyết định 06/11](DECISIONS.md#lưu-trữ-và-xóa-hoàn-toàn--quyết-định-06112026) xóa cả chứng từ/giao dịch riêng, cập nhật tổng buổi từ các dòng snapshot còn lại và có thể đổi báo cáo kỳ cũ. RPC chỉ cho phép dọn đúng phạm vi operation; giữ kỳ/buổi dùng chung và chứng từ của học sinh khác. Xóa gia sư giữ số tiền dùng chung, gỡ danh tính và hiện “Gia sư đã xóa”.
- Phụ huynh phải phân biệt tạm tính, đã chốt, thanh toán ròng, còn đóng và dư/cần hoàn. Thiếu dữ liệu là null, không phải 0 đồng.

## Giao diện điểm danh và ngày kế toán

- Kỳ mặc định và ngày nghiệp vụ theo `Asia/Ho_Chi_Minh`, không theo múi giờ trình duyệt; admin vẫn chọn được khoảng ngày.
- Giữ trạng thái/ghi chú đã lưu và học sinh đã nghỉ trong lịch sử. Chưa có dòng ghi nhận thì hiển thị **Chưa điểm danh**, không tự chọn Có mặt hoặc tạo dòng database.
- Chỉ gửi dòng đã chọn Có mặt/Vắng mặt. Có ghi chú nhưng thiếu trạng thái phải hoàn thiện trước lưu. Dữ liệu tải thiếu thì khóa lưu và cho tải lại; phản hồi buổi cũ không ghi đè buổi mới.
- Nút **Lưu điểm danh** khóa gửi lặp, giải phóng busy khi lỗi và giữ bản nhập. Quyền/roster/giá vẫn do API/RPC kiểm; buổi đã chốt đi qua đính chính, không tự mở lại kỳ.

Kiểm giao tháng/năm/năm nhuận, múi giờ khác nhau, tải/gửi lỗi, phản hồi muộn, gửi một phần và kỳ đã chốt bằng fixture; không sửa điểm danh production để kiểm UI.

## Nguồn mã và kiểm thử

- Nền kế toán và giới hạn lịch sử: [ACCOUNTING_UPGRADE.md](../database/ACCOUNTING_UPGRADE.md); ngoại lệ Xóa hoàn toàn từ 35 theo DECISIONS.
- Trang chốt sổ dùng [màn hình học phí](../features/billing/components/BillingPageClient.tsx). API báo cáo admin và lương gia sư dùng chung [cách tổng hợp báo cáo](../features/billing/report.ts).
- Trang học phí và hồ sơ học sinh của admin ghi giao dịch qua [API thanh toán admin](../app/api/admin/billing/payments/route.ts). Cổng gia sư ghi nhận đủ dư nợ dương theo phân công qua [API thu tiền gia sư](../app/api/tutor/payments/route.ts).
- Trang buổi học và màn đối soát dùng chung [dữ liệu biểu mẫu điểm danh](../features/attendance/form.ts) rồi gửi [API điểm danh](../app/api/attendance/route.ts). RPC xác định đơn giá tại ngày học.
- SQL: migration 06/08/09 và các migration bổ sung sau đó; 21 thêm phí từng buổi cho RPC phụ huynh.
- Test: `database/tests/accounting.test.cjs`, `class-workflows.test.cjs`, `postgres-concurrency.test.cjs`, `parent-email-completion.test.cjs`.

Đối soát production chứa thông tin học phí/hồ sơ phải lưu hành nội bộ theo [SECURITY.md](../.github/SECURITY.md), không đính vào PR.
