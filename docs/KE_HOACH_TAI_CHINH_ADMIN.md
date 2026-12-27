# Kế hoạch chỉnh lại Tài chính Admin

**Đã triển khai cả 4 đợt trên local ngày 27/12/2026.** Xem [kết quả kiểm thử](PROJECT_CONTEXT.md). Ưu tiên để Admin tìm đúng khoản, kiểm tra số dư và xử lý ngay trên danh sách. Giữ bốn mục trong menu, công thức, lịch sử và quyền hiện hành. Không thêm trang tổng quan vì Trang chủ đã tổng hợp việc cần làm.

## 1. Những gì cần đổi trước

Đã mở các trang bằng tài khoản Admin trên máy thử P1, chỉ xem dữ liệu mẫu. Bảng ghi khoảng cách từ đầu trang đến mép trên của từng thành phần trên Edge, đơn vị px, khi đã tải dữ liệu. Vị trí có thể thay đổi theo cảnh báo và số liệu.

| Thành phần | 1366 × 768 | 390 × 844 | 320 × 640 |
|---|---:|---:|---:|
| Nút Kiểm tra dữ liệu ở Chốt kỳ | 561 | 935 | 955 |
| Hóa đơn đầu tiên | 541 | 779 | 829 |
| Bảng lương đầu tiên | 541 | 779 | 827 |
| Khu vực kết quả Nhật ký | 482 | 622 | 772 |
| Bảng trong Kỳ hóa đơn & Excel | 717 | 1.283 | 1.327 |

Sau đợt 1, dòng đầu của cả hai danh sách nằm tại 385 px trên máy tính và 370 px ở hai cỡ điện thoại. Nút Thu tiền hoặc Ghi chi đầu tiên nằm trọn trong màn hình ở cả ba cỡ. Đã đo lại ở chế độ sáng và tối trên cùng loại dữ liệu P1.

Trước đợt 1, trên điện thoại 390 px, Admin chỉ thấy phần đầu của hóa đơn trước khi cuộn. Bảng kỳ đã chốt còn rộng khoảng 644 px. Cần thu gọn phần điều hướng, chỉ số và bộ lọc trước khi thay đổi từng biểu mẫu.

| Mức sửa | Trang | Kết quả cần đạt |
|---|---|---|
| Làm lại bố cục | Học phí và công nợ, Lương gia sư | Thấy ngay ai còn nợ hoặc cần được chi, bao nhiêu, thuộc kỳ nào và nút xử lý. |
| Làm lại bố cục | Kỳ hóa đơn & Excel trong Lịch sử | Chọn kỳ, xem số liệu, tìm chứng từ và xuất đúng tập đang xem. |
| Điều chỉnh | Chốt kỳ | Đến ngay bước kiểm tra. Xử lý được lỗi tại chỗ, biết rõ khoản nào sẽ được tạo. |
| Điều chỉnh | Nhật ký, Buổi đã chốt, Khoản dư | Tra đúng người ghi, đúng giao dịch và xem được ảnh hưởng trước khi sửa. |
| Sửa liên kết | Trang chủ, hồ sơ học viên, lớp, Báo cáo tài chính | Mở đúng phạm vi và quay về nguyên vị trí. Báo cáo vẫn thuộc menu Báo cáo. |

## 2. Khung chung

Giữ `/admin/billing` là Chốt kỳ. Dùng cùng một thanh chuyển mục trên máy tính. Trên điện thoại, tiêu đề kiêm nút chọn mục. Bỏ các hàng liên kết lặp giữa các trang. Giữ menu chính và đường dẫn cũ.

```text
Tài chính   [Chốt kỳ] [Học phí và công nợ] [Lương gia sư] [Lịch sử tài chính]

Học phí và công nợ                              [Nhập sao kê] [Xuất Excel] [↻]
Còn phải thu  1.800.000 đ      Quá hạn  400.000 đ      [Xem tổng hợp]
[Tìm học viên, phụ huynh, mã HP…]  [Kỳ ▾]  [Lớp ▾]  [Trạng thái ▾]  [Đặt lại]

□  Học viên · lớp · kỳ       Học phí       Đã thu      Còn lại       Thao tác
□  An · A1 · Tháng 6         600.000       200.000      400.000       [Thu tiền] […]
   HP… · Hạn 10/07                                      Quá hạn
```

```text
Điện thoại · số liệu minh họa
Học phí và công nợ ▾                 […]
Còn thu 1.800.000 đ    Quá hạn 400.000 đ
[Tìm tên hoặc mã HP…]       [Bộ lọc · 1]
Tháng 6 ×
┌──────────────────────────────────────┐
│ □ An · A1                 400.000 đ  │
│   Tháng 6 · HP…            Quá hạn   │
│   [Chi tiết]     [Thu tiền]    […]   │
└──────────────────────────────────────┘
```

- Hiện hai số cần hành động. Mở **Xem tổng hợp** để xem đủ số đã chốt, đã thu hoặc chi, số còn lại, khoản dư và các chỉ số hiện có. Chạm **Quá hạn** để lọc, cho phép gỡ ngay. Tách dư và nợ, tránh cộng bù giữa các hồ sơ.
- Giữ tìm kiếm và bộ lọc đang áp dụng trong tầm nhìn. Trên điện thoại gom bộ lọc phụ, tải lại, nhập và xuất tệp vào đúng nhóm nút có nhãn. Hiện số bộ lọc, số dòng đã chọn và tổng tiền trước khi thao tác hàng loạt.
- URL giữ mục, kỳ và mã đối tượng khi cần liên kết trực tiếp. Dùng `useViewState` theo tài khoản và từng mục cho từ khóa, vị trí, dòng mở và bộ lọc phụ. Liên kết trực tiếp ưu tiên hơn bộ lọc cũ. Không ghi số điện thoại, tài khoản ngân hàng hoặc nội dung sao kê lên URL hay bộ nhớ lâu dài.
- Dùng chung hộp thoại Portal ở danh sách, hồ sơ và lịch sử. Khi xem trước rồi quay lại hoặc gặp lỗi, giữ phần đã nhập. Đổi phạm vi thì bỏ lựa chọn hàng loạt. Sau khi ghi, tải lại số dư và lịch sử liên quan, giữ bộ lọc. Nếu ghi thành công nhưng tải lại lỗi, báo rõ đã ghi và chỉ cho tải lại. Khi chưa biết kết quả, tra cứu trước khi thử lại.

## 3. Luồng thao tác theo trang

### 3.1. Học phí và công nợ · `?view=fees`

1. **Tìm khoản cần thu.** Mặc định hiện đủ hóa đơn, ưu tiên còn nợ. Lọc nhanh Quá hạn, Đến hẹn, Thu một phần, Dư cần hoàn. Đổi “Hẹn hôm nay” thành “Đến hẹn” vì đang gồm cả hẹn từ ngày trước. Không có hạn đóng thì không tính quá hạn.
2. **Mở hóa đơn.** Hiện học viên, lớp, kỳ, mã HP, phụ huynh, hạn, lần nhắc gần nhất và số tiền. Mở rộng để xem từng buổi, điều chỉnh và các lần thu hoặc hoàn. Chỉ tải chi tiết buổi khi cần. Nếu thiếu căn cứ lịch sử, nêu rõ phần thiếu.
3. **Thu tiền hoặc hoàn.** Điền sẵn số còn lại, cho Admin ghi một phần. Kiểm tra ngày, phương thức, mã phiếu, số tiền và số dư sau ghi. Thu dư phải xác nhận riêng, hoàn không vượt khoản dư. Sau khi nhận đủ, bỏ nút Thu tiền.
4. **Thu theo gia đình.** Mặc định chỉ chọn hóa đơn còn nợ của gia đình trong phạm vi đang lọc. Mở “Thêm khoản ngoài bộ lọc” để xem số khoản, tổng và chọn từng hóa đơn cần thêm. Liệt kê từng con, lớp, kỳ, số phân bổ và phần còn lại. Chỉ ghi khi tổng khớp và cùng mã gia đình. Ví dụ, đang xem tháng 6 còn 400.000 đ, tháng 5 còn 200.000 đ thì mặc định thu 400.000 đ. Chỉ tăng lên 600.000 đ sau khi chọn thêm tháng 5.
5. **Nhắc phí và sao kê.** Sao chép riêng theo gia đình, chỉ lưu lần nhắc đã liên hệ. Giữ CSV/XLSX, mẫu Excel và đọc tệp tại trình duyệt. Chia kết quả thành Khớp, Cần ghép tay, Không thể ghi. Kiểm tra cả hóa đơn đã trả khi trùng tên, mã HP sai phải ghép tay. Chặn mã trùng, kiểm tra tổng phân bổ khi nhiều dòng cùng vào một hóa đơn. Chỉ ghi dòng hợp lệ đã chọn.

### 3.2. Lương gia sư · `?view=salary`

- Mỗi dòng là một gia sư trong một kỳ. Hiện số buổi, lương đã chốt, đã chi, còn chi, tình trạng tài khoản. Chi tiết nhóm theo lớp rồi đến buổi, kèm học phí, phần CSAT, thực nhận, lịch sử chi và nút sao chép bảng lương.
- Đặt tên bộ lọc **Gia sư có dạy lớp**. Giữ tổng lương cả kỳ. Ví dụ, gia sư dạy A1 được 300.000 đ và B1 được 500.000 đ. Chọn A1 vẫn hiển thị bảng lương 800.000 đ, khi mở chi tiết thấy riêng 300.000 đ của A1. Ghi rõ phạm vi trên màn hình và trong Excel.
- **Ghi chi** cho từng phần hoặc **Lập danh sách chi** cho nhiều người. Kiểm tra tài khoản thiếu hoặc đã đổi trước khi xuất chuyển khoản. Giữ lựa chọn tiền mặt. Xuất tệp chưa ghi chi. Chỉ ghi các dòng đã đánh dấu thành công, có ngày thực chi và mã phiếu. Kiểm tra lại số dư và phiên bản tài khoản trước khi ghi.
- Phân biệt lương âm, chi vượt và gia sư đã xóa. Giữ số lịch sử, chặn chi mới cho hồ sơ đã xóa. Công nợ của học viên không làm giảm thù lao.

### 3.3. Chốt kỳ · `/admin/billing`

| Bước | Admin thấy và làm |
|---|---|
| Chọn kỳ | Chọn tháng này, tháng trước hoặc khoảng ngày. Giữ tên kỳ, ngày bắt đầu, kết thúc và hạn đóng tùy chọn. Trên điện thoại hiện “Bước 1/3” và nút Kiểm tra dữ liệu trong tầm nhìn. |
| Đối soát | Đưa lỗi chặn lên trước, nhóm theo lớp và buổi. Tách cảnh báo cần xác nhận, buổi đã chốt và buổi chưa kết thúc. Dùng lại `SessionReconciliation` để sửa điểm danh tại chỗ. Giữ lối mở buổi đầy đủ. Kiểm tra lại sau sửa và đánh dấu phần thay đổi. |
| Xem trước và chốt | Hiện số buổi, hóa đơn, học phí, lương và phần CSAT. Cho xem chi tiết từng lớp, học viên, gia sư và so kỳ trước. Làm nổi bật phí 0 đ và lương âm. Khi dữ liệu đổi, bỏ xác nhận cũ và yêu cầu xem lại. |
| Kết quả | Mở ngay Học phí, Lương hoặc Kỳ hóa đơn & Excel với kỳ vừa chốt. Giữ lối về Trang chủ. Nếu không có buổi đủ điều kiện, nói rõ nguyên nhân và không cho chốt. |

Giữ bản nháp theo tài khoản và tháng. Không phục hồi trạng thái đã xác nhận từ bản nháp. Giữ quy tắc tính theo ngày học, phiên bản buổi và đơn giá lịch sử. Thiếu giá phải đối soát, phân biệt với miễn phí đã xác minh.

### 3.4. Lịch sử tài chính

Giữ bốn mục con, dùng một tiêu đề và một bộ lọc theo nội dung đang xem. Trên điện thoại dùng danh sách chọn mục. Giữ kỳ khi chuyển mục có cùng phạm vi. Hiện rõ bộ lọc theo người, lớp hoặc buổi và nút bỏ lọc.

| Mục | Điều chỉnh |
|---|---|
| Nhật ký · `journal` | Tìm theo chứng từ, mã giao dịch và đối tượng. Đổi “Tất cả admin” thành “Tất cả người ghi”. Hiện tên và vai trò Admin hoặc gia sư khi xác minh được từ mã người ghi. Thiếu thông tin thì ghi “Chưa xác định”. Phân biệt thời điểm ghi sổ và ngày thực hiện. Mở dòng xem số dư trước và sau, giao dịch gốc, từng khoản phân bổ và lý do đảo. |
| Buổi đã chốt · `items` | Từ lớp hoặc buổi giữ đúng bộ lọc và lối quay lại. Điều chỉnh từng học viên, trạng thái, lý do vắng và phí. Xem trước tác động lên học phí, lương và phần CSAT. Lưu lý do và dòng điều chỉnh riêng, giữ bản gốc. |
| Khoản dư · `credits` | Tách dư học phí và chênh lệch lương. Cho giữ dư, hoàn học phí hoặc bù trừ giữa hai kỳ của cùng người, cùng loại. Xem số dư cả hai bên trước và sau. Đảo bù trừ phải khôi phục cả hai. |
| Kỳ hóa đơn & Excel · `history` | Đưa chọn kỳ, Học phí/Lương, tìm kiếm và xuất tệp lên đầu. Thu gọn các thẻ tổng. Đổi “Học phí thu vào” thành “Học phí đã chốt” khi hiển thị giá trị kỳ. Dùng thẻ trên điện thoại. Giữ phân trang, cảnh báo kỳ cũ và toàn bộ lựa chọn xuất. Xuất theo tập đã lọc trên mọi trang. |

### 3.5. Điểm mở từ nơi khác

- **Hồ sơ học viên** hiện mở “Quản lý học phí” về Chốt kỳ. Đổi sang Học phí và công nợ theo mã học viên, giữ lớp nếu đang xem một lớp. Bổ sung `payment_id` cho danh sách trả về từ `student-admin.cjs` và `class_id` cho hóa đơn trong `funds.cjs`. Dòng cụ thể mở đúng hóa đơn bằng `focus`. Không suy ra người hoặc lớp từ tên. Hết quyền hoặc mã không khớp thì thông báo và cho bỏ lọc.
- **Trang chủ và lớp học** giữ tháng khi mở Chốt kỳ, giữ `room` và `session` khi tra buổi đã chốt. Bấm Quay lại phải về đúng tab và bộ lọc nguồn.
- **Báo cáo → Tài chính** giữ `/admin/reports?tab=finance`. Dòng thu chi truyền mã sự kiện và mã chứng từ để mở đúng lần thu hoặc chi trong Nhật ký, kể cả hóa đơn có nhiều lần thu. Không dùng ngày ghi sổ để lọc mất giao dịch khi ngày thực hiện khác tháng.
- **Gia sư và phụ huynh** giữ giao diện và quyền. Gia sư chỉ xác nhận đủ số dư dương của hóa đơn đủ điều kiện theo phân công và ghi danh hiện tại. Admin xử lý thu một phần, hoàn, đảo, điều chỉnh. Sau khi ghi, đối chiếu đúng con, lớp, kỳ và số dư trên cổng phụ huynh.

## 4. Thứ tự triển khai và nghiệm thu

| Đợt | Phần việc trong Portal | Điều kiện chuyển đợt |
|---|---|---|
| 1 | Chụp mốc trước sửa. Thống nhất điều hướng trong `CsatNavbar`, `app/admin/billing/page.tsx`, `FinancialHistory`. Làm lại danh sách `FundsDesk`, giữ bộ lọc và sửa liên kết `StudentProfile`. | Mở đủ bốn mục và bốn mục lịch sử. Không mất nháp Chốt kỳ. Hồ sơ hai học viên trùng tên mở đúng người. Đạt mục tiêu hiển thị danh sách. |
| 2 | Dùng lại `Collections`, `Payouts`, `FundsControls` và biểu mẫu Portal. Chỉnh thu gia đình, sao kê, nhắc phí, chi từng phần và chi theo nhóm. | Thử thu, hoàn, chi trên dữ liệu giả. Các khoản ngoài bộ lọc chỉ được thêm khi chọn. Số dư khớp giữa ba vai trò. |
| 3 | Thu gọn `ClosingDesk` và `BillingPageClient` trong chế độ lịch sử. Rà `BillingHeader`, `StudentTuitionTable`, `TutorSalaryTable` và tệp xuất. | Chốt thử, mở đúng kỳ vừa chốt, kiểm chứng số liệu và Excel. Giữ chế độ Portal khi tắt local. |
| 4 | Hoàn thiện `JournalDesk`, `ReportsDesk` và thông tin người ghi. Kiểm tra liên kết hai chiều và toàn bộ luồng. | Từ báo cáo mở đúng giao dịch, đảo và đối chiếu được. Đạt các ca bên dưới trước khi bàn giao. |

### Kiểm tra lại đợt 2 trên máy thử

- Dùng P1 với bộ dữ liệu học phí mẫu và khởi động lại dịch vụ local khi thay đổi `funds.cjs`. Trong `CSATOJ`, chạy `python -B -X utf8 deploy/csat_v2/qa/funds_phase2.py`. Ca này so sánh cả hai hóa đơn kỳ mẫu giữa ba vai trò, đọc chi tiết buổi và mô phỏng các yêu cầu ghi của Admin trên trình duyệt.
- Chạy thêm `funds_browser.py`, `finance_browser.py`, `journal_browser.py` và `tutor_receipts.py`. Chỉ dùng `tutor_receipts.py --collect` với hóa đơn thử chưa thu trên P1 tạm. Sau đó chạy lại `funds_phase2.py` để đối chiếu từng con. Kiểm tra ghi sổ thật trên cơ sở dữ liệu thử trong `funds-check.cjs` và `tutor-receipts.test.cjs`.
- Ảnh ở `CSATOJ/.local/finance-phase2/before` và `after`. Bảy mẫu gồm thu một hóa đơn, thu gia đình, hoàn, nhắc, nhập sao kê, chi lương và tài khoản. Trên Edge 320×640, phiếu hai hóa đơn mẫu giảm từ 276 px cuộn dọc xuống 0 px. Danh sách dài vẫn cuộn và giữ nút xác nhận trong tầm nhìn.

### Kiểm tra lại đợt 3 trên máy thử

Dùng P1 tạm với dữ liệu học phí mẫu. Từ thư mục `CSATOJ`, chạy lần lượt khi máy thử đã sẵn sàng.

```powershell
python -B -X utf8 deploy/csat_v2/qa/closing_phase3.py
python -B -X utf8 deploy/csat_v2/qa/history_phase3.py
python -B -X utf8 deploy/csat_v2/qa/finance_browser.py .local/finance-phase3/navigation
```

- Bài thử chốt chuyển yêu cầu trên Edge vào `database/tests/closing-browser-fixture.cjs`. Mỗi lần chạy tạo một cơ sở dữ liệu PGlite riêng trong bộ nhớ, gọi đúng dịch vụ kiểm tra và chốt của Portal. Mở, hủy hộp thoại điểm danh trên P1 và xác minh danh sách trong cơ sở thử. Mô phỏng kỳ trước và mất kết nối. Không ghi thêm kỳ vào P1.
- Hai buổi đủ điều kiện tạo một hóa đơn 100.000 đ, lương 70.000 đ và phần trung tâm 30.000 đ. Kiểm tra cả ba liên kết sau chốt, tải và đọc lại hai sổ Excel. Chặn chốt lặp, kể cả khi đổi tên kỳ mà không còn buổi đủ điều kiện.
- Bài thử lịch sử đổi giữa Kỳ mẫu và Legacy, sau đó dùng 23 hóa đơn và 23 bảng lương giả. Thử dòng cần hoàn, tên trùng khác hoa thường, tìm không dấu, lọc và xuất từ trang 2, lỗi tải và thử lại. Tổng đầu trang tính cả kỳ, bộ đếm trong bảng và tệp xuất theo bộ lọc trên mọi trang.
- Ảnh Edge nằm ở `CSATOJ/.local/finance-phase3`. Trên màn hình 320×640, mép trên nút Kiểm tra dữ liệu chuyển từ 777 px lên 494 px. Dòng hóa đơn đầu tiên từ 1.352 px lên 432 px, dòng tên gia sư từ 1.298 px lên 443 px.

### Kiểm tra lại đợt 4 trên máy thử

Từ thư mục `CSATOJ`, dùng P1 tạm với dữ liệu học phí gia đình. Để thử cả trường hợp thiếu ngày thực hiện, dùng phiếu mẫu do gia sư đã ghi ở đợt 2. Không thu lại hóa đơn đã thanh toán.

```powershell
python -B -X utf8 deploy/csat_v2/qa/journal_phase4.py
python -B -X utf8 deploy/csat_v2/qa/journal_browser.py
python -B -X utf8 deploy/csat_v2/qa/funds_phase2.py
```

- Edge đọc phiếu mẫu từ P1. Sau đó `journal_phase4.py` chuyển yêu cầu Nhật ký và Báo cáo tới `closing-browser-fixture.cjs --journal` với PGlite riêng. Cơ sở thử chỉ tồn tại trong tiến trình kiểm thử. Học phí 100.000 đ thuộc tháng 6. Hai lần thu 40.000 đ và 60.000 đ cùng ngày 02/07 và chi 30.000 đ thuộc tháng 7. Ngày ghi sổ theo đồng hồ máy thử.
- Thử quay lại báo cáo, lọc, tải Excel, hủy rồi đảo lần thu đầu. Còn phải thu 40.000 đ, thực thu 60.000 đ. Mô phỏng mất phản hồi sau khi đảo chi thành công. Tải lại thấy dòng gốc đã đảo, thực chi còn 0 đ. Thử thêm phiếu 70.000 đ chia cho hai con, mở qua lại hai khoản, dư 10.000 đ ở con thứ nhất và không bù sang con thứ hai.
- Kết quả và ảnh Edge ở `CSATOJ/.local/finance-phase4`. Trước và sau có 24 ảnh mỗi bộ, tại 1366, 390 và 320 px ở giao diện sáng và tối. Trên 320×640, vị trí dòng Nhật ký đầu tiên từ 862 px lên 491 px, nút Điều chỉnh đầu tiên từ 790 px lên 568 px. Bộ lọc bổ sung mở bằng nút Bộ lọc.
- Chạy các bộ hồi quy đợt 1–3 trên dữ liệu mẫu. Với P1 mới, chạy `funds_browser.py` khi cả hai hóa đơn mẫu chưa thu. Chỉ chạy `tutor_receipts.py --collect` một lần trên P1 dùng thử có hóa đơn đủ điều kiện. So sánh hóa đơn từng con với `funds_phase2.py` sau đó.

### Tiêu chí kiểm tra

1. **Hiển thị.** Chụp trước và sau trên Edge ở 1366×768, 390×844 và 320×640, cả sáng và tối. Với cùng mẫu mặc định, thấy số dư và nút chính của dòng đầu ở hai sổ, dòng đầu của kỳ hóa đơn và nút Kiểm tra dữ liệu ngay khi mở trang tương ứng. Không che cảnh báo, cắt số tiền, thu nhỏ vùng bấm hoặc cuộn ngang toàn trang. Thử tên dài, bàn phím điện thoại, Tab, Escape, hủy, quay lại và nút cuối.
2. **Phạm vi và dữ liệu.** Thử danh sách trống, lỗi tải, phản hồi muộn, lớp trùng tên, học viên đã nghỉ, gia sư đã bàn giao, hồ sơ đã xóa, nhiều kỳ cùng gia đình. Kiểm tra mốc 30/31 dòng hiển thị, 200/201 dòng chọn, số tiền có hai chữ số thập phân và mã giao dịch trùng. Khi chọn vượt số dòng đang thấy phải báo số lượng và tổng trước khi xác nhận.
3. **Ghi sổ.** Thử hai Admin hoặc Admin và gia sư cùng ghi, bấm hai lần, mất kết nối sau xác nhận, đổi tài khoản nhận, thay đổi sau xem trước. Chỉ một giao dịch hợp lệ được ghi cho cùng yêu cầu. Giữ kiểm tra quyền, khóa, phiên bản, mã yêu cầu và xác nhận phía máy chủ. Kiểm tra người không có quyền bị từ chối khi gọi trực tiếp.
4. **Đối chiếu.** Buổi học 30/06, cuối kỳ 30/06, thu 02/07, ghi sổ 03/07. Học phí thuộc tháng 6, dòng tiền thuộc tháng 7, nhật ký ghi 03/07. Tỷ lệ thu tháng 6 dùng số dư hiện tại của hóa đơn cuối kỳ tháng 6, giới hạn ở giá trị hóa đơn. Bù trừ và giao dịch bị đảo không tạo dòng tiền. Báo cáo dùng ngày ghi sổ thay thế khi thiếu ngày thực hiện và phải đánh dấu rõ. Chứng từ vẫn để ngày thực hiện chưa rõ.
5. **Hồi quy.** Mở rộng `finance_browser.py`, `funds_browser.py`, `journal_browser.py`, `tutor_receipts.py` và `admin_dialogs.py` cho máy tính và điện thoại. Đối chiếu `funds-check.cjs`, `journal-check.cjs`, `tutor-receipts.test.cjs`, kiểm thử đồng thời PostgreSQL, lint, TypeScript, build và kiểm tra ghép Portal. Chỉ ghi trên dữ liệu thử riêng.

### Phạm vi kỹ thuật và quay lui

- **Portal** dùng lại [quy tắc hiện hành](../CSAT-Learning-Portal/docs/BILLING_LOGIC.md), [các thành phần tài chính](../CSAT-Learning-Portal/features/billing/components/) và API sẵn có. Giới hạn CSS theo trang vì `Operations.module.css` còn dùng ở Trang chủ và lịch. Chưa đề xuất migration mới. Nếu thiếu mã lớp hoặc vai trò người ghi, bổ sung dữ liệu đọc tối thiểu có kiểm quyền trước khi hiển thị.
- **Local** bốn mục phụ thuộc `NEXT_PUBLIC_CSAT_LOCAL_LESSONS=1`, `/api/local/operations` và các dịch vụ `operations.cjs`, `funds.cjs`, `journal.cjs`, `reports.cjs`. Khi tắt cờ, giữ `BillingPageClient` cùng API `/api/admin/billing/*`. Chưa đưa nghiệp vụ chỉ có trên máy thử sang Portal thật khi chưa có dịch vụ tương ứng.
- **CSATOJ** chỉ liên quan bộ kiểm thử giao diện. Không thay đổi máy chấm, contest hay quyền OJ. Trước khi bàn giao mã chạy `python -X utf8 scripts/check-portal-merge.py` theo [quy trình ghép](KE_HOACH_MERGE_PORTAL.md). Có thể hoàn tác từng đợt giao diện cùng phần đọc đi kèm, giữ nguyên các kỳ và giao dịch đã ghi.
