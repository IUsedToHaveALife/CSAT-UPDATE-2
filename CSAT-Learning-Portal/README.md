# CSAT UPDATE 2

Bản nâng cấp của [CSAT Learning Portal](https://github.com/thiennhan13/CSAT-Learning-Portal).

[![CI](https://github.com/thiennhan13/CSAT-Learning-Portal/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/thiennhan13/CSAT-Learning-Portal/actions/workflows/ci.yml)
![Node.js 24](https://img.shields.io/badge/Node.js-24-43853D?logo=nodedotjs&logoColor=white)
![Next.js 16](https://img.shields.io/badge/Next.js-16-111111?logo=nextdotjs)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-181818?logo=supabase)

Nền tảng tuyển sinh và quản lý việc học của CSAT, kết nối quản trị viên, gia sư và phụ huynh trong cùng hệ thống.

**Website hiện hành:** [portal.csatoj.vn](https://portal.csatoj.vn) · **Công nghệ:** Next.js 16, React 19, TypeScript, Tailwind CSS 4, Supabase · **Môi trường:** Node.js 24.x.

## Chức năng

| Khu vực | Phạm vi |
|---|---|
| Công khai | Chương trình đào tạo, đăng ký/tư vấn, đội ngũ, thành tích và học liệu |
| Quản trị | Hồ sơ, lớp học, đơn tiếp nhận, chương trình, học phí và lịch sử điều chỉnh |
| Gia sư | Buổi học, điểm danh, giáo án, nhận xét, hồ sơ và nghiệp vụ được phân quyền |
| Phụ huynh | Liên kết hồ sơ, kết quả luyện tập CSATOJ, lộ trình, chuyên đề và học phí |

Tính năng trong mã không đồng nghĩa đã nghiệm thu production. Xem [hiện trạng và việc còn lại](docs/PROJECT_STATUS.md), [quyết định nghiệp vụ](docs/DECISIONS.md) và [kiến trúc](docs/ARCHITECTURE.md).

## CSAT UPDATE 2 trên máy GDG

Mở [Các con của tôi](http://127.0.0.1:3116/parents). Chọn Minh Anh để xem dự báo chuyên Tin và HSG, bấm từng mức điểm để xem các subtask. Chọn Đức Anh để xem đánh giá C++ nhập môn riêng của gia sư khi chưa liên kết OJ. Cả hai là học sinh mẫu. Điều chỉnh thi thử và xem đề xuất dạy học trong trang gia sư do phiên GDG tạo ở `.local/gia-su-muc-tieu.html` của dự án GDG.

Trên máy Windows đã chuẩn bị QEMU, bộ chấm, bản sao OJ và thư mục `gdg heckathon` bên cạnh repo này, chạy `npm run dev:update2`. Lệnh kiểm tra phiên đang chạy hoặc gọi bộ khởi động GDG với hai con khi các cổng trống. Phiên này dùng Next.js từ chính repo này và PGlite tách biệt. Không cần tham số xem thử. Nếu cổng đang chạy phiên khác, lệnh dừng để giữ nguyên dữ liệu.

Trang gia đình có [lịch theo tháng](http://127.0.0.1:3116/parents?panel=calendar), [học phí](http://127.0.0.1:3116/parents?panel=fees) và [thông báo](http://127.0.0.1:3116/parents?panel=news). Cần migration 58 sau 57. Học phí cộng tất cả các kỳ, giữ riêng tiền dư và phí tạm tính. Thông báo trong Portal hiển thị nhận xét đã công bố, buổi nghỉ và bài tập bắt buộc chưa hoàn thành. Chỉ đọc bài tập khi có cấu hình giao bài và dữ liệu OJ hợp lệ. Trang tự cập nhật mỗi phút khi đang mở. Phiên PGlite mẫu được khởi tạo lại khi khởi động lại máy chủ thử.

## Chạy local

```sh
git clone https://github.com/thiennhan13/CSAT-Learning-Portal.git
cd CSAT-Learning-Portal
node --version
npm ci
node scripts/preview-public-site.cjs
```

Dùng Node.js **24.x** theo `.nvmrc`. Preview công khai tại `http://127.0.0.1:3100` dùng dữ liệu giả, không cần database thật. Để phát triển Portal, dùng Supabase thử riêng và cấu hình theo `.env.example`; không ghi đè môi trường đang có. Xem [hướng dẫn môi trường](docs/SETUP_VERCEL_SUPABASE.md).

## Phát triển và kiểm thử

```sh
npm ci --prefix database/tests
npm run check:repo
npm run test:repo
npm run test:db
npm run typecheck
npm run lint:strict
npm run build
```

Build và kiểm thử dùng môi trường thử/placeholder. UI cần thêm kiểm thử trình duyệt theo [CI](docs/CICD_SETUP.md): Edge ở local, Chromium trên GitHub Actions. [CONTRIBUTING](.github/CONTRIBUTING.md) quy định cách mở rộng tính năng, kiểm thử và gửi PR; [SECURITY](.github/SECURITY.md) quy định quyền truy cập và bảo vệ dữ liệu.

## Cấu trúc

```text
app/          Route, layout và API
components/   Giao diện dùng chung và theo nghiệp vụ
features/     Các module chức năng
lib/          Hợp đồng dữ liệu, quyền, catalog và tích hợp
content/      Chuyên đề học tập và mẫu email
database/     Migration và kiểm thử database/API
scripts/      Kiểm tra, preview và công cụ vận hành
docs/         Kiến trúc, nghiệp vụ và hướng dẫn phát triển
```

[Danh mục tài liệu](docs/README.md) · [Kiến trúc](docs/ARCHITECTURE.md) · [Đóng góp](.github/CONTRIBUTING.md).

Gốc repository giữ README, giấy phép và các tệp cấu hình cần thiết. Chính sách cộng đồng ở `.github/`; tài liệu nghiệp vụ, kiến trúc và changelog ở `docs/`. Hướng dẫn riêng cho agent/workflow là cấu hình local, được loại khỏi Git và gói deploy; không cần các tệp này để build hoặc chạy CI.

## Quyền sử dụng và phát hành

Repo dành cho thành viên được cấp quyền; chưa cấp giấy phép nguồn mở. Giữ thông báo bản quyền và giấy phép của các thành phần bên thứ ba. Công cụ biên tập hoặc trợ lý lập trình là lựa chọn cá nhân, không phải điều kiện để phát triển ứng dụng.

Nhánh `main` dùng để phát hành. Nhánh `testing` bắt đầu từ cùng commit để thành viên kiểm thử trên máy riêng. Sau khi clone, chạy `git switch testing` và `npm run db:bundle:testing` để tạo gói SQL. [Dựng database thử](database/README.md#khởi-tạo-database-thử-mới) · [CI](docs/CICD_SETUP.md) · [Phát hành](docs/RELEASES.md).

Định hướng đã chốt là **public**, với quyền sử dụng nội bộ CSAT; trạng thái visibility và release thực tế xem [PROJECT_STATUS](docs/PROJECT_STATUS.md). Package giữ nền 2.1.0; mã sau tag lịch sử nằm trong [Chưa phát hành](docs/CHANGELOG.md#chưa-phát-hành). CI, GitHub Release và deployment Vercel được kiểm chứng riêng.

Liên hệ trung tâm qua contact@csatoj.vn hoặc csattutor@gmail.com. Bảo trì mã nguồn qua phantranthiennhan1310@gmail.com. Quyền sử dụng nội bộ trong nhóm gia sư CSAT theo [LICENSE.md](LICENSE.md).
