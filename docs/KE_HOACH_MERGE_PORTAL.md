# Kế hoạch đưa CSAT UPDATE 2 về Portal gốc

## Kết quả kiểm tra ngày 22/12/2026

Có thể chuyển các tính năng về [Portal gốc](https://github.com/thiennhan13/CSAT-Learning-Portal). GitHub main vẫn ở 73e4908. Bản thử được dựng trên đúng commit này nên chưa có thay đổi phía main để gây xung đột. Kết quả chỉ xác nhận khả năng ghép mã ở thời điểm kiểm tra.

| Nguồn | Quan hệ và cách sử dụng |
|---|---|
| Portal gốc | main có 141 commit. Nhánh codex/gdg-portal cùng mốc, trước 0 và sau 0 commit, nhưng có 308 mục chưa commit. Không lấy cây làm việc này làm nền. Nhánh testing chậm 6 commit so với main. |
| GDG | Kho riêng ở 1770ad2 đã dừng. Không nhập ERP, dữ liệu hay bộ triển khai hackathon vào Portal. |
| CSAT UPDATE 2 | 4 commit đến 3a3bed9 và thay đổi cục bộ. Git xác nhận không có tổ tiên chung với Portal. Không thể gọi đây là 4 commit đi trước. Chỉ trích phần CSAT-Learning-Portal sang cấu trúc thư mục gốc. |

## Kiểm tra lặp lại

Tại gốc UPDATE 2, chạy bằng Node 24, Python 3.10 trở lên và Git có merge-tree --write-tree.

    python -X utf8 scripts/check-portal-merge.py

Công cụ kiểm tra kho Portal, tải main từ GitHub vào kho tạm, dựng cây thay đổi từ 73e4908 rồi thử ghép ba chiều. Bao gồm tệp đang sửa và tệp mới chưa bị Git bỏ qua. Giữ nguyên .github, README.md, LICENSE.md, .gitignore và .gitattributes của Portal gốc. Không ghi vào nhánh nguồn hoặc đẩy Git. Mã thoát 0 khi ghép sạch, khác 0 thì đọc lỗi hoặc danh sách xung đột. Nếu main đổi lịch sử hoặc đổi nền sau một lần nhập tính năng, xác định lại mốc và phần đã nhập trước khi cập nhật công cụ.

Lần thử hiện tại có 335 tệp khác biệt, thêm 48.116 dòng và bỏ 848 dòng. Gồm 58 tệp app, 60 components, 43 features, 55 lib, 56 database, 39 scripts và 24 tệp khác. Cây kết quả 842486e1c6800505050f41713be7186cb551685f chỉ là dấu đối chiếu. Kho thử được dọn sau khi chạy. Không dùng cây tổng hợp này làm một PR lớn.

## Quy tắc cho mỗi lần sửa

1. Tiếp tục phát triển tại UPDATE 2. Trước khi sửa kiểm tra trạng thái Git và phạm vi đang dở. Mỗi thay đổi có một mục tiêu, gắn với kiểm thử, tài liệu và các phụ thuộc trực tiếp. Khi được giao commit, tách theo nghiệp vụ và tách riêng phần chỉ dùng cho máy thử.
2. Ghi rõ trong mô tả thay đổi phần nào chuyển về Portal, phần nào cần OJ, phần nào chỉ dùng local. Ghi các API, quyền, migration và cách quay lui. Không để Portal thật phụ thuộc tệp đăng nhập thử, đường dẫn máy cá nhân hay thư mục CSATOJ cạnh nó.
3. Trước bàn giao chạy công cụ trên, kiểm tra phần chênh lệch, chạy test liên quan và ghi kết quả. Nếu thiếu mạng hoặc main đổi, ghi rõ mốc cuối đã kiểm tra. Không khẳng định ghép sạch khi chưa thử.
4. Sau mỗi PR đã nhập, ghi cặp commit Portal và UPDATE 2 cùng danh sách phần đã đưa về. Khi chỉ nhập một phần, loại phần đã nhập khỏi lần chuyển tiếp theo, giữ thay đổi mới từ cả hai phía. Không tự động đổi BASE sang main mới khi hai cây chưa tương ứng.

## Khi được yêu cầu tích hợp

Tạo bản sao sạch từ main mới nhất và nhánh codex/portal-integration riêng. Không đụng nhánh main, không ép ghép hai lịch sử và không dùng thư mục Portal có 308 mục đang dở. Đóng băng bản nguồn, đối chiếu ba phía gồm mốc gốc, main mới và UPDATE 2. Lập danh sách tệp cho từng PR trước khi áp dụng. Khi có sửa cùng dòng phải so lại nghiệp vụ và kiểm thử cả hai phía.

| Thứ tự | Phạm vi | Điểm dễ xung đột và điều kiện qua |
|---|---|---|
| 1 | Nền tảng | Giữ tên kho, giấy phép, cấu hình triển khai và CI của Portal. Hợp nhất package.json, tạo lại lockfile theo bản đã chọn, so biến môi trường và chạy cài sạch, lint, typecheck, build. Không chép workflow của kho gộp. |
| 2 | Cơ sở dữ liệu và quyền | So 22 migration 46–67 với main mới. Kiểm tra trùng số, chữ ký hàm, chính sách quyền và thứ tự phụ thuộc. Không sửa migration đã áp dụng. Thử cả dựng mới lẫn nâng cấp bản sao từ 45, kiểm tra phục hồi trước khi dùng. |
| 3 | Kết nối OJ | Thống nhất phiên bản API, quyền theo lớp, thu hồi, contest riêng tư, chấm lại và trường hợp OJ ngừng phản hồi. Phần Django đi qua kho OJ riêng khi được giao. Tách các API giả lập trong scripts/local và qa/parent.cjs. Chưa có API thật tương ứng thì giữ phần phụ thuộc lại. |
| 4 | Nghiệp vụ | Tách PR theo lớp và điểm danh, giao bài, nhận xét, hồ sơ gia đình, học phí và thù lao. Mỗi PR gồm giao diện liên quan, API và kiểm thử. Giữ dữ liệu cũ, quyền thủ công và các kỳ đã chốt. Không đưa lại luồng nhập giáo án đã bỏ. |
| 5 | Nghiệm thu | So diff từng PR với main, kiểm tra quyền bốn vai trò, giao diện điện thoại và máy tính, dữ liệu lịch sử, CI và tài liệu. Chạy kiểm thử trên chính nhánh tích hợp với OJ thử và cơ sở dữ liệu riêng. Chỉ mở PR hoặc đẩy khi được giao. |

Nếu kiểm thử sai, dừng phần đó và giữ các PR độc lập đã đạt. Quay lui mã bằng hoàn tác PR tương ứng. Với thay đổi dữ liệu, dùng phương án phục hồi đã thử hoặc migration sửa tiếp, không xóa bảng tùy tiện. Các kết quả kiểm thử trong kế hoạch dọn dẹp thuộc UPDATE 2, chưa chứng nhận bản tích hợp.
