# CI và workflow phát hành

> Tài liệu kế thừa. Các mốc Git, phát hành và môi trường cũ chỉ dùng để đối chiếu. Khi làm CSAT UPDATE 2, xem [hướng dẫn hiện hành](../README.md).

Tài liệu mô tả pipeline trong mã, không xác nhận GitHub Actions/deployment đang xanh. Trạng thái và bằng chứng hosted xem [PROJECT_STATUS](PROJECT_STATUS.md).

## Pipeline hiện có trong mã

`.github/workflows/ci.yml` chạy khi push `main`/`testing`/`dev`/`codex/**`, PR vào `main`/`testing`/`dev`, hoặc được gọi thủ công. Hai job:

| Job | Môi trường | Kiểm tra |
|---|---|---|
| `Quality (Node 24)` | Ubuntu, Node theo `.nvmrc` | Repo guard/liên kết Markdown → cài lockfile → sinh SVG dọc và kiểm diff bằng 0 → test guard → database/API regressions → TypeScript → lint strict → build với placeholder → CAPTCHA fixture → HTTP SEO/public smoke/tag chặng → cây dọc Tự học/tương tác/typography → chuyên đề phụ huynh private → Portal phụ huynh trên production build giả lập |
| `PostgreSQL 17 (Windows, Node 24)` | Windows, Node theo `.nvmrc` | Sáu nhóm PostgreSQL native: kế toán/email, OJ, liên kết/thu tiền, xóa tài khoản, full-chain/fresh-start và đọc hồ sơ học sinh; kiểm transaction đồng thời và phục hồi trên database tách biệt |

Fixture đăng nhập kiểm gate chung, phiên tab/reload, mất cookie trước widget, đổi vai trò, lỗi server/phản hồi/mạng/thử lại cùng request ID, 429, giữ trường nhập trong bộ nhớ, focus, responsive và no-JS; không gọi Cloudflare thật. `run-student-cookie-ui.cjs` bundle component/SDK thật vào fixture riêng, kiểm pop-up lần đầu, mặc định/từ chối/bàn phím/đồng bộ tab, giữ cookie Auth, chặn đo lường riêng tư và hồ sơ chỉ đọc; không thêm route bypass vào ứng dụng. Các runner nghiệp vụ seed dấu đã xem để kiểm đúng tính năng, pop-up có suite riêng. Job Windows thêm `student-detail.test.cjs` kiểm migration 43 trên PostgreSQL native. Cache CI chỉ npm theo hai lockfile, không cache .next, cookie hoặc Auth token. Chuyên đề private kiểm quyền và trải nghiệm đọc qua mock RPC; không dùng tài khoản thật.

`run-oj-ui.cjs` chạy với `CSAT_UI_PRODUCTION=1`: tự build lại bằng URL mock loopback của lần chạy rồi dùng `next start`. Kiểm ba ô luyện tập tách màu, ngày hoạt động cố định12 tháng, tiến độ pixel, responsive/ô vuông, trang bản đồ lớp và quyền/thu hồi; giữ các ca exchange/receipt, claim, chứng chỉ và gia sư thu tiền. Runner dev vẫn dùng được khi chạy nhanh local; CI dùng bản production để kiểm CSS/bundle thực. Không dùng cấu hình Supabase/OJ thật.

Ca PostgreSQL native trong bộ test bị skip trên Linux theo code; job Windows tránh việc báo xanh nhưng thiếu ca này. CI chạy smoke browser với Playwright khóa version trong lockfile và Chromium cài trong job: trang public ở 375/1440 px, no-JS, điều hướng/bàn phím, selector và giáo trình. Smoke kiểm thêm tag của 13 chặng, không còn dòng Kỹ năng rèn luyện và CTA Tự học đúng lớp. Hai runner `knowledge-map.browser.cjs`/`self-study-design.browser.cjs` dùng cùng preview loopback: 43 chủ đề/link/detail, cache/history/zoom, 20 bố cục sáng/tối, hộp chữ SVG, kéo không chọn chữ, no-JS/in/remount. Đây chưa phải toàn bộ QA responsive/motion/Storage thật. Lint CI dùng `lint:strict`, không cho warnings.

Preview browser chỉ lắng nghe loopback và dừng khi bước kết thúc. Runner chặn mạng ngoài và request ghi; `PUBLIC_QA_FILTER` chọn nhóm kiểm tra, không chọn được ca nào thì thất bại. Không upload ảnh/chụp dữ liệu thật làm artifact. Runner private topics kiểm preflight SSR phải tới đúng mock; build bằng URL loopback cố định của CI. Local build khác cổng phải đặt `PARENT_TOPICS_QA_RPC_PORT` khớp hoặc build lại bằng `http://127.0.0.1:54329`, không thay Origin/RLS để vượt lỗi. Chạy đầy đủ bộ public ở local trước thay đổi giao diện lớn; smoke CI không thay nghiệm thu production.

## Ranh giới bảo mật

- `permissions: contents: read`; checkout không giữ credential cho các bước tiếp theo.
- Checkout/setup-node được khóa bằng SHA đã đối chiếu tag upstream; khi nâng cần kiểm tra nguồn và cập nhật có review.
- Không tham chiếu GitHub secrets, không nạp `.env` của tác giả, không có job deploy/migration/gửi thư.
- Build chỉ dùng Supabase localhost/placeholder; các cờ tư vấn/gửi thư tắt. Không cài production key vào GitHub chỉ để build.
- Không dùng `pull_request_target` để chạy code từ PR; không upload backup, `.env`, toàn bộ scratch hoặc dữ liệu thật làm artifact. Khi job lỗi, chỉ giữ `report*.json` của fixture chuyên đề phụ huynh và ảnh `*.png` của fixture đăng nhập trong 7 ngày; không upload cookie/token hoặc hồ sơ thật.
- Guard là lớp chặn bổ sung, không thay review code/PII. Workflow sửa được trong PR nên quy tắc review của chủ repo vẫn cần thiết.

Quy tắc quyền tối thiểu và khóa SHA dựa trên [GitHub secure use](https://docs.github.com/en/actions/reference/security/secure-use). Chủ trung tâm đã chọn **Node.js 24 cho local, CI và deploy**, khớp `.nvmrc`/engines. Kiểm chứng runtime deployment riêng; bằng chứng QA cũ trên Node 26 không thay kiểm tra Node 24.

## Chủ repo cần cấu hình một lần

Áp dụng cho `thiennhan13/CSAT-Learning-Portal`. Merge chỉ chuyển tệp workflow, không chuyển ruleset, secrets, môi trường hoặc release. Kiểm GitHub API ngày 06/11/2026: Actions bật, token mặc định chỉ đọc, không cho Actions duyệt PR; policy cho phép mọi action nhưng workflow hiện khóa SHA. Ruleset/branch protection trả 403 yêu cầu GitHub Pro hoặc repo public. Không ghi nhận main đã được bảo vệ, không tự đổi visibility/nâng gói để vượt giới hạn. [Trạng thái repository](PROJECT_STATUS.md).

1. Sau khi đưa workflow lên nhánh/PR được phép, chờ **cả hai job** chạy thành công; đối chiếu log và những ca skipped. Tên status check chính xác chọn từ lần chạy thực trong GitHub, không chọn tên workflow cũ theo trí nhớ.
2. Theo chỉ đạo 09/11/2026, commit/push trong phạm vi được giao đi thẳng main sau review và kiểm chứng; PR không bắt buộc. Nếu đề xuất ruleset/branch protection, trình người dùng duyệt phạm vi trước khi bật, gồm checks, chống force-push/xóa và cách cho phép quy trình vận hành hiện tại.
3. Chỉ định reviewer phụ trách database/quyền và nội dung đào tạo. Nếu dùng CODEOWNERS, điền tài khoản/team thật của nhóm; repo chưa tự đoán người sở hữu.
4. Actions settings: quyền token mặc định đọc, giới hạn actions theo chính sách nhóm. Kiểm tra secret đang có bằng **tên/phạm vi**, không đưa giá trị vào log; không tự xóa secret chưa biết mục đích.
5. Kiểm tra Vercel Git integration/Production Branch và runtime đã thống nhất. Preview dùng Supabase thử riêng, không dùng service key production.
6. CI GitHub và deploy Vercel có thể được kích hoạt độc lập. Ruleset bảo vệ merge; nó không bảo đảm một deployment đã được kích hoạt sẽ chờ CI. Nếu cần gate phát hành, cấu hình Deployment Checks/phương thức phát hành phù hợp và kiểm thử hành vi thực. [Vercel Git](https://vercel.com/docs/git/vercel-for-github), [Deployment Checks](https://vercel.com/docs/deployment-checks).
7. Trước merge vào nhánh tự deploy, đối chiếu schema và quyền phát hành theo [SETUP_VERCEL_SUPABASE](SETUP_VERCEL_SUPABASE.md). Thay đổi runtime trong `engines` có thể ảnh hưởng deployment kế tiếp, nên phải kiểm thử Preview trước.

## Chạy tương đương tại máy

```sh
npm ci
npm ci --prefix database/tests
npm run check:repo
npm run test:repo
npm run test:db
npm run typecheck
npm run lint:strict
npm run build
```

Local dùng Microsoft Edge có sẵn: khởi động bản build placeholder ở loopback rồi chạy `npm run test:public` (mặc định `msedge`). Nhóm `home course carousel and parent map` cũng nằm trong smoke CI: lướt vòng/bàn phím, poster/focus, resize/remount, sơ đồ phụ huynh, sáng/tối ở 320–1440 px và no-JS/in. Theo quyết định chủ trung tâm, không cài Chromium riêng trên máy local. CI tự cài Chromium trên runner và đặt `CSAT_BROWSER_CHANNEL=chromium`. Có thể truyền `PLAYWRIGHT_MODULE` khi cần một runtime riêng, nhưng dependency chuẩn đã có trong repo.

Dùng project thử hoặc terminal được cấu hình biến giả khi build. Trên Windows có thể chạy riêng native test: `node --test database/tests/postgres-concurrency.test.cjs`. Không đặt production URL/key để làm một bước build hết lỗi.

## Bàn giao một release

Tag, package nguồn, manifest/checksum và công bố GitHub Releases theo [quy trình phát hành](RELEASES.md). Giữ npm publishing tắt; không gộp secret hoặc dữ liệu thật vào gói.

PR cần nêu commit/phạm vi, test thực đã chạy, migration thiếu, tác động runtime/cờ tính năng và rollback tương thích. Sau khi được phép phát hành, ghi ngày, deployment, registry thực, smoke test và phần còn chờ vào PROJECT_STATUS. Log chi tiết nhạy cảm lưu nội bộ; không đính vào changelog.
