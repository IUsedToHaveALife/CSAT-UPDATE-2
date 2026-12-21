# Chính sách bảo mật

## Phạm vi hỗ trợ

Chính sách áp dụng cho mã hiện hành trên `main` và các thay đổi đang được review của CSAT Learning Portal. Báo cáo liên quan phiên bản đã phát hành cần kèm commit và môi trường; không tự nâng cấp hoặc sửa production khi chưa thống nhất phạm vi. Repo private không thay thế kiểm soát truy cập và bảo vệ dữ liệu.

## Báo cáo riêng

Liên hệ chủ repo **thiennhan13** qua kênh nội bộ được cung cấp khi cấp quyền phát triển. Có thể liên hệ phantranthiennhan1310@gmail.com hoặc contact@csatoj.vn. Nếu chưa có kênh riêng, yêu cầu người quản trị cấp kênh trước khi gửi bằng chứng. Không đăng lỗ hổng, secret, dữ liệu người học hoặc bản khai thác lên issue/PR thông thường.

Báo cáo gồm: commit/môi trường bị ảnh hưởng, mô tả tác động, bước tái hiện tối thiểu bằng dữ liệu giả và hướng khắc phục nếu có. Chỉ chia sẻ bằng chứng cần thiết cho người xử lý; không gửi mật khẩu, token hoặc hồ sơ thật. Người quản trị xác nhận tiếp nhận, phân loại và thống nhất cách khắc phục/công bố; không cam kết thời hạn chưa được phê duyệt.

Người dùng đã chốt định hướng public, nhưng repo còn private theo lần kiểm 06/11/2026. Không suy tính năng báo cáo bảo mật hoặc visibility từ tài liệu; kiểm riêng khi công khai. Review dữ liệu/lịch sử/asset trước khi đổi visibility và tiếp tục dùng kênh báo cáo riêng ở trên. Chính sách đặt trong `.github/` để GitHub nhận diện cùng các tài liệu cộng đồng.

## Dữ liệu và secret

| Được lưu trong Git | Lưu ngoài Git, theo quyền truy cập |
|---|---|
| Mã, lockfile, migration không chứa dữ liệu thật, fixture giả và nội dung đã duyệt | Secret, `.env` thật, phiên/token, private key, backup/dump và hồ sơ cá nhân |
| Media đã chọn/tối ưu; tài liệu đã lược thông tin riêng | Excel nguồn, prototype, chứng từ, export/audit và ảnh QA có dữ liệu thật |

Chỉ `.env.example` chứa placeholder được theo dõi. Không đưa service role vào biến `NEXT_PUBLIC`, trình duyệt, log, PR hoặc CI artifact. `scratch/`, `internal/`, `private-data/` và cấu hình tài khoản/công cụ local không thuộc Git/runtime. Hướng dẫn agent/workflow chỉ lưu local; ignore và repo guard chặn đưa chúng vào Git/gói nguồn. Giữ ngoại lệ media được phê duyệt cùng kiểm tra đường dẫn, kích thước và checksum; không mở allowlist để vượt guard.

Secret dùng kho quản lý riêng. Backup và dữ liệu nghiệp vụ dùng nơi lưu được phân quyền/mã hóa, có người phụ trách và thời hạn lưu; không dùng Actions artifact hoặc Releases làm kho dữ liệu thật.

## Quyền và môi trường

- API/RPC kiểm phiên, vai trò, liên kết, trạng thái công bố và phạm vi dữ liệu. `server-only`, UUID hoặc giao diện ẩn không thay kiểm quyền.
- Local/CI/Preview dùng dữ liệu giả hoặc Supabase thử riêng; không tắt RLS/TLS/Origin hoặc giả môi trường để vượt chặn.
- Ghi production, migration, Storage policy, gửi thư và phát hành cần ủy quyền đúng phạm vi. Không chạy lại các đợt reset lịch sử.
- Google xác thực tài khoản Google, không chứng minh sở hữu số tự khai hoặc quan hệ phụ huynh. Giữ kiểm tra một–một và thu hồi ở database; không phục hồi lookup hoặc provisioning mật khẩu đã ngừng.

Các rủi ro **SEC-01** (mật khẩu khởi tạo gia sư) và **SEC-02** (không xác minh sở hữu số điện thoại) tiếp tục mở. Chi tiết và bằng chứng môi trường ở [PROJECT_STATUS](../docs/PROJECT_STATUS.md), [quyết định](../docs/DECISIONS.md) và [kiến trúc](../docs/ARCHITECTURE.md); chỉnh tài liệu không đồng nghĩa đã khắc phục.

## Khi phát hiện sự cố

1. Báo riêng người quản trị; giữ bằng chứng tối thiểu, tránh lan truyền dữ liệu.
2. Xác định phạm vi. Secret thật phải được thu hồi/rotate tại nhà cung cấp trong môi trường được phép; xóa tệp hoặc commit không làm secret hết hiệu lực.
3. Sửa bản hiện hành, kiểm tra phiên/key cũ và các bên bị ảnh hưởng. Xử lý history, cache và artifact theo kế hoạch riêng; không tự force-push hoặc xóa repo.
4. Kiểm chứng khắc phục và ghi tổng kết đã lược thông tin nhạy cảm. Giữ lịch sử/audit nghiệp vụ.

Trước khi chia sẻ: chạy `npm run check:repo`, kiểm staged diff và `node scripts/check-repository.cjs --staged`. Guard hỗ trợ phát hiện lỗi, không chứng nhận toàn bộ lịch sử hoặc hệ thống không có dữ liệu nhạy cảm.
