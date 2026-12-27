# CSAT UPDATE 2

Đây là Portal trong kho **CSAT-UPDATE-2**. Thư mục CSATOJ cùng kho cung cấp môi trường OJ cục bộ. Các tài liệu ghi mốc triển khai trước tháng 12/2026 thuộc lịch sử Portal gốc.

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
| Gia sư | Buổi học, điểm danh, giao bài, nhận xét, hồ sơ và nghiệp vụ được phân quyền |
| Phụ huynh | Liên kết hồ sơ, kết quả luyện tập CSATOJ, lộ trình, chuyên đề và học phí |

Tính năng trong mã không đồng nghĩa đã nghiệm thu production. Xem [hiện trạng và việc còn lại](docs/PROJECT_STATUS.md), [quyết định nghiệp vụ](docs/DECISIONS.md) và [kiến trúc](docs/ARCHITECTURE.md).

## Chạy Portal và OJ cùng nhau

Trên Windows, chuẩn bị Node 24, PowerShell 7, QEMU, bộ chấm và mã site-vnoj như hướng dẫn trong `CSATOJ/deploy/csat_v2/README.md`. Trong thư mục Portal, chạy `npm ci`, `npm ci --prefix database/tests` một lần khi chưa có phụ thuộc, sau đó dùng `npm run dev:update2`. Không cài lại khi ứng dụng đang chạy. Bản thử dùng PGlite riêng và không nạp tệp môi trường thật.

Dùng các tệp đăng nhập riêng do máy thử tạo trong `CSATOJ/.local`. [Các con của tôi](http://127.0.0.1:3126/parents), [lịch](http://127.0.0.1:3126/parents?panel=calendar), [học phí](http://127.0.0.1:3126/parents?panel=fees) và [thông báo](http://127.0.0.1:3126/parents?panel=news) dùng chung phiên phụ huynh. Dữ liệu thử có thể mất khi dựng lại máy ảo.

## Chạy riêng trang công khai

```sh
git clone https://github.com/IUsedToHaveALife/CSAT-UPDATE-2.git
cd CSAT-UPDATE-2/CSAT-Learning-Portal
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

Sau khi build, chạy `npm start -- -p 3100` để xem trước tại `http://127.0.0.1:3100`. Khi chưa cấu hình Supabase và chưa có tệp môi trường, lệnh này chỉ mở trên máy hiện tại với cấu hình giả cho trang công khai. Dùng `npm run dev:update2` cho phiên ba vai trò có dữ liệu mẫu.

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
