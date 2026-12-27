# CSAT UPDATE 2

Kho đang phát triển là `CSAT-UPDATE-2`, gồm `CSAT-Learning-Portal` và `CSATOJ`. GDG đã dừng. Kho Portal đứng riêng chỉ còn giá trị đối chiếu. Mọi thay đổi mới thực hiện trực tiếp trong kho gộp. Xem [kế hoạch và kết quả](KE_HOACH_DON_DEP.md).

## Kiểm thử bản chốt UPDATE 2 ngày 27/12/2026

- Phạm vi gồm Portal, CSATOJ và các migration 68–93 trong kho gộp. Chỉ đối chiếu với Portal gốc bằng `scripts/check-portal-merge.py`. Không triển khai. Một số luồng quản trị và tác vụ nền còn dùng `scripts/local` và `deploy/csat_v2/qa/parent.cjs`. Khi chuyển sang môi trường khác phải kiểm tra lại API, phân quyền và tác vụ nền tại đó.
- Đã sửa kiểm tra kiểu trang lịch trên bản cài sạch, đồng bộ các ca trình duyệt với quyền và giao diện hiện hành, tách tác vụ nền của phiên thử phát triển khỏi bản build. CI ở gốc kho kiểm tra Portal và PostgreSQL. Dữ liệu giả, máy ảo OJ và kết quả trình duyệt nằm ngoài Git.
- Local đạt 350 ca kho, 446 ca dữ liệu và 9 ca OJ. Đã kiểm tra nâng cấp, phục hồi, đối chiếu thu chi, xuất báo cáo, luồng liên vai trò và hộp thoại ở kích thước máy tính và điện thoại. Chưa xác nhận OAuth, email, Storage hoặc tải thực tế trên dịch vụ thật.
- Bản lấy từ GitHub đạt 49 ca cổng phụ huynh với 4.145 xác nhận. Đã kiểm tra thêm lịch cố định, chuyển bản nháp, quyền sửa định hướng và cảnh báo theo từng buổi. Các ca đổi dữ liệu dùng phiên thử riêng. Với 4 phiên Admin đọc học phí 40 lần, p95 là 86 ms, không có lỗi. Chỉ dùng số đo này làm mốc so sánh trên máy thử.
- Khi cần quay lui mã, tạo PR hoàn tác commit hợp nhất trong UPDATE 2. Nếu đã thử nâng cấp dữ liệu, khôi phục bản sao trước nâng cấp trên môi trường riêng và đối chiếu số liệu trước khi dùng lại. Không sửa migration đã áp dụng.

## Báo cáo Admin · Đợt 3 trên local ngày 27/12/2026

- [Xuất dữ liệu](KE_HOACH_BAO_CAO_ADMIN.md) ở cả 5 trang dùng Dialog của Portal. `ReportExport.tsx` gộp Excel và JSON vào một nút Xuất dữ liệu, cho xem phạm vi từng bảng. `reportAnalysis.ts` tạo JSON phiên bản 1 từ đúng dữ liệu đã tải. Mặc định lấy kết quả đang lọc trên toàn bộ các trang của bảng, nếu chưa lọc thì lấy cả trang báo cáo. Chọn cả 5 trang sẽ bỏ bộ lọc, gồm lương và tài chính. JSON chỉ ghi trường cho phép, dùng mã ngẫu nhiên riêng từng tệp. Không tự gửi đi. Vẫn cần xem kỹ số tiền và nhóm nhỏ trước khi chia sẻ. Excel giữ dữ liệu gốc.
- **Phụ thuộc** — Nguồn đọc Admin local `scripts/local/reports.cjs` bổ sung ngày cắt kỳ đối chiếu, tử số, mẫu số và mã để nối đúng đối tượng. `journal.cjs` nhận `reportAccess` qua tuyến operations đã kiểm tra phiên, vai trò và nguồn yêu cầu, không đọc lại báo cáo. Khi ghép Portal cần cung cấp cả hai thao tác sau kiểm tra quyền Admin. Không thêm thư viện, bảng dữ liệu hay thay đổi quy tắc ghi sổ và OJ. Phía CSATOJ chỉ cập nhật kiểm thử.
- **Kiểm chứng** — 350/350 ca kho, thêm PGlite `operations-local.test.cjs`, TypeScript, lint nghiêm ngặt, build 101/101 và ghép thử với Portal main `73e4908` qua bộ nhớ đệm đã đối chiếu GitHub. Edge đạt `reports_phase1.py`, `reports_phase2.py`, `reports_phase3.py`, `journal_browser.py`, `journal_phase4.py`, `finance_browser.py`, `compact_admin_browser.py` và 75 hộp thoại ở mỗi chế độ. Ảnh, nhật ký và JSON mẫu nằm trong `CSATOJ/.local/reports-phase3` ngoài Git.
- **Kết quả** — Trên cùng dữ liệu mẫu, 355 ô của 11 trang tính ở ba tệp Excel cũ khớp. Đọc lại JSON kiểm tra 0, 1, 10, 11, 23 dòng, nhãn, liên kết, dữ liệu nhận diện cài thử, tỷ lệ, dòng tiền trước và sau khi đảo, mất OJ, hết phiên, hủy, lỗi và phản hồi muộn. Đã trả Portal local về chế độ phát triển retained cổng 3126 với máy ảo OJ ban đầu, kiểm tra lại 3 học viên, 4 buổi, học phí 190.000 đ, dòng tiền 100.000 đ và công nợ 90.000 đ. Mở lại bằng `CSATOJ/.local/quan-tri.html` nếu phiên cũ hết hiệu lực. Chưa đẩy Git hay triển khai lên máy chủ.

## Báo cáo Admin · Đợt 2 trên local ngày 27/12/2026

- [Gia sư, Lớp học và Tài chính](KE_HOACH_BAO_CAO_ADMIN.md) dùng chung khung đợt 1. `ReportBreakdown` hiển thị việc và tiến độ theo mã, công nợ theo kỳ. `ReportInsights` giữ một bảng đang xem, liên kết đến chứng từ và vị trí khi quay lại. `reportModel` giữ các cột Excel, thêm số gia sư còn việc và lớp chậm vào cuối trang So sánh tương ứng. Nhãn và sắp xếp chỉ tác động đến bảng đã chọn.
- **Phụ thuộc** — Portal cần triển khai cùng lúc các thành phần Báo cáo và nguồn đọc Admin `journal/reports`. Local dùng `scripts/local/quality.cjs` chung cách tính mốc tiến độ và `reports.cjs` bổ sung căn cứ, mã lớp, buổi, số đếm, số dư theo kỳ. Khi ghép Portal cần nguồn tương đương. Không đổi lược đồ, quy tắc nghiệp vụ, quyền hoặc mã chạy OJ. Phía CSATOJ chỉ sửa các bài thử trình duyệt.
- **Kiểm thử** — 349/349 ca kho, gồm 14 ca trong `operations-report.test.cjs`, thêm ca PGlite `operations-local.test.cjs`, TypeScript, lint nghiêm ngặt, build 101/101 và ghép thử với main Portal `73e4908` qua bản đệm đã đối chiếu GitHub. Edge đạt `reports_phase1.py`, `reports_phase2.py`, `journal_browser.py`, `journal_phase4.py`, `finance_browser.py` và `compact_admin_browser.py`. Kiểm tra đủ 74 hộp thoại mỗi chế độ sau khi chạy lại từ nhóm Chương trình trên máy tính. Ảnh trước và sau ở 1366 × 768, 390 × 844, 320 × 640 cùng tệp Excel trong `CSATOJ/.local/reports-phase2` ngoài Git. Trên cùng dữ liệu mẫu, tên và thứ tự 11 trang tính của ba tệp cùng 347 ô cũ đều khớp.
- **Bàn giao** — Các phép thử ghi và đảo giao dịch chạy trên dữ liệu tạm. Đã trả Portal cổng 3126 về chế độ phát triển retained, giữ máy ảo OJ cũ và kiểm tra lại 3 học viên, 2 hồ sơ gia sư (1 người thực dạy), 2 lớp, 4 buổi, học phí 190.000 đ, dòng tiền 100.000 đ, còn phải thu 90.000 đ. Dùng tệp đăng nhập mới trong `CSATOJ/.local`. Còn đợt 3 xuất JSON cho Codex. Chưa đẩy Git hoặc triển khai lên máy chủ.

## Báo cáo Admin · Đợt 1 trên local ngày 27/12/2026

- [Tổng quan và Học viên](KE_HOACH_BAO_CAO_ADMIN.md) hiển thị 4 chỉ số chính, biểu đồ, nhóm cần xem và một bảng chi tiết. Giữ các chỉ số khác, biểu đồ so sánh, Excel, liên kết cũ và trạng thái riêng theo trang. Báo cáo dùng `ReportsDesk`, `ReportInsights`, `reportModel` và `Reports.module.css`. Dịch vụ local `scripts/local/reports.cjs` trả thêm loại cảnh báo, lớp, ngưỡng, buổi liên quan và số lớp chậm theo cùng nguồn kiểm soát giảng dạy. Không thêm migration, đổi quyền, công thức hay mã vận hành OJ. Khi hoàn tác giao diện cần trả cả nhóm tệp Portal về cùng phiên bản. Trước khi ghép Portal cần có nguồn đọc tương đương.
- Đạt 347 ca kho, trong đó 12 ca báo cáo và nghiệp vụ liên quan, TypeScript, lint nghiêm ngặt, build local 101/101 và ghép thử với main 73e4908 qua bộ nhớ đệm đã đối chiếu GitHub. Edge đạt `reports_phase1.py`, `journal_browser.py`, `journal_phase4.py`, `finance_browser.py`, `compact_admin_browser.py` và 74 hộp thoại mỗi chế độ sau khi chạy lại nhóm Chương trình học bị quá thời gian. Ảnh và nhật ký thử trong `CSATOJ/.local/reports-phase1`, ngoài Git.
- Đã trả Portal cổng 3126 về phiên phát triển retained với máy ảo OJ cũ. Dùng tệp đăng nhập mới trong `CSATOJ/.local`. Đã đối chiếu 3 học viên, 4 buổi, học phí 190.000 đ, dòng tiền 100.000 đ, còn thu 90.000 đ. Các phép thử ghi sổ dùng PGlite tạm riêng. Còn đợt 2 cho ba trang chuyên môn và đợt 3 cho xuất JSON. Chưa đẩy Git hoặc triển khai.

## Thiết lập CSATOJ của Admin · Ba đợt local ngày 27/12/2026

- [Kế hoạch](KE_HOACH_THIET_LAP_CSATOJ.md). Tài khoản → Thiết lập CSATOJ tại `/admin/oj/access`. Mặc định mở Cần xử lý. Thống nhất số liệu hồ sơ hoạt động, tách trạng thái liên kết và quyền từng lớp. Giữ đường dẫn cũ, nhóm đã chọn, tìm kiếm, bản nháp theo hồ sơ và nhóm, thao tác tại danh sách và hồ sơ. Liên kết hàng loạt giữ dòng bị bỏ qua. Gia sư, học viên và tổ chức dùng chung biểu mẫu.
- Lệnh đọc local không đồng bộ. Đồng bộ tất cả lớp có xác nhận tại trang chính và hồ sơ lớp. Thay đổi liên kết vẫn có thể đồng bộ toàn danh mục. Đối soát trong popup khóa lớp, chặn lớp sai hoặc chưa có tổ chức, giữ nhóm quyền theo cặp người và tổ chức. Máy chủ local kiểm tra cặp đã chọn thuộc lớp yêu cầu, phiên bản và kết quả kiểm tra lại. Giữ quyền cấp riêng, cảnh báo contest và nhật ký 300 bản ghi gần nhất. Không sửa Django, migration, cron hoặc OJWorkspace khi tắt chế độ local.
- Đã kiểm tra chữ ký và sao lưu trước khi nạp lại Portal ở chế độ retained, giữ máy ảo OJ cũ. Kiểm tra lại đủ 4 liên kết, 48 dòng lịch sử ban đầu, thêm một lần đồng bộ và không có sai lệch. Ảnh, bản lưu và log ở `CSATOJ/.local/oj-settings` ngoài Git. Không chạy kịch bản `access_browser.py` có gỡ liên kết trên phiên này. Dùng `oj_settings_browser.py` với phản hồi giả cho các ca ghi, PGlite riêng và `access_check.py` trên Django/MariaDB csatqa trong giao dịch hoàn tác.
- Đạt 346 kiểm thử Portal và 446 kiểm thử dữ liệu. Đã chạy lại riêng bộ quyền local sau khi thêm kiểm tra chặn một cặp quyền khác lớp trong cùng yêu cầu. TypeScript, lint nghiêm ngặt, build 101/101 trang, thử ghép Portal main `73e4908` đạt. Edge kiểm tra vai trò, đường dẫn cũ, lớp, nhật ký, phạm vi quyền, xác nhận và hủy, kết quả gửi lặp, mất kết nối, nháp, Lùi/Tiến, sáng/tối ở 1366, 390, 320 px. Không đẩy Git hoặc triển khai.
- Hai lượt `admin_dialogs.py` bị gián đoạn lúc mở trang Phụ huynh sau 69 mục. Đã chờ danh sách tải xong và chạy lại từng nhóm Phụ huynh, tổ chức, hồ sơ trên cả hai chế độ. Tổng hợp đủ số đo 74 hộp thoại mỗi chế độ, không tràn ngang hoặc ra ngoài khung. Bản ghi trong `desk2.log`, `mob2.log`, `desk5.log`, `mob5.log`, `desk6.log`, `mob6.log`.

## Cài đặt chung của Admin · Ba đợt local ngày 27/12/2026

- [Kế hoạch và kết quả](KE_HOACH_CAI_DAT_CHUNG.md). Portal Admin → tài khoản → Cài đặt chung tại `/admin/settings`. Ba mục giữ nháp và bộ lọc. Liên hệ và email lưu chung phiên bản. Xử lý riêng lỗi ghi, đọc lại và xung đột. Xem trước dùng cấu hình đã lưu, bỏ phản hồi cũ khi đổi tháng hoặc lưu. Tạo đợt theo tháng tách khỏi gửi tối đa 35 thư đủ điều kiện ở mọi tháng. Nhật ký lọc 100 thư gần nhất và giữ lịch sử đối chiếu.
- API trả cờ môi trường và cấu hình máy chủ. Local cho xem trước, chặn tạo đợt và gửi thật. Admin được đối chiếu thư nhận xét trên cổng 3126. Gia sư, phụ huynh hoặc yêu cầu sai nguồn bị chặn. Nhật ký tại chỗ trống. Trên bản sao riêng đã ghi cả ba kết quả qua HTTP, kiểm tra lưu cấu hình, xung đột phiên bản và khởi động lại. Trạng thái gửi của thư mẫu giữ nguyên.
- Đã chuyển phiên PGlite trong bộ nhớ sang bản lưu có chữ ký. Bản sao trước khi chuyển khôi phục khớp 115 bảng và 18 bộ đếm. Sau hai lần nạp, giữ đủ 46 dòng quyền OJ cũ, thêm hai dòng đồng bộ và cập nhật trạng thái đồng bộ. Bản sao và log cục bộ trong `CSATOJ/.local/settings-recovery`, ngoài Git. Không đổi bảng, mẫu thư, cron hoặc Django.
- Khi cần nạp lại Portal cho **cùng máy ảo OJ** đang chạy ở 19765, giữ nguyên thư mục `.local` và dùng `CSAT_PROFILE_TEST=retained`, `CSAT_QA_FAMILY=1`, `CSAT_QA_TUITION=1`, `NODE_EXTRA_CA_CERTS` trỏ tới `.local/local.crt` trong CSATOJ. Chạy `node --max-old-space-size=6144 deploy/csat_v2/qa/parent.cjs` sau khi tiến trình Portal cũ đã dừng và đã kiểm tra bản lưu. Thiếu bản lưu hoặc sai chữ ký sẽ dừng. Tránh tạo lại máy ảo bằng `start-local.ps1 -P1`. Chỉ đặt `CSAT_QA_BUILT=1` khi kiểm thử bản build local riêng. Để chế độ phát triển khi dùng tiện ích gia đình.
- Đạt TypeScript, lint, 346 kiểm thử Portal, 40 ca API và dữ liệu, 3 ca lưu và khôi phục, build 101/101, 218 kiểm tra quyền và 8 lượt giao diện email sáng/tối. Ghép thử Portal main `73e4908` đạt. Edge đã chạy trọn `admin_settings.py`, hai lượt `admin_dialogs.py` với 74 hộp thoại mỗi lượt trên các chiều rộng 1366, 390, 320 px và `compact_admin_browser.py` gồm quyền OJ, giao bài giả lập, xuất Excel và mất kết nối. Kịch bản tải trước trang lớp và API cấu hình để Next dev biên dịch trước khi nhập nháp, xác nhận phản hồi xem trước và đúng lớp. Ảnh trang trong `CSATOJ/.local/settings-qa`. Không gửi thư thật, không đẩy Git hoặc triển khai.

## Tài chính · Đối chiếu ba vai trò sau đợt 4 · 27/12/2026

- Trên UPDATE 2 local, `scripts/local/journal.cjs` cập nhật cả cơ sở thử mới và bản lưu đã có bảng bù trừ. Khi đọc thông báo gia đình và theo lớp, loại cả hai dòng bù trừ và hai dòng đảo theo mã sự kiện. Giữ nguyên cách tính số dư, lịch sử, điều chỉnh và giao dịch thu hoàn thực tế.
- Bảng lương gia sư và Excel tách thù lao đã chốt, đã chi, bù trừ nếu có và còn phải chi. Dữ liệu lấy từ sổ đúng kỳ và đúng gia sư đăng nhập, tính cả đảo chi. Kỳ cũ thiếu sổ hiển thị chưa có dữ liệu chi trả. Đồng bộ tên thù lao trong bảng lịch sử local và nội dung sao chép của Admin. API gia sư chỉ thêm số tổng, giữ kiểm tra quyền. Không có migration Portal mới. Khi ghép Portal cần có nguồn dữ liệu chi trả tương đương. CSATOJ chỉ đổi bài thử.
- Đã kiểm trên P1 dùng thử. Thu 120.000 đ, bù trừ 20.000 đ rồi đảo vẫn chỉ báo đã nhận 120.000 đ. Hoàn thử 5.000 đ chỉ phát sinh một thông báo hoàn đúng số tiền ở cả hai nơi. Với thù lao 130.000 đ, đã đối chiếu sổ Admin, API gia sư, giao diện và Excel khi chưa chi, chi 12.345,67 đ, chi đủ rồi đảo từng khoản.
- Đạt 346 ca repo, 443 ca dữ liệu, kiểm tra API, TypeScript, lint nghiêm ngặt và build 101/101. Edge đạt cả 74 hộp thoại ở mỗi chế độ, kiểm tra điều hướng, chốt, thu chi, lịch sử, báo cáo, phân quyền và Excel. Ảnh và kết quả thử ở `CSATOJ/.local/finance-fix-20261227-1642`. Các khoản thử thêm chỉ nằm trong phiên P1 tạm. Chưa đẩy Git hoặc triển khai lên máy chủ.

## Tài chính Admin · Đợt 4 · 27/12/2026

- Đã hoàn tất [đợt 4 trên UPDATE 2 local](KE_HOACH_TAI_CHINH_ADMIN.md). Từ bảng Thu chi thực tế mở đúng dòng Nhật ký theo mã sự kiện và chứng từ. Quay lại giữ tháng báo cáo, tháng so sánh và bộ lọc trong phiên. Nhật ký tra mã hóa đơn, người ghi, từng khoản phân bổ, số dư, lý do và liên kết gốc với dòng đảo. Cả hai dòng bù trừ đều phản ánh đúng trạng thái sau khi đảo. Khi chưa rõ kết quả ghi sổ, khóa nút xác nhận và tải lại lúc đóng.
- Dịch vụ đọc local xác minh người ghi bằng mã tài khoản và vai trò. Phiếu thiếu ngày thực hiện để chưa xác định, báo cáo tính theo ngày ghi sổ và ghi rõ trên màn hình cùng Excel. Giữ quy tắc kỳ, dòng tiền, quyền hiện có và giao diện Portal khi tắt tính năng local. Không thêm migration. CSATOJ chỉ sửa bộ chạy và bài thử, không đổi máy chấm hay contest.
- Đạt 346 ca repo, 443 ca dữ liệu gồm kiểm thử đồng thời trên PostgreSQL, TypeScript, lint nghiêm ngặt, build local 101/101 và ghép thử Portal main 73e4908. Chạy lại operations-local sau khi bổ sung ca ngày học 30/06, thu 02/07, ghi sổ 03/07 và giới hạn tỷ lệ thu. Edge đạt 74 hộp thoại mỗi chế độ sau khi chạy lại nhóm bị gián đoạn. Đạt journal_phase4, journal_browser, funds_browser, funds_phase2, tutor_receipts, finance_browser, closing_phase3 và history_phase3. Bài thử phụ huynh mở hóa đơn theo cả hai giao diện phát triển và bản build.
- Ảnh và nhật ký ở CSATOJ/.local/finance-phase4. P1 tạm cổng 3126 được đưa về chế độ phát triển và ghi lại đúng một phiếu gia sư thử 100.000 đ. Số dư hai hóa đơn kỳ mẫu là 0 đ và 90.000 đ. Chốt, đảo và phân bổ qua journal_phase4 dùng PGlite riêng. Dùng tệp đăng nhập mới trong CSATOJ/.local sau khi khởi động lại. Chưa đẩy Git hoặc triển khai lên máy chủ.

## Tài chính Admin · Đợt 3 · 27/12/2026

- Đã triển khai [đợt 3](KE_HOACH_TAI_CHINH_ADMIN.md) trên UPDATE 2 local. ClosingDesk có ba bước, nhóm lỗi theo lớp và buổi, giữ nháp khi quay lại, kiểm tra lại sau đối soát, tách xác nhận cuối và bỏ xác nhận khi dữ liệu đổi. Kết quả mở đúng kỳ ở Học phí, Lương và Kỳ hóa đơn & Excel. Khi mất kết nối lúc chốt, mở lịch sử để kiểm tra trước khi thử lại.
- BillingPageClient và BillingHeader thu gọn phần chọn kỳ, tổng và chuyển sổ trên local. StudentTuitionTable và TutorSalaryTable tìm không dấu, phân trang và xuất toàn bộ kết quả lọc. Dùng thẻ trên điện thoại. Giữ cảnh báo kỳ cũ, gốc và điều chỉnh, chi tiết lương, trả và hoàn tiền. Danh sách mục lịch sử dùng chung trong navigation.ts cho máy chủ và trình duyệt. CSS mới giới hạn ở Period.module.css. Giữ chế độ Portal khi tắt cờ local, không thêm migration, sửa công thức hoặc quyền.
- Đạt 346 ca repo, 443 ca dữ liệu, TypeScript, lint nghiêm ngặt, build 101/101 với cờ local bật và tắt, ghép thử Portal main 73e4908. Edge đạt closing_phase3, history_phase3, finance_browser, funds_phase2, journal_browser và 74 hộp thoại mỗi chế độ sau khi chạy lại các nhóm bị gián đoạn.
- Đã thử chốt bằng Edge nối vào PGlite tạm, kiểm tra Excel và ba liên kết sau chốt. Không ghi kỳ mới vào P1. CSATOJ chỉ sửa bộ kiểm thử. Xem lệnh chạy, phạm vi mô phỏng và số liệu trong kế hoạch. Ảnh trước và sau ở CSATOJ/.local/finance-phase3. Xem kết quả đợt 4 ở mục trên. Chưa đẩy Git hoặc triển khai lên máy chủ.

## Tài chính Admin · Đợt 2 · 27/12/2026

- Đã triển khai [đợt 2](KE_HOACH_TAI_CHINH_ADMIN.md) trên UPDATE 2 local. Hóa đơn tải chi tiết buổi và điều chỉnh khi mở. Thu gia đình chỉ chọn sẵn khoản còn nợ trong bộ lọc, cho thêm từng khoản khác cùng gia đình. Hiện số dư sau thu, hoàn, chi. Lời nhắc tách theo gia đình. Sao kê có nhóm khớp, ghép tay, không thể ghi và đã chọn. Chi lương kiểm tra lại tài khoản trước khi xuất và chỉ ghi khoản đánh dấu thành công.
- Portal dùng lại FundsDesk, Collections, FundsControls và Payouts. Hàm post trong studentModel.ts giữ mã lỗi HTTP để giữ nháp khi bị từ chối, khóa ghi khi chưa rõ kết quả và yêu cầu tải lại khi đã ghi nhưng chưa đọc được số dư mới. Dịch vụ local funds.cjs bổ sung action details cho Admin và chặn nhiều dòng cùng vượt công nợ trong một lần ghi. Truy vấn chi tiết đặt lại vai trò kết nối giống lúc tải danh sách để không mất buổi khi gia sư vừa xem học phí. Đã tái hiện trong operations-local.test.cjs và kiểm tra lại sau khi sửa. Cần nạp lại parent.cjs khi đổi dịch vụ. Nếu quay lui, gỡ giao diện tra buổi trước hoặc cùng phần đọc. Không đổi công thức, quyền hay cấu trúc dữ liệu. CSATOJ chỉ thêm ca thử funds_phase2.py.
- Đạt 346 ca repo, 443 ca dữ liệu gồm tranh chấp thu và chi trên PostgreSQL, TypeScript, lint, build 101/101 và ghép thử Portal main 73e4908. Edge đạt 74 hộp thoại mỗi chế độ sau khi chạy lại nhóm bị gián đoạn. Đạt funds_browser, finance_browser, journal_browser, tutor_receipts và funds_phase2. Ảnh trước và sau ở CSATOJ/.local/finance-phase2. Chỉ dùng dữ liệu giả. Ghi của Admin trên trình duyệt được mô phỏng, kiểm tra giao dịch và hoàn tác trên cơ sở dữ liệu thử.
- P1 tạm tại 3126 đã khởi động lại. Gia sư ghi một phiếu mẫu 100.000 đ. Admin, gia sư và phụ huynh cùng thấy hóa đơn đó còn 0 đ, hóa đơn thứ hai vẫn còn 90.000 đ. API chi tiết trả 403 với gia sư và phụ huynh. Dùng tệp đăng nhập mới trong CSATOJ/.local. Xem kết quả đợt 3 ở mục trên. Chưa đẩy Git hoặc triển khai lên máy chủ.

## Tài chính Admin · Đợt 1 · 27/12/2026

- Đã triển khai [đợt 1](KE_HOACH_TAI_CHINH_ADMIN.md) ở UPDATE 2 local. Menu và BillingNav dùng chung bốn mục. FundsDesk thu gọn số liệu, cho lọc nhanh, giữ từ khóa, bộ lọc, dòng mở và vị trí của từng danh sách chung trong phiên Admin. Liên kết có mã học viên, lớp, chứng từ hoặc kỳ mở theo phạm vi riêng. JournalDesk giữ bộ lọc từng mục. Không lưu lựa chọn thu chi khi đổi bộ lọc.
- StudentProfile mở đúng hóa đơn theo mã. Dịch vụ đọc local student-admin.cjs thêm id của khoản thanh toán, funds.cjs thêm roomId cho hóa đơn và buổi tính lương. Cần nạp lại parent.cjs sau khi đổi dịch vụ. Không thêm migration, không đổi quyền, cách ghi hoặc công thức. Chế độ tắt local vẫn dùng BillingPageClient. CSATOJ chỉ thay finance_browser.py. Khi quay lui, gỡ liên kết và bộ lọc theo mã trước hoặc cùng lúc với phần đọc.
- P1 tạm tại 3126 đã khởi động lại với dữ liệu học phí mẫu, gia sư ghi lại một lượt thu 100.000 đ trên kỳ mẫu. Dùng tệp đăng nhập mới trong CSATOJ/.local. Đạt 346 ca repo, 443 ca dữ liệu, TypeScript, lint, build local 101/101 và ghép thử Portal main 73e4908 với bộ nhớ đệm Git. Không đẩy hay triển khai.
- Edge đạt finance_browser, funds_browser, journal_browser, tutor_receipts và 74 hộp thoại mỗi chế độ sau khi chạy lại các nhóm bị gián đoạn. Có mô phỏng ghi thu chi của Admin, lỗi 409/503, học viên trùng tên và bảng 202 hóa đơn. Đã thử trên P1 liên kết hồ sơ, đúng lớp, đúng chứng từ, bản nháp, quay lại và vị trí cuộn. Ảnh trước và sau ở CSATOJ/.local/finance-phase1. Kết quả đợt 2 ghi ở mục trên.

## Thu nhập và thu học phí của gia sư · 27/12/2026

- Portal áp dụng `20270119_93_tutor_receipts.sql` sau 92. Thay quy định chỉ Admin thu ở 82. Trang Thu nhập gồm Bảng lương và Thu học phí. Gia sư lọc hóa đơn đã chốt theo lớp, kỳ, học sinh hoặc mã HP, sao chép lời nhắc và xác nhận toàn bộ số dư dương. Chỉ cho lớp đang phụ trách và học sinh đang học trong lớp. Giữ nguyên giới hạn tại hồ sơ và điểm danh. Kỳ lương xếp theo buổi dạy gần nhất. Xem [nghiệp vụ](../CSAT-Learning-Portal/docs/BILLING_LOGIC.md).
- `GET/POST /api/tutor/payments` dùng `tutor_payment_accounts` và `tutor_record_receipt`, ghi chung sổ với Admin và phụ huynh. Không cần dịch vụ OJ. Trong CSATOJ chỉ thay bộ chạy và QA local, gồm lưu thay đổi trên phiên có bật lưu. Khi quay lui, thu hồi EXECUTE của authenticated trên hai RPC thu, hoàn tác giao diện và API, giữ sổ giao dịch.
- Đạt kiểm tra trên PGlite, PostgreSQL 17 và Edge 1366×768, 390×844, 320×640. Đã kiểm tra bản ghi sau bàn giao, điều chỉnh, thu sau khi đóng một phần, thu đồng thời với Admin, Excel, hủy, lỗi số dư và xác nhận 100.000 ₫ trên P1 bằng `qa/tutor_receipts.py --collect`. Admin có một lần thu, phụ huynh thấy đã đóng đủ. Đạt 443 ca dữ liệu, 346 ca kho, 8 ca QA Node, TypeScript, lint và ghép thử Portal main 73e4908. Cổng thử 3126 dùng P1 tạm với học phí mẫu, thay đổi mất khi khởi động lại. Chưa triển khai.

## Tài chính Admin · 27/12/2026

- Đã sửa 11 lỗi trên trang Tài chính và bốn mục con. Tài chính và Chốt kỳ cùng mở `/admin/billing`. Giữ bản nháp theo tài khoản và tháng trong phiên giao diện, kiểm tra lại trước khi chốt. Menu đọc đúng mục con. Lọc, phân trang và Excel hóa đơn dùng chung danh sách. Nút xuất hiển thị ở 320 px.
- Portal giữ độ chính xác hai chữ số thập phân của sổ, phân biệt lương âm với khoản chi vượt, giữ công thức hiện tại. Đối soát xét cả hóa đơn đã trả để tránh ghép nhầm người trùng tên. Mã HP lỗi phải ghép tay. Chọn tối đa 200 dòng mỗi lần. Dịch vụ local nâng cấp quan hệ phân bổ và nhắc phí khi khởi tạo, giữ phần của học sinh khác trên phiếu thu chung. Chi phí gia sư đã xóa vẫn tính theo kỳ, không cho chi mới hoặc bù trừ giữa các hồ sơ đã ẩn danh.
- Đạt 440 ca cơ sở dữ liệu, 346 ca kho, TypeScript, lint nghiêm ngặt và ghép thử Portal 73e4908. Đã kiểm tra Edge 1366×768, 390×844, 320×844 với dữ liệu mẫu, cả 74 hộp thoại sau khi chạy lại các nhóm quá thời gian. Hồi quy ở `database/tests/journal-check.cjs` và `CSATOJ/deploy/csat_v2/qa/finance_browser.py`. Phần CSATOJ chỉ thay kiểm thử. Chưa triển khai. Đã khởi động lại Portal thử cổng 3126 trên dữ liệu P1. Chốt, điều chỉnh, thu 100.000,50 đ và chi 70.000,50 đ trực tiếp, số dư hai chứng từ về 0. Hai ca xóa học sinh và gia sư chạy trên PGlite riêng vì máy thử giới hạn quyền xóa, đã kiểm tra hiển thị kết quả trên 3126.

## Danh sách lớp học của Admin · 27/12/2026

- [Lớp học](KE_HOACH_DANH_SACH_LOP_HOC.md) tại `/admin/classes` dùng bảng năm cột và thẻ điện thoại. Lịch học cố định đọc `fixedWeek`, phân biệt chưa thiết lập, không có lịch và lỗi tải. Đổi hoặc hủy một buổi không đổi lịch tuần. Thao tác mở chi tiết, buổi học, học sinh và các biểu mẫu TeachingForm sẵn có theo trạng thái lớp. Điều kiện theo dõi lớp nằm trong bộ lọc. Giữ mã chương trình trên URL và từ khóa trong ViewState của Admin.
- Portal phân trang khi tắt `NEXT_PUBLIC_CSAT_LOCAL_LESSONS` giữ chức năng chi tiết và dừng dạy. Nạp migration 92 sau 91 để đọc lịch theo nhóm lớp bằng `admin_class_weeks` chỉ dành cho Admin. Có thể hoàn tác giao diện và truy vấn cùng nhau, giữ hàm đọc. Luồng local vẫn lấy lịch từ teaching. Phần CSATOJ chỉ thay bộ chạy thử và kiểm thử. Không sửa dịch vụ OJ. Tiến trình Portal thử đã dừng trong lúc chạy nhiều bộ kiểm thử đồng thời. Đã chạy lại riêng parent.cjs trên VM cũ với dữ liệu mẫu P1, không bật học phí mẫu. Phiên này không lưu thay đổi qua lần khởi động sau. Dùng tệp đăng nhập mới trong CSATOJ/.local nếu phiên cũ đã hết hiệu lực.
- Đã kiểm tra trên Edge 1366×768, 390×844 và 320×640 ở chế độ sáng và tối. Đạt class_directory.py và admin_class_workflow.py. Đối chiếu đủ 74 trường hợp admin_dialogs.py cho mỗi chế độ máy tính và điện thoại sau khi chạy lại các nhóm bị gián đoạn hoặc quá thời gian. Nên chạy tuần tự các nhóm trên phiên phát triển. Trên máy thử, một số lịch tuần, lớp, lỗi ghi và xác nhận cuối được mô phỏng. Bản tắt local được kiểm tra với Supabase giả. Đạt 346 ca kho và 440 ca cơ sở dữ liệu, TypeScript, lint nghiêm ngặt, hai bản build và ghép thử với Portal 73e4908. Ảnh, log kiểm thử nằm ngoài Git tại CSATOJ/.local/class-directory. Chưa triển khai lên máy chủ thật.

## Chương trình học của Admin · 27/12/2026

- Đã làm [ba đợt trên local](KE_HOACH_CHUONG_TRINH_HOC.md) tại `/admin/programs`. Chọn một trong bảy mã, đọc thứ tự học phần, tra số buổi hoặc mã contest, mở danh sách lớp đúng mã. Định hướng theo từng mã có xem trước, chặn bỏ nháp, xác nhận xóa và đối chiếu khi có người khác sửa. Mốc theo khối lưu cả bảng, bảo toàn ô người khác đã sửa ngoài phần nháp. Đồng bộ lựa chọn ngay trước khi cập nhật URL để tránh sửa nhầm khối.
- Portal thêm migration `20270117_91_program_catalog.sql` và GET `/api/admin/program-catalog?program=A2B`, chỉ Admin đọc danh mục khóa mới. Không thay đổi bản lưu từng lớp. Chạy migration trước khi đưa phần danh mục vào sử dụng. Khi quay lui có thể gỡ giao diện và API, giữ hàm đọc. Định hướng và liên kết Studio vẫn phụ thuộc `NEXT_PUBLIC_CSAT_LOCAL_LESSONS`. CSATOJ chỉ đổi bộ chạy và kiểm thử local, chưa sửa máy chủ OJ. Khởi động lại parent.cjs trên máy thử để nạp RPC. Bản xem trước gia sư dùng chung PeerInsight, bộ chạy local giới hạn theo một lớp đang học như trang phụ huynh.
- Kiểm tra Edge trên dữ liệu giả với hai chế độ sáng/tối, 1366, 390 và 320 px. Đạt path_benchmarks, admin_class_workflow, compact_admin_browser và peer_context. Đã kiểm tra thêm/sửa/xóa và phân biệt hai con trong program_directions.py (cần phiên dùng một lần sạch, xác nhận A1 cho lớp 31 rồi dựng lại phiên). Lưu và đọc lại hai nhóm khối liên tiếp bốn lượt, khôi phục đủ bảng. Hai lượt admin_dialogs đạt 72 trường hợp mỗi lượt, đã chạy lại nhóm program sau tinh chỉnh. Lỗi mạng, thiếu BTVN và một số xung đột được mô phỏng. Ảnh và log ngoài Git ở CSATOJ/.local/programs-qa. Chạy peer_context trên phiên phát triển vì dữ liệu dự báo và xem trước gia sư cần chế độ này.
- Đạt 345 kiểm thử kho, 440 kiểm thử cơ sở dữ liệu, TypeScript, lint nghiêm ngặt, kiểm tra kho và build bật/tắt local. Chỉ ghép thử, chưa tích hợp, đẩy Git hoặc triển khai thật.

## Kiểm soát giảng dạy của Admin · 27/12/2026

- [Kế hoạch và nghiệm thu ba đợt](KE_HOACH_KIEM_SOAT_GIANG_DAY.md). Trang `/admin/quality` ưu tiên danh sách, giữ bảng Theo lớp và 12 loại cảnh báo. Số việc theo bộ lọc, trạng thái theo phiên tài khoản. Theo dõi xét mọi tháng, tách gia sư dạy và người xử lý. Lịch và trang này dùng chung DeskLessonDialog. Dùng lại MonthReviewDialog cho bản tháng.
- Chỉ local khi bật NEXT_PUBLIC_CSAT_LOCAL_LESSONS. Trong scripts/local, coordination kiểm tra lại căn cứ và phiên bản trước khi ghi, hỗ trợ case-history phân trang riêng từng việc. quality trả mã buổi và nhận xét liên quan. operations bỏ hạn hẹn cũ khi căn cứ đã đổi. Không có migration mới. CSATOJ chỉ sửa QA. Cần API tương đương trước khi ghép Portal.
- Đạt 345 kiểm thử kho, 440 kiểm thử cơ sở dữ liệu, lint nghiêm ngặt, TypeScript, check:repo, build bật và tắt local 100 trang mỗi lượt. Mô phỏng ghép Portal main 73e4908 đạt 499 tệp của toàn UPDATE 2. Không ghép thật, đẩy Git hoặc triển khai.
- Edge đạt admin_quality, coordination_browser, dashboard_calendar, assignments_browser, admin_class_workflow, compact_admin_browser, admin_month và operations_browser trên phiên kỳ mở. Hai lượt admin_dialogs đạt 68 trường hợp mỗi lượt. Đã chạy lại nhóm tools và admin_quality sau khi sửa màu nhãn trên bản build. Ảnh và nhật ký ngoài Git trong CSATOJ/.local/quality-qa. Thử trên dữ liệu giả, một số cảnh báo và lỗi mạng được mô phỏng. Đã dựng lại phiên phát triển dùng một lần với dữ liệu mẫu sạch, preflight --fixture funds đạt ba vai trò và OJ 25/13.

## Nhận xét tháng của Admin · 26/12/2026

- [Kế hoạch ba đợt](KE_HOACH_NHAN_XET_THANG.md). Trang `/admin/learning` dùng AdminMonthQueue, đếm theo học sinh × lớp × tháng và lọc theo tên, lớp, gia sư, trạng thái, cờ cần kiểm tra. Bộ lọc và nhóm mở được giữ theo tài khoản, tháng và thẻ trình duyệt. Nút Mở lớp giữ tháng, nút ở dòng học sinh mở trực tiếp hộp thoại. Trong hồ sơ lớp, nút Xem tháng đổi kỳ, nút Xem nhận xét mở bài của từng em.
- MonthReviewDialog dùng chung cho trang tổng, lớp, lịch sử lớp, chi tiết buổi và hồ sơ học viên. GET `/api/admin/learning/reviews` giữ đọc cả lớp và hỗ trợ đọc một bản theo lớp, tháng, học sinh, mã nhận xét và kỳ tháng. Giữ chuyển nháp và đính chính riêng. Sửa nội dung vẫn dùng phiên bản và lịch sử của hồ sơ. Gia sư duyệt gửi, phụ huynh chỉ xem bản đã công bố và đính chính.
- Chỉ local khi bật NEXT_PUBLIC_CSAT_LOCAL_LESSONS, `scripts/local/student-admin.cjs` có thao tác review-info và dùng lại review của migration 83. Khi ghép Portal cần chuyển truy vấn lịch sử và thao tác sửa sang API chính thức trước khi bật chúng. Không có migration mới, không đổi mã chấm OJ. Trong CSATOJ chỉ cập nhật bài thử. Không ghép thật, đẩy Git hoặc phát hành.
- Chạy `python -B -X utf8 deploy/csat_v2/qa/admin_month.py` từ CSATOJ trên phiên P1 dùng một lần. Bài thử sửa và đính chính thật trên PGlite mẫu, mô phỏng lỗi tải và chuyển nháp trong trình duyệt. Kiểm tra chuyển nháp thật bằng `database/tests/month-admin.test.cjs`. Khởi động lại phiên dùng một lần sau khi thử. Ảnh trước và sau ở `CSATOJ/.local/month-qa`, ngoài Git.
- Kết quả trên dữ liệu giả gồm 343 kiểm thử kho, 440 kiểm thử cơ sở dữ liệu, kiểm tra kho, lint nghiêm ngặt, TypeScript, build 100 trang khi bật và tắt chế độ local. Mô phỏng ghép Portal main 73e4908 đạt 495 tệp. Đã chạy lại riêng month-admin sau khi thêm trường hợp học sinh ngừng học.
- Trình duyệt đạt admin_month ở 1366 × 768, 390 × 844 và 320 × 720. Đã thử sửa đồng thời, lịch sử, đính chính, lỗi tải sau khi lưu, ẩn nháp, giữ bộ lọc, hộp thoại trong buổi học và tìm không dấu. Đạt student_browser, compact_admin_browser, month_queue, month_review, tutor_phase2_browser và 8 kiểm thử Node từ thư mục CSATOJ. Cả hai lượt admin_dialogs đều đạt 67 trường hợp mỗi lượt trên bản build local. Đã khôi phục máy chủ phát triển với dữ liệu mẫu sạch, preflight --fixture funds đạt ba vai trò và OJ 25/13. AI không tạo nháp khi chỉ có điểm danh. Đã thử viết lại, hoàn tác và công bố cho phụ huynh trên PGlite.
- Để tránh Next.js tự nạp lại trong lúc thử biểu mẫu có thể chạy parent.cjs với CSAT_PROFILE_TEST=disposable và CSAT_QA_BUILT=1 sau khi build riêng cho máy thử với NEXT_PUBLIC_CSAT_LOCAL_LESSONS=1, URL Supabase loopback cổng 53678 và khóa giả synthetic-anon. Giữ mặc định máy chủ phát triển để thử tutor_phase2_browser vì API xem trước hồ sơ học tập cho phụ huynh chỉ mở ở chế độ phát triển.

## Trang chủ Admin · Lịch toàn trung tâm · 26/12/2026

- [Kế hoạch và nghiệm thu](KE_HOACH_TRANG_CHU_ADMIN.md). Khi bật NEXT_PUBLIC_CSAT_LOCAL_LESSONS, Trang chủ giữ danh sách hôm nay tại `#today` và dùng CalendarDesk ở `#calendar`. Cả hai menu bỏ trang lịch riêng. Danh sách lớp dẫn đến lịch trên Trang chủ. Đường dẫn `/admin/schedule` chuyển hướng và giữ tham số. Giữ chặn yêu cầu học bù cũ.
- Bấm buổi hôm nay hoặc cảnh báo contest mở chung popup của lịch. Đổi tháng tài chính độc lập với ngày, chế độ và bộ lọc lịch. Sau khi lưu cập nhật tổng quan, cảnh báo và lịch. Không đổi API, quyền, schema, lịch của Gia sư hoặc Phụ huynh. Giữ DashboardClient khi tắt chế độ local. CSATOJ chỉ thay bộ thử trong deploy/csat_v2/qa.
- Dùng dashboard_calendar.py để thử đường dẫn cũ, bộ lọc, mở lại popup, bàn phím, vị trí cuộn, lỗi tải và nháp thông báo. Dữ liệu buổi hôm nay và cảnh báo contest trong bài này là mô phỏng. Trên phiên PGlite riêng đã xác nhận đổi buổi sang hôm nay rồi hủy (0 → 1 → 0), kiểm tra sổ không đổi, xác minh đơn giá và danh sách, lưu điểm danh và tạo thông báo. Xác nhận giao contest được mô phỏng tại trình duyệt. Không phát hành.
- Đạt 343 kiểm thử repo, 7 kiểm thử DB liên quan, lint nghiêm ngặt, typecheck, build bật và tắt chế độ local (100 trang), check:repo và mô phỏng ghép Portal 491 tệp. Đạt admin_class_workflow, operations_browser trên kỳ mở, compact_admin_browser, coordination_browser, assignments_browser và hai lượt admin_dialogs ở 1366, 390 và 320 px. Ảnh đối chiếu trong CSATOJ/.local/home-qa, ngoài Git.
- Trong lúc kiểm tra lại, tiến trình Node thử đã dừng. Khởi động lại riêng Portal thử với CSAT_PROFILE_TEST=disposable, CSAT_QA_TUITION=1, CSAT_QA_FAMILY=1 và VM đang chạy. preflight --fixture funds đạt ba vai trò và 25/13. Phiên đăng nhập thử được cấp lại. Chưa kiểm tra trên dịch vụ thật.

## Bỏ luồng học bù · 26/12/2026

- Rà lại sau khi gỡ. Liên kết cũ chứa action hoặc view xếp bù kèm mã buổi chỉ mở lịch. Cả hai vai trò bị chặn khi xem trước và xác nhận yêu cầu cũ. Không gắn links hoặc original vào đối tượng buổi học. scripts/local/legacy-lessons.cjs tập trung các ràng buộc trên bản lưu cũ để giữ đúng danh sách, phí và chống thu trùng. Lịch sử thao tác đã phát sinh được giữ nguyên.
- Đợt rà lại đạt 343 kiểm thử repo, 9 kiểm thử DB local gồm điều phối, ghi danh và tài chính, verify-workflows, coordination_browser, lint, typecheck và mô phỏng ghép Portal. Không chạy lại toàn bộ bộ DB trong đợt rà này.

- [Phạm vi và nghiệm thu](KE_HOACH_BO_BUOI_BU.md). Mục này thay thế các hướng dẫn về học bù trong những lần bàn giao trước. Gia sư dùng **Tạo buổi lẻ** cho cả lớp qua add_sessions. Điểm danh vắng và hủy buổi không tạo việc chờ. Học phí buổi lẻ độc lập, không tự miễn nếu buổi trước đã tính phí.
- Portal bỏ route /api/tutor/makeup, các lựa chọn, bộ lọc, báo cáo và đánh dấu học bù. Giữ từ chối miễn nội dung giáo trình, nộp bài muộn và bù trừ tài chính. CSATOJ chỉ sửa công cụ gia đình và QA local, loại thẻ 8 và 9 nhưng giữ số thứ tự các thẻ còn lại. Không sửa dữ liệu OJ thật.
- Local bỏ tạo mới makeup và join. scripts/local/legacy-lessons.cjs dọn bảng rỗng khi mở máy chủ, không cài quyền khách trên máy mới. Bản lưu có liên kết giữ nguyên danh sách, ngày, phí, điểm danh, lịch sử và kiểm tra thu trùng. Không tự chuyển buổi riêng thành buổi cả lớp. Trước khi bỏ phần tương thích cần đối chiếu các liên kết còn dữ liệu trên từng bản lưu. Máy thử P1 có 0 liên kết khách trước khi khởi động lại. Chưa kiểm kê dữ liệu thật.
- Đã đạt 343 kiểm thử repo, 439 DB, 8 Node QA, verify-workflows, lint, typecheck, build 100 trang và mô phỏng ghép Portal 491 tệp. Trình duyệt đạt coordination_browser, growth, tutor_schedule_profile và các nhóm calendar, extra, batch của admin_dialogs trên desktop và mobile, gồm chiều rộng 320 px. single_session.py đã tạo buổi lẻ, kiểm tra danh sách và phí, thử trùng giờ, quay lại rồi hủy, đối chiếu sổ và điểm danh. Chỉ chạy bộ này với CSAT_PROFILE_TEST=disposable trên máy thử P1. Đã khởi động lại phiên P1 có kỳ chốt để bỏ dữ liệu phát sinh khi thử. Chưa tích hợp, đẩy Git hoặc triển khai.

## Kiểm tra P1 local · 26/12/2026

- [Hướng dẫn khôi phục và bằng chứng](P1_LOCAL.md) đi cùng bản audit tách biệt trên nhánh audit/p1-local. Mốc đầu vào 28af295 đã gồm một số cập nhật QA. Manifest, bundle, bản sao .local và log lưu ngoài kho. Không reset main.
- Menu buổi học gia sư dùng một nút. Lịch, nhận xét, hồ sơ, bản nháp cuộc thi, điểm danh và nội dung đã được kiểm tra theo giao diện hiện tại. Dựng máy thử bằng start-local.ps1 -P1 cho kỳ mở hoặc thêm -Tuition cho kỳ đã chốt. Luôn kiểm tra đúng bộ dữ liệu trước khi chạy.
- Đã kiểm tra 11 bộ browser theo kế hoạch và hai bộ từng lệch giao diện. Hai nhóm hộp thoại Admin cần chạy lại riêng trên desktop và mobile. Bản sạch đạt 345 bài repo, 440 bài database, 8 bài Node QA, typecheck, lint, build 101 trang. Mô phỏng ghép Portal đạt 488 tệp.
- Chưa nghiệm thu dịch vụ thật. Bước tiếp theo là kiểm tra Supabase, Auth, Storage và các nhà cung cấp ngoài trên staging tách biệt. Chưa phát hành.

## Ba Portal · Thao tác tại chỗ và giữ trạng thái

- Admin dùng chung chi tiết buổi học tại lịch và hồ sơ lớp. Giữ bộ lọc học viên và tháng nhận xét. Trên màn hình hẹp, lịch tuần/tháng xếp theo ngày và thanh trạng thái tự xuống dòng. Chọn ngày để xem đủ 24 giờ.
- Gia sư mở điểm danh, cuộc thi và kiến thức ngay tại lớp hoặc lịch dạy. Vẫn hỗ trợ đường dẫn trực tiếp. Bộ lọc giữ trong phiên. Nháp điểm danh và nội dung học lưu trong localStorage theo tài khoản, lớp và buổi. Chỉ xóa sau khi lưu thành công hoặc xác nhận hủy. Khi dữ liệu gốc thay đổi, không tự áp nháp cũ. Dữ liệu nháp nằm trên trình duyệt đó, không đồng bộ thiết bị. Mã chương trình cũ chỉ dùng để lọc lớp hiện có.
- Phụ huynh giữ con, ngày, chế độ lịch và kỳ học phí khi đổi mục. Đổi lớp giữ tháng nếu có dữ liệu. Thông báo bài tập local dẫn đến tháng học của lớp. Nút liên hệ nằm trên thanh công cụ, học liệu vẫn mở được từ đó.
- Chỉ sửa Portal và kịch bản kiểm thử trong CSATOJ. Dùng API và dữ liệu OJ hiện có, không đổi lược đồ. Edge trên máy thử với dữ liệu mẫu ở 320, 390 và 1366 px. Đã chạy lại các nhóm Admin bị quá thời gian. Mô phỏng chương trình đã xác nhận và phản hồi ghi điểm danh. Chưa triển khai.

## Portal Admin · Quy ước cho mọi lần sửa giao diện

1. Cùng nghiệp vụ dùng chung biểu mẫu, nhãn, thứ tự hành động, màu và cách xác nhận tại mọi điểm mở. Dùng Dialog, useConfirm và useAlert của Portal. Với dialog HTML hiện có, dùng app/admin/dialogs.css và data-admin-actions. Kiểm tra cả trang nhúng.
2. Chỉ cuộn khi nội dung dài. Tận dụng chiều ngang trên máy tính, nhóm mục tùy chọn trên điện thoại. Giữ ô bắt buộc, vùng bấm và bản nháp. Tránh cuộn lồng và cuộn nền. Giữ tiêu đề và nút chính trong tầm nhìn khi đủ chiều cao.

- Khi thêm hoặc sửa pop-up, bổ sung ca kiểm thử tại CSATOJ/deploy/csat_v2/qa/admin_dialogs.py. Từ CSATOJ chạy `python -B -X utf8 deploy/csat_v2/qa/admin_dialogs.py .local/dialogs` và chạy lại với `.local/dialogs-mobile --mobile` trên máy thử có dữ liệu mẫu. Đối chiếu ảnh, vị trí nút, nhập liệu, lỗi, xem trước, quay lại, hủy, xác nhận và giữ bản nháp. Không đưa ảnh hồ sơ hay thông tin đăng nhập vào Git.
- Đợt 25/12/2026 đã áp dụng khung theo phạm vi Admin, chỉnh biểu mẫu gia sư, học viên, phụ huynh, lớp, lịch, chất lượng, tài chính và lời nhắc. Portal có kiểm thử chặn lời nhắc mặc định trong scripts/tests/admin-dialogs.test.cjs. OJ có hộp xác nhận trong assignments.html. Phần máy thử và dữ liệu mô phỏng chỉ dùng local. Khi ghép hoặc hoàn tác giữ thay đổi CSS, layout và biểu mẫu đi cùng nhau. Không đổi API, cơ sở dữ liệu hoặc phân quyền.
- Đã kiểm tra theo nhóm trên Edge tại 1366×768, 390×844 và 320×640. Một số lượt chạy dài bị tải lại trang trong môi trường phát triển nên đã chạy lại từng nhóm. Typecheck, lint:strict, check:repo, test:repo (336), test:db (434) và thử ghép Portal 73e4908 đạt. Chưa xác minh thiết bị thật, mọi nhánh phân quyền hoặc các thao tác ghi cuối trên hệ thống thật.

## Admin · Giao diện popup lớp

- Khôi phục phạm vi StudentAdmin.module.css cho biểu mẫu chuyển lớp và lịch trong Classroom. Dùng formHost cho dialog gốc, popupHead và popupBody cho hộp thoại Portal. Giao bài nhúng đọc màu từ trang cha cùng nguồn. Edge kiểm tra chuyển lớp 360/1360 px, giao bài 320/1360 px, lịch, chi tiết và tổ chức. Không ghi thay đổi nghiệp vụ.

## Admin · Chuyển lớp thống nhất

- UPDATE 2 local, trước khi bỏ cơ chế cũ, cả oj-access.moves và students.legacy đều trả 0 dòng. Đã bỏ biểu mẫu OJ, tác vụ và bảng cũ nếu trống. Bản lưu có lịch cũ sẽ dừng nâng cấp để đối chiếu. Giữ nhãn nhật ký cũ. Dùng StudentEditor và student-admin.cjs từ hồ sơ và chi tiết lớp. Không đổi máy chấm.
- Edge kiểm tra cả hai điểm mở và trang OJ. 9 bài local bao gồm chuyển quyền OJ, 335 bài repo và ghép thử đạt. Thử riêng với bảng trống, chưa tạo và còn lịch chờ/lỗi. Không chuyển học sinh trên phiên đang dùng.

## Admin · Liên kết OJ trong hồ sơ

- Gia sư và học viên mở ProfileAccess tại chỗ theo mã hồ sơ, kể cả Thao tác → Xem thêm → Quyền OJ. Dùng lại Access, giữ trang quản lý riêng. Edge kiểm tra 5 đường mở trên 3 hồ sơ, chưa đổi liên kết. Không thay đổi lịch chuyển lớp cũ.

## Admin · Chi tiết lớp · 25/12/2026

- UPDATE 2 local mở chi tiết buổi, giao bài, học bù, tổ chức và tài khoản OJ tại trang lớp. StudentEditor nhận ghi danh nguồn cho chuyển lớp. Giữ trang quản lý OJ độc lập, hồ sơ đầy đủ và đối soát tài chính. Giữ tab đã mở để bảo toàn bản nháp. assignments.html báo thay đổi cho Portal sau khi ghi hoặc gỡ contest. Không đổi schema hay máy chấm.
- Edge đã mở tám tab, kiểm tra bản nháp lịch và popup lớp ở 320/1360 px. 335 test repo và 7 test nghiệp vụ trên DB giả đạt. Chưa ghi thay đổi trên lớp đang dùng hoặc giao contest thật.

## Admin · Popup buổi học

- Trong Chi tiết lớp local, dùng lại Editor của CalendarDesk, giao bài embedded theo session và bảng Lesson theo dòng contest. Tổng quan mở lịch tuần khi chưa thiết lập. Edge kiểm tra mở đúng buổi, giữ tab và mở thiết lập. Không ghi lịch hay giao contest thử trên lớp đang dùng.

## Admin · Contest của lớp

- Tab OJ của Chi tiết lớp dùng Dialog với assignments.html ở chế độ embedded=1 và classPopup=1. Cố định lớp, chọn buổi khi giao bài, giữ mục Khác khi mở Contest khác. Dùng lại dịch vụ giao bài local, không đổi OJ. Edge 320 và 1360 px đã kiểm tra mở, đóng, giữ tab và lớp. Chưa giao contest thật.

## Admin · Tạo lớp · 25/12/2026

- Portal dùng migration 88 cho danh sách học sinh, kiểm tra trùng lịch theo buổi, lưu lịch tuần và hình thức học. Lớp cũ giữ hình thức chưa xác định. Lớp 1–1 giới hạn một ghi danh hoạt động. Giữ đường nhập khóa cũ không gửi hình thức và lịch tuần. Khi ghép cần áp dụng migration trước giao diện.
- Riêng local, parent.cjs lọc ID mô phỏng và chặn ghi danh chúng. Giữ ba lựa chọn tổ chức OJ. Chưa tạo tổ chức thật. Edge kiểm tra 320–1360 px, lưu và tải lại trên PGlite riêng, Chrome kiểm tra lớp trống và giới hạn ghi danh. Đạt 434 test DB, 335 test repo, typecheck, lint:strict, check:repo và ghép thử 73e4908. Không triển khai.

## Admin · Chi tiết gia sư · 25/12/2026

- [Phạm vi, kết quả và giới hạn](KE_HOACH_CHI_TIET_GIA_SU_ADMIN.md). UPDATE 2 local thay TeacherProfile bằng TutorDetail. Năm mục chính giữ đủ tám đường dẫn. Bộ lọc chỉ tồn tại trong layout Gia sư. Tổng quan luôn dùng tuần hiện tại. Chất lượng truy đến từng buổi kể cả lớp đã bàn giao.
- scripts/local/teaching.cjs ghi oldTutorId theo ngày hiệu lực trong giao dịch. Đợt chuyển cũ chỉ suy ra người bàn giao khi lịch sử lớp xác định được. Giữ nguyên RPC, migration, nhánh Supabase, quyền và máy chấm. Khi ghép cần ánh xạ nhật ký và dữ liệu local sang dịch vụ thật.
- Đạt 335/335 test:repo, 432/432 test:db, 6/6 Node QA OJ, kiểm tra Django về quyền và giao bài, build, typecheck, lint:strict, check:repo và thử ghép Portal main 73e4908. Edge và Chrome kiểm tra 320–1360 px, bộ lọc, lịch, hồ sơ, chuyển lớp và quyền ba vai trò. QA chỉ mô phỏng phản hồi xóa gia sư trên trình duyệt. Đã dừng máy chủ và VM thử riêng.

## Thêm gia sư · Hồ sơ hiển thị cho phụ huynh · 24/12/2026

- Trong TeachingForm, mở mục dưới thông tin liên hệ để nhập ảnh, THPT, niên khóa, đại học, ngành và thành tích. Dùng chung PublicFields và TutorProfileCard với hồ sơ hiện có. Không thêm dòng ghi chú. Có thể bỏ trống toàn bộ. Nếu nhập niên khóa thì điền đủ hai năm theo quy tắc hồ sơ hiện tại.
- Chỉ ở UPDATE 2 local, scripts/local/teaching.cjs dùng save_tutor_profile và local_avatars trong giao dịch tạo tài khoản. qa/parent.cjs nhận ảnh mã hóa trong yêu cầu quản trị teaching. Không đổi migration hoặc bộ chấm. Khi tích hợp Portal thật cần dùng Storage thật.
- Đạt 12 kiểm thử DB/API liên quan, gồm trống, một phần, đủ ảnh, niên khóa sai và ảnh hỏng. Edge teaching_browser.py kiểm tra thêm, xem trước, chỉnh lại, gỡ ảnh ở 320/390/1360 và hồi quy trang Gia sư, Lớp, contest. TypeScript, lint các tệp liên quan và kiểm tra ghép Portal đạt. Chỉ lưu tài khoản thử trong DB tách biệt.

## Admin Gia sư · 24/12/2026

- [Phạm vi và kiểm thử](KE_HOACH_ADMIN_GIA_SU.md). UPDATE 2 local dùng TeachingAdmin và 23 ca chung với hồ sơ. Đã bỏ hai cột cũ và dòng kỳ tính. Phân công nằm trong menu. Slots nhập giờ vẫn cần cho gia hạn lớp.
- Admin cập nhật email từ hồ sơ, xác nhận trước khi ghi đồng thời Auth và liên hệ, kiểm trùng và lưu lịch sử. Chỉ dùng PGlite local, không thay đổi Portal gốc, OJ hay migration. Khi ghép cần API Auth thật. Không áp dụng SQL này cho dịch vụ thật.
- Đạt 432/432 test DB, 6/6 test OJ QA, typecheck, lint:strict, check:repo và kiểm tra ghép main 73e4908. test:repo đạt 329/332 cả trước và sau, cùng ba lỗi Excel xuất lớp, thù lao và tải lỗi. Edge teaching_browser.py kiểm tra bộ lọc 320–1360 px, menu, focus, tab, xem trước và đường dẫn giao contest. Chrome profile_browser.py xác nhận thêm/đổi email, chặn trùng, lưu lịch, phiên cũ và ba vai trò. DB kiểm tra hoàn tác khi ép lỗi ghi sau bước Auth.
- QA dùng máy chủ riêng, tắt ghi đồng bộ quyền OJ trên bản thử và bỏ kiểm tra so sánh tuần do thiếu dữ liệu mẫu. Đã dừng bản thử. Portal 3126 chạy chế độ lưu bình thường. Đối chiếu gia sư, lớp, buổi và nhật ký trước/sau khởi động khớp. Admin xem trước đổi email thành công, hai vai trò khác nhận 403. Bài nộp mẫu v2qa01 số 26 trên OJ local đạt 100/100. Chưa thử đăng nhập bằng mật khẩu thật hay thi riêng trên máy chủ thật.

## Lịch rảnh gia sư · 24/12/2026

- [Kế hoạch và nghiệm thu](LICH_RANH_GIA_SU.md). Portal chạy migration 87 sau 86. Trước nâng cấp sao lưu lịch cũ. Khoảng cũ chỉ giữ các ca nằm trọn trong khoảng đã khai. Thiếu slots là mặc định rảnh, mảng rỗng sau nâng cấp là chủ động bận hết.
- tutor_profile_detail trả busy riêng cho Admin và chủ hồ sơ. Tính lại theo class_week và tutor_on của lớp active khi đọc. Chạm đầu hoặc cuối cũng khóa ca. Chuyển lớp không sửa lựa chọn riêng. Buổi lẻ chỉ ảnh hưởng kiểm tra lịch thực tế. Tab đã mở cần tải lại nếu phiên khác đổi lịch.
- lib/tutor-week.ts dùng chung cho hồ sơ, phân công và điều phối local. QA parent.cjs nạp migration, profile_browser.py dùng máy chủ disposable. Không đổi API hay bộ chấm OJ.
- Đạt 29 kiểm thử liên quan Portal/OJ, TypeScript, lint, kiểm tra ghép Portal, Chrome ba vai trò 320/390/1360 và Edge teaching_browser.py (lọc, xem trước, tab, contest). Đã khôi phục chế độ lưu bình thường, hai API hồ sơ trả cùng lịch. test:repo còn ba kỳ vọng Excel cũ. Kiểm tra riêng trong bộ nhớ với vị trí ClassDetail và cột thực nhận hiện hành đạt 4/4, không sửa Excel.

## Rà soát sau hợp nhất · 24/12/2026

1. Trong UPDATE 2 local, **Thêm gia sư** tạo hồ sơ và tài khoản mẫu cùng lúc. Chế độ Portal gốc giữ API cấp tài khoản riêng. Không gửi mật khẩu hoặc thư thật.
2. **Sửa lịch** từ dòng và chi tiết buổi mở cùng biểu mẫu tại Lịch học. Kỳ đã chốt, buổi đã bắt đầu hoặc đã điểm danh không cho đổi lịch. Đổi lịch và học bù dùng `coordination` để kiểm tra trùng, danh sách và phí.
3. Cảnh báo chưa nộp BTVN và kết quả giảm dẫn tới những buổi tạo cảnh báo trong đúng lớp. Giữ cách tính của OJ và các trường hợp miễn.
4. **Nhận xét tháng** giữ tháng khi vào lớp từ nút lớp, hàng đợi hoặc quay lại. Bộ chạy QA loại các lớp mẫu đối chiếu khỏi danh sách quản trị và hàng đợi tương ứng.
5. **Cài đặt chung** lưu liên hệ và email cùng phiên bản. Nhật ký tải độc lập. Quyền gửi và mẫu thư giữ nguyên. Từ migration 93 gia sư được ghi nhận thu theo phạm vi lớp.
6. **Buổi đã chốt** nhận bộ lọc lớp và buổi. Có lối về lớp và xóa bộ lọc.
7. **Hồ sơ** tách phần nội bộ khỏi phần hiển thị với phụ huynh. Tài khoản nằm trong mục có thể mở rộng. Các đường dẫn cũ vẫn vào đúng hồ sơ.
8. Gỡ hai mô-đun học sinh và ba thành phần học tập không còn nơi gọi, các kiểu cũ và hai nhánh sửa lịch, học bù của `teaching`. Giữ dữ liệu lịch sử, luồng Supabase, trang lộ trình và màn hình học bù ở Lịch học.

Trên Lịch dạy gia sư, thẻ mở Điểm danh. Số cuộc thi hoặc “Chưa giao bài” nằm dưới Trực tuyến. Giao bài trong CSATOJ của buổi hoặc giao riêng cho lớp như trước. Không đổi máy chủ OJ, migration hay dữ liệu thật.

Kiểm tra trên dữ liệu giả đạt 275/275 bài Node trong 47 tệp, TypeScript, ESLint phạm vi thay đổi và 11 bộ Edge. Kiểm tra lại cả ba vai trò, các cỡ 320, 390 và 1360 px, liên kết cũ, bộ lọc, chuyển tháng, xem trước email, ghi sổ và luồng OJ. Bổ sung dữ liệu mô phỏng cho cảnh báo nhiều buổi, chứng từ và trạng thái điểm danh mới. Xác nhận ghi chạy trong kiểm thử riêng hoặc được chặn trên trình duyệt. Kiểm tra ghép thử với Portal main `73e4908` đạt, rà 1.010 tệp không có phát hiện. Chỉ khởi động lại dịch vụ Portal local với bản lưu đã ký, giữ nguyên máy ảo OJ.

## Hợp nhất Portal Admin · 24/12/2026

- Đã làm sáu mục trên UPDATE 2 local. [Bảng thao tác và vị trí mới](KE_HOACH_DON_DEP.md#hợp-nhất-portal-admin--24122026). Bỏ trang cây gia sư và dữ liệu lồng chỉ dùng cho cây trong `qa/parent.cjs`. Danh sách gia sư giữ tên học sinh và cảnh báo hạn lớp. Tab Hồ sơ chứa thông tin nội bộ, phần công khai và tài khoản. Danh sách giữ Thêm gia sư và khôi phục yêu cầu xóa đang chờ.
- Hồ sơ lớp Admin dùng chung `ClassDetail`, `ClassStudentsSection`, `ClassScheduleSection` và `ClassTermsSection` với chế độ Portal gốc. Khi bật `NEXT_PUBLIC_CSAT_LOCAL_LESSONS`, `TeachingAdmin` sắp xếp thao tác theo tab. Liên kết thiết lập cũ mở cùng hồ sơ. Đường dẫn nhận xét cũ chuyển đến đúng lớp và tháng. Danh sách, biểu mẫu và tài chính gốc vẫn dùng khi tắt chế độ local.
- Chương trình học nằm ở `/admin/programs`, nhận xét tháng ở `/admin/learning`, email nội bộ ở `/admin/settings`. Mở Lịch sử tài chính từ Tài chính, dùng chung điều hướng giữa nhật ký và kỳ hóa đơn. Báo cáo có menu riêng và lưu mục trên URL. Liên kết OJ theo nhóm nằm trong danh sách tương ứng.
- Đợt này dùng API có sẵn, không cần migration hay cập nhật máy chủ OJ. Thay đổi bên CSATOJ giới hạn ở bộ chạy và kiểm thử Portal local cùng hướng dẫn. Giữ kiểm tra quyền theo vai trò ở từng dịch vụ. Không đẩy Git, không triển khai, không gửi email hoặc thao tác Auth thật.
- Đạt TypeScript, ESLint các phần liên quan và 81 kiểm thử Node trong 21 tệp. Chín bộ Edge đạt gồm `teaching_browser`, `admin_class_workflow`, `learning_cleanup_browser`, `path_benchmarks`, `operations_browser`, `journal_browser`, `compact_admin_browser`, `assignments_browser`, `admin_console_browser`. Kiểm tra cả ba vai trò, điểm contest, quyền bị từ chối, bộ lọc, mở liên kết cũ, xuất Excel, xem trước điểm danh và điều chỉnh sau chốt. Cập nhật kỳ vọng của bộ thử phụ huynh theo dữ liệu lớp đã chọn, mã AB cũ và vị trí hạn bài tập. Không sửa giao diện phụ huynh.
- Kiểm tra bổ sung trên Edge ở 320, 390 và 1360 px cho tám mục hồ sơ lớp, cả sáng và tối. Excel lớp khớp 7 buổi và học phí 2 học sinh. Giả lập phản hồi cho lớp trống, đã kết thúc, 75 học sinh và OJ mất kết nối. Nhật ký thử trống nên `journal_browser.py` dùng dữ liệu tạm từ `operations-local.test.cjs` và chặn thao tác ghi. Bản thử chặn cấp và xóa tài khoản thật. Kiểm tra ghép với main Portal `73e4908` đạt trong kho tạm, kiểm tra 1.015 tệp không có phát hiện.
- Khi chạy nhiều bộ Edge liên tiếp, Node thử nghiệm hết bộ nhớ ở giới hạn 4 GB. Đã khởi động lại riêng `qa/parent.cjs` với `--max-old-space-size=8192` bằng bản lưu đã ký của cùng phiên. Không khởi động lại máy ảo OJ hoặc đổi giới hạn mặc định của dự án.

## Điều hướng Admin và điểm contest · 24/12/2026

- Bỏ trang bảng điểm Admin và chế độ Kênh phụ huynh. Menu tài khoản → Cài đặt chung quản lý liên kết HTTPS trên hồ sơ từng con. Cài đặt chung chứa email nhắc gia sư, tổng hợp Admin, xem trước và nhật ký. Biểu mẫu chung kiểm tra revision khi lưu. Máy thử chỉ hỗ trợ xem trước email.
- Liên kết CSATOJ dùng /admin/oj/access, kể cả luồng mã kết nối khi tắt chế độ local. Trong UPDATE 2, mở Buổi học hoặc danh sách contest của lớp → Xem trên OJ. Cập nhật kèm CSATOJ/deploy/csat_v2/studio.py để studentResults trả keys cùng phạm vi với names. Chưa có mã thì giữ tên/ID, không đoán URL. OJ kiểm tra quyền theo phiên riêng. Giữ API điểm, đồng bộ nền và phân quyền. Không cần migration.
- Đã kiểm tra TypeScript, 17 test Node, assignments_browser.py, compact_admin_browser.py, lưu và khôi phục cấu hình giả, xem trước email, mở hồ sơ con và bảng xếp hạng local, thử ghép Portal main 73e4908 thành công. Chưa gửi email thật, chưa triển khai.

## Điểm danh, một đoạn nhận xét và contest từng buổi · 23/12/2026

- Portal dùng migration 84 sau 83. Gia sư chính đánh dấu mất tập trung tại dòng học sinh có mặt. Khi chốt, take_attendance_safe lưu cùng điểm danh và nội dung trong một giao dịch. Buổi đã khóa chỉ cho sửa ghi nhận tập trung qua API local có sẵn. Đã bỏ khối Theo dõi buổi học và truy vấn bài tập ở đó. Không đổi phép tính cảnh báo gia đình.
- Các vai trò dùng reviewParagraph để đọc văn bản cũ. Admin sửa một ô và lưu bản mới vào general_assessment, giữ lịch sử trước khi sửa. Cập nhật cả phần tóm tắt gia đình. Không đổi trạng thái công bố.
- Hồ sơ học viên Admin dùng trực tiếp LessonCatalog như gia sư. API local lesson-contests chỉ mở cho Admin với buổi thuộc đúng lớp. Portal dùng vai trò Admin và ghi người giao/gỡ thực tế. OJ dùng tài khoản staff CSAT_CONTEST_ADMIN (local quan_tri) có quyền create_private_contest cho Admin, độc lập với liên kết gia sư. Tài khoản này là người tạo và tác giả contest mới từ mẫu. Thiếu cấu hình hoặc bị khóa thì từ chối. Cần cập nhật đồng thời lesson-catalog.cjs và catalog.py, builder.py. Sửa tên và thời gian contest đã giao trên OJ. Giao hàng loạt vẫn ở quản lý lớp. qa/parent.cjs nạp migration 84.
- Đề xuất cho đợt OJ tiếp theo (chưa triển khai, 23/12/2026). Tận dụng Author/Curator và quyền sửa trực tiếp trên OJ. Admin sửa được mọi contest của trung tâm, kể cả khi gia sư chưa liên kết OJ. Gia sư chỉ sửa được contest của lớp đang phụ trách, bất kể ai tạo. Khi đổi gia sư, tự động thu hồi quyền người cũ và cấp cho người mới khi đã liên kết. Không cần thêm trình sửa chi tiết trên Portal.
- Kiểm tra dữ liệu giả trên PostgreSQL, PGlite và Edge. Đã thử lưu điểm danh, tải lại, lỗi giao dịch và sửa nhận xét. Kiểm tra xem trước contest bằng dịch vụ local, mô phỏng ghi giao và gỡ trong trình duyệt để tránh đổi bài trên OJ.

## Nhận xét định kỳ thay nhận xét buổi · 23/12/2026

- Migration 83 sau 82 lưu nhận xét từng học sinh theo buổi và đính chính vào csat_internal.retired_session_reviews, chặn tạo lại. Bảng lesson_reports và lesson_report_edits cũ của lớp giữ nguyên nếu đã có, ngừng đọc và ghi. Không xóa nội dung giảng dạy, bài tập, điểm danh hoặc tiến độ.
- Học viên → Nhận xét cho Admin sửa nội dung ngày, tuần, tháng. RPC admin_edit_period_review kiểm tra quyền và phiên bản, giữ nguyên tác giả và trạng thái. Lịch sử văn bản ở csat_internal.period_review_edits. Gia sư xem lại nội dung khi quay lại trình soạn, giữ bản đang nhập. Phụ huynh xem bản đã công bố. AI bỏ nguồn nhận xét theo buổi.
- Local dùng scripts/local/student-admin.cjs và teaching.cjs qua CSATOJ/deploy/csat_v2/qa/parent.cjs. Gia sư ghi nhận và hủy mất tập trung trong Điểm danh. Không đổi máy chấm OJ hay khóa sổ. Đã thử migration, quyền, xung đột bản lưu và ba vai trò trên dữ liệu giả.

## Phân quyền gia sư và nhận xét buổi học · 23/12/2026

- Portal áp dụng migration 82 sau 81. Quy định chỉ Admin xem và ghi nhận thu của 82 đã được thay thế một phần ở 93, xem mục Thu nhập và thu học phí. Hồ sơ gia sư chỉ hiển thị học sinh và lịch sử trong lớp đang phụ trách. Giữ liên kết CSATOJ, gia hạn, lịch cố định, buổi lẻ, học bù theo lớp và hủy buổi. Quy định khóa sổ giữ nguyên.
- Riêng môi trường local, scripts/local/teaching.cjs lưu nhận xét chung và lịch sử trong csat_internal.lesson_report_edits. Mỗi lần lưu kiểm tra phiên bản, người sửa và phạm vi lớp. Chỉ đọc lại nhận xét cũ của gia sư thực dạy. Không chuyển ghi chú riêng của Admin sang nội dung chung. CSATOJ/deploy/csat_v2/qa/parent.cjs nạp migration và đồng bộ quyền API local. Không đổi máy chấm OJ.
- Đã thử trên dữ liệu giả với PostgreSQL 17, PGlite và Edge. Kiểm tra hai chiều Admin và gia sư, xung đột bản sửa, khóa sổ, học bù, hồ sơ học sinh và Excel thu nhập. Khi ghép Portal cần chuyển luồng nhận xét local sang dịch vụ chính thức.

## Chỉ Admin tạo và ghi danh học sinh · 23/12/2026

- Migration 81 gỡ tutor_create_class_student. API gia sư trả 403 cho create_student, add_student và enroll. manage_class đã giới hạn ghi danh cho Admin. Giữ dữ liệu cũ và xử lý liên hệ chờ xác minh trong Học viên.
- Portal bỏ nút tạo học sinh của gia sư và nhánh biểu mẫu tương ứng. CSATOJ chỉ đổi bộ chạy local qa/parent.cjs để áp dụng migration và bỏ RPC cũ. Kiểm tra quyền và ghi danh Admin bằng admin-enrollment.test.cjs và api-permissions.test.cjs.

## Liên kết phụ huynh khi thêm học sinh · 23/12/2026

- Portal dùng FamilyChoice khi quản trị viên thêm học sinh. Mặc định Liên kết sau. Không có nhu cầu loại học sinh khỏi nhắc việc, nhập phụ huynh và đối soát, có thể bật lại. Liên kết ngay cần số di động, tên và liên kết liên hệ có thể để trống. Tên mặc định là “Phụ huynh”.
- Migration 80 sau 78–79 xử lý lựa chọn trong cùng giao dịch lưu học sinh. Số mới giữ luồng tạo hồ sơ. Các số đã đăng ký do gia sư nhập trước migration 81 vẫn chờ xác minh. Quản trị viên kiểm tra số, phiên bản và lý do trước khi thêm con. Bộ lọc và Excel tách liên kết gia đình, quyền xem và Google. Đối soát và nhập hàng loạt dẫn đến đúng học sinh.
- Khi đọc buổi điểm danh, scripts/local/teaching.cjs đặt lại vai trò kết nối dùng chung sau lượt xem hồ sơ của gia sư. Đã thử lại thứ tự gia sư xem học sinh, quản trị viên mở buổi và gia sư bị từ chối ở đường dẫn dành cho quản trị viên.
- Phần chạy local dùng scripts/local/student-admin.cjs và CSATOJ/deploy/csat_v2/qa/parent.cjs. Không đổi nghiệp vụ OJ. Khi ghép cần áp dụng đủ migration và nối màn hình quản trị với API Portal. Kiểm tra trên PGlite và Edge bằng dữ liệu giả, gồm số +84, anh chị em, xác minh sau khi gia sư thêm vào lớp và đổi lựa chọn trên điện thoại. Bản sao trước nâng cấp ở CSATOJ/.local/student-family80-20261223-193236.

## Kế hoạch học và chi tiết buổi · 23/12/2026

- Portal Admin local tính lại khi đọc. Chọn mã chương trình cao nhất trong lớp đang học, giữ các mã đồng hạng. A1/A2 cùng bậc, lớp ghép lấy bậc cuối, PreVOI cao nhất. E/K chưa có bậc cụ thể. Mục tiêu lấy bản mới nhất đã công bố theo lớp, bỏ đề ngừng dùng và mục bị ẩn trong exams.json. Giữ dữ liệu nhập tay cũ trong kho lưu. Học viên còn liên kết lớp đổi trạng thái qua ⋯ → Lớp học.
- Portal Admin → Hồ sơ học viên → Điểm danh → Chỉnh sửa mở StudentSessionDialog tại chỗ. Dùng lại SessionReconciliation và quy tắc chốt kỳ. Nhận xét Admin lưu riêng theo người ghi, giữ nhận xét gia sư. Tab Contest nhúng trang giao bài Admin cùng nguồn, giới hạn một lớp và một buổi. Không có nút mới bên gia sư.
- Phụ thuộc local teaching.cjs (op session), assignments.html và bộ chạy CSATOJ qa/parent.cjs (SAMEORIGIN chỉ cho trang giao bài nhúng). Khi ghép cần API Portal tương ứng. Không đổi cơ sở dữ liệu hoặc máy chấm. Đã kiểm tra chuyển tab, giữ bản nháp và đóng popup tại chỗ trên Edge 1360/768/390/320 px.

## Hồ sơ học viên Admin · 23/12/2026

- [Phạm vi và cách nghiệm thu](KE_HOACH_CHI_TIET_HOC_VIEN.md). StudentProfile có năm thẻ. Tổng quan chứa liên kết phụ huynh, lịch sử thu gọn và kế hoạch học tự động. Tên lớp dẫn tới hồ sơ lớp. Nhận xét ưu tiên đoạn văn đã lưu, ghép ba ý cũ nếu thiếu. Báo cáo dẫn về Tổng quan.
- Local trong scripts/local/student-admin.cjs bỏ truy vấn student-results, buổi học và contest riêng cho lần đọc chi tiết. Giữ quyền OJ, dữ liệu xuất Excel và bộ lọc danh sách. Không sửa máy chấm. Khi ghép Portal cần chuyển nhánh đọc local sang API Admin có phân quyền tương ứng.
- Đã kiểm tra trên dữ liệu mẫu bằng 24 kiểm thử nghiệp vụ, TypeScript, ESLint, student_browser.py ở 1360/768/390/320 px, teaching_browser.py chạy riêng và check-portal-merge.py. operations_browser.py đạt khi dùng ngày của hai buổi mẫu 14 và 18/12. Kỳ tương đối mặc định bỏ sót buổi vắng trên bản lưu qua ngày. Không ghi hồ sơ hoặc xác nhận chốt sổ trên phiên mẫu.

## Gia sư · 23/12/2026

- Migration 77 sau 76 chuyển gia sư lưu trữ sang inactive, khóa cờ is_deleted ở false, không mở lại Auth hay tạo phân công. Đối soát yêu cầu lưu trữ pending trước khi nâng cấp. API và RPC từ chối lưu trữ, vẫn giữ xóa hoàn toàn có xác nhận. URL view=archived về /admin/tutors, đường dẫn tài khoản cũ nay mở cùng danh sách hoặc tab Tài khoản trong hồ sơ gia sư. Local qa/parent.cjs nạp 77 khi đọc bản lưu. 24 kiểm thử, TypeScript, ESLint và teaching_browser.py đạt trên dữ liệu giả.

- Đã đồng bộ danh sách /admin/tutors với Học viên trong TeachingAdmin.tsx và TutorDirectory.module.css. Lọc số lớp, nhận lớp và ID lớp. Ngày tương lai dùng lịch sử phân công từ terms. Giữ cách xếp hạng, phân công và trang tài khoản. Không sửa máy chấm.
- Đã kiểm tra teaching_browser.py, student_browser.py, 23 kiểm thử nghiệp vụ, TypeScript và ESLint. Thử riêng trên trình duyệt với 0/1/100 gia sư, 200 lớp giả, trùng tên và thao tác cảm ứng. Không lưu phân công mới vào phiên đang chạy.

## Học viên · 23/12/2026

- Giao diện danh sách dùng thanh trạng thái, tìm lớp và gia sư không dấu theo ID, chế độ Chọn nhiều và menu hai cấp. StudentAdmin.tsx, DirectoryControls.tsx và StudentProfile.tsx dùng chung điều kiện thao tác. Bộ lọc lớp và gia sư khớp trên cùng ghi danh. Chọn tất cả gồm toàn bộ kết quả lọc, kể cả các dòng chưa mở qua Xem thêm.
- Phụ thuộc Portal local ở scripts/local/student-admin.cjs trả thêm classes[].tutorId từ tutor_on. Khi ghép cần có trường này ở API đọc. Không đổi dữ liệu, migration, luật ghi danh hay quyền OJ. CSATOJ chỉ cập nhật qa/student_browser.py. Đã thử 0/1/200 lớp, trùng tên, chọn 65 hồ sơ, xuất Excel, quyền, xem trước và 8 thẻ hồ sơ. Dữ liệu mở rộng chỉ giả lập trong trình duyệt. 23 kiểm thử nghiệp vụ, TypeScript, ESLint và thử cảm ứng ở 390 px đạt.

- UPDATE 2 chỉ dùng Đang học, Đã nghỉ, Tạm dừng, Hoàn thành. Hồ sơ mới mặc định Đang học. Nếu có ghi danh mở hoặc đang tạm dừng, dùng thao tác theo lớp để giữ đúng lịch, phí và quyền OJ. Nếu còn lớp đang học, ưu tiên Đang học. Hồ sơ không có ràng buộc lớp được sửa trạng thái trực tiếp.
- Migration 76 chuyển hồ sơ lưu trữ sang Đã nghỉ và dừng khi có liên kết cần rà soát. Các cột cũ giữ giá trị cố định để tương thích với view và RPC lịch sử. Không khôi phục liên kết đã gỡ. Lưu trữ lớp và xóa hoàn toàn là các thao tác riêng.
- Danh sách và chi tiết admin dùng StudentAdmin, phụ thuộc API local do qa/parent.cjs cung cấp. Trước khi ghép Portal thật cần chuyển API này sang máy chủ Portal. Không đổi máy chấm. 23 kiểm thử đạt. Đã thử chuyển đổi trên bản sao 19 hồ sơ giả, kiểm tra đường dẫn cũ, lọc, xuất Excel và 8 thẻ hồ sơ ở 1360/390/320.

## Điểm bắt đầu

- Đọc [README](../README.md), [Portal](../CSAT-Learning-Portal/README.md) và [CSATOJ](../CSATOJ/deploy/csat_v2/README.md). Luôn kiểm tra thư mục Git và thay đổi chưa commit trước khi sửa.
- Trong Portal, `npm run dev:update2` gọi bộ chạy của CSATOJ. Phiên phát triển dùng `CSATOJ/deploy/csat_v2/qa/parent.cjs`. Portal 3126, API thử 53678, proxy HTTPS 19766, OJ 19765, công cụ phụ huynh và gia sư nội bộ 3118. Chỉ dùng loopback. Không khởi chạy song song với máy ảo cũ.
- Dữ liệu thật và hệ thống đang triển khai nằm ngoài phạm vi bản thử. Dùng PGlite hoặc PostgreSQL tạm. VM Debian dùng MariaDB csatqa, cần site-vnoj và runtime QEMU riêng. Các đường dẫn `/opt/gdg-oj` trong ảnh Debian là đường dẫn cài đặt của bộ chấm.
- Giữ nguyên `CSATOJ/.local` khi đang dùng. Tại đây có tệp đăng nhập, chứng chỉ, cấu hình đường dẫn, giáo trình, mô hình và bản lưu theo từng phiên. Không đưa chúng vào Git. Không sao chép tệp ký giữa hai phiên.
- Luồng quản trị, giao bài, chuyển lớp và học phí thử nằm ở `CSAT-Learning-Portal/scripts/local`. Cấu hình lớp và khối theo năm học dùng `class-settings.sql`. Quyền OJ dùng `oj-access.cjs` và `CSATOJ/deploy/csat_v2/access.py`. Không gỡ quyền thủ công khi thu hồi quyền do Portal cấp.
- Duy trì dữ liệu học cũ ở chế độ đọc, giữ các bản đã công bố và quyền theo từng vai trò. Không bật lại nhập giáo án cũ. Điểm chấm lại có thể giảm. Nhận xét tháng vẫn phải do gia sư duyệt.

## Kiểm tra ngày 22/12/2026

Đã tách bộ phụ thuộc, bộ chạy, tài nguyên và đường dẫn Git. Đã kiểm tra 318 ca Portal, 412 ca cơ sở dữ liệu và API, 6 ca Node phía OJ, 7 bộ kiểm tra Django trong giao dịch hoàn tác, TypeScript, ESLint và Edge ba vai trò. Giữ nguyên tiến trình đang chạy. Khi có thể đóng phiên thử, nghiệm thu khởi động mới, chốt thẻ theo giờ và chấm lại xuyên suốt theo [kế hoạch](KE_HOACH_DON_DEP.md). Không tự dừng VM chứa dữ liệu thử chưa lưu.

Next.js và eslint-config-next hiện ở 16.4.6. Build sạch đạt 98/98 trang, 111 tuyến và 138 chuyển hướng giữ nguyên. Đã kiểm tra 17 trang công khai và 206 lượt kiểm tra truy cập. Cần mở lại máy chủ để áp dụng bản mới cho phiên cục bộ.
Áp dụng [quy trình ghép Portal](KE_HOACH_MERGE_PORTAL.md) cho từng thay đổi. Đã thử ghép 335 tệp từ nền 73e4908 vào main cùng mốc, không xung đột văn bản. Chưa tạo PR hoặc kiểm thử bản tích hợp.

## Đợt 1–2 · Chương trình và kiến thức theo khóa

Theo [kế hoạch tiến trình lớp](KE_HOACH_TIEN_TRINH_LOP.md), migration 68 tách class_type và program_code, thêm danh sách học phần, bản lưu từng khóa, phạm vi kiến thức, kết quả đầu vào từng em và lịch sử cho phụ huynh. Tạo lớp qua create_class_with_learning, đọc và sửa qua class_course, phụ huynh qua parent_courses. Dựng mới dùng bộ schema đến 68. Adapter local qa/parent.cjs áp dụng 68 khi mở bản lưu cũ. Không chạy migration này trên dữ liệu thật trong đợt thử.

- Nguồn OJ là 396 mã contest ghép theo course, lesson và category trong curriculum.json của lessons.tar. A1 có 25 buổi, A2 có 42, B có 60, C có 71. Khóa giữ phiên bản tại lúc mở. Khi kho mẫu thay đổi, tạo phiên bản mới sau đối chiếu, không sửa migration 68. Phạm vi dùng danh mục Portal A01–A09, B01–B15, C01–C13 và D01–D07, gồm C13 bổ sung từ OJ. Chưa ánh xạ kiến thức chi tiết từng buổi.
- Lớp cũ vào Thiết lập lớp → Tổng quan → Xác nhận chương trình, hoặc xác nhận tại trang lớp của gia sư. Không đoán nhánh A1 hay A2. Sửa chương trình giữ giáo án công bố, thay đổi phạm vi theo chuẩn và giữ phần đã chỉnh riêng. Admin mở khóa tiếp theo mới chốt lịch sử và lập giáo án mới. Buổi và nhận xét cũ giữ nguyên ở lớp, bản chốt khóa lưu mã tham chiếu. Tạo khóa tiếp theo đang dùng ngày chuyển thực tế. Đợt 3–4 cần bổ sung đánh dấu, ngày hiệu lực theo buổi, ngoại lệ, phê duyệt và tốc độ.
- Kiểm tra bằng dữ liệu giả trong database/tests/courses.test.cjs gồm tạo và thử lại, quyền, chuyển khóa, đánh giá riêng, lịch sử gia đình. Đã thử nâng cấp bản sao, giữ số lượng lớp, buổi, học sinh và bản ghi kiến thức. Edge đã kiểm tra trang quản trị, gia sư, phụ huynh và thử lưu phạm vi riêng trên PGlite cách ly. Chỉ chạy local.

## Thay thế giáo án theo chặng · migration 69

Đính chính mục 68 ở trên. Mở lớp và chuyển khóa chỉ dùng danh mục OJ, không sinh giáo án Portal. Giữ dữ liệu lịch sử để đọc. Đã bỏ trình soạn chặng, thao tác tạo và đặt mặc định ở API, khóa ghi giáo án lớp và giới hạn định hướng cho bảy chương trình hiện hành. Các mã cũ chỉ dùng đối chiếu, cần xác nhận ở trang lớp. ReviewContent ghép ba ý cũ thành một đoạn và giữ đính chính. Kiểm tra Edge trên /admin/learning và hai lớp mẫu tháng 12/2026, TypeScript, sáu ca SQL và kiểm tra ghép Portal đạt.

## Đợt 3–4 · Buổi mẫu và tiến độ khóa trên local

- Migration 70 sau 68–69 bổ sung tên 198 buổi mẫu, nguồn contest và nhật ký theo khóa. Portal dùng course_progress cho gia sư và quản trị, parent_courses chỉ trả tỷ lệ, nhịp học và trạng thái điều chỉnh, ôn tập cho gia đình. Đã có ghi nhận thì đổi chương trình bằng Mở khóa tiếp theo để giữ lịch sử. Có thể chuyển sớm kèm lý do. Chuyển khóa hoặc kết thúc khóa giữ nguyên lịch lớp, học phí và quyền OJ.
- Trong trang lớp hoặc buổi học, gia sư đối chiếu contest, chọn nội dung đã đạt mục tiêu hoặc cần học tiếp, chốt ôn tập hoặc ngoài chương trình. Chỉ chốt buổi đã hoàn tất và qua giờ kết thúc. Admin duyệt miễn, yêu cầu dạy bù, mở lại và xác nhận hướng khi hoàn tất. Buổi đã giao chưa tự tăng tỷ lệ. Mỗi mã đạt mục tiêu chỉ tính một lần. Chỉ miễn đã duyệt mới giảm mẫu số.
- Tốc độ dựa trên thời lượng lịch của buổi đã học, gồm ôn tập. Nếu thời lượng đồng nhất thì dùng làm chuẩn, nếu khác nhau admin nhập số phút chuẩn mỗi buổi cho khóa. Không dùng thời gian làm contest. Chờ đủ bốn buổi quy đổi và chốt đủ lịch sử. Sau lần đầu, chỉ đổi nhãn nếu hai mốc liên tiếp cùng vùng mới (dưới 85%, 85–115%, trên 115%). Dừng nhận định khi ôn cuối khóa.
- Phần riêng của local gồm qa/parent.cjs, scripts/local/lesson-catalog.cjs, assignments và teaching. Nguồn mẫu được lưu theo buổi, contest và nhóm trong bản lưu liên kết có chữ ký sau khi OJ xác nhận. Contest cũ thiếu nguồn chính xác cần ghép thủ công. Không đoán theo tên hoặc tự chốt cho lớp cũ. Chưa triển khai hạ tầng thật.
- Kiểm tra trên PGlite cách ly bằng course-progress.test.cjs, courses.test.cjs và testing-schema.test.cjs. Dùng CSATOJ/deploy/csat_v2/qa/progress_browser.py trên Edge với lớp thử 031 đã xác nhận A1 + B. Kiểm tra đọc ba vai trò, không thay đổi dữ liệu đang chạy.

## Chốt nội dung cùng điểm danh · migration 71

- Portal dùng lesson_content để đọc theo buổi và cho admin duyệt kiến thức theo mã mẫu tại Quản trị → Lớp → Giáo trình → Đặt kiến thức mẫu. Cấu hình dùng chung cho các lớp có cùng mã. Ban đầu chưa có mục tiêu được duyệt. Chỉ điền sẵn khi có mẫu trên lớp đã ghép đúng hoặc gia sư chọn mẫu có mục tiêu. Tên và kiến thức gần đây chỉ hỗ trợ gợi ý. Bỏ một mục tiêu chuyển buổi về Cần học tiếp. Không đổi kho contest OJ.
- POST /api/attendance và take_attendance_safe lưu điểm danh, nội dung và tiến độ trong một giao dịch. Gia sư bắt buộc chọn kiến thức hoặc xác nhận ôn tập, kiểm tra hay hoạt động khác. Cho phép dạy không theo mẫu. Sửa nội dung tại điểm danh, ghi lý do và kiểm tra phiên bản. Không tự đánh giá từng học sinh. Bỏ mã khi sửa chỉ thu hồi bản ghi do điểm danh tạo nếu không còn buổi khác ghi nhận và chưa có đánh giá cần giữ. Admin vẫn có thể đối soát điểm danh cũ độc lập.
- Riêng local, qa/parent.cjs nạp migration 71 vào bản lưu cũ và scripts/local/teaching.cjs chốt theo đúng vai trò gia sư. Đã sao lưu trong CSATOJ/.local/attendance-backup-* trước khi khởi động lại. Nếu cần quay lui, dừng Portal, giữ riêng bản lưu mới rồi khôi phục đồng bộ mã và bản lưu trước 71 của cùng phiên. Không ghi đè thay đổi mới.
- Kiểm thử PGlite và API trong attendance-content.test.cjs, api-permissions.test.cjs, course-progress.test.cjs, courses.test.cjs và testing-schema.test.cjs. Edge qua qa/attendance_content_browser.py kiểm tra lựa chọn, dữ liệu gửi, màn hình 390 và 1360 px và mô phỏng một mẫu được duyệt. Chặn yêu cầu ghi trước khi gửi đến lớp đang chạy.

## Duyệt kiến thức tại CSATOJ · migration 72 thay nơi cấu hình của 71

- Trên máy thử, vào [Giáo trình → Xem buổi chưa duyệt](http://127.0.0.1:19765/api/csat/v2/studio/?tab=templates&goals=missing). Người có quyền OJ:publisher duyệt Mới hoặc Ôn tập trong cột Kiến thức hoặc tại trang sửa mẫu đã công bố. Mỗi mã trên lớp có một bản duyệt. Mẫu BTVN trỏ về cùng buổi nếu chỉ có một mẫu trên lớp cùng khóa, số buổi. Không suy từ tag bài tập. Danh mục 44 mã trong lesson_topics.json đối chiếu với lib/learning-progress.ts.
- OJ dùng StudioRecord, khóa goals:<mã trên lớp>, ghi nhật ký và kiểm tra phiên bản. Bản nháp giữ mục tiêu của bản đang công bố. Công bố phiên bản mới cần duyệt lại. Không cập nhật contest đã giao. API connections/assignments chỉ cho Portal đọc goalSnapshot. Việc duyệt chỉ đi qua Studio.
- Portal cần migration 72 sau 71. lesson_content chỉ đọc, nút admin dẫn tới đúng mẫu trên OJ. scripts/local/assignments.cjs và qa/parent.cjs đồng bộ vào PGlite định kỳ khoảng 16 giây và khi tải lại trang điểm danh hoặc tiến độ. Không thay đổi biểu mẫu đang nhập. Khi mất kết nối giữ lần đồng bộ gần nhất. Mục ôn tập không được tự điền là kiến thức mới. Bản 71 cũ được giữ ở portal_lesson_goals_archive. Bản lưu thử trước nâng cấp chưa có dữ liệu duyệt.
- Đã kiểm tra 198 buổi, 396 mẫu. qa/lesson_goals_check.py kiểm tra ghi với giao dịch hoàn tác trên csatqa. qa/lesson_goals_browser.py kiểm tra form và chặn gửi duyệt, qa/attendance_content_browser.py kiểm tra liên kết và điểm danh. Kiểm thử PGlite dùng phản hồi giả, gồm rút mục tiêu, dữ liệu sai và giữ buổi đã chốt. Chưa tự duyệt nội dung nào.
- Chỉ áp dụng trên VM thử CSAT-V2-DISPOSABLE và Portal local. Quay lui đồng bộ mã Portal và bản lưu cùng phiên trước 72 trong CSATOJ/.local/goals-backup-*, giữ bản mới riêng. Phía VM có bản mã trước sửa trong /tmp/lesson-goals.lSrjqZHz/before.tar của phiên hiện tại. Chỉ khởi động lại qa-web khi nạp mã OJ. Không khởi tạo lại VM.

## Đợt 5–6 · Trang gia sư và báo cáo phụ huynh

- Migration 73 sau 72 lưu các lần gia sư chính xác nhận hoặc rút ghi nhận mất tập trung trong study_decisions, có lý do. Điểm danh kèm nội dung vẫn dùng cơ chế đợt 71–72.
- Trang lớp có mục Quản lý lớp và chương trình, buổi kế tiếp, học phần, bốn nút điều hướng và hồ sơ học sinh thu gọn. Kiểm tra liên kết OJ trong mục Liên hệ, học phí và tài khoản. Trong lớp, chọn Buổi học rồi mở Nhận xét của buổi đã dạy để ghi nhận sự tập trung của học sinh có mặt.
- RPC parent_study và tutor_study giới hạn theo học sinh hoặc lớp. lib/study-report.ts tính theo lớp đang học, dùng các buổi thuộc khóa, loại buổi ngoài chương trình, vắng có phép và thiếu điểm danh. Đánh giá 28 ngày, tối đa hai ý và hai gợi ý tương ứng. Tỷ lệ cần ít nhất bốn quan sát, mất tập trung cần hai buổi. So cùng số ngày hoặc hai tháng đã hết, chỉ nhận xét thay đổi trong khóa đã xác nhận. Không thay bản nhận xét đã gửi. Định hướng của lớp hiển thị chương trình và mô tả dài hạn đã công bố, bỏ ba thẻ buổi học. Kiến thức của con giữ thanh tiến độ và nhịp học, bỏ bộ chọn khóa học. Lịch sử vẫn được lưu. Thay đổi giao diện Portal và kiểm thử local qa/study_browser.py, không đổi API, OJ hay cơ sở dữ liệu.
- lib/contest-history-server.ts đối chiếu quyền trước và sau khi đọc OJ, chỉ trả tổng hợp cho ba phần nhận xét. Không dùng nhãn từ kho thẻ đồng hành cũ cho các phần này trên UPDATE 2. Khi thiếu nguồn OJ vẫn có chuyên cần. Hạng trung bình dùng contest trên lớp đã kết thúc, cần ba kết quả và độ phủ 75% mỗi kỳ. Chỉ dùng hạng OJ cho phép, danh sách đủ, cả nhóm có mặt và số người dự thi khớp. Contest riêng bị OJ ẩn hạng và buổi thiếu thành viên không tự suy hạng. Khi nhóm thay đổi, so vị trí tương đối nếu tỷ lệ thành viên chung đạt 70%. Chưa đổi Django hoặc quyền contest.
- Phần riêng của môi trường thử gồm bộ chạy qa/parent.cjs, dữ liệu ghép buổi trong scripts/local, chế độ xem gia đình trên trang gia sư và công cụ Edge qa/study_browser.py. Kiểm tra database/tests với PGlite cách ly, scripts/tests/study-report.test.cjs với dữ liệu giả, Edge ở 390 và 1360 px. Lớp mẫu 031 chưa đủ dữ liệu để đánh giá hạng. Bản lưu trước khi nâng cấp nằm tại CSATOJ/.local/study-backup-20261223-011028. Chưa triển khai lên hệ thống thật.

## Đợt 7 · Nhãn đánh giá và hồ sơ minh họa

- Portal mở rộng `lib/study-report.ts` lên 26 nhãn có căn cứ và gợi ý tương ứng. Bổ sung sáu tỷ lệ so sánh theo tháng và hiển thị chiều thay đổi. Xem ngưỡng tại phần 7 của `docs/KE_HOACH_TIEN_TRINH_LOP.md`. Các ngưỡng mới là đề xuất thử nghiệm local. Chưa đối chiếu với đánh giá của gia sư trên dữ liệu thực tế.
- Dùng các trường bài nộp, thời gian và cách làm OJ đã trả cho đợt 6. Không cần sửa OJ, thêm migration hay ghi lại nhận xét đã gửi. Kiểm tra bằng `node --test scripts/tests/study-report.test.cjs` trong Portal.
- Đăng nhập phụ huynh local, mở /parents?demo=0 đến 33. Các hồ sơ 0–12 giữ nguyên đường dẫn. StudyDemo dùng `lib/study-examples.ts` tạo hai tháng điểm danh, contest và bài nộp giả tại mốc 25/12/2026, dùng studyReport và các thành phần hiển thị của phụ huynh. Chạy node scripts/local/study-demo.cjs trong Portal để tạo lại lib/study-demo.json bằng course_state trên PGlite tạm. Bảy trạng thái gồm 0%, chậm, đúng nhịp, nhanh, miễn, hoàn thành và ôn tập. Không ghi lớp đang chạy hay thêm tài khoản OJ.
- Đã kiểm tra trên Edge cả 34 hồ sơ ở 390 px, hiển thị đủ 26 nhãn. Các trang gia sư và phụ huynh trong qa/study_browser.py không tràn ngang tại 390 và 1360 px. Typecheck, lint nghiêm ngặt, 329 kiểm thử Portal và ghép thử với Portal main 73e4908 đều đạt.

## Mức hoàn thành từng contest · Portal local

- Gia sư mở CSATOJ của buổi hoặc Cuộc thi khác của lớp, chọn số bài tối thiểu trên contest đã gắn. Mặc định giữ các bài bắt buộc. Khi đặt số, tính các bài bất kỳ đạt trọn điểm, loại bài miễn, mỗi bài một lần. Mức riêng theo lớp, buổi, nhóm và contest. Đổi mức sẽ tính lại khi tải báo cáo, không đổi điểm OJ và thứ hạng.
- Phụ huynh xem hạn và trạng thái BTVN trong chi tiết buổi. Báo cáo theo lớp tính mục tiêu và tỷ lệ nộp theo mức đã chọn, giới hạn riêng từng contest. Số liệu luyện tập tổng hợp vẫn đếm bài thực tế.
- Bộ chạy local qa/parent.cjs và scripts/local/lesson-catalog.cjs dùng checkpoint .minimum cùng phiên. Không cần migration hay sửa OJ. Khi chuyển sang Portal thật phải thay checkpoint bằng lưu trữ và phân quyền phía máy chủ. Đã thử ba nhóm trên lớp giả 030, trả lại mặc định. Bản sao trước đổi trong CSATOJ/.local/minimum-backup-20261223-082803.

## Gộp chỉ số phụ huynh

- Portal hiển thị một bảng Tiến bộ của con. Mỗi lần chỉ hiển thị một lớp. Khi có nhiều lớp, chọn lớp tại đầu hồ sơ phụ huynh. Cảnh báo chỉ hiện cho lớp tương ứng. Chủ đề lọc theo lớp và ngày chốt, BTVN tính đến hạn và giới hạn theo mức yêu cầu từng contest. Đếm ngày và bài khác nhau từ lượt chấm chính thức của contest gắn với lớp, gồm cả bài làm lại được đối chiếu trong sổ BTVN. Không gán lượt tự luyện chưa xác định hoặc contest chung nhiều lớp. Dùng API practice sẵn có, không đổi OJ hay cơ sở dữ liệu. Hồ sơ mẫu /parents?demo=0 có hai lớp để thử chuyển, demo=1 có một lớp. Kiểm tra bằng qa/growth.py.
- Mỗi mục tiêu thi có một mục Kết quả thi thử và dự báo khi có dữ liệu. Chỉ vẽ mỗi chuỗi một lần, tách khỏi Cách tính điểm dự kiến. Không đổi nguồn OJ, API hoặc cơ sở dữ liệu. Đã kiểm tra local với hồ sơ 010 và 012 trên Edge ở 390 và 1360 px.

## Bộ chọn lớp ở đầu hồ sơ phụ huynh

- Portal dùng migration 74 sau 73. RPC parent_class_portal kiểm tra quyền gia đình, danh sách lớp đang học và lọc theo mã lớp trước khi phân trang nhận xét, lấy lịch, gia sư và tính học phí. Hai hàm riêng trong csat_internal kế thừa định nghĩa của parent_learning_portal và parent_tuition tại thời điểm chạy 74. Nếu sửa hai hàm gốc, cần cập nhật cả phần lọc lớp.
- Tham số room giữ lớp khi đổi tháng, phân trang, quay về từ chuyên đề. Khi đổi lớp, chọn tháng mặc định và trang đầu. Lớp duy nhất không hiện bộ chọn. Phần đầu trang vẫn ghi số ngày luyện của tài khoản OJ. Ẩn nhận xét so sánh nhóm không xác định được lớp khi có nhiều lớp. Hồ sơ gia đình chung giữ số liệu của cả gia đình. Không đổi máy chấm.
- Local cần nạp lại qa/parent.cjs. Sao lưu trước thay đổi ở CSATOJ/.local/classpick-backup-20261223-084505. Đã thử PGlite với hai lớp trùng tên trong database/tests/parent-class.test.cjs, chạy family.test.cjs, 332 kiểm thử Portal, Edge qa/growth.py với demo=0 và demo=1. Muốn quay lui, dùng mã trước 74 và bản lưu cùng phiên.

## Bỏ dạy thay theo buổi hoặc khoảng ngày

- Portal dùng migration 75 sau 74 để bỏ ngoại lệ quyền xem và ghi tiến độ, nội dung và điểm danh. Giữ lịch sử và kỳ đã khóa. Admin đổi gia sư phụ trách theo ngày hiệu lực. Buổi học bù mới dùng gia sư của lớp vào ngày học.
- Riêng local, qa/parent.cjs nạp 75. API /api/local/lesson-history chỉ phục vụ gia sư phụ trách lớp, thay cho /api/local/cover. Giữ xem lịch sử, điểm danh, nhận xét và ghi nhận tập trung. Phân công cũ và ghi chú được lưu riêng. Buổi đã phân công còn trong lịch, chưa hết giờ, chưa điểm danh và chưa khóa được trả về gia sư phụ trách theo ngày. Bỏ cấp quyền OJ theo buổi, giữ quyền đồng quản trị riêng. Không cần sửa Django hay máy chấm.
- Đã thử nâng cấp bản sao local, 16 kiểm thử PGlite và nghiệp vụ, TypeScript, ESLint các tệp giao diện đã sửa và Edge 390/1360 px cho hai vai trò. Đã nạp lại Portal local. Nếu quay lui, dùng mã trước 75 cùng bản lưu CSATOJ/.local/lesson-history-backup-20261223-140533 trong đúng phiên thử. Chưa triển khai thật.

## Nhận xét trong từng buổi học

- Trang danh sách lớp gia sư chỉ hiển thị lớp và bộ lọc. Lịch sử nằm trong từng lớp. Trang buổi học giữ Điểm danh và CSATOJ, thêm Nhận xét khi bật NEXT_PUBLIC_CSAT_LOCAL_LESSONS. Gia sư xem nội dung, bài tập còn vướng, viết hoặc sửa nhận xét nội bộ và xác nhận hoặc rút ghi nhận mất tập trung cho học sinh đã điểm danh có mặt.
- Riêng local, thao tác read và focus của /api/local/lesson-history cần room và sid. scripts/local/teaching.cjs kiểm tra lớp và buổi, chỉ trả thông tin cho buổi được chọn. Không đổi schema hay máy chấm OJ. Khi quay lui, đổi đồng bộ giao diện và API rồi nạp lại Portal. Bản lưu cùng phiên ở CSATOJ/.local/session-review-backup-20261223-141613.
- Đã thử lưu nhận xét và cập nhật tập trung bằng PGlite, kiểm tra TypeScript và ESLint. Edge ở 390 và 1360 px đã kiểm tra danh sách lớp, lớp và buổi 046, xem trước nhận xét rồi quay lại điểm danh. Chưa triển khai thật.

## Tinh gọn lịch dạy và hồ sơ gia sư

- Trang chủ dùng một Lịch dạy. Khi bật NEXT_PUBLIC_CSAT_LOCAL_LESSONS, lấy lịch từ thao tác schedule hiện có, lọc lớp, xem theo ngày, sắp tới hoặc đã học. Thẻ mở Điểm danh. Vào CSATOJ trong buổi để giao bài. Số cuộc thi hoặc “Chưa giao bài” ở dưới Trực tuyến. /tutor/oj chuyển tới /tutor/dashboard?view=scheduled trong bản này. Khi tắt chế độ local, giữ OJWorkspace và lịch Supabase. Không đổi API OJ hay schema.
- Tạo buổi lẻ và hủy buổi trong trang lớp. Gỡ hộp tạo lịch tạm trên Trang chủ và hủy buổi trong Điểm danh. Không sửa Nhận xét tháng hoặc Thu học phí.
- Trang /tutor/students/[id] có hai tab Thông tin chung và Hồ sơ học tập. Liên kết học tập cũ chuyển tới ?fromClass=[class_id]&tab=learning. Khi thiếu mã lớp, chỉ dùng lớp đang phụ trách có học sinh đó, cho chọn nếu có nhiều lớp. Giữ trình chỉnh sửa khi chuyển tab để không mất nội dung đang soạn.
- Kiểm tra local bằng qa/tutor_schedule_profile.py trên Edge, 15 ca cơ sở dữ liệu, TypeScript và ESLint. QA dùng dữ liệu giả. Có thể quay lui đồng bộ các trang Dashboard, OJ, lớp, buổi, hồ sơ và LessonCatalog mà không khôi phục dữ liệu. Không đổi Portal gốc.

## Tinh gọn trang quản trị lớp và bảng điều hành

- Portal mẫu gộp lịch và điểm danh tại Buổi học. Liên kết ?tab=attendance mở bộ lọc Đã qua. Học tập → Chương trình học chứa cả tiến độ và nội dung từng buổi. Giữ Gia hạn ở đầu lớp và Mở lịch toàn trung tâm tại Lịch học hôm nay.
- Trong chi tiết buổi, Điểm danh và đối soát dùng chung một cửa sổ. Xác minh danh sách và đơn giá vẫn lưu riêng. Khi đủ trạng thái ở lớp đang hoạt động, dùng xem trước và xác nhận qua teaching của bản local. Lưu từng phần hoặc lớp đã kết thúc dùng API điểm danh hiện có. Buổi đã chốt vẫn chuyển sang Kế toán. Không đổi schema, API hay luồng giao bài OJ.
- Kiểm tra bằng dữ liệu giả với CSATOJ/deploy/csat_v2/qa/admin_class_workflow.py trên Edge ở 320, 390 và 1360 px, chỉ xem trước điểm danh. Năm ca kiểm thử cơ sở dữ liệu, TypeScript và ESLint đã đạt. Có thể quay lui đồng bộ các thành phần giao diện lớp, điểm danh và bảng điều hành. Chưa triển khai.

## Quản trị hồ sơ phụ huynh · local 23/12/2026

- Portal dùng app/admin/parents, components/auth/ParentIdentityEditor.tsx và app/api/admin/parents/route.ts. Xem, thêm và sửa hồ sơ dùng cửa sổ giữa màn hình, cuộn riêng nội dung. Edge đã kiểm tra vị trí ở 320, 390 và 1366 px. Dùng view=phone để đối chiếu chính xác, view=account để tải lại theo mã. Giữ các RPC, phiên bản dữ liệu và xác minh trước khi ghi. Nút thử lại khi xóa dở vẫn hiện ngoài menu, kể cả khi hồ sơ biến mất.
- Riêng local, CSATOJ/deploy/csat_v2/qa/parent.cjs hỗ trợ tra cứu, ghi gia đình, Google, nhập và xóa trên dữ liệu giả. Không đổi Django, máy chấm hay schema. Khi ghép Portal, giữ bộ chạy thử và admin_parents_browser.py ở kho gộp.
- Đã chạy 127/127 kiểm thử family, parent* và account-removal* trong database/tests với node --test --test-concurrency=1. Edge trên bản sao đã thử phân trang 27 hồ sơ, trùng tên, đăng ký, thêm, tạo, chuyển hai chiều, gỡ con cuối, khóa, Google, xóa và thử lại sau gián đoạn. Nhập một dòng đã xác nhận bằng dữ liệu lưu. Kiểm tra quyền hai gia đình trong family.test.cjs. Luồng đổi số và lọc lại trên trình duyệt dùng phản hồi giả. Chạy python -X utf8 deploy/csat_v2/qa/admin_parents_browser.py từ CSATOJ để kiểm tra Edge ở 320, 390 và 1366 px trên mẫu mặc định, không ghi dữ liệu.
- Phiên máy ảo tạm cũ đã dừng khi tiếp tục công việc. Khởi động phiên mẫu mới bằng start-local.ps1. Cấu hình và dữ liệu cũ giữ trong CSATOJ/.local/parents-before-fresh-20261223-1847. Không ghép tệp ký giữa hai phiên. Dùng .local/quan-tri.html của phiên đang chạy để vào admin.

## Liên kết liên hệ gia đình · 23/12/2026

- Portal thêm migration 78 sau 77. parent_accounts.contact_link lưu liên kết chung. admin_save_family_contact ghi cùng giao dịch với thay đổi gia đình. Giữ dữ liệu cũ nếu các con có liên kết khác nhau. Sửa liên kết chung từ hồ sơ phụ huynh hoặc sửa parent_link ở học sinh đã liên kết sẽ đồng bộ cho anh chị em. student_contact vẫn riêng. Không thay đổi Google hoặc OJ khi chỉ đổi liên kết.
- Pop-up giữa màn hình chia hai cột trên máy tính. Liên kết tùy chọn, giữ số di động bắt buộc. Tên trống giữ tên đang có hoặc dùng “Phụ huynh” khi tạo mới. Vẫn xác minh lý do và danh sách con. components/ContactLink.tsx hiển thị tên dịch vụ hoặc tên miền.
- Riêng local, qa/parent.cjs nạp 78 và RPC mới. Bản lưu trước 78 tại CSATOJ/.local/contact78-20261223-190450. Đã chạy 128 kiểm thử gia đình, phụ huynh và xóa tài khoản. Edge kiểm tra pop-up 320/390/1366 px, hồ sơ học sinh có hai liên kết Facebook. Không sửa Django.
- Hồ sơ học sinh trong StudentProfile mở trực tiếp FamilyPanel theo parent_id và kiểm tra lại student_id. Khi có thay đổi, tải lại hồ sơ học sinh lúc đóng. Edge 1366 và 390 px đã kiểm tra mở đúng gia đình, vào sửa và đóng không đổi URL. Chưa liên kết vẫn mở danh sách phụ huynh.

## Nhu cầu liên kết phụ huynh · local
- Migration 79 thêm students.parent_opt_out mặc định false. Chỉ admin được đổi lựa chọn cho học sinh chưa có liên kết, kiểm tra revision. Khi từ chối thì bỏ qua đối soát, nhập và chọn học sinh, chặn tạo liên kết đến khi bật lại. Hồ sơ đã liên kết giữ các trạng thái Google và khóa riêng.
- StudentProfile mở FamilyPanel với học sinh chọn sẵn cho cả số mới và số có hồ sơ. Local dùng scripts/local/student-admin.cjs và qa/parent.cjs. Bản lưu trước 79 ở CSATOJ/.local/preference79-20261223-192338. Edge đã thử chọn sẵn, từ chối, tải lại và bật lại trên Student B. 36 ca kiểm thử family, parent-api, parent-contact, parent-preference đạt. Không thay đổi OJ.

## Portal local · Hồ sơ gia sư

- Migration 85 sau 84 thay giới thiệu và thông tin nền mặc định bằng trường THPT, niên khóa. Gộp chứng chỉ vào thành tích. Hồ sơ hiển thị theo lớp qua parent_class_portal, không trả liên hệ, ngôn ngữ, mức dạy hay lịch rảnh. Không thay đổi dữ liệu OJ.
- Gia sư chủ động lưu tại /tutor/profile. Admin và Gia sư dùng chung TutorProfileEditor cho cả hồ sơ công khai và phân công. Admin có thêm Sửa thông tin liên hệ và quản lý tài khoản. Đã đối chiếu Chrome 1360/390/320. Dùng chung TutorWorkFields và csat_internal.tutor_work. Hai phiên bản riêng cho phần công khai và phân công. Khi nâng cấp, sao lưu và đối soát mô tả trường hoặc mức dạy ngoài danh sách nếu SQL báo lỗi, không tự suy đoán. Không chạy lại migration cũ.
- qa/parent.cjs phục vụ RPC và ảnh thông qua scripts/local/profile-avatar.cjs. Chỉ dùng CSAT_PROFILE_TEST=disposable cho máy chủ kiểm thử không ghi checkpoint. Chạy node scripts/run-tutor-profile-ui.cjs khi máy chủ đó sẵn sàng, khởi động lại không đặt biến để lưu bình thường.
- Đạt 69 ca kiểm thử chọn lọc, 64 tổ hợp lựa chọn và Chrome 320/390/1360 trên ba phiên Gia sư, Admin, Phụ huynh. Kiểm tra sửa hai chiều, xung đột, ảnh, trường, lịch, thành tích. Chưa kiểm tra Supabase thật. Xem docs/KE_HOACH_HO_SO_GIA_SU.md.
- Sau khi khởi động lại 3126 ở chế độ lưu bình thường, đã đối chiếu hồ sơ sạch, hai API trả cùng dữ liệu, chặn phụ huynh truy cập API gia sư. Edge đạt teaching_browser.py và tutor_phase1_browser.py gồm bộ lọc, xem trước, phân quyền, CSATOJ, nhận xét tháng, thu nhập, hồ sơ và đăng xuất. TypeScript và ESLint các tệp giao diện liên quan đạt.
- Trường THPT dùng Select chung ở TutorProfileEditor, chỉ chọn Chuyên Tin tại THPT chuyên Phan Bội Châu hoặc THPT chuyên Đại học Vinh. Giữ nguyên giá trị đã lưu tới khi người dùng chọn lại. Đã thử cả hai lựa chọn và bản xem trước trên Chrome 320/1360.
- Hồ sơ Admin và Gia sư dùng thanh Lưu hồ sơ ghim dưới cùng, nút tải ảnh và hình xem trước. Bỏ luồng đối chiếu, giữ chặn ghi đè bằng revision. Chrome 320 và 1360 px đạt cả hai vai trò.

## Lịch cố định theo lớp · 24/12/2026

- Portal dùng migration 86 sau 85. RPC class_week cho Admin và gia sư hiện tại của lớp đang hoạt động, kiểm tra phiên bản khi lưu. Chưa có bản ghi là chưa thiết lập, mảng rỗng là lớp không có lịch cố định. Tối đa 21 khung giờ mỗi tuần. Chỉ điền gợi ý cho thao tác extend, không ghi sessions.
- Admin xem lịch tuần tại Gia sư → Lịch dạy và thiết lập ở Lớp → Buổi học → Xếp lịch học. parent_class_portal chỉ trả fixedWeek của lớp được chọn. Local dùng parent.cjs để nạp migration, xử lý RPC và lưu bản thử. Không đổi API hay dữ liệu nghiệp vụ OJ.
- Dữ liệu giả đạt 431/431 kiểm thử, TypeScript, ESLint các phần lịch, teaching_browser.py và thử ba vai trò ở 390 px. Chỉ chạy class_week_browser.py trên phiên CSAT_PROFILE_TEST=disposable. Đã trả dịch vụ local về chế độ lưu thông thường. Chưa ghép hoặc triển khai.

## Đồng nhất 9 nghiệp vụ và nhóm chồng chéo · local

- Các điểm mở thêm học sinh vào lớp, dừng học, hủy buổi, sửa giờ, tạo học sinh từ phụ huynh, học bù, điểm danh, giao contest, ghi nội dung buổi và nhóm tạo hàng loạt/gia hạn dùng cùng luồng xem trước, xác nhận, phiên bản và kiểm tra phạm vi. Giữ nguyên vị trí thao tác, tab, bộ lọc và bản nháp. Gia sư không nhận dữ liệu phí hoặc thao tác ngoài lớp phụ trách.
- Dùng chung dialog lịch, biểu mẫu học sinh, LessonCatalog/AdminAssignment và AttendancePreview. Hủy, chuyển giờ, học bù và điểm danh đều kiểm tra token cũ, lớp, học sinh, buổi, quyền và xung đột trước khi ghi. Nội dung buổi được chốt cùng điểm danh qua dữ liệu chuẩn của buổi, không còn đường ghi nội dung cũ song song trong local.
- Đã kiểm thử dữ liệu giả các ca enroll/leave, move, makeup, cancel, mark, extend, lesson, tạo học sinh và gán contest, gồm sai quyền, sai lớp, token cũ và phí giả. `npm run typecheck`, `npm run lint:strict`, `npm run test:repo` đạt 336 ca, `npm run test:db` đạt 436 ca. `python -X utf8 scripts/check-portal-merge.py` đạt 1.038 mục, không có finding. Edge đã kiểm tra Admin dialogs desktop/mobile 1366, 390, 320 px và `tutor_schedule_profile.py` đạt calendar, assignments, profile, learning, navigation. Ảnh kiểm thử nằm trong `CSATOJ/.local/unify/` và không đưa vào Git.
- Chưa triển khai hoặc đẩy Git. Bộ kiểm thử cũ `attendance_content_browser.py` và `tutor_phase2_browser.py` còn kỳ vọng nhãn/fixture cũ ở một số bước, nên không dùng làm kết quả nghiệm thu chính. Luồng mới đã được kiểm tra bằng bộ tích hợp dữ liệu giả và Edge tương ứng.

## Portal Admin · Điều chỉnh menu và cột liên kết · 25/12/2026
- Danh sách học viên và gia sư hiển thị CSATOJ dạng chữ không liên kết. Gỡ Lịch gia sư khỏi menu thao tác, gỡ Lịch học/Lịch gia sư/Lịch lớp khỏi phần đầu hồ sơ chi tiết. Bảng điểm danh học viên đưa Chỉnh sửa sang cột Thao tác riêng.
- Đã kiểm tra TypeScript và scripts/check-portal-merge.py. Chưa chạy Edge thực tế và chưa hoàn tất popup Phụ huynh/Quyền OJ ngay tại danh sách.


- Bổ sung popup tại chỗ cho Phụ huynh và Quyền OJ trong danh sách học viên, cùng popup Liên kết CSATOJ trong danh sách gia sư bằng Dialog/FamilyPanel/ProfileAccess. TypeScript và kiểm tra ghép đạt. Bộ admin_dialogs chưa chạy được vì thiếu .local/quan-tri.html trong môi trường hiện tại.


## Đợt sửa gia sư · nhận xét đã gửi · 15/01/2027

- Đã triển khai local migration `20270115_89_review_edit.sql`: gia sư đang phụ trách được sửa nhận xét đã gửi của chính mình khi học sinh còn ghi danh active. Giữ kiểm tra ownership, class scope, kỳ/buổi, optimistic locking và không cho đổi tutor/lớp/học sinh.
- `TutorReviewWorkspace` thêm nút `Sửa nhận xét đã gửi`, mở lại cùng editor và gửi lại phiên bản published. Chưa triển khai thay đổi hồ sơ học tập vì cần xác minh browser xem ảnh cũ là `StudentDetailView` ở tab Thông tin chung hay `PublicationWorkspace`.
- Đã chạy `npx tsc --noEmit` đạt. Chưa chạy migration trên database thử và chưa chạy browser QA.

- Kiểm tra tiếp migration 89: `npm run db:bundle:testing` đã tạo lại `scratch/testing-schema.sql`. Bộ `student-review-api.test.cjs` đạt 23/23. Nạp trực tiếp qua helper database thử bị dừng ở migration 39 do fixture hiện tại thiếu điều kiện V2 template, trước khi tới migration 89; chưa coi là migration DB đạt.
- Rà route hồ sơ xác nhận `app/tutor/students/[id]/page.tsx` đã tách rõ `StudentDetailView` cho tab Thông tin chung và `PublicationWorkspace` cho `?tab=learning`. Chưa sửa component này vì chưa có bằng chứng lỗi runtime.

- Đã sửa fixture `database/tests/portal-upgrade-helper.cjs` trước migration 39: chuyển `learning_defaults` sang template V2 và loại các bản ghi lịch sử/snapshot V1 chỉ trong fixture, tạm tắt trigger immutable trong bước chuẩn bị rồi bật lại. Không nới lỏng migration 39.
- Đã thêm `database/tests/student-review-edit-postgres.test.cjs`. PostgreSQL cô lập kiểm tra sửa published của tutor đúng phạm vi, optimistic locking, trigger chống đổi ownership, RLS từ chối tutor khác và không cho xóa published.
- Migration 89 đã chạy thành công trên database thử. Nhóm 27 test gồm migration 39, review API, PostgreSQL RLS/RPC và typecheck đều đạt.

## Đợt sửa UI gia sư · bộ lọc, thao tác, lịch · 15/01/2027

- `app/tutor/classes/page.tsx` thu gọn select và tách nhóm bộ lọc khỏi tiêu đề, giữ state bộ lọc.
- `features/classes/components/TutorSessionList.tsx` gộp Điểm danh, CSATOJ, Cập nhật loạt và Hủy lẻ vào menu Thao tác.
- `features/classes/components/ClassScheduleSection.tsx` đổi từng dòng lịch cố định sang lưới co giãn, tránh cuộn ngang ở mobile.
- TypeScript và ESLint các tệp thay đổi đạt. Browser QA chưa chạy được vì thiếu `.local/phu-huynh.html` và phiên máy thử chưa khởi động.

## UPDATE 2 local · Giữ nhận xét đã gửi và kiểm tra bản xem trước

- Portal giữ trạng thái đã gửi khi gia sư bấm Lưu lại sau lỗi. Sau 89, migration 90 chặn chuyển bản đã gửi thành nháp, kể cả khi dùng giao diện cũ. Giữ nguyên bản nháp mới và quyền sửa. Không tự công bố lại dữ liệu đã về nháp từ trước. Bản lưu lớp local được qa/parent.cjs nạp bổ sung 89 và 90 nếu thiếu, không đổi máy chấm OJ. Kiểm tra bộ cài mới đối chiếu danh sách phiên bản.
- npm start -- -p 3100 dùng đường dẫn vật lý. Khi thiếu cấu hình trên máy thử, chỉ mở bản xem trước công khai ở 127.0.0.1 với cấu hình mẫu. Không thay thế phiên dev:update2. Kiểm tra đúng liên kết cuối trang và năm khóa A/B/C/E/K, giữ giao diện hiện tại.
- Đạt build, typecheck, lint:strict, check:repo, 336 bài Portal, 439 bài DB, 6 bài Node QA OJ, 208 kiểm tra truy cập và gửi lại trên Edge với phản hồi mô phỏng, 219 kiểm tra công khai trên 347 bố cục. Đã thử khôi phục, nâng cấp, sửa và mở lại bản lưu giả 88/89/90 trong bộ nhớ. Ghép thử main Portal 73e4908 đạt. Chưa đẩy Git, triển khai hoặc thử trên dữ liệu thật.
- Khi hoàn tác giữ 90 đến khi đã đối chiếu các bản đã gửi. Khôi phục từ bản sao trước nâng cấp nếu cần quay về lược đồ cũ. Không sửa trực tiếp tệp lưu đã ký.

## UPDATE 2 local · Nhận xét, bài tập và bản lưu thử

- Portal dùng quyền tác giả hiện có của 89 và 90 cho nút sửa nhận xét ngày, tuần, tháng. Bản đã gửi chỉ cập nhật khi xác nhận, gia sư nhận bàn giao chỉ xem nhận xét của người trước. Thư tháng nhắc gia sư điểm danh và nhận xét, Admin đối chiếu và ghi nhận học phí.
- Báo cáo local ghi nhận nhận xét tháng cho người viết. Danh sách học sinh, lớp, báo cáo và cảnh báo dùng phần bài từng em phải làm, theo lớp, buổi, contest và quy tắc tối thiểu hiện có. Bỏ cảnh báo hỗ trợ khi câu phủ định, vẫn nhận yêu cầu ở vế sau.
- Bộ chạy thử CSATOJ lưu đính chính, trạng thái đã đọc, bản nháp và công bố học tập trước khi trả thành công. Dùng bản lưu đã ký hiện có và cấu hình bài từng học sinh. Không đổi máy chấm, lược đồ hay dữ liệu thật. Khi hoàn tác, trả bộ chạy thử và phần báo cáo về cùng phiên bản, giữ nguyên các tệp dữ liệu đã ký. Không khôi phục được nội dung đã mất trước bản lưu gần nhất.
- Đạt build, typecheck, lint:strict, check:repo, 340 bài Portal, 440 bài cơ sở dữ liệu, 8 bài QA OJ, 218 kiểm tra Edge với phiên giả và kiểm tra HTTP 17 trang công khai. Đã thử khôi phục sau từng lần ghi, đổi gia sư, hai học sinh cùng lớp có bài khác nhau, xem trước nhắc việc ở 1366, 390 và 320 px. Ghép thử với main Portal 73e4908 đạt. Không gửi thư thật, không đẩy Git hay triển khai.

## UPDATE 2 local · Học phí, xếp lịch và cảnh báo sau bàn giao

- Hồ sơ học viên tính cả điều chỉnh học phí như sổ thu. Khi thêm, chuyển hoặc học lại, Portal đối chiếu lịch từng học sinh, khách học ghép, buổi bù riêng và lịch ghi danh đang chờ. Đổi nhiều buổi trùng giờ trả danh sách xung đột để chỉnh lại.
- Ngày vào lớp phải trước ngày hẹn đóng. Nếu bản lưu cũ chứa lịch vào lớp từ ngày đóng trở đi, tác vụ đóng tự động giữ lại lịch đó với thông báo lỗi. Không tự chạy lại các lịch đóng đã báo lỗi trước đây.
- Cảnh báo hỗ trợ nhận biết từng nhận xét và lần cập nhật, giữ quyết định xử lý trước đây nếu chưa có yêu cầu mới. Danh sách, lớp, cảnh báo và báo cáo dùng chung lib/verified-oj-profile.ts, tạm ẩn kết quả chưa đối soát. Không thay đổi giao diện, lược đồ hoặc máy chấm. Khi hoàn tác, khôi phục đồng bộ các bộ đọc kết quả và các mô-đun local liên quan.
- Đạt build, typecheck, lint:strict, check:repo, 343 bài Portal, 440 bài cơ sở dữ liệu, 8 bài QA OJ, 218 kiểm tra truy cập và 31 kiểm tra bổ sung trên Edge ở 1366, 390 và 320 px, HTTP 17 trang công khai. Ghép thử main Portal 73e4908 đạt. Chỉ dùng dữ liệu giả, OJ mô phỏng và cơ sở dữ liệu trong bộ nhớ. Chưa triển khai.

## UPDATE 2 local · Học bù, ghi danh, học phí và ngày kết thúc lớp

- Lịch, chi tiết buổi và tóm tắt kết thúc lớp dùng chung danh sách cần bù theo từng học sinh trong scripts/local/roster.cjs. Hủy buổi bù trả học sinh về buổi gốc. Chặn dời buổi bù hoặc học ghép lên trước khi buổi gốc kết thúc. Đổi nội dung hoặc giờ giữ phí trung tâm, kể cả khi dời buổi bù sang ngày khác.
- Bộ chạy Portal local cài kiểm tra thu trùng theo các buổi liên quan, kể cả qua buổi đã hủy trên bản lưu cũ. Áp dụng khi xếp lịch, điểm danh, chốt và điều chỉnh. Không sửa chứng từ đã chốt. Danh sách và hồ sơ phân biệt nộp một phần. Cảnh báo tính ngày hẹn đóng lớp sớm còn hiệu lực.
- Giữ chỗ lớp 1–1 cho ghi danh đang chờ. Gia hạn và thêm buổi đối chiếu cả lịch chuyển lớp. Bộ chạy thử CSATOJ trong qa/parent.cjs kiểm tra trước khi lưu cho cả hai vai trò. Không đổi máy chấm. Khi hoàn tác, trả đồng bộ các mô-đun local, giao diện liên quan và bộ chạy thử, giữ bản lưu riêng trước khi nâng cấp.
- Đạt build, typecheck, lint:strict, check:repo, 345 bài Portal, 440 bài dữ liệu, 8 bài QA OJ. Chạy lại 6 bài dữ liệu liên quan sau khi đồng bộ trang chi tiết. Đạt 218 kiểm tra truy cập, 46 kiểm tra thao tác Edge, 11 hộp thoại học viên và lịch ở 1366, 390 và 320 px, HTTP 17 trang công khai và ghép thử main Portal 73e4908. Chỉ dùng dữ liệu giả, không đẩy Git hay triển khai.

## Audit tổng thể 25/12/2026

Đã lập báo cáo chỉ đọc tại [AUDIT_TONG_THE_2026-12-25.md](AUDIT_TONG_THE_2026-12-25.md). Portal đạt check:repo 1.045 mục, typecheck, lint:strict, build, 345 test repo và 440 test database. CSATOJ đạt compile Python và 8 bài Node QA offline. Chưa dựng Portal/VM OJ local trong phiên audit, nên browser QA, Supabase/Auth/Storage/email thật và máy chấm thật chưa được xác minh. Working tree còn nhiều thay đổi chưa commit, vì vậy chưa chốt trạng thái phát hành. Chưa sửa code, dữ liệu thật, GitHub hoặc máy chủ.
