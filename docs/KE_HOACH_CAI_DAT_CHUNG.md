# Cài đặt chung · Kế hoạch điều chỉnh Portal Admin

**Đã triển khai ba đợt trên local ngày 27/12/2026.** Xem [kết quả và giới hạn kiểm thử](PROJECT_CONTEXT.md). Giữ đường dẫn `/admin/settings` trong menu tài khoản. Admin vào để sửa cấu hình, kiểm tra đợt nhắc hoặc tra một thư gặp lỗi. Chỉ công việc đầu tiên cần nút lưu cấu hình.

## 1. Bố cục đề xuất

Ví dụ minh họa khi đang sửa tên nút liên hệ trên máy tính.

~~~text
Cài đặt chung
[Cấu hình]    Đợt nhắc    Nhật ký

Liên hệ trung tâm                       Email nhắc việc cuối tháng
Trên hồ sơ học sinh                     Ngày 28 · dự kiến 08 giờ (Việt Nam)
Tên nút                                 [ ] Bật email cuối tháng
[Nhắn CSAT qua Zalo            ]        Email Admin nhận tổng hợp (2/20)
Đường dẫn HTTPS                         [admin@example.org                ]
[https://zalo.me/…             ]        [vanhanh@example.org              ]
Phụ huynh sẽ thấy                       Mỗi dòng một địa chỉ
[Nhắn CSAT qua Zalo]                    Máy chủ chưa đủ cấu hình gửi

Đã sửa liên hệ                          [Bỏ thay đổi]  [Lưu cấu hình]
~~~

| Mục | Nội dung nhìn thấy ngay | Khi cần chi tiết |
|---|---|---|
| **Cấu hình** mặc định | Hai nhóm trường ngang nhau, một hàng nút chung | Xem nút liên hệ theo bản nháp, sửa lỗi ngay tại trường |
| **Đợt nhắc** | Tháng, trạng thái đợt, nút **Xem trước**, cảnh báo nếu thiếu đợt | Xem gia sư và lớp, mở danh sách nhận xét, tạo đợt đủ điều kiện. Xử lý thư chờ ở khu vực riêng, ngoài khung tháng |
| **Nhật ký** | Bộ lọc tháng, trạng thái và người nhận, nút tải lại | Mở một thư để xem số lần thử, lỗi, lịch sử và ghi kết quả đối chiếu |

Trên điện thoại, giữ ba nhãn ngắn trên một hàng. Xếp liên hệ trước email. Hàng nút khi có thay đổi nằm trong tầm tay và chừa khoảng trống cho bàn phím. Danh sách dài chỉ cuộn một vùng. Dùng thành phần Tabs, Dialog, useConfirm và useAlert của Portal. Giữ tiêu điểm, bộ lọc, tháng và nháp khi chuyển mục, mở rồi đóng chi tiết hoặc tải lại nhật ký. Giữ `#email` trỏ đến nhóm email trong Cấu hình.

## 2. Vấn đề đã kiểm tra

Đã mở [trang Cài đặt chung](../CSAT-Learning-Portal/app/admin/settings/page.tsx) trên Edge với tài khoản thử ở cổng 3126. Dữ liệu mẫu chưa có đợt hay thư, máy chủ báo thiếu cấu hình email. Ba API đọc cấu hình, nhật ký và tổng quan trả 200 cho Admin, 403 cho gia sư và phụ huynh. Xem trước trả 200 và giữ nháp liên hệ. Bảng và ba vấn đề dưới đây mô tả phiên bản trước khi sửa.

| Màn hình | Chiều cao trang ban đầu → sau xem trước | Vị trí cạnh dưới nút xem trước tính từ đầu trang |
|---|---:|---:|
| 1366 × 768 | 1.029 → 1.471 px | 932 px |
| 390 × 844 | 1.129 → 1.730 px | 1.032 px |
| 320 × 700 | 1.233 → 1.911 px | 1.092 px |

Không tràn ngang ở ba cỡ đã đo. Biểu mẫu trên máy tính chỉ rộng 672 px. Admin phải cuộn qua phần email để tìm thao tác lưu liên hệ trên màn hình nhỏ và cuộn qua toàn bộ cấu hình để xem trước ở cả ba cỡ.

1. **Có thể thấy hai tháng khác nhau khi xác nhận.** Trong thử nghiệm làm chậm phản hồi giả, Admin đổi từ 12/2026 sang 10/2026 nhưng nút vẫn ghi “Xác nhận tạo đợt 2026-12”. [EmailOperations](../CSAT-Learning-Portal/components/learning/EmailOperations.tsx) dùng tháng đang chọn khi gửi và tháng trên bản xem trước khi đặt nhãn. Thử nghiệm dừng trước xác nhận. Chưa có bằng chứng tạo sai đợt.
2. **Ô chọn tháng dễ khiến Admin hiểu sai phạm vi gửi.** Nút xử lý thư nằm ngay cạnh ô tháng và vẫn bấm được trên máy thử. [API](../CSAT-Learning-Portal/app/api/admin/learning/emails/route.ts) chỉ nhận tháng khi xem trước hoặc tạo đợt. [Bộ xử lý](../CSAT-Learning-Portal/lib/review-email.ts) lấy thư đủ điều kiện ở mọi tháng, tối đa 35 thư mỗi lượt và có thể dừng sớm.
3. **Lưu và tải lại dùng chung thông báo lỗi.** Theo [useLearningSettings](../CSAT-Learning-Portal/components/learning/useLearningSettings.ts), nếu máy chủ đã ghi nhưng đọc lại thất bại, Admin có thể tưởng chưa lưu và gửi lại phiên bản cũ. Nhật ký tải riêng nhưng trạng thái cấu hình gửi lại đi cùng phản hồi nhật ký.

**Sau khi sửa.** Cạnh dưới nút Xem trước trong Đợt nhắc nằm ở 369 px trên máy tính và 411 px ở cả hai cỡ điện thoại. Biểu mẫu trên máy tính vừa chiều cao 768 px. Khi có nháp, hàng nút lưu bám đáy màn hình. Không tràn ngang. Thử đổi nhanh tháng 12 → 10 → 12 và trả bản xem trước đầu tiên muộn, nút tạo đợt chỉ xuất hiện sau khi xem trước lại.

## 3. Luồng thao tác và quy tắc dữ liệu

### Cấu hình

- **Liên hệ trung tâm** áp dụng trên hồ sơ từng con. Tên tối đa 100 ký tự, trống dùng “Liên hệ CSAT”. Đường dẫn phải là HTTPS hợp lệ, để trống sẽ ẩn nút. Xem trước ngay khi gõ, báo rõ nếu sắp ẩn. Dùng chung quy tắc đổi đường dẫn Zalo cũ của [ParentContact](../CSAT-Learning-Portal/app/parents/portal-actions.tsx) và điều kiện hiện của [ParentPortalView](../CSAT-Learning-Portal/components/learning/ParentPortalView.tsx). Không thay liên kết riêng của gia đình, học sinh hay gia sư.
- **Email nội bộ** nhắc gia sư về điểm danh và nhận xét, gửi tổng hợp cho Admin. Phụ huynh đọc nhận xét trên Portal. Giữ mỗi dòng một địa chỉ, bỏ khoảng trắng và dòng rỗng, báo dòng sai hoặc trùng, tối đa 20 địa chỉ. Khi bật phải có ít nhất một email hợp lệ và đủ cấu hình máy chủ. Cho phép tắt khi thiếu cấu hình. Nêu rõ tắt cũng dừng xử lý thư chờ.
- **Một lần lưu cho cả hai nhóm.** So sánh với bản đã tải, báo nhóm đang sửa và chỉ bật Lưu khi có thay đổi hợp lệ. Bỏ thay đổi cần xác nhận nếu có nháp. Dùng [API hiện có](../CSAT-Learning-Portal/app/api/admin/learning/route.ts) và một `revision` chung. Nếu email đang bật nhưng thiếu cấu hình, chỉ rõ lý do chặn lưu, không tự tắt để lưu liên hệ.
- **Xử lý lỗi.** Lỗi tải ban đầu có nút thử lại riêng. Lỗi 422 đưa tới trường cần sửa. Khi hai Admin cùng sửa, lỗi 409 giữ nháp, cho so với bản mới và chọn lại trước khi lưu. Không tự thay phiên bản rồi ghi đè. Nếu ghi thành công nhưng tải lại lỗi, báo “Đã lưu. Chưa tải được bản mới”, cho tải lại và chặn lưu lặp. Nếu mất kết nối lúc ghi, đối chiếu dữ liệu đã lưu trước khi thử lại.

### Đợt nhắc

1. Lấy tháng gợi ý và cảnh báo từ `review_email_overview`. Hiển thị lịch ngày 28 theo giờ Việt Nam. Báo thiếu đợt theo máy chủ từ 09 giờ. Khi email đang tắt, giải thích trạng thái trước khi đề nghị phục hồi. Đợt đã có hiển thị số thư được tiếp nhận, đang chờ, cần kiểm tra và tình trạng tổng hợp Admin.
2. **Xem trước** dùng cấu hình đã lưu, kể cả khi Cấu hình còn nháp. Ghi rõ nguồn này. Hiển thị số gia sư, lớp đang hoạt động, gia sư thiếu email và số lượt học sinh theo lớp cần nhận xét. Một gia sư phụ trách nhiều lớp nhận thư gộp theo gia sư. [Quy tắc hiện tại](../CSAT-Learning-Portal/database/migrations/20261107_37_email_templates_receipts.sql) lấy lớp đang hoạt động tại ngày lập danh sách và lấy nhận xét theo tháng chọn. Không suy ra số thư từ số nhận xét. Cho mở danh sách chi tiết tại chỗ.
3. **Tạo đợt** chỉ khi xem trước còn khớp, email đã bật, máy chủ cho phép, đúng môi trường và chưa có đợt. Giữ khung thời gian từ 08 giờ ngày 28 đến hết tháng hoặc ngày 1–7 cho tháng trước. Đổi tháng, lưu cấu hình hoặc phát hiện danh sách thay đổi thì hủy hiệu lực bản xem trước. Bỏ phản hồi cũ đến muộn, kể cả khi chọn A → B → A. Dùng cùng tháng trên nhãn và yêu cầu, giữ `token` và `request_id` cho cùng lần xác nhận. Chặn bấm lặp. Tạo đợt chỉ lập hàng đợi.
4. **Xử lý thư chờ** nằm riêng dưới tiêu đề “Thư chờ của tất cả các tháng”. Trước khi chạy, xác nhận “Hệ thống có thể gửi tối đa 35 thư đủ điều kiện ở mọi tháng trong lượt này.” Không suy ra số thư sẽ gửi từ bộ lọc nhật ký. Sau xử lý, báo số thư nhà cung cấp tiếp nhận, số lần lỗi và tải lại tổng quan cùng nhật ký. Nếu phản hồi không rõ, kiểm tra lại trước khi thao tác tiếp.
5. **Máy thử chỉ xem trước.** API trả cờ cho biết môi trường cho phép tạo và gửi, tách khỏi `emailConfigured` và `emailOperationsReady`. Không đưa khóa hay giá trị biến môi trường ra trình duyệt. Đủ biến cấu hình chưa chứng minh tên miền đã xác minh. Khi thiếu điều kiện, khóa đúng thao tác và nêu lý do ngay cạnh nút. Giữ kiểm tra quyền, môi trường và điều kiện gửi ở máy chủ.

### Nhật ký

- Nêu rõ giới hạn **100 thư gần nhất**. Lọc trên tập đã tải, giữ lựa chọn khi quay lại. Từ một đợt mở nhật ký đúng tháng. Nếu không có kết quả, ghi “Không tìm thấy trong 100 thư gần nhất” khi đã chạm giới hạn. Tổng quan tối đa 24 đợt lấy từ [hàm tổng quan](../CSAT-Learning-Portal/database/migrations/20260914_19_email_operations.sql). Không cộng số đang chờ với số cần kiểm tra vì một thư lỗi có thể thuộc cả hai nhóm.
- Hiển thị tháng, vai trò, địa chỉ và trạng thái bằng tiếng Việt. “Đã tiếp nhận” chỉ có nghĩa nhà cung cấp nhận yêu cầu. Giữ mã lỗi, lần thử lại dự kiến và lịch sử. Dùng [EmailReconciliation](../CSAT-Learning-Portal/components/learning/EmailReconciliation.tsx) cho thư lỗi, cần kiểm tra hoặc bỏ qua đủ điều kiện, trừ `already_completed`. Giữ kết quả theo dõi, xử lý qua kênh khác hoặc xác nhận với nhà cung cấp. Ghi chú 3–1.000 ký tự. Hai kết quả cuối dừng thử lại, cần nói rõ trước khi lưu. Ghi chú không gửi thêm thư.
- Lỗi từng phần có nút tải lại riêng. Nếu tải nhật ký lỗi, vẫn sửa được cấu hình và giữ nháp. Nếu chưa có nâng cấp công cụ email, chỉ hiện dữ liệu đọc được và hướng dẫn cần thiết. Không hiển thị lỗi tải thành danh sách trống.

## 4. Thứ tự triển khai và nghiệm thu

| Đợt | Việc chính | Điều kiện hoàn thành |
|---|---|---|
| **1. Sửa thao tác dễ nhầm** | Ràng buộc tháng với bản xem trước, tách xử lý mọi tháng, phân biệt quyền gửi và cấu hình, tách lỗi lưu với lỗi tải lại | Mô phỏng phản hồi chậm, hai Admin, lỗi sau ghi thành công, bấm hai lần, môi trường thử. Không hiện xác nhận sai tháng, không gửi khi chỉ xem trước |
| **2. Cấu hình và bố cục** | Chia ba mục, hai cột trên máy tính, giữ một bản nháp và một lần lưu. Xem trước nút liên hệ | Kiểm tra tên trống, 100/101 ký tự, URL trống, HTTP và HTTPS, 0/1/20/21 email. Mở hồ sơ hai con xác nhận đúng nút và liên kết. Đổi mục, hủy và tải lại đúng phạm vi |
| **3. Đợt nhắc và nhật ký** | Thu gọn danh sách, lọc và đối chiếu tại chỗ, hoàn thiện trạng thái trống và lỗi | Thử các mốc ngày 28, ngày 1, 7, 8 và giao năm. Đợt đã có, thiếu email, nhiều lớp, hơn 100 thư, lỗi tải riêng, ba kết quả đối chiếu. Không thay luồng email tư vấn |

**Tiêu chí giao diện** trên 1366 × 768, 390 × 844 và 320 × 700. Chụp trước và sau trên dữ liệu giả. Khi mở Đợt nhắc, thấy tháng và nút Xem trước ngay. Khi mở Cấu hình trên máy tính, thấy hai nhóm và nút lưu với dữ liệu thông thường. Kiểm tra bàn phím, tiêu điểm, URL dài, nút cuối, quay lại, giữ nháp và không cuộn ngang hoặc cuộn nền khi mở hộp thoại.

**Kiểm thử khi triển khai.** Cập nhật `scripts/tests/portal-access.browser.cjs` và `CSATOJ/deploy/csat_v2/qa/compact_admin_browser.py` để chọn đúng mục, giữ kiểm tra nháp và xem trước. Bổ sung ca API và dữ liệu trong `database/tests`, kiểm tra đọc và ghi theo vai trò, dùng nhà cung cấp giả. Chạy TypeScript, lint, kiểm thử liên quan, `admin_dialogs.py` trên máy tính và với `--mobile` ở hai thư mục riêng. Chạy `python -X utf8 scripts/check-portal-merge.py` trước bàn giao mã.

**Phụ thuộc và quay lui.** Portal chịu trách nhiệm giao diện và API, dự kiến chỉ bổ sung cờ khả năng thao tác. Giữ bảng, RPC, mẫu thư, lịch tự động và quyền hiện có. Chưa cần migration hoặc sửa Django OJ. CSATOJ chỉ liên quan kịch bản QA và máy thử local. Không ghép Portal gốc hay triển khai trong kế hoạch này. Có thể hoàn tác giao diện từng đợt mà giữ dữ liệu, nhật ký và kiểm tra phía máy chủ. Không tạo lại đợt hoặc gửi lại thư để quay lui.
