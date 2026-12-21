# Thông báo đơn đăng ký qua email và triển khai Vercel

API tiếp nhận chỉ chuyển mã HMAC và dấu xác nhận nguồn tin cậy đến Supabase. Địa chỉ IP gốc không được đưa vào hàng đợi hoặc thư nhân sự và thư cảm ơn.

Runbook hiện hành, đối chiếu ngày 12/11/2026. Migration **36–37 đã áp Supabase production**; người dùng xác nhận thông báo ba Gmail gửi thành công, đã lưu biến receipt/reply-to và hai Cron Jobs Enabled. Cờ tháng đã bật trong database. Thực nhận receipt/mẫu tháng vẫn cần đối soát theo [PROJECT_STATUS](PROJECT_STATUS.md); không chạy lại migration đã áp. Hướng dẫn bật dưới đây dành cho môi trường mới hoặc lần thay cấu hình được duyệt, không yêu cầu tắt/bật lại production đang hoạt động.

## Sửa và duyệt mẫu email

Một tệp sở hữu toàn bộ lời văn: [content/emails/templates.json](../content/emails/templates.json). Mỗi mẫu có `subject` (tiêu đề), `title` (đầu thư), `greeting` (lời chào), `paragraphs` (các đoạn), `actionLabel` (nút) và `footer` (cuối thư).

| Khóa | Người nhận / mục đích |
|---|---|
| `registration_staff` | Ba Gmail trung tâm: thông báo đăng ký mới, chi tiết và nút xem đơn |
| `registration_receipt` | Phụ huynh điền đơn có email: cảm ơn, sẽ liên hệ sớm để cung cấp tài liệu/tư vấn |
| `registration_student_receipt` | Học sinh tự điền: cùng thông điệp, xưng hô phù hợp |
| `monthly_tutor` | Gia sư có lớp hoạt động: điểm danh, nhận xét và liên hệ phụ huynh thu học phí |
| `monthly_admin` | Email admin đã cấu hình: tổng hợp tiến độ và nhật ký |

Sửa lời văn bên trong dấu ngoặc kép; giữ các khóa và `{{name}}`, `{{month}}`, `{{details}}`, `{{snapshot_at}}` khi cần dữ liệu tự điền. Dùng `\n` để xuống dòng trong một đoạn, thêm phần tử vào `paragraphs` để tách đoạn. Nội dung là văn bản, không nhập HTML. Toàn bộ logo `public/images/csat-mark.png` căn giữa, không cắt, giữ tỷ lệ 1200×603 khi thu xuống tối đa 280px; bảng màu xanh, bố cục 600px và nút được render chung tại database; không dùng ảnh thư toàn trang hoặc font tải ngoài.

```sh
node scripts/preview-emails.cjs
```

Dùng Node 24 và dependency `database/tests`. Công cụ chỉ dùng fixture, không nạp `.env`, kết nối production hoặc gửi email. Mở `scratch/email-preview/index.html`: có năm bản HTML và văn bản `.txt`. Sau mỗi lần sửa mẫu, chạy lại để xem đúng renderer. Các bản trong scratch không đưa vào Git/deploy. Mẫu mới được đóng băng trong lease đầu tiên; chỉnh file không thay nội dung thư đã thử gửi hoặc run tháng đã lập.

**Nhắc tháng:** lịch hiện có `0 1 28 * *` UTC, dự kiến 08:00 Việt Nam ngày 28; trên Hobby có thể trong khoảng 08:00–08:59. Gửi một thư/gia sư có lớp hoạt động và phân công hiệu lực, không chỉ người còn thiếu nhận xét. Thư yêu cầu rà soát điểm danh buổi đã học, hoàn thiện nhận xét và liên hệ phụ huynh thu học phí theo số đã được xác nhận. Buổi ngày 29–cuối tháng cập nhật sau khi học; không tự chốt sổ, suy số tiền hoặc thực hiện thanh toán. Tạm nghỉ/ngừng hoạt động, lớp ngoài thời hạn hoặc thay phân công được kiểm lại trước gửi. Admin xem danh sách gia sư/lớp trong preview; token bảo vệ thay đổi email/phân công.

**Thư cảm ơn:** chỉ gửi khi người điền cung cấp email hợp lệ, độc lập với thông báo ba Gmail. Không kèm thông tin cá nhân, tên, số điện thoại, lời nhắn hoặc liên kết do người điền nhập vì email chưa được xác minh. Tối đa ba thư/địa chỉ/24 giờ bằng khóa database; vượt mức vẫn lưu đơn và báo trung tâm. Không gửi cho đơn trước migration 37. Reply-To cố định `csattutor@gmail.com`; không tự gửi tài liệu đính kèm hoặc tạo học sinh/lớp.

## Bật bản mới sau khi duyệt

1. Chủ trung tâm sửa/duyệt file mẫu và bản xem trước. Kiểm local/fixture và đối soát registry thực, backup/diễn tập; migration 37 không tự bật email hay dọn dữ liệu thật.
2. Khi được giao phát hành, áp duy nhất migration 37 sau 36, kiểm bảo toàn outbox/provider/payload cũ và quyền/RLS. Deploy đúng mã đã duyệt lên Vercel, Node 24. Giữ receipt và email tháng tắt đến lúc xác nhận cấu hình; giữ thông báo nhân sự đã hoạt động.
3. Giữ `CONSULTATIONS_EMAIL_ENABLED=true` cho ba Gmail đã hoạt động. Đặt `CONSULTATIONS_RECEIPT_ENABLED=true` trên **Production**, Redeploy để bật thư cảm ơn. Local/Preview luôn chặn gửi. Kiểm backlog sau 37 trước khi bật; queued mới trong thời gian tắt có thể được xử lý, đơn cũ không được backfill. Receipt chưa thử quá bảy ngày chuyển đối soát thay vì gửi muộn.
4. Kiểm `CSAT_EMAIL_FROM`, `RESEND_API_KEY`, `APP_ORIGIN`, `CRON_SECRET`, `CSAT_EMAIL_REPLY_TO=csattutor@gmail.com` và quota cho tổng lượng gửi. Vào `/admin/learning`, kiểm email admin nhận tổng hợp và danh sách email gia sư, bật **Kích hoạt email ngày 28** rồi lưu. Đây là cờ DB `parent_portal_settings.email_enabled`; không cần biến môi trường tháng mới. Chưa tạo/run toàn bộ đợt để thử khi chưa duyệt phạm vi gửi.
5. Kiểm lịch Vercel tháng vẫn enabled. Cron ngày `/api/cron/consultation-emails` chỉ phục hồi thông báo/receipt, không chạy thư tháng. Đợt tháng dài hoặc lỗi cần admin **Xử lý thư đang chờ** sau thời gian chờ; cron tháng không bảo đảm tự xử lý hết backlog hoặc retry nhanh. Kiểm sau 09:00 ngày 28; giới hạn 35 lượt/50 giây và thời gian thực tế có thể xử lý ít hơn.
6. Nghiệm thu một đơn mới có email, đúng hai loại thư độc lập, tiếng Việt/logo/nút và thực nhận. Với thư tháng, dùng mẫu hoặc môi trường thử được phép rồi kiểm danh sách thật trước bật lịch. Không giả production local hoặc gọi toàn bộ queue để gửi mẫu. `scripts/email-smoke.cjs` là công cụ văn bản cũ, không đại diện các mẫu HTML này và còn guard domain cũ; không dùng để nghiệm thu nội dung mới.

Production đã áp 37 sau backup/diễn tập theo quyền người dùng. Hai biến `CONSULTATIONS_RECEIPT_ENABLED=true`, `CSAT_EMAIL_REPLY_TO=csattutor@gmail.com` do người dùng xác nhận đã lưu trước push; deployment mới nhận cấu hình này. Cờ tháng **đã bật** sau deployment Ready, ba Gmail trung tâm đã được lưu làm người nhận tổng hợp vì danh sách trước đó trống; thay đổi có audit/revision. Không tạo run hoặc gửi đợt tháng sớm. Dừng riêng receipt bằng `CONSULTATIONS_RECEIPT_ENABLED=false` + Redeploy; dừng tháng bằng bỏ checkbox trong admin; không ảnh hưởng tiếp nhận đơn. Thư nhà cung cấp đã nhận không thu hồi được.

## Hành vi

Mỗi đơn đăng ký/tư vấn mới hợp lệ gửi thông báo tới đúng ba địa chỉ:

- `csattutor@gmail.com`
- `canhthotho2007@gmail.com`
- `phantranthiennhan1310@gmail.com`

Thông báo nhân sự: thư gồm mã đơn, thời gian Việt Nam, liên hệ, khóa học, nền tảng, mục tiêu, lời nhắn và liên kết quản trị, có cả HTML và văn bản từ bản 37. Người nhận cố định ở database, khách không thể thêm người nhận. Reply-To là email khách tự khai nếu có (không phải địa chỉ đã xác minh). Thư cảm ơn dùng mẫu riêng theo mục trên; không tự tạo học sinh/lớp.

Lưu đơn và hàng đợi cùng transaction. API trả tiếp nhận sau khi lưu; `after()` thử gửi trong thời gian còn lại của lượt gọi Vercel. Email lỗi không làm mất đơn hoặc yêu cầu khách gửi lại. Provider tiếp nhận (`accepted`) chưa chứng minh cả ba Gmail nhận vào Inbox.

## 1. Chuẩn bị

1. Quyền quản lý project Vercel hiện tại, Supabase đúng môi trường, tài khoản Resend và DNS `csatoj.vn`.
2. Giữ Git integration tới `thiennhan13/CSAT-Learning-Portal`, Production Branch `main`, Node.js **24.x**. Không tạo project Vercel/Supabase mới chỉ để bật email.
3. Trong Resend → Domains, kiểm domain `portal.csatoj.vn` đã có. Thêm đúng TXT/DKIM và SPF/MX **gửi thư** do dashboard cung cấp tại nhà quản lý DNS, rồi Verify đến khi Sending được xác minh. Không đoán giá trị DNS, không thay MX nhận thư của domain gốc hoặc bản ghi website đang chạy. Địa chỉ From dự kiến: `CSAT <thongbao@portal.csatoj.vn>`; chỉ dùng khi domain đó verified. Nếu xác minh subdomain khác, From phải thuộc subdomain đã xác minh.
4. Tạo API key **Sending access**, giới hạn vào domain gửi nếu dashboard hỗ trợ. Lưu key trong kho bí mật/Vercel, không gửi vào chat/Git. Không dùng From `@gmail.com` hoặc sender thử `onboarding@resend.dev` để gửi tới ba người nhận thật. Không cần Gmail API, mật khẩu Gmail hoặc mailbox mới để dùng Resend.
5. Kiểm quota/usage Resend cho ba người nhận mỗi đơn và các thư khác. Chọn gói theo usage thực; không tự nâng gói. Kiểm nhận thư/Spam tại cả ba Gmail, không chỉ trạng thái API.

Nguồn: [Resend verified domains](https://resend.com/docs/dashboard/domains/introduction), [Send Email](https://resend.com/docs/api-reference/emails/send-email).

## 2. Cấu hình Vercel

Project → Settings → Environment Variables, chọn **Production**; nhập giá trị không kèm ngoặc kép ngoài:

| Biến | Giá trị |
|---|---|
| `APP_ORIGIN` | `https://portal.csatoj.vn` (không `/` cuối) |
| `CONSULTATIONS_ENABLED` | `true` — giữ tiếp nhận hiện có |
| `CONSULTATIONS_HASH_KEY` | Giữ secret hiện có; môi trường mới tạo chuỗi ngẫu nhiên riêng ≥32 ký tự |
| `CONSULTATIONS_EMAIL_ENABLED` | Ban đầu `false`, đổi `true` ở bước bật gửi |
| `CONSULTATIONS_RECEIPT_ENABLED` | `true` trên Production sau schema 37 và mã đã duyệt; người dùng xác nhận đã lưu |
| `CSAT_EMAIL_FROM` | `CSAT <thongbao@portal.csatoj.vn>` sau xác minh domain |
| `CSAT_EMAIL_REPLY_TO` | `csattutor@gmail.com` — email tháng; người dùng xác nhận đã lưu trên Production |
| `RESEND_API_KEY` | Key Sending access của đúng domain |
| `CRON_SECRET` | Giữ secret cron hiện có; môi trường mới tạo chuỗi ngẫu nhiên riêng ≥32 ký tự |
| Supabase URL / anon / service role | Giữ cấu hình cùng project theo [setup](SETUP_VERCEL_SUPABASE.md); service role chỉ phía server |

Không có biến danh sách Gmail: ba người nhận đã cố định trong migration 36. `CSAT_EMAIL_REPLY_TO` thuộc email tháng, không điều khiển Reply-To của thông báo nội bộ hoặc receipt mới. `VERCEL_ENV` do Vercel tự cấp; không thêm/giả giá trị. Development/Preview luôn chặn gửi thật; không đặt key production ở đó. Giữ `parent_portal_settings.email_enabled=false` đến khi duyệt nội dung rồi bật theo mục bản mới.

Gửi nghiệp vụ qua Resend không tự cấu hình SMTP Supabase Auth hoặc thư mời gia sư. Đổi mailbox/Reply-To/người nhận chỉ khi địa chỉ đã được xác nhận; không sửa recipient/from/payload của job đã thử gửi hoặc reset UUID để gửi lại. Bản tổng hợp admin dùng tuổi thư riêng; receipt/tháng giữ lease ba phút và chờ ít nhất năm phút kể cả worker crash theo bản sửa 37. Khôi phục đợt tháng bị bỏ lỡ chỉ trong cửa sổ hiện có, lưu snapshot lúc khôi phục, không giả thời điểm cũ.

Lưu biến chỉ áp dụng cho deployment mới; cần Deploy/Redeploy sau khi đổi. [Vercel environment variables](https://vercel.com/docs/environment-variables).

## 3. Database rồi mới triển khai mã

1. Chạy bộ kiểm CONTRIBUTING bằng fixture, kiểm registry Supabase **chỉ đọc** và backup/diễn tập theo [database README](../database/README.md). Không chạy lại migration 35/reset/master schema.
2. Production hiện đã áp [36](../database/migrations/20261107_36_registration_notifications.sql) và [37](../database/migrations/20261107_37_email_templates_receipts.sql), không chạy lại. Với môi trường mới được phép, áp các dependency theo database README rồi 36→37; giữ dữ liệu, payload/provider và cờ gửi, không backfill.
3. Kiểm registry có `20261107_37`, trigger `registration_notification`, RLS/grants, đơn/lịch sử cũ và số liệu bảo toàn. SQL áp production là thao tác riêng; deploy Vercel không tự chạy SQL.
4. Đưa commit đã kiểm vào `main` theo quyền được giao rồi deploy Git hoặc Redeploy đúng commit, Node 24. Giữ cờ email `false` đến khi cấu hình hoàn tất. Xác nhận deployment Ready và domain trỏ đúng bản. Không triển khai mã mới trước migration vì mã cũ của `submit_registration` chưa tạo thông báo.
5. Kiểm hai lịch trong Vercel → Cron Jobs: lịch tháng cũ và `/api/cron/consultation-emails` (`0 0 * * *`, khoảng 07:00 Việt Nam mỗi ngày). Cron được khai báo trong `vercel.json`; route kiểm Bearer `CRON_SECRET`. Nếu Cron Jobs đang Disable, cần bật lại lịch phù hợp. Lịch tháng vẫn không gửi khi cờ DB tắt.

Migration bắt đầu xếp hàng cho đơn mới ngay cả khi cờ gửi đang tắt. Khi bật gửi, các đơn phát sinh **sau migration 36** còn queued sẽ được xử lý; kiểm tổng hợp backlog trước khi bật. Đơn trước 36 và hàng đợi legacy không được cron mới tự gửi.

## 4. Bật và nghiệm thu

1. Sau khi From/domain/key và database đã sẵn sàng, đặt `CONSULTATIONS_EMAIL_ENABLED=true`, Redeploy và xác nhận bản mới Ready.
2. Gửi **một đơn thử có nhãn rõ, dữ liệu giả** qua `/enroll` trên domain chuẩn khi được phép. Xác nhận đơn xuất hiện ở `/admin/consultations` và thông báo tới cả ba Gmail (kể cả Spam). Không nhập hồ sơ học sinh thật để thử.
3. Trong Resend kiểm cùng mã đơn, ba người nhận, trạng thái phát thư, From và Reply-To. Retry cùng request ID không tạo thêm đơn/thư; Resend giữ khóa chống trùng **24 giờ**, payload được giữ nguyên từ lần thử đầu. [Idempotency](https://resend.com/docs/dashboard/emails/idempotency-keys).
4. Chỉ đọc tổng hợp để đối soát; không in payload/số điện thoại trong log:

```sql
SELECT status, count(*)
FROM public.consultation_email_outbox
WHERE registration_notification
GROUP BY status;
```

5. Nếu lỗi key/domain/quota, sửa cấu hình rồi Redeploy. Vercel Cron Jobs → Run giúp xử lý hàng đợi đúng endpoint; tối đa 20 ứng viên mỗi loại/lượt (36 chỉ có thông báo nhân sự; 37 xen kẽ thêm receipt), chạy tuần tự trong ngân sách 50 giây. Có thể cần nhiều lượt khi tồn nhiều đơn. Route không xử lý email tháng.

## 5. Lỗi, retry và dừng gửi

- Lượt gửi ngay có thể bị gián đoạn; hàng đợi vẫn tồn tại. Lease đang chạy được bảo vệ; receipt/email tháng từ 37 chỉ được phục hồi sau đủ 5 phút, gồm lease 3 phút và khoảng đệm 2 phút. Lần gửi thất bại đã ghi nhận chờ ít nhất 5 phút trước retry, tối đa 3 lần và dưới 23 giờ từ lần thử đầu.
- Lịch ngày là dự phòng phù hợp giới hạn tần suất Hobby, **không bảo đảm retry trong 5 phút**. Thư đã thử nhưng mơ hồ có thể qua cửa sổ 23 giờ trước lịch hôm sau và chuyển `manual_review`. Muốn retry tự động nhanh, cần quyết định lịch gọi endpoint mỗi 5–10 phút trên gói/dịch vụ phù hợp, cùng Bearer secret; không tự đổi gói. [Vercel cron limits](https://vercel.com/docs/cron-jobs/usage-and-pricing).
- Trong phiên admin, có thể gọi POST `/api/admin/consultations` với `{"action":"retry","request_id":"UUID-của-đơn"}` từ cùng origin để thử một đơn sau thời gian chờ. API giữ quyền admin/Origin; không dùng service key trong trình duyệt. `not_claimed` có thể là đang có lease, chưa đến giờ, đã accepted hoặc cần đối soát; không coi là đã gửi xong.
- `manual_review` không tự reset. Kiểm Resend/Gmail theo mã đơn, tiếp nhận thủ công nếu cần; giữ bằng chứng và dùng luồng `/api/admin/emails/reconcile` hiện có để ghi đối soát bằng admin. Không xóa outbox/đổi request ID/payload để lách chống trùng hoặc gửi lại sau cửa sổ an toàn.
- Sau 37, cùng API retry đơn cũng thử receipt độc lập; phản hồi `state` là thông báo nhân sự, `receipt_state` là thư cảm ơn. Đối soát receipt dùng `kind="receipt"`, `id` là mã đơn, quyền admin/Origin và note như các loại khác. Tổng hợp chỉ đọc từ `registration_receipt_outbox` theo `status`; không in địa chỉ/payload. Receipt có khóa riêng `csat-registration-receipt-<request ID>`, lease ba phút và chờ đủ năm phút cả sau crash. Thay mẫu không sửa payload đã thử gửi.
- Dừng gửi: đặt `CONSULTATIONS_EMAIL_ENABLED=false`, Redeploy. Vẫn nhận/lưu đơn, giữ hàng đợi và lịch sử; không thu hồi được thư nhà cung cấp đã nhận. Không rollback bằng xóa đơn/registry hoặc chạy lại migration cũ.

Chỉ đóng nghiệm thu thực nhận từng luồng sau khi hộp thư tương ứng nhận đúng thư. Người dùng đã xác nhận thông báo đăng ký thành công; mẫu mới/receipt/tháng kiểm tiếp với đơn hợp lệ và lịch ngày 28, không tạo đơn giả hoặc gửi sớm toàn bộ đợt để thử. Schema 37 đã áp production; MAIL-01/02 có kiểm hồi quy. Kiểm local/mock hoặc provider `accepted` không thay bằng chứng thực nhận.
