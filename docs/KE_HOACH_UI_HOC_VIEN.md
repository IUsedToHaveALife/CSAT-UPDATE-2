# Admin · Học viên | Kế hoạch cải thiện danh sách

**Trạng thái** Đã triển khai và kiểm thử trên local ngày 23/12/2026. Xem kết quả trong [ngữ cảnh dự án](PROJECT_CONTEXT.md). Phạm vi gồm trang /admin/students của CSAT UPDATE 2 và kiểm thử giao diện bằng dữ liệu mẫu. Giữ nguyên bốn trạng thái, điều kiện nghiệp vụ, phân quyền, lịch sử, học phí và đồng bộ OJ.

## Bố cục dự kiến trên máy tính

```
Học viên                                                   + Thêm học viên
[Tất cả 128]   Đang học 96   Đã nghỉ 12   Tạm dừng 8   Hoàn thành 12
[Tìm học viên…             ] [Lớp ⌄] [Gia sư ⌄] [Bộ lọc khác]  Xóa bộ lọc
128 học viên                                     Chọn nhiều   Xuất Excel (128)
Học viên             Lớp & trạng thái          CSATOJ       Học phí         ⋯
```

Số liệu chỉ minh họa. Giữ tên học viên là liên kết mở hồ sơ. Dùng màu, kiểu chữ, bo góc, nét viền và biểu tượng đang có trong Portal. Không thêm thư viện.

## 1. Thu gọn thanh trạng thái

- Thay năm thẻ cao khoảng 96 px bằng một thanh ngang cao khoảng 40 px. Tên và số cùng dòng. Mục được chọn có nền xanh nhạt, chữ xanh đậm và trạng thái aria-pressed. Các mục còn lại dùng nền trong, số nhỏ hơn tên.
- Giữ thứ tự trên hình. Tất cả chỉ bỏ điều kiện trạng thái. Các bộ lọc khác giữ nguyên. Duy trì cách đếm hiện tại theo toàn danh sách, dòng trên bảng cho biết số kết quả sau khi lọc.
- Trên điện thoại dùng vùng chạm tối thiểu 44 px, cho thanh cuộn ngang riêng, đưa mục vừa chọn vào vùng nhìn thấy. Bảng và trang không bị kéo rộng.
- Tạo lớp CSS riêng trong StudentAdmin.module.css. StudentProfile.tsx cũng dùng .stats nên giữ nguyên kiểu thống kê của hồ sơ.

## 2. Tìm lớp và gia sư

- Dùng Combobox, Popover và Command có sẵn. Bấm Lớp hoặc Gia sư để mở bảng nhỏ ngay dưới nút. Tự đặt con trỏ vào ô tìm. Danh sách cuộn, tối đa khoảng 7 dòng, luôn thấy ô tìm và tùy chọn Tất cả.
- Lọc tại chỗ theo tên, không phân biệt hoa thường và dấu tiếng Việt, hỗ trợ đ/d. Đánh dấu lựa chọn hiện tại. Hiện thông báo khi không có kết quả. Chọn xong đóng bảng và hiển thị tên trên nút. Esc hoặc bấm ngoài để hủy tìm, không đổi bộ lọc. Hỗ trợ phím mũi tên và Enter.
- Mỗi bộ lọc chọn một giá trị. Lớp dùng ID, hiển thị thêm gia sư hoặc chương trình khi trùng tên. Danh sách gia sư hiện chỉ nhận tên từ lớp. Kiểm tra trường ID trước khi triển khai. Nếu thiếu, bổ sung ID gia sư vào dữ liệu đọc local và kiểm thử tên trùng, không tự suy đoán từ tên.
- Giữ điều kiện lớp, gia sư và chương trình phải khớp trên cùng một ghi danh. Không áp dụng bộ lọc khi mới gõ trong ô tìm. Giữ bộ lọc nâng cao và nút xóa. Tên dài được rút gọn trên nút, hiện đầy đủ trong bảng chọn.

## 3. Chọn nhiều khi cần

- Mặc định bỏ cả cột chọn ở tiêu đề và từng dòng. Thay nút Cập nhật chung đang bị vô hiệu hóa bằng Chọn nhiều. Xuất Excel vẫn dùng toàn bộ kết quả lọc.
- Bấm Chọn nhiều mới hiện cột checkbox, số đã chọn, Cập nhật chung và Hủy chọn. Không đổi hành vi bấm tên học viên. Khi chưa chọn ai, khóa cập nhật và xuất theo lựa chọn để tránh xuất nhầm toàn bộ.
- Checkbox đầu bảng có trạng thái chọn một phần. Ghi rõ “Chọn tất cả N kết quả” vì bảng chỉ tải thêm 30 dòng mỗi lần hiển thị. Xem thêm giữ lựa chọn. Chọn theo ID, đối chiếu lại phiên bản hồ sơ trước khi cập nhật.
- Hủy chọn, đổi điều kiện lọc hoặc lưu thành công sẽ thoát chế độ chọn và xóa lựa chọn. Đóng biểu mẫu chưa lưu giữ nguyên lựa chọn. Xuất Excel ghi đúng số dòng đã chọn.

## 4. Rút gọn thao tác từng học viên

Dùng nút ⋯ có nhãn hỗ trợ “Thao tác cho [tên]”, căn phải. Dùng DropdownMenu của Portal với biểu tượng nhỏ và tối đa bốn mục cấp đầu.

| Mục | Hành vi |
| --- | --- |
| Sửa hồ sơ | Mở biểu mẫu hiện hành |
| Ghi chú | Mở biểu mẫu ghi chú |
| Lớp học | Thêm vào lớp, chuyển lớp, tạm dừng, học lại, nghỉ học, hoàn thành |
| Xem thêm | Phụ huynh, học phí, quyền OJ |

- Chỉ hiện thao tác hợp lệ theo điều kiện trong StudentAdmin.tsx. Học lại cần lớp đang tạm dừng. Chuyển lớp, tạm dừng và hoàn thành cần lớp đang học. Nghỉ học giữ điều kiện r.live. Luôn giữ Thêm vào lớp.
- Giữ luồng xem trước, xác nhận và cảnh báo tác động đến học phí, lịch học, quyền OJ. Chọn mục không được tự ghi dữ liệu. Kiểm tra đường dẫn đúng học viên cho cả ba mục Xem thêm.
- Một lần chỉ mở một menu. Căn theo cạnh màn hình, không bị bảng cắt. Điện thoại dùng cùng khung với nút Quay lại cho nhóm con. Đóng bằng Esc và trả tiêu điểm về đúng nút. Nếu mở biểu mẫu thì chuyển tiêu điểm vào biểu mẫu.

## Thứ tự thực hiện và nghiệm thu

1. Chụp giao diện gốc ở 1360, 768, 390 và 320 px. Kiểm tra dữ liệu lớp, gia sư và thành phần dùng chung. Tách kiểu thanh trạng thái, kiểm tra hồ sơ không đổi.
2. Thay hai bộ lọc. Thử 0, 1 và 200 lớp giả, tên dài, trùng tên, tìm không dấu và học viên học nhiều lớp. So sánh kết quả với dữ liệu mẫu.
3. Thêm chế độ chọn nhiều. Thử 65 kết quả, chọn một phần, chọn tất cả, xem thêm, đổi lọc, hủy, cập nhật chung và mở tệp Excel kiểm tra danh sách.
4. Thay menu. Đối chiếu đủ thao tác với từng trạng thái và trường hợp vừa học vừa tạm dừng ở lớp khác. Thử dòng cuối bảng, bàn phím, cảm ứng, chế độ sáng và tối.
5. Cập nhật CSATOJ/deploy/csat_v2/qa/student_browser.py vì bài thử hiện chọn checkbox trực tiếp và dùng select_option. Kiểm tra lại quyền gia sư, phụ huynh, ba luồng xem trước, tám thẻ hồ sơ và đường dẫn cũ.
6. Chạy TypeScript, ESLint, kiểm thử trình duyệt và scripts/check-portal-merge.py. Nếu thêm ID gia sư, kiểm thử dữ liệu đọc và ghi rõ phụ thuộc API local khi ghép Portal. Cập nhật PROJECT_CONTEXT.md sau khi triển khai. Không thay đổi Portal gốc, GDG hoặc máy chấm.
