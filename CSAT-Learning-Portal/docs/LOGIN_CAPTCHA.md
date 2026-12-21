# Xác minh trước khi đăng nhập

## Phạm vi và cấu hình

Turnstile xác minh một lần ở `/login`, action `login_page`, trước khi mở khung chọn vai trò và đăng nhập phụ huynh/gia sư/admin. Đơn tư vấn dùng action và cờ bật riêng theo [bảo vệ website](PUBLIC_SECURITY.md). SEC-02 vẫn mở vì Google không xác minh số điện thoại tự khai. Bằng chứng theo môi trường ở [PROJECT_STATUS](PROJECT_STATUS.md).

Cloudflare → Turnstile → widget **CSAT Portal Login**: Managed, pre-clearance Disabled. Hostname **portal.csatoj.vn**, không giao thức/đường dẫn; không thêm toàn bộ vercel.app, preview ngẫu nhiên hoặc localhost vào widget production.

Vercel → project **csat-learning-portal** → Environment Variables → Production:

| Biến | Giá trị |
|---|---|
| `TURNSTILE_SITE_KEY` | Site Key được phép hiển thị trong trình duyệt |
| `TURNSTILE_SECRET_KEY` | Secret Key chỉ server; không gửi chat/Git |
| `TURNSTILE_LOGIN_ENABLED` | `true` sau khi lưu hai khóa |
| `APP_ORIGIN` | `https://portal.csatoj.vn` để kiểm hostname |

Không thêm NEXT_PUBLIC cho secret. Trang chỉ nhận `{enabled, siteKey}`. Bật nhưng thiếu/sai cấu hình thì chặn đăng nhập; tắt rõ bằng false hoặc chưa cấu hình giữ luồng không CAPTCHA. Đổi cấu hình cần deployment mới, không tự tắt bảo vệ khi gặp lỗi.

Local dùng cấu hình riêng và [test keys](https://developers.cloudflare.com/turnstile/troubleshooting/testing/), chỉ chấp nhận trên loopback ngoài Vercel Production. QA tự động dùng widget/API giả, không giải challenge thật hoặc dùng tài khoản thật.

## Luồng và phiên

1. `POST /api/auth/verification` với `{action:'status'}` khởi tạo/kiểm cookie phiên, trả `cookieReady` theo cookie nhận vào. Khi vừa cấp cookie, kiểm lại một lần trước khi dựng widget; cookie bị chặn thì báo lỗi trước khi tiêu thụ challenge. Widget che toàn bộ khung form và lựa chọn vai trò; liên hệ hỗ trợ vẫn hiện.
2. Một widget `login_page` trả token; client tháo widget và gửi ngay `{action:'verify', captchaToken, requestId}`. Server kiểm Origin, schema/body 4 KiB, cookie, budget DB và Siteverify: success, hostname/action, thời hạn, timeout 5 giây. Chỉ token, secret và UUID gửi Cloudflare.
3. Server cấp proof HMAC theo mục đích riêng, dẫn xuất từ secret Turnstile hiện có, gắn cookie `csat_login_binding`: host-only, HttpOnly, Secure trên HTTPS, SameSite=Strict, path=/, cookie phiên không Max-Age. Client xác nhận cookie được giữ rồi lưu proof riêng tab trong sessionStorage và mở khung.
4. Hai API đăng nhập nhận `X-CSAT-Login-Verification`, kiểm chữ ký/binding tại server, không gọi Siteverify. Giữ Origin, budget, Auth, vai trò và kiểm hồ sơ gia sư hoạt động. UI cũ gửi captchaToken nhận `LOGIN_VERIFICATION_REQUIRED` yêu cầu tải lại.
5. Retry mạng giữ cùng token/request ID, dùng `idempotency_key` của Siteverify. Không tự gửi lại thông tin đăng nhập. Token bị từ chối cần challenge mới; lỗi mạng/503 có thể thử lại xác nhận. Cookie/bộ nhớ phiên bị chặn hiển thị hướng dẫn, không bỏ qua kiểm tra.

Xác minh có hiệu lực theo phiên tab, **không giới hạn giờ**. Reload, đổi vai trò, resize, nhập sai, lỗi Google hoặc 429 giữ kết quả, không tạo widget mới. Người có phiên Auth hợp lệ đi thẳng cổng của mình. Không thay cookie hoặc tuổi phiên Supabase.

Tab mới không có proof phải xác minh. Trình duyệt có thể phục hồi sessionStorage sau đóng/crash hoặc sao chép khi nhân đôi/mở tab có opener; không thể bảo đảm phát hiện chính xác lúc đóng tab. Liên kết mở tab dùng noopener. Cả hai API đăng xuất xóa binding, vô hiệu hóa proof cũ của mọi tab; tab khác kiểm lại khi trở về hoặc gọi Auth. Đổi secret cũng vô hiệu hóa proof.

Không lưu mật khẩu/email/hồ sơ hoặc token Cloudflare vào storage/log/URL. Khi mất xác minh, giữ trường nhập trong bộ nhớ trang và quay lại gate. Không JS dùng liên hệ hỗ trợ. Endpoint phản hồi private/no-store; trạng thái thêm Vary Cookie/header; client fetch no-store. Không dùng cache dùng chung cho phiên.

Loader dùng sự kiện script load, không gọi `turnstile.ready()` với async/defer. Widget/observer/callback dọn khi token được chuyển sang bước xác nhận hoặc rời trang. Focus chuyển tới tiêu đề khung sau xác minh.

CSP Report-Only chỉ cho origin challenges.cloudflare.com ở script/frame; chưa enforce. Bảo vệ tại API ứng dụng không thay cấu hình Supabase CAPTCHA hoặc khả năng gọi Auth trực tiếp bằng SDK. Không bật CAPTCHA Supabase bằng cùng token đã dùng Siteverify. RLS/quyền/trạng thái hồ sơ vẫn là ranh giới dữ liệu. CAPTCHA không chứng minh sở hữu số điện thoại và không thay rate limit/DDoS protection.

## Log và hỗ trợ máy gặp lỗi

Console ghi `[CSAT Turnstile]` với `{code, action}`; mỗi mã chỉ ghi một lần mỗi lần khởi tạo/thử lại. Chỉ mã Cloudflare sáu chữ số hợp lệ được hiển thị với tiền tố CF-. Không ghi token, secret, URL đầy đủ, email, mật khẩu hoặc callback thô. Server ghi `{requestId, stage, code}` đã lọc cho lỗi bootstrap/cookie, budget, Siteverify và cấp proof; không ghi exception hoặc payload nhà cung cấp.

Nút **Sao chép thông tin hỗ trợ** lấy code, stage, request ID nếu có, thời điểm, origin/path không query/hash và phiên bản quy trình. Nếu clipboard bị chặn, có ô văn bản để sao chép thủ công. Không có endpoint thu log trình duyệt.

| Mã ứng dụng | Ý nghĩa |
|---|---|
| CSAT-ORIGIN | API từ chối nguồn trước khi khởi tạo phiên. Mở [trang đăng nhập chính thức](https://portal.csatoj.vn/login). Mã hỗ trợ có bước `origin-check` và request ID |
| CSAT-CONFIG / CSAT-LOAD / CSAT-RENDER | Cấu hình, tải script/API hoặc khởi tạo widget |
| CSAT-TIMEOUT / CSAT-WIDGET | Hết thời gian tương tác hoặc callback không có mã hợp lệ |
| CSAT-COOKIE / CSAT-STORAGE / CSAT-SESSION | Cookie chưa lưu hoặc không mở được bộ nhớ/phiên |
| CSAT-SITEVERIFY / CSAT-REJECTED | Dịch vụ xác minh lỗi hoặc token bị từ chối |
| CSAT-LIMIT / CSAT-SERVER / CSAT-CONNECTION / CSAT-RESPONSE | Giới hạn lượt, lỗi server, kết nối hoặc phản hồi không hợp lệ |

Ảnh báo **CSAT-SERVER trước widget** không chứng minh cookie bị chặn hoặc lỗi hostname Cloudflare. Phiên bản trước dùng chung hướng dẫn bật cookie cho nhiều lỗi; bản mới phân biệt server/mạng/phản hồi/storage/cookie. Sao chép thông tin hỗ trợ v2, đối chiếu request ID và thời điểm với Vercel Function logs của `/api/auth/verification`; `bootstrap-cookie` chỉ lỗi xử lý cookie phía server, khác với cookie không quay lại từ trình duyệt. Không tắt Turnstile, nới hostname hay xóa toàn bộ cookie để thử mù. Pop-up cookie chỉ quản lý nhóm tùy chọn, không tự cấp quyền trong cài đặt trình duyệt.

Liên kết cũ `ctycsat.vercel.app/login` chuyển hướng 308 cho GET/HEAD sang tên miền chính, giữ vai trò và thông báo lỗi Google nếu có. API tiếp tục kiểm Origin. Nếu tab mở từ trước khi phát hành vẫn hiện thông báo cũ, mở trực tiếp trang đăng nhập chính thức.

**Máy gặp CF110200 riêng:** Cloudflare định nghĩa 110200 là hostname chưa được cho phép. Managed có thể hiện ô tích khi Cloudflare yêu cầu; bấm thử lại sẽ tải lại widget. Cần đối chiếu trên chính máy đó trước khi đổi danh sách hostname:

1. Ghi thời điểm, trình duyệt/phiên bản, hệ điều hành và URL bỏ query.
2. F12 → Console → Preserve log → lọc CSAT Turnstile, tải lại và sao chép warning/mã hỗ trợ.
3. Network lọc challenges.cloudflare.com: loại tài nguyên, status, lỗi DNS/TLS/ERR_BLOCKED_BY_CLIENT và Ray ID nếu có.
4. So sánh lần lượt cửa sổ riêng tư, trình duyệt khác cùng máy, mạng khác. Không gửi HAR nguyên bản, cookie, Authorization, token hoặc mật khẩu. HTTP 401 ở PAT có thể bình thường; đánh giá theo request cụ thể.

[Mã lỗi Cloudflare](https://developers.cloudflare.com/turnstile/troubleshooting/client-side-errors/error-codes/), [chẩn đoán challenge](https://developers.cloudflare.com/cloudflare-challenges/troubleshooting/challenge-solve-issues/).

## Kiểm chứng và triển khai

Bộ API kiểm cấu hình/secret, hostname/action/thời hạn, network/JSON, test key trên hostname triển khai, binding/chữ ký giả, logout, request ID/idempotency, Origin/body limit và budget. Runner `scripts/run-login-captcha-ui.cjs` kiểm gate, role switch, reload/tab mới, mất cookie, lỗi/thử lại, giữ dữ liệu trong bộ nhớ, focus/no-JS và responsive bằng fixture; CI dùng Chromium, local dùng Edge. CI không cache .next/cookie/Auth token.

Sau deploy, kiểm Managed widget thật trên hostname với tài khoản được phép: một lần cho cả hai vai trò, mật khẩu sai không tạo lại widget, Auth có sẵn bỏ qua gate, logout bắt xác minh lại. Ca dấu trang cũ trên máy từng báo CF110200 đã được gia sư xác nhận đăng nhập thành công. [Kết quả nghiệm thu](PROJECT_STATUS.md).

Nguồn: [widget](https://developers.cloudflare.com/turnstile/get-started/widget-management/dashboard/), [render](https://developers.cloudflare.com/turnstile/get-started/client-side-rendering/), [Siteverify và idempotency](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/), [CSP](https://developers.cloudflare.com/turnstile/reference/content-security-policy/).
