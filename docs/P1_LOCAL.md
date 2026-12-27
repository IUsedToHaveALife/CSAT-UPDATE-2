# Kiểm tra P1 trên máy thử UPDATE 2

## Mốc khôi phục

Bản audit tách khỏi main. Mốc đầu vào `28af295` gồm năm commit theo nhóm database, Portal, CSATOJ, QA và tài liệu. Mốc này đã gồm các thay đổi QA đầu tiên của ngày 25/12. Không dùng nó để đại diện cho trạng thái trước mọi chỉnh sửa. Tệp `input.json` lưu SHA-256 theo nội dung trên đĩa và đánh dấu tệp bị xóa bằng null. Git có thể chuẩn hóa xuống dòng khi checkout.

Bản lưu riêng của `CSATOJ/.local` có chỉ mục `verified26.json`. Đọc trường `path` của từng mục vì tệp đã thay đổi giữa hai lượt sao chép được giữ riêng. Không nhập thư mục này vào Git. Không dùng lại tệp đăng nhập từ máy ảo cũ. Dựng lại phiên giả cho mỗi lần kiểm tra độc lập.

Bản bàn giao gồm csat-p1.bundle và manifest26.json ở cùng thư mục ngoài kho. Đứng tại thư mục đó để khôi phục vào thư mục mới bằng PowerShell 7. Manifest ghi cả lần chạy lỗi và lần chạy lại theo thứ tự thời gian. Đối chiếu với kết quả theo nhóm ở dưới. Bundle chỉ chứa mã nguồn Git. Các gói phụ thuộc, máy ảo và dữ liệu thử nằm riêng.

```powershell
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
$m = Get-Content -Raw -LiteralPath manifest26.json | ConvertFrom-Json -AsHashtable
if ((Get-FileHash -Algorithm SHA256 -LiteralPath $m.bundle).Hash -ne $m.sha256) { throw 'Sai mã kiểm tra của bundle' }
git clone -b $m.branch $m.bundle audit-local
if ((git -C audit-local rev-parse HEAD) -ne $m.commit) { throw 'Sai commit' }
git -C audit-local fsck --full --no-dangling
if (git -C audit-local status --porcelain) { throw 'Checkout chưa sạch' }
```

## Dựng môi trường

Chạy PowerShell 7 trong `CSATOJ`. Cần Edge, Chrome, Playwright Python, các phụ thuộc Portal và database/tests đã cài, VM Debian và bản VNOJ có migration 0246. Đặt đường dẫn riêng trong `.local/paths.json` với hai trường Site và Runtime hoặc truyền `-Site` và `-Runtime`. Máy thử dùng loopback, QEMU snapshot, MariaDB csatqa và PGlite. Không đặt tệp môi trường thật trong Portal. Cấu hình -P1 bật CSAT_PROFILE_TEST=disposable, không lưu checkpoint lớp khi ghi và cấp heap Node tối đa 6144 MiB.

```powershell
pwsh -NoProfile -File deploy/csat_v2/qa/start-local.ps1 -P1
```

Chạy tuần tự các bộ browser để tránh Next.js nạp lại trang giữa lúc nhập liệu. Trên máy ít bộ nhớ, chạy riêng build và test database sau khi dừng máy thử. Chờ hoàn tất cả 25 bài nộp, kiểm tra Portal, TLS, quyền, dữ liệu OJ và Django. Dừng khi bất kỳ lệnh nào trả mã khác 0. Nếu bị ngắt trong lúc nộp, kiểm tra số bài ở máy ảo trước khi thử lại để tránh đếm trùng. Khi đã có máy thử chạy đúng cấu hình, kiểm tra lại bằng các lệnh sau.

```powershell
$qa = 'deploy/csat_v2/qa'
$PSNativeCommandUseErrorActionPreference = $true
$ErrorActionPreference = 'Stop'
python -B -X utf8 "$qa/preflight.py" --fixture operations
python -B -X utf8 "$qa/verify.py" --p1
foreach ($name in 'operations_browser','growth','study_browser','admin_class_workflow','assignments_browser','teaching_browser','tutor_schedule_profile','journal_browser','tutor_phase2_browser') {
    python -B -X utf8 "$qa/$name.py"
}
python -B -X utf8 "$qa/admin_dialogs.py" .local/p1-desktop
python -B -X utf8 "$qa/admin_dialogs.py" .local/p1-mobile --mobile
```

Chạy các bài có ghi sau khi hoàn thành kiểm tra đọc. Dùng phiên tạm mới trước khi lặp lại. Tùy chọn --configure dùng Admin xác nhận A1 cho lớp 031, sau đó chặn yêu cầu ghi điểm danh tại trình duyệt. Phần nạp mục tiêu được duyệt dùng dữ liệu mô phỏng. Bài hồ sơ có ghi, kiểm tra xung đột rồi tải lại trên phiên riêng của ba vai trò.

```powershell
$env:CSAT_PROFILE_TEST = 'disposable'
python -B -X utf8 "$qa/profile_browser.py"
python -B -X utf8 "$qa/attendance_content_browser.py" --configure
python -B -X utf8 "$qa/preflight.py" --fixture operations
```

Chạy thu chi trong phiên khác, sau khi đã dừng đúng máy thử trước. Đối chiếu PID Portal và VM do start-local.ps1 in ra với tiến trình nghe ở cổng 3126 và 19222. Dừng đúng tiến trình Node thử và tắt VM tạm qua SSH. Không dừng dịch vụ theo tên chung. Chờ giải phóng các cổng trước khi dựng phiên mới. Kỳ mẫu đã chốt tạo hai hóa đơn và khóa buổi 046. Không chạy bài chốt sổ hoặc chỉnh buổi 046 trên phiên này.

```powershell
pwsh -NoProfile -File deploy/csat_v2/qa/start-local.ps1 -P1 -Tuition
python -B -X utf8 "$qa/preflight.py" --fixture funds
python -B -X utf8 "$qa/funds_browser.py"
```

## Kết quả kiểm tra ngày 26/12/2026

- Checkout độc lập cài bằng npm ci offline. Portal ở 2c0a06f và không đổi qua các commit QA tiếp theo. Kiểm tra 1.045 tệp, TypeScript, ESLint nghiêm ngặt, 345/345 test repo, 440/440 test database và build 101/101 trang đều đạt. Lần đầu chạy database trên bản sạch thiếu bộ nhớ, kết quả trên lấy từ lượt chạy lại đầy đủ. Bản 4b09c14 đạt 8/8 test Node QA. Kiểm tra ghép thử 488 tệp với Portal main 73e4908 đạt, không ghép thật.
- Kiểm tra đầu phiên xác nhận ba vai trò, quyền giao bài, lịch gia sư, chứng thư TLS, hồ sơ phụ huynh, 25 lượt nộp, 24 bài và 13 bài đã giải. Phép thử chọn nhầm bộ thu chi khi kỳ còn mở dừng đúng với thông báo sai bộ dữ liệu.
- Bảy nhóm kiểm tra Django đạt trên VM, gồm quyền truy cập cuộc thi riêng, thu hồi quyền, chấm lại và thời gian làm bài. Dữ liệu chấm là tình huống mẫu.
- Các bộ operations_browser, growth, study_browser, admin_class_workflow, assignments_browser, teaching_browser, tutor_schedule_profile, journal_browser và profile_browser đạt. Có kiểm tra bố cục ở 1366, 390 và 320 px. Các luồng dùng phiên riêng cho từng vai trò. Các thao tác thu chi từ trình duyệt được chặn hoặc mô phỏng theo từng bài.
- admin_dialogs chạy hết hai chế độ. Lần chạy đủ nhóm còn lỗi access trên máy tính và move trên điện thoại. Chạy lại riêng hai nhóm pupils và profile đều đạt ở cả hai chế độ. Kết quả được tổng hợp theo nhóm.
- attendance_content_browser đạt sau khi Admin xác nhận A1 cho lớp 031 bằng --configure và chạy lại trên lớp đó. Kiểm tra chọn kiến thức, hủy, xác nhận, nội dung gửi, điền sẵn theo mẫu và liên kết sang OJ. Trình duyệt chặn lệnh ghi điểm danh và mô phỏng mục tiêu của mẫu đã duyệt.
- tutor_phase2_browser đạt với lịch và menu buổi học hiện hành, kiểm tra đúng lớp, quay lại từ hai tab hồ sơ, nhận xét theo tháng, mở OJ, chốt sổ và từ chối buổi thuộc lớp khác. Bản nháp có tên do người dùng nhập được giữ khi đổi tab trong cùng trang. Rời hẳn trang rồi mở lại sẽ tạo biểu mẫu mới. Không chạy tùy chọn --write của bài này.
- Trong phiên -P1 -Tuition mới, start-local, preflight --fixture funds, verify --p1, bảy nhóm Django và funds_browser đều kết thúc với mã 0. Kiểm tra phân bổ học phí gia đình, nhắc phí, CSV, XLSX, xuất báo cáo và chi một phần ở ba chiều rộng.

## Phạm vi thay đổi

Portal dùng một nút duy nhất để mở menu buổi học của gia sư, tránh lồng hai nút khi điều khiển bằng bàn phím. Các chỉnh sửa còn lại sau mốc đầu vào thuộc mã kiểm tra, khởi động máy thử, tài liệu và khoảng trắng. Để đối chiếu hoặc hoàn tác trong bản audit, xem từng commit bằng git log 28af295..HEAD. Không áp dụng lệnh reset vào main đang làm việc.

## Giới hạn

Các bộ browser chạy trên máy thử từ thư mục làm việc UPDATE 2. Đối chiếu nội dung Git với bản khôi phục sạch. Chưa thử khôi phục trên máy vật lý thứ hai.

Chế độ -Verify cũ cần tệp so sánh mà giao diện theo lớp đã bỏ. Không dùng dữ liệu cũ để điền kết quả. Chế độ --p1 của verify.py đối chiếu quyền học sinh, phân loại bài, số liệu, dữ liệu hiển thị và phép tính độc lập. growth.py kiểm tra hai dự báo và chuyển lớp trên Edge. Các phép thử local không xác nhận Supabase/Auth/Storage thật, email hay OAuth bên ngoài.
