# Kế hoạch UI/UX · Admin Gia sư

**Đã triển khai local.** Kết quả kiểm thử ghi trong PROJECT_CONTEXT.md. Phạm vi là danh sách /admin/tutors trong CSAT UPDATE 2. Đồng bộ bố cục và cách tương tác với Học viên. Giữ nguyên quy tắc phân công, quyền truy cập, tài khoản và dữ liệu.

## 1. Bố cục đề xuất

```
Gia sư                                      [Quản lý ▾] [+ Thêm gia sư]

[Tất cả 24]   Chưa có lớp 4   1–2 lớp 14   Từ 3 lớp 6
[Tìm tên, liên hệ, tài khoản OJ…] [Nhận lớp ▾] [Lớp ▾] [Xóa bộ lọc]
[Tìm gia sư phù hợp để phân công ▾]

14 gia sư · Tuần từ 21/12                         [Đang nhận thêm lớp 9]
Gia sư       Chuyên môn       Khối lượng dạy       Lịch rảnh       Cần kiểm tra       Thao tác
Tên          C++, Python      2 lớp · 8 học viên   T3, T5 buổi tối    2 việc      Phân công  ⋯
Tên OJ       THCS             4 buổi · 6 giờ       +2 khung giờ
```

Số liệu minh họa. Trên máy tính dùng cùng chiều rộng khung, phông chữ, khoảng cách, màu, nút và đường phân cách với danh sách Học viên. Đưa thanh lọc vào đầu khung trắng. Giữ một nút chính Thêm gia sư. Quản lý mở hai đường dẫn Quản lý tài khoản và Đã lưu trữ. Hai màn hình này hiện dùng TutorsClient, giữ nguyên chức năng và giao diện riêng trong đợt này. Không áp dụng quyết định bỏ lưu trữ học viên cho gia sư.

## 2. Thanh lọc và tìm kiếm

- Thay bốn thẻ lớn và ô chọn Số lớp bằng một thanh cao khoảng 40 px. Tất cả, Chưa có lớp, 1–2 lớp và Từ 3 lớp dùng đúng r.rooms.length theo ngày đang xem. Mỗi gia sư thuộc đúng một nhóm. Tổng ba nhóm bằng Tất cả. Bấm Tất cả chỉ bỏ điều kiện số lớp.
- Đang dạy được thể hiện bằng tổng hai nhóm có lớp. Giữ số đang dạy trong dòng tóm tắt khi xem toàn bộ. Nhận thêm lớp có thể trùng với bất kỳ nhóm nào nên đặt riêng trong bộ lọc Nhận lớp, không cộng vào tổng. Hiển thị số lượng bên cạnh từng lựa chọn. Nút tắt Đang nhận thêm lớp trên dòng kết quả dùng chung giá trị với bộ lọc, bấm lần nữa để bỏ.
- Bộ lọc Nhận lớp gồm Tất cả, Nhận thêm lớp, Tạm ngừng nhận, Chưa khai báo và Chưa hoạt động, lấy từ role(t). Danh sách ngắn dùng menu đồng bộ với Portal. Giữ ý nghĩa riêng giữa ngừng nhận lớp và tài khoản chưa hoạt động.
- Ô tìm chung hỗ trợ tên, email, số điện thoại, tài khoản OJ, chữ có dấu hoặc không dấu. Lọc ngay khi gõ. Bộ lọc Lớp mở bảng tìm kiếm như Học viên. Dùng ID lớp, phân biệt tên trùng bằng chương trình hoặc mã. Đối chiếu với các lớp phụ trách tại ngày chọn, không tìm theo tên gia sư.
- Các điều kiện kết hợp đồng thời. Giữ nguyên số trên thanh theo toàn bộ danh sách tại ngày chọn. Dòng kết quả luôn ghi số người khớp. Nếu chọn một lớp khi đang lọc Chưa có lớp, hiển thị gợi ý bỏ điều kiện mâu thuẫn. Không tự thay đổi lựa chọn.
- Xóa bộ lọc đưa tất cả tiêu chí về mặc định, ngày về hôm nay. Đặt lại tiêu chí trong phần phân công chỉ xóa chuyên môn, ngày, khung giờ và tùy chọn khớp. Khi không có kết quả hiển thị lý do và nút đặt lại.

## 3. Tìm gia sư để phân công

1. Mặc định thu gọn, một dòng có biểu tượng lịch. Mở ngay dưới hàng tìm kiếm, không chuyển trang. Hiển thị tóm tắt tiêu chí đã nhập khi đóng lại.
2. Giữ ô chuyên môn hoặc chương trình, ngày bắt đầu, nhiều khung giờ theo thứ và tùy chọn chỉ hiện gia sư phù hợp. Giữ nhập tự do để không mất khả năng tìm các từ khóa như C++, Python, HSG.
3. Dùng nhãn chữ Phù hợp, Trùng lịch kèm thứ, Ngoài lịch rảnh hoặc Chưa khai báo. Không coi thiếu dữ liệu là rảnh. Khi có tiêu chí, ưu tiên hiện kết quả đối chiếu trước danh sách giờ rảnh.
4. Giữ thuật toán xếp hạng hiện hành, xét nhận lớp, trùng giờ, chuyên môn, lịch rảnh và số giờ dạy. Không để việc đổi giao diện làm thay đổi thứ tự ứng viên. Giữ riêng dữ liệu tuần và số việc cần kiểm tra trong 30 ngày.
5. Nút Phân công luôn thấy trên máy tính vì đây là thao tác chính. Truyền đúng ID gia sư và ngày đã chọn. Giữ điều kiện khóa khi chưa hoạt động, ngày thiếu hoặc đã qua, giờ không hợp lệ. Nêu lý do bằng chữ. Mở biểu mẫu hiện có, không ghi dữ liệu khi bấm nút.

## 4. Danh sách và thao tác

| Vị trí | Cách hiển thị |
|---|---|
| Gia sư | Tên mở hồ sơ, nhãn nhận lớp, liên kết CSATOJ như hiện tại |
| Chuyên môn | Tối đa hai dòng, mở rộng tại chỗ để xem đầy đủ chuyên môn, chương trình, trình độ và đối tượng |
| Khối lượng dạy | Dòng một ghi số lớp và học viên, dòng hai ghi số buổi và giờ trong tuần. Giữ cách đếm học viên hiện hành |
| Lịch rảnh | Hiện hai khung đầu với giờ cụ thể, bấm +N khung giờ để xem tất cả, có thể thu gọn |
| Cần kiểm tra | Số việc mở đúng thẻ Chất lượng. Nếu bằng 0 dùng màu trung tính |
| Thao tác | Phân công và nút ⋯ có nhãn kèm tên gia sư |

Menu ⋯ gồm Sửa hồ sơ, Lịch gia sư, Lớp phụ trách và Xem thêm. Nhóm Xem thêm dẫn đến Chuyên môn, Chất lượng, Thù lao, Lịch sử và Hồ sơ công khai và tài khoản. Giữ các thẻ khác trong trang chi tiết. Hỗ trợ Quay lại, Esc, bấm ngoài, trả tiêu điểm và đặt menu trong màn hình kể cả dòng cuối. Không đưa thao tác xóa hoặc lưu trữ vào menu nhanh.

Danh sách hiện chưa có nghiệp vụ cập nhật hàng loạt. Giữ bảng không có checkbox và không thêm nút Chọn nhiều hay xuất Excel khi chưa có yêu cầu nghiệp vụ.

## 5. Điện thoại và khả năng sử dụng

- Thanh số lớp cuộn ngang riêng. Ô tìm chiếm một hàng. Hai bộ lọc chia đôi hàng kế tiếp. Vùng chạm tối thiểu 44 px. Nội dung không tràn màn hình ở 320 px.
- Chuyển từng dòng thành thẻ. Tên và ⋯ ở đầu, sau đó là nhận lớp, chuyên môn, khối lượng, lịch rảnh, việc cần kiểm tra và nút Phân công. Không giấu cảnh báo trùng lịch.
- Kiểm tra sáng, tối, tương phản, thao tác cảm ứng và bàn phím. Giữ tiêu điểm khi đóng menu, hiển thị rõ bộ lọc đang chọn. Dùng nhãn chữ bên cạnh màu.
- Phân biệt đang tải, lỗi tải có nút thử lại, danh sách trống và không có kết quả khớp.

## 6. Thứ tự thực hiện sau khi duyệt

1. Chụp mốc trước sửa ở 1360, 768, 390 và 320 px. Ghi lại số liệu, thứ tự, trạng thái nút và đích đến từng thao tác từ dữ liệu mẫu.
2. Rà TeachingAdmin.tsx và teachingModel.ts trong CSAT-Learning-Portal/features/classes/components. Giới hạn thay đổi trong danh sách gia sư. Không sửa Cards và Table dùng chung theo cách làm đổi trang lớp hay hồ sơ.
3. Đối chiếu StudentAdmin.tsx, DirectoryControls.tsx và StudentAdmin.module.css. Tách phần dùng chung thực sự cần cho thanh lọc và tìm lớp, giữ menu và logic nghiệp vụ từng trang riêng. Không thêm thư viện.
4. Làm thanh số lớp và lọc trước, sau đó phần phân công, bảng, menu và giao diện di động. Dùng dữ liệu hiện có, dự kiến không cần API mới, migration hoặc sửa máy chấm. Nếu thiếu trường dữ liệu, ghi rõ phụ thuộc local trước khi mở rộng.
5. Bổ sung kiểm thử trong CSATOJ/deploy/csat_v2/qa/teaching_browser.py. Chạy lại student_browser.py nếu dùng chung thành phần. Rà bằng Ponytail Review, cập nhật PROJECT_CONTEXT.md và chạy scripts/check-portal-merge.py sau khi sửa. Không tích hợp Portal gốc hoặc triển khai.

## 7. Tiêu chí nghiệm thu

- [ ] Thử 0, 1 và 100 gia sư, 200 lớp, người trùng tên, lớp trùng tên, tên dài và thiếu liên kết OJ. Kiểm tra các mốc 0, 1, 2 và 3 lớp.
- [ ] Số đếm và thứ tự trùng với mốc trước sửa khi cùng tiêu chí. Tìm không dấu, chọn lớp, đổi ngày, bỏ từng bộ lọc và đặt lại toàn bộ đều đúng.
- [ ] Thử nhận thêm lớp, tạm ngừng, thiếu lịch, trùng một trong nhiều khung, hai buổi liền nhau, ngày quá khứ và giờ kết thúc sai. So cả khi bật và tắt Chỉ hiện phù hợp.
- [ ] Mở đúng hồ sơ, lịch, chất lượng, OJ, tài khoản, lưu trữ và biểu mẫu phân công. Kiểm tra hủy không ghi dữ liệu. Thử xác nhận chỉ trên dữ liệu giả độc lập.
- [ ] Kiểm tra phân quyền admin, gia sư và phụ huynh. Đối chiếu lịch, học viên, thù lao và quyền OJ. Không ảnh hưởng danh sách Học viên hoặc Lớp học.
- [ ] Kiểm tra 4 độ rộng, sáng/tối, cảm ứng, bàn phím, menu cuối bảng, TypeScript, ESLint, kiểm thử nghiệp vụ và khả năng ghép Portal.
