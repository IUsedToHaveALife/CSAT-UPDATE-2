# Thay đổi và phiên bản

> Tài liệu kế thừa. Các mốc Git, phát hành và môi trường cũ chỉ dùng để đối chiếu. Khi làm CSAT UPDATE 2, xem [hướng dẫn hiện hành](../README.md).

Gói nguồn và checksum khi công bố sẽ nằm tại [GitHub Releases](https://github.com/thiennhan13/CSAT-Learning-Portal/releases). Repo này chưa có tag/Release khi kiểm ngày 06/11/2026. Quy trình đóng gói ở [RELEASES](RELEASES.md); nghiệm thu môi trường ở [PROJECT_STATUS](PROJECT_STATUS.md).

## Chưa phát hành

- [Cải tiến GDG](GDG_PORTAL.md) gồm phân nhóm contest, lịch, học phí vắng không phép cho buổi mới, sổ chi thù lao, nhận xét theo kỳ, kiến thức và mục tiêu thi. Bản thử dùng migration 46–52, bổ sung kho đề, bảng điểm lớp, ngày thực chi, nhận xét theo giáo trình và [mô hình đánh giá v2](MODEL_V2.md). Các API chi tiết tùy chọn của CSATOJ mặc định tắt.

Các mục dưới đây nằm sau tag lịch sử v2.1.0; deployment ứng dụng không đồng nghĩa đã tạo GitHub Release. Trạng thái từng môi trường và nghiệm thu còn lại chỉ duy trì ở [PROJECT_STATUS](PROJECT_STATUS.md).

- CSATOJ: contest nhận ID số/mã; tổ chức lớp nhận tên/slug qua membership học sinh có grant. Giữ revision, draft khi lỗi, phân trang và thu hồi; không polling. [Bàn giao hai phía](CSATOJ_INTEGRATION.md).
- Đăng nhập: Turnstile một lần trước form, proof phiên tab/cookie; giữ xác minh khi reload/đổi vai trò/sai mật khẩu, logout vô hiệu hóa.
- Hồ sơ học sinh 43: gia sư xem đầy đủ thông tin và lịch sử của học sinh đang phụ trách, gồm lớp khác/nhận xét nháp; không mở quyền ghi. Lỗi mở phiên xác minh có mã/stage/request ID riêng, kiểm cookie trước widget.
- Pop-up cookie góc trái chỉ tự hiện lần đầu; cần thiết/Analytics luôn bật, tùy chọn/Speed Insights mặc định bật và tắt khi từ chối. Chỉ đo trang công khai; giữ cookie đăng nhập và cho đổi lựa chọn trong chính sách.
- Email 36–37: thông báo ba Gmail, receipt riêng cho đơn mới, mẫu HTML/văn bản với logo csat-mark đầy đủ/căn giữa; nhắc gia sư ngày 28 theo lớp. Sửa tuổi tổng hợp admin và retry sau worker crash; gửi sau lưu và cron ngày dự phòng. [Runbook](EMAIL_VERCEL_SETUP_20260914.md).
- Vòng đời tài khoản 35: tách Lưu trữ/Xóa hoàn toàn, phụ huynh xóa cứng; operation Auth/Storage có thử lại và audit, giải phóng số, ngoại lệ dọn lịch sử riêng.
- Lớp: ba cụm lịch, học sinh/học phí, điều kiện lớp; snapshot tải/retry, giá theo ngày hiệu lực và request ID. 38 sửa quyền/học phí; 39–41 chuẩn V2/phối A/B/C, E riêng, K chọn nguồn; 42 mở quyền gia sư tạo học sinh mới trong lớp/gia hạn/đổi loại.
- Phân quyền ba cổng 33, URL tiếng Anh 34/308, Google nhân sự về đúng cổng; giữ phiên và kiểm quyền API/RPC/RLS.
- Website: carousel A/B/C/E/K, sơ đồ phụ huynh, đội ngũ chọn lọc, Tự học, chuyên đề và chính sách Messenger; Vercel Analytics chỉ ở các trang công khai được chọn.
- Repository: CONTRIBUTING/SECURITY ở .github, quy tắc agent chỉ local; gỡ tài liệu đã thay thế và nhật ký triển khai/QA, gom quy định vào nguồn chủ quản. CI Node 24/PostgreSQL 17 và fixture trình duyệt được giữ.

Package/lockfile vẫn giữ nền 2.1.0. Trước Release mới phải chọn phiên bản, kiểm CI đúng SHA và tạo tag/gói/checksum mới; không dời tag cũ. Không tự chạy lại migration/reset từ changelog.

## 2.1.0 — mốc mã nguồn lịch sử `4963d06`

- Trang phụ huynh: nền trắng, palette CSAT, lịch lượt nộp ô vuông, ba ô luyện tập tách màu, chỉ số ngày cố định12 tháng.
- Lộ trình: thanh pixel theo nội dung giáo án, tối đa100%; điện thoại đọc danh sách và mở bản đồ lớp tại route riêng có kiểm quyền.
- CSATOJ: bản gọn tiếng Việt, chi tiết rating mở sẵn, tải mới mỗi lượt truy cập và giữ trạng thái thiếu/thu hồi.
- Vá dependency: Next.js/eslint-config-next16.4.1, Zod4.6.6, minimatch11.0.1 và postcss-selector-parser6.1.5 theo advisory hiện hành.
- Chuẩn hóa repository chính thức, metadata package, giấy phép sử dụng nội bộ, liên hệ và tài liệu release/SEO.
- Bản đồ Tự học giữ ngữ cảnh history.state của router khi đổi hash, tránh mất ngữ cảnh back/forward.
- Đồng bộ fixture CI với nhãn, tiến độ, danh sách mobile và request OJ hiện hành.

Node.js24. Không thêm migration hoặc yêu cầu reset. OJ/activity thật, phiên Google với bộ dữ liệu mới và pilot học phí tiếp tục theo cổng nghiệm thu; release mã nguồn không xác nhận các bước đó đã xong.
