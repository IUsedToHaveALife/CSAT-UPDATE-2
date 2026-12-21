# Tài liệu CSAT Learning Portal

Bắt đầu từ [tiến độ và backlog](PROJECT_STATUS.md), [quyết định nghiệp vụ](DECISIONS.md), rồi [kiến trúc](ARCHITECTURE.md). Hướng dẫn chung: [CONTRIBUTING](../.github/CONTRIBUTING.md) và [SECURITY](../.github/SECURITY.md).

## Nghiệp vụ Portal

| Phạm vi | Tài liệu chủ quản |
|---|---|
| Phụ huynh, liên hệ và vòng đời tài khoản | [Danh tính/database](PARENT_IDENTITY_DATABASE_DESIGN.md) |
| Đăng nhập và chẩn đoán | [Turnstile](LOGIN_CAPTCHA.md), [log đăng nhập gia sư](TUTOR_LOGIN_DEBUG.md) |
| Đơn đăng ký và phân loại lớp | [Backend](BACKEND_COMPLETION.md) |
| Điểm danh, học phí và chốt sổ | [Học phí](BILLING_LOGIC.md), [nền kế toán](../database/ACCOUNTING_UPGRADE.md) |
| Hồ sơ và avatar | [Hồ sơ gia sư](TUTOR_PROFILES_20260923.md) |
| Email đơn, thư cảm ơn và nhắc tháng | [Runbook email](EMAIL_VERCEL_SETUP_20260914.md); mẫu tại [templates.json](../content/emails/templates.json) |

## Tích hợp và triển khai

| Cần làm | Tài liệu chủ quản |
|---|---|
| Bàn giao cho phía OJ | [Portal ↔ CSATOJ](CSATOJ_INTEGRATION.md): tiến độ, endpoint, tên/slug, quyền và nghiệm thu hai phía |
| Đối chiếu dữ liệu OJ cho phụ huynh | [Contract dữ liệu](CSATOJ_PARENT_DATA_CONTRACT.md): activity, bài thử/AC, hạng, null/frozen/withheld |
| Cấu hình môi trường | [Cấu hình Vercel–Supabase](SETUP_VERCEL_SUPABASE.md), [nghiệm thu Google, OJ và hồ sơ gia sư](PORTAL_DEPLOYMENT_STEP_BY_STEP.md) |
| Vận hành Google/OJ | [Runbook quyền và kết nối](PORTAL_GOOGLE_GRANTS_ROLLOUT.md), [quyền ba cổng và URL](PORTAL_ACCESS_AND_ROUTES.md) |
| Database | [Database README](../database/README.md): dependency, khởi tạo thử, verification và giới hạn bảo trì |
| CI và phát hành | [CI/CD](CICD_SETUP.md), [release](RELEASES.md), [changelog](CHANGELOG.md) |

## Website và nội dung

| Phạm vi | Tài liệu chủ quản |
|---|---|
| Giao diện, route và asset | [Website](PUBLIC_WEBSITE.md), [design system](PUBLIC_UI_DESIGN_SYSTEM.md) |
| Tuyển sinh và khung chuẩn | [Catalog](PUBLIC_COURSE_CATALOG.md), [chương trình đào tạo](CHUONG_TRINH_DAO_TAO.md) |
| Lộ trình và Tự học | [Biên tập lộ trình](ROADMAP_CONTENT_RESEARCH.md), [bản đồ kiến thức](KNOWLEDGE_MAP.md) |
| Chuyên đề phụ huynh | [Renderer/quyền](PARENT_TOPICS.md), [đối chiếu 54 bài](PARENT_LESSON_AUDIT.md), [nghiên cứu và nguồn](PARENT_TOPIC_RESEARCH.md) |
| Nguồn chuyên đề | [A/B](parent-topic-sources-ab.md), [B/C](parent-topic-sources-bc.md), [C/D](parent-topic-sources-cd.md) |
| Thành tích và bài viết | [Thành tích](PUBLIC_ACHIEVEMENTS.md), [bài viết](PUBLIC_POSTS.md) |
| SEO, hiệu năng và hạ tầng | [SEO](PUBLIC_SEO.md), [hiệu năng/QA](PUBLIC_PERFORMANCE_QA.md), [bảo vệ website](PUBLIC_SECURITY.md), [vận hành gói hiện có](FREE_TIER_OPERATIONS.md) |

Mỗi quy tắc nghiệp vụ thuộc một tài liệu chủ quản. Ghi kết quả nghiệm thu vào [hiện trạng](PROJECT_STATUS.md) và thay đổi đã phát hành vào [changelog](CHANGELOG.md).
