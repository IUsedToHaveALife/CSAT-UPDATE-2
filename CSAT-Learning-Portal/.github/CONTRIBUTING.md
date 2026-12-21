# Hướng dẫn đóng góp

Dành cho thành viên được cấp quyền phát triển CSAT Learning Portal. Đọc [README](../README.md), [SECURITY](SECURITY.md), [hiện trạng](../docs/PROJECT_STATUS.md) và [quyết định nghiệp vụ](../docs/DECISIONS.md) trước khi nhận việc.

## Chuẩn bị

- Node.js 24.x, Git và dependency theo lockfile: `npm ci`; bộ database: `npm ci --prefix database/tests`.
- Dùng fixture hoặc Supabase thử riêng, cấu hình theo `.env.example`. Không sao chép secret, hồ sơ thật hoặc cấu hình tài khoản giữa thành viên.
- Kiểm tra working tree và remote, giữ thay đổi đang có. `main` là nhánh phát hành. `testing` xuất phát từ cùng commit để chạy CI và kiểm thử với database local do từng người tự dựng. Review diff và kết quả kiểm thử trước khi push, giữ lịch sử nhánh.

## Quy trình

1. Xác định vấn đề, phạm vi và tiêu chí nghiệm thu trong issue hoặc nhiệm vụ đã thống nhất.
2. Đọc luồng gọi, hợp đồng dữ liệu, quyền và kiểm thử liên quan; triển khai thay đổi nhỏ, có thể review.
3. Chạy kiểm thử phù hợp và bộ kiểm tra thay đổi; cập nhật tài liệu sở hữu thông tin bị thay đổi.
4. Nếu dùng PR, theo mẫu: vấn đề, hành vi mới, bằng chứng kiểm thử và tác động database/phát hành. PR không bắt buộc cho mọi thay đổi; vẫn review diff/guard trước commit được yêu cầu.
5. Hỏi người dùng trước thay đổi lớn về nghiệp vụ, contract/schema/kiến trúc, nhận diện, quy trình hoặc dữ liệu. Không tự đổi visibility, bảo vệ nhánh hoặc bật dịch vụ trong nhiệm vụ sửa mã/docs. Triển khai và ghi production theo ủy quyền đúng phạm vi.

## Mở rộng tính năng

| Phần thay đổi | Yêu cầu |
|---|---|
| Giao diện | Tái dùng shell/token/component; đủ trạng thái thiếu, lỗi, focus và responsive. Xem mục Frontend bên dưới |
| API/tích hợp | Chốt input/output, validation, null, lỗi, quyền và revision; kiểm quyền ở server/RPC, không dựa vào nút ẩn |
| Dữ liệu | Migration mới, giữ migration đã phát hành; kiểm nâng cấp, quyền và bảo toàn lịch sử. Xem mục Backend bên dưới và [database README](../database/README.md) |
| Nội dung | Dùng catalog/giáo trình đã duyệt; không tạo thành tích, số liệu hoặc cam kết đầu ra |

Giữ nháp/công bố, snapshot và lịch sử tài chính. Ngoại lệ Xóa hoàn toàn theo DECISIONS chỉ đi qua operation admin có audit, giữ dữ liệu dùng chung. Một thao tác ghi đi qua luồng nghiệp vụ hiện có; không tạo helper bỏ qua quyền hoặc RPC. Thay đổi hợp đồng cần cập nhật caller và ca tương thích cùng thay đổi. Không suy năng lực học sinh từ ranking hoặc tự thay quyền liên kết phụ huynh.

## Frontend

Route giữ phần nối trang và kiểm quyền; UI riêng của từng miền nằm trong `features/<miền>/components/`, logic form/báo cáo cạnh module sở hữu. Tách theo cụm tương tác có trạng thái riêng, gom các phần nhỏ cùng trách nhiệm; cập nhật import, loader test và liên kết khi dời tệp. Xem [kiến trúc](../docs/ARCHITECTURE.md).

Giữ Archivo, palette, shell/token và [design system](../docs/PUBLIC_UI_DESIGN_SYSTEM.md), gồm quy định chuyển động. CSS đúng phạm vi; đủ trạng thái thiếu/lỗi/loading, focus/bàn phím/touch, responsive và reduced motion. Dọn listener/observer/timer/rAF khi rời trang; giữ nội dung đọc khi không JavaScript/in nếu được hỗ trợ. Dùng nội dung/media đã duyệt, chỉ báo gửi form thành công khi API xác nhận.

Preview công khai: `node scripts/preview-public-site.cjs` tại `http://127.0.0.1:3100` bằng fixture. Portal dùng fixture hoặc Supabase thử riêng. Kiểm mobile/desktop, sáng/tối, history và lỗi tải; local dùng Edge, CI dùng Chromium. Chuyên đề phụ huynh cần URL fixture đúng cổng runner; mock/build không thay nghiệm thu Auth/OJ/Storage thật.

## Backend

Lần theo caller → API/Action → RPC/migration → test. Chốt input/output, validation, null, lỗi, quyền, revision và retry trước khi thay contract; kiểm quyền tại API/RPC, giữ Origin/RLS/TLS. Service role chỉ ở server. Một thao tác ghi đi qua transaction/RPC và audit; giữ nháp/công bố, snapshot và giá theo ngày hiệu lực.

Kiểm dependency và registry thực trước migration; không sửa/chạy lại migration đã phát hành hoặc reset lịch sử. Xem [database README](../database/README.md), [danh tính](../docs/PARENT_IDENTITY_DATABASE_DESIGN.md) và [contract OJ](../docs/CSATOJ_PARENT_DATA_CONTRACT.md). Giữ một–một ở database, kiểm quyền trước/sau fetch và không dùng dữ liệu cũ sau thu hồi.

Kiểm quyền/chéo đối tượng, revision cũ, idempotency, concurrency và bảo toàn dữ liệu theo tác động. Auth/Storage/OJ thật, backup và phát hành cần nghiệm thu riêng trong môi trường được phép. Không bật email hoặc ghi production ngoài phạm vi đã giao.

## Kiểm tra thay đổi

```sh
npm run check:repo
npm run test:repo
npm run test:db
npm run typecheck
npm run lint:strict
npm run build
```

UI chạy thêm browser QA tương ứng: mobile/desktop, bàn phím, sáng/tối, không JavaScript và in khi có hỗ trợ. Database có PGlite/API và PostgreSQL native trên Windows; ca skipped phải được ghi riêng. Tài liệu thuần túy chỉ cần diff, liên kết và repo guard. [CI](../docs/CICD_SETUP.md) liệt kê runner và cách chạy fixture.

Chọn từng tệp để stage, đọc diff và chạy `node scripts/check-repository.cjs --staged` trước commit. Không đưa dữ liệu thật vào PR hoặc artifact. Công cụ soạn thảo/trợ lý là tùy chọn; kết quả vẫn phải được review và kiểm chứng như mọi đóng góp khác.

## Báo lỗi và bàn giao

Tài liệu theo nguồn chủ quản trong [danh mục](../docs/README.md). Cập nhật nội dung hiện có trước khi thêm tệp; không commit kế hoạch đã thay thế, tệp chỉ chuyển hướng, nhật ký/ảnh QA hoặc hướng dẫn agent local. Khi gộp/xóa, kiểm cả tham chiếu Markdown/mã/SQL; giữ migration đã phát hành và nguồn nội dung còn giá trị kiểm chứng.

Báo lỗi bằng mẫu issue, kèm môi trường, bước tái hiện và kết quả mong muốn; lược dữ liệu cá nhân. Lỗ hổng hoặc lộ secret báo riêng theo [SECURITY](SECURITY.md).

Bàn giao ngắn: thay đổi, lý do, kiểm thử đã chạy, giới hạn và việc tiếp theo. Cập nhật [PROJECT_STATUS](../docs/PROJECT_STATUS.md) theo môi trường; build/local/CI không thay nghiệm thu production. Không tự chạy migration, gửi email, ghi dữ liệu thật hoặc cấu hình Vercel từ một PR đã xanh.
