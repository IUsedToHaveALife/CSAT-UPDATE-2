# Thiết lập Vercel–Supabase và phát hành CSAT Portal

Khi dựng môi trường mới, đối chiếu registry của project với [bản đồ migration](../database/README.md#bản-đồ-các-nhóm-migration). Với production đang vận hành, xem mốc SQL, deployment, cờ gửi và phần đã nghiệm thu tại [PROJECT_STATUS](PROJECT_STATUS.md). Đợt reset/nhập lại 04/11 đã hoàn tất.

## Phát hành giao diện công khai

Trang chủ, lộ trình và catalog dùng Next.js. Khách đăng ký qua API intake v2, admin xử lý đơn trong Portal. Phụ huynh đăng nhập bằng Google, sau đó dùng số khớp hồ sơ để liên kết một học sinh. Đăng nhập, phân quyền ba cổng và liên kết tài khoản CSATOJ được mô tả trong [runbook Google và grants](PORTAL_GOOGLE_GRANTS_ROLLOUT.md). Tài nguyên và kiểm thử website ở [PUBLIC_WEBSITE](PUBLIC_WEBSITE.md).

Phát hành qua project Vercel hiện phục vụ `portal.csatoj.vn`. Trước deploy xác minh đúng project/domain, giữ nguyên các biến nghiệp vụ và không tạo project thứ hai. Nếu dùng CLI: đăng nhập tại máy, `vercel link` tới project hiện có rồi `vercel deploy --prod` sau khi kiểm thử bản cuối. Không đưa token vào chat hoặc lệnh được lưu trong tài liệu. `.vercelignore` loại tài nguyên nguồn lớn và tài liệu nội bộ. [Tham khảo Vercel CLI](https://vercel.com/docs/cli/deploy).

Sau deploy được phép, kiểm tra `/`, `/roadmap`, các lớp A/B/C/E/K, `/enroll`, `/achievements` và liên kết đăng nhập. Xác nhận menu/theme/ảnh/font và CTA tư vấn hoạt động. Ghi URL deployment, thời điểm và kết quả vào PROJECT_STATUS. Nếu lỗi giao diện, rollback deployment trước trên Vercel; không khôi phục hoặc sửa database để xử lý lỗi CSS.

## 1. Chọn trạng thái phát hành trước khi nghiệm thu email/API

| Chức năng | Có thể dùng ngay sau khi cấu hình đúng | Phụ thuộc |
|---|---|---|
| Trang chủ, lộ trình | Có | Bản ứng dụng đã triển khai |
| Admin, gia sư, cổng phụ huynh | Có | Supabase đúng môi trường, migration và liên kết tài khoản/dữ liệu |
| Hồ sơ, giới thiệu, thành tích gia sư | Có | Migration 22 |
| Avatar | Có | Migration 22 và bucket/policy riêng bên dưới; không cần API CSATOJ |
| Form đăng ký lưu Portal | Đã phát hành; nghiệm thu đơn hợp lệ đến admin còn chờ | Migration18/24/34, hash key, cờ tiếp nhận và admin xử lý |
| Thông báo đơn mới và thư cảm ơn | Có khi bật từng luồng | Schema 36–37, Resend và cờ gửi tương ứng. Cách đối soát ở [runbook email](EMAIL_VERCEL_SETUP_20260914.md) |
| Nhắc tháng, tổng hợp admin | Có khi bật cờ DB sau deployment tương thích | Schema 37, người nhận, lịch ngày 28 và kiểm thực nhận |
| Số bài/ranking CSATOJ | Adapter đã có, nghiệm thu thật còn chờ | Cấu hình grants/accounts, mapping và quyền hợp lệ; nhập API key đơn thuần chưa đủ |

Thiếu Resend không làm hỏng build hay các tính năng không gửi thư khi giữ công tắc tắt. Thiếu schema hoặc Supabase key lại ảnh hưởng các chức năng dùng database. Thiếu bucket khiến thao tác tải ảnh thất bại; lưu hồ sơ chữ không cần bucket.

Trên môi trường mới, đặt `CONSULTATIONS_ENABLED=false`, `CONSULTATIONS_EMAIL_ENABLED=false`, `CONSULTATIONS_RECEIPT_ENABLED=false` và giữ cờ email tháng tắt trong admin. Khi thử tiếp nhận, cấu hình ứng dụng trỏ tới Supabase thử và đặt biến môi trường `CONSULTATIONS_ENABLED=true`. Form chỉ báo tiếp nhận sau khi lưu thành công. Trên production đang vận hành, giữ cấu hình đã duyệt và đối soát từng loại thư theo [runbook email](EMAIL_VERCEL_SETUP_20260914.md).

## 2. Vercel — cấu hình project

1. Mở đúng project phục vụ `portal.csatoj.vn`; kiểm tra repository, Production Branch và Root Directory. Không tạo project thứ hai nếu project hiện tại đã đúng.
2. Framework: **Next.js**; Root Directory là thư mục chứa `package.json` (repository này ở gốc); Install Command `npm ci`; Build Command `npm run build`; giữ Output Directory mặc định của Next.js, không cấu hình static export.
3. Dùng Node.js 24 cho local, CI và deploy theo `.nvmrc`/engines. Kiểm chứng dependency/CI/Preview trước phát hành được phép và đối chiếu runtime deployment; không tự đổi dashboard. [Node release schedule](https://github.com/nodejs/Release), [Node trên Vercel](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions).
4. Settings → Domains: xác nhận `portal.csatoj.vn` hợp lệ và HTTPS hoạt động. Giữ DNS website hiện có nếu đang đúng; bản ghi gửi email sẽ cấu hình riêng.
   SEO và Search Console dùng URL-prefix riêng cho Portal theo [PUBLIC_SEO](PUBLIC_SEO.md). Tệp xác minh HTML do chủ trung tâm cung cấp không cần biến môi trường; chỉ cấu hình GOOGLE_SITE_VERIFICATION nếu chủ động dùng phương thức meta tag. Giữ tệp xác minh sau khi Google xác nhận.
5. Kiểm tra giới hạn Functions đáp ứng `maxDuration=60` giây của hai route cron và route tiếp nhận đơn. Giữ Node.js runtime cho xử lý avatar bằng sharp. Không cần volume/ổ đĩa bền vững, SMTP server hay biến đổi ảnh Supabase.
6. Chọn gói phù hợp hoạt động trung tâm. Hobby dành cho sử dụng cá nhân phi thương mại; không lấy việc lịch cron chạy được làm bằng chứng gói phù hợp. [Điều kiện Hobby](https://vercel.com/docs/plans/hobby).
7. CI và Vercel có thể chạy độc lập. Cấu hình bảo vệ nhánh/điều kiện phát hành hoặc chỉ phát hành commit đã qua kiểm tra; không mặc định CI fail sẽ tự ngăn Vercel deploy. Workflow hiện dùng giá trị giả, không cần đưa secret production vào GitHub Actions chỉ để build.

### Vercel Web Analytics

Trong project phục vụ `portal.csatoj.vn`, mở **Analytics → Enable** nếu chưa bật, rồi triển khai lại nhánh `main`. Web Analytics dùng cấu hình Vercel cấp khi build và `VERCEL_ENV` có sẵn. Không cần thêm biến, API key hay migration. [Hướng dẫn Vercel Web Analytics](https://vercel.com/docs/analytics/quickstart?framework=nextjs).

Analytics đếm lượt xem trên các URL công khai trong sitemap, bỏ query và fragment, loại các trang đăng nhập và Portal nội bộ. Speed Insights tiếp tục đo hiệu năng. Sau deploy, mở trang chủ và chuyển sang `/roadmap` trong trình duyệt không chặn Analytics. Kiểm tra script và request lượt xem trong Network, rồi xem **Analytics → Visitors** trong dashboard. [Khắc phục lỗi Analytics](https://vercel.com/docs/analytics/troubleshooting).

### Biến môi trường Production

Vào Settings → Environment Variables, chọn **Production**. Nhập giá trị không kèm dấu ngoặc kép bên ngoài. Khóa bí mật lưu trực tiếp vào dashboard/kho mật khẩu, không gửi qua chat hoặc commit.

| Biến | Giá trị/cách lấy | Cần lúc nào |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL của Supabase production | Bắt buộc cho tính năng dữ liệu |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Khóa anon phù hợp project, theo cấu hình ứng dụng hiện tại | Bắt buộc; không điền service key vào đây |
| `SUPABASE_SERVICE_ROLE_KEY` | Khóa service_role cùng project | Bắt buộc cho API máy chủ; bí mật, không thêm NEXT_PUBLIC |
| `APP_ORIGIN` | `https://portal.csatoj.vn` | Đặt ngay, không dấu `/` cuối; kiểm tra Origin form và link email |
| `CRON_SECRET` | Chuỗi ngẫu nhiên riêng, ít nhất 32 ký tự | Đặt trước khi để lịch cron hoạt động; thiếu thì route trả 401 |
| `CONSULTATIONS_HASH_KEY` | Chuỗi ngẫu nhiên khác, ít nhất 32 ký tự | Trước khi bật nhận form; giữ ổn định giữa deployment |
| `AUTH_RATE_LIMIT_KEY` | Secret HMAC riêng cho giới hạn login; mã có fallback service-role key | Khuyến nghị cấu hình ổn định trên server, không NEXT_PUBLIC |
| `CONSULTATIONS_ENABLED` | `false` cho môi trường mới; production đã bật | Đổi `true` khi đã kiểm thử lưu form và có người xử lý |
| `TURNSTILE_LOGIN_ENABLED` | `true` khi cấu hình widget đầy đủ | Production đã bật; chỉ cho login |
| `TURNSTILE_CONSULTATIONS_ENABLED` | Mặc định `false`. Đặt `true` cho Production rồi triển khai lại | Dùng cùng hai khóa và hostname với đăng nhập. Đặt lại `false` và triển khai lại để tắt riêng cho đơn |
| `TURNSTILE_SITE_KEY` | Site Key công khai của widget Managed | Truyền tới form có bật xác minh |
| `TURNSTILE_SECRET_KEY` | Secret Key cùng widget, chỉ server | Không NEXT_PUBLIC; xem [CAPTCHA](LOGIN_CAPTCHA.md) |
| `CONSULTATIONS_EMAIL_ENABLED` | Môi trường mới giữ `false`. Production đang vận hành giữ cấu hình đã duyệt | Bật gửi thông báo đơn cho nhân sự theo [runbook email](EMAIL_VERCEL_SETUP_20260914.md) |
| `CONSULTATIONS_RECEIPT_ENABLED` | Production `true` sau 37/mã mới; môi trường khác `false` | Thư cảm ơn riêng tới email người điền đơn |
| `CSAT_EMAIL_FROM` | `CSAT <thongbao@portal.csatoj.vn>` khi domain verified | Dùng domain gửi được Resend xác minh; không dùng Gmail làm From |
| `CSAT_EMAIL_REPLY_TO` | `csattutor@gmail.com` | Đặt trước khi bật email tháng |
| `RESEND_API_KEY` | Khóa Sending access, giới hạn domain đã xác minh | Chưa kiểm chứng cấu hình hiện tại; không dùng khóa giả để vượt kiểm tra cấu hình |

`VERCEL_ENV` do Vercel quản lý, không tự thêm/ghi đè. Sau thay đổi biến phải tạo deployment mới hoặc Redeploy; không chỉ lưu dashboard rồi kiểm tra deployment cũ. [Environment variables](https://vercel.com/docs/environment-variables).

### Preview và Development

- Dùng Supabase thử riêng và các khóa của project thử. Không sao chép service_role production vào Preview.
- `APP_ORIGIN` phải khớp URL của môi trường thử; với URL Preview thay đổi có thể bỏ biến này để API form kiểm tra theo origin của request URL. Không để APP_ORIGIN production rồi kỳ vọng form trên Preview gửi được.
- Turnstile dùng widget/khóa thử theo [LOGIN_CAPTCHA](LOGIN_CAPTCHA.md); khi bật cần APP_ORIGIN rõ ràng, không áp cách bỏ APP_ORIGIN của form cho xác minh CAPTCHA.
- Giữ hai cờ gửi thông báo và thư cảm ơn ở `false`. Chỉ bật tiếp nhận form để kiểm thử dữ liệu giả trên database thử. Preview/Development chặn gửi email thật.
- Không đưa Resend key production vào Preview. Không sửa VERCEL_ENV để lách chặn gửi.
- Build xanh không chứng minh kết nối database/Storage thật hoạt động; cần kiểm tra chức năng sau deploy thử.

## 3. Supabase — database và tài khoản

### Đối chiếu và backup trước khi thay đổi

Trong SQL Editor đúng project, kiểm tra chỉ đọc:

```sql
SELECT version FROM csat_internal.schema_migrations ORDER BY version;
```

Repo dùng registry `csat_internal.schema_migrations`, không dùng bảng lịch sử của Supabase CLI `supabase_migrations.schema_migrations`. Nếu công cụ dò bảng CLI nhận `42P01`, kiểm tra tồn tại bằng `to_regclass('supabase_migrations.schema_migrations')` trước khi truy vấn; không tạo bảng giả hoặc chạy lại migration để xóa cảnh báo. Việc bảng CLI không tồn tại không chứng minh schema nghiệp vụ bị thiếu.

Khi registry thiếu hoặc khác bằng chứng đã ghi, đối chiếu project, baseline và cấu trúc thực trước khi chọn migration. Lịch sử các lần kiểm production ở [PROJECT_STATUS](PROJECT_STATUS.md).

Tạo backup có thể phục hồi và lưu số lượng tổng hợp các dữ liệu liên quan trước khi chạy SQL. Backup database không chứa byte ảnh trong Storage; cần sao lưu tệp riêng sau khi dùng avatar. Không mặc định mọi gói đều có backup/PITR giống nhau. [Supabase backups](https://supabase.com/docs/guides/platform/backups).

### Thứ tự migration cho bản hiện tại

Dùng [bản đồ migration trong database README](../database/README.md#bản-đồ-các-nhóm-migration) để xác định thứ tự. Trên project thử trống, khởi tạo từ baseline và kiểm từng điều kiện phụ thuộc. Trên project đã có dữ liệu, đối chiếu từng phiên bản trong registry, cấu trúc và quyền trước khi áp phần còn thiếu. Deploy Vercel và áp SQL là hai thao tác riêng.

Luồng phụ huynh hiện hành cần Google và liên kết số một–một ở 30, cùng phân quyền ba cổng ở 33. Chọn SQL trong [thư mục kiểm chứng](../database/verification) theo tính năng và phiên bản. Các kiểm tra của 26/27 dành cho bước nâng cấp lịch sử. Với tính năng email, đối chiếu tiếp 36 → 37 và kiểm migration, hàng đợi, cờ gửi theo [runbook email](EMAIL_VERCEL_SETUP_20260914.md).

Không chạy lại migration đã có, không chạy master schema/reset lên database có dữ liệu. Migration 20 chuyển khung kiến thức lớp và lưu snapshot/lịch sử; đối chiếu Cơ bản A/B/A+B, Nâng cao C+D, bản nháp/công bố và chặng cần xác nhận. Không tự chuyển Luyện thi tùy chỉnh thành HSGQG.

Tệp `tutor_avatar_storage_setup.sql` ở mục Storage bên dưới tạo bucket và policy. Chỉ áp dụng khi cấu hình Storage của môi trường đích cần thay đổi và đã được cho phép.

### Auth và quyền truy cập

- Phụ huynh dùng Google qua Supabase Auth, nhập số khớp để tự nhận một con; không Phone provider/OTP/mật khẩu phụ huynh hoặc lookup12 giờ. Nhân sự Google vẫn giữ vai trò, vào cổng nhân sự.
- Admin tạo hồ sơ liên hệ trước, không tạo Auth thay phụ huynh; OAuth tạo/tiếp tục tài khoản đúng cấu hình. Không chạy provisioning/reset mật khẩu cũ.
- Supabase Site URL dùng origin Portal; allowlist chính xác `<APP_ORIGIN>/auth/callback`. Google OAuth client dùng callback Supabase `/auth/v1/callback`; local/Preview dùng project thử. [Hướng dẫn Google](PORTAL_DEPLOYMENT_STEP_BY_STEP.md).
- Gia sư cần role tutor, tutors.auth_uid và hồ sơ hoạt động; admin do máy chủ xác minh. API/RPC kiểm lại phạm vi dữ liệu, không cấp role từ user metadata tự sửa.
- Google không chứng minh sở hữu số tự khai (SEC-02). Giữ cơ chế tự nhận số đã chốt, không tự thêm OTP/duyệt.
- Giữ RLS/Origin/TLS và quyền hàm. Lỗi 42501 phải đối chiếu RPC, actor và phân công tại thời điểm gọi; SQL Editor/service role không tự có ngữ cảnh admin ứng dụng.
- SMTP Supabase cho mời/khôi phục tài khoản khác Resend nhắc tháng/tư vấn; không bật mail từ việc cấu hình Google.

## 4. Supabase Storage — avatar gia sư

Sau migration 22, chạy trên môi trường thử trước:

[database/verification/20260923_tutor_avatar_storage_setup.sql](../database/verification/20260923_tutor_avatar_storage_setup.sql).

Script tạo bucket và quyền; khi được phép production thì chạy cùng file trên project production. Không chỉ tạo bucket thủ công rồi bỏ qua policy.

| Thuộc tính | Cấu hình |
|---|---|
| ID/name | `tutor-avatars` |
| Public | `true` |
| File size limit | `204800` byte (200 KiB) |
| Allowed MIME types | `image/webp` |
| Ghi trực tiếp từ trình duyệt | Bị chặn cho anon/authenticated; upload đi qua API kiểm tra quyền |

Người dùng chọn JPG/PNG/WebP tối đa 3 MiB; máy chủ kiểm tra ảnh, xử lý 512×512 và nén trước khi tải lên bucket. Vì vậy giới hạn bucket 200 KiB khác giới hạn file đầu vào là đúng.

Public nghĩa ai có URL đều xem được ảnh; không có nghĩa ai cũng được upload/xóa. [Public buckets](https://supabase.com/docs/guides/storage/buckets/fundamentals).

Nghiệm thu: tải/thay/gỡ ảnh qua form gia sư và admin; kiểm tra phụ huynh thấy đúng ảnh, không đọc hồ sơ ngoài liên kết; thử quyền trái phép; xác nhận ảnh cũ còn nguyên khi lưu lỗi. Verification phải có `invalid_avatar_links=0`, `anon_may_write=false`, `authenticated_may_cleanup=false`. Kiểm tra Storage/egress thực tế trong dashboard.

Đã kiểm thử local bằng môi trường giả; Storage Supabase thật còn chờ môi trường thử được phép. Hướng dẫn dọn ảnh và phục hồi: [TUTOR_PROFILES_20260923.md](TUTOR_PROFILES_20260923.md). Không thêm cron dọn ảnh.

## 5. Lịch email trên Vercel

Hai lịch Vercel dùng UTC. Giờ Việt Nam tương ứng là 08:00 ngày 28 cho `/api/cron/monthly-reviews` và 07:00 hằng ngày cho `/api/cron/consultation-emails` để phục hồi thông báo đơn và thư cảm ơn. Cả hai route kiểm Bearer `CRON_SECRET`. [Cấu hình lịch](../vercel.json).

Trên môi trường mới dùng để kiểm thử, giữ cờ gửi tắt và dùng mẫu fixture. Trên production đang vận hành, xem trạng thái hai lịch, cờ tháng và bằng chứng thực nhận tại [PROJECT_STATUS](PROJECT_STATUS.md). Khi đến lịch tháng, đối soát sau 09:00 theo [hướng dẫn vận hành email](EMAIL_VERCEL_SETUP_20260914.md).

## 6. Kiểm tra trước phát hành

- [ ] Xác nhận đúng project/branch và commit phát hành. Loại `.env`, prototype, Excel, scratch và dữ liệu thử khỏi gói nguồn.
- [ ] Dùng Supabase thử riêng với schema tương thích bản ứng dụng. Kiểm luồng Google → liên kết số, quyền ba cổng và tiếp nhận đơn. Avatar cần bucket/policy riêng để nghiệm thu upload.
- [ ] Kiểm thử bản cuối trên Node 24 với database/API, TypeScript, lint, build và giao diện.
- [ ] Nếu cần áp SQL, kiểm quyền thao tác, backup, diễn tập phục hồi và so sánh dữ liệu trước/sau. Đối chiếu các phiên bản còn thiếu theo [database README](../database/README.md).
- [ ] Đối chiếu cấu hình Vercel của đúng môi trường và cờ gửi đã duyệt. Dùng đơn giả trên project thử. Khi nghiệm thu production, đối soát đơn hợp lệ tại `/admin/consultations` và từng loại thư theo [runbook email](EMAIL_VERCEL_SETUP_20260914.md).
- [ ] Deploy đúng commit. Kiểm `/`, `/roadmap`, `/parents`, `/tutor/profile`, chi tiết gia sư admin và dữ liệu học phí/nhận xét bằng phiên phù hợp.
- [ ] Ghi deployment ID/commit, migration đã kiểm, kết quả smoke test, người phụ trách và nơi lưu backup. Giữ secret ngoài báo cáo.

Nghiệm thu Storage cần tài khoản và bucket thật trên môi trường thử. Khi rollback, chọn bản ứng dụng tương thích với schema và giữ hàng đợi để đối soát. Migration 22 đã chặn đường sửa giới thiệu gia sư cũ. Cách tạm dừng từng loại thư khi có sự cố ở [runbook email](EMAIL_VERCEL_SETUP_20260914.md#5-lỗi-retry-và-dừng-gửi).
