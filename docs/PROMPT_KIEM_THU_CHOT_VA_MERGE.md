# Kiểm thử, sửa lỗi, chốt CSAT UPDATE 2 và ghép về Portal gốc

Hãy thực hiện trọn quy trình dưới đây. Dự án đã xong phạm vi tính năng. Tập trung tìm lỗi ảnh hưởng đến người dùng, sửa tận gốc và chứng minh bản chốt chạy được từ GitHub. Không dừng sau khi lập kế hoạch hoặc liệt kê lỗi. Không thêm tính năng, đổi nghiệp vụ, thiết kế lại giao diện hay dọn mã ngoài phạm vi sửa lỗi.

Tôi giao quyền commit, push nhánh, mở PR và merge qua PR khi các điều kiện bên dưới đạt, theo đúng thứ tự sau.

1. Kiểm thử cả Portal và CSATOJ, sửa lỗi và chốt mã trên [IUsedToHaveALife/CSAT-UPDATE-2](https://github.com/IUsedToHaveALife/CSAT-UPDATE-2).
2. Từ đúng commit đã chốt, chuyển phần Portal về [thiennhan13/CSAT-Learning-Portal](https://github.com/thiennhan13/CSAT-Learning-Portal), kiểm thử lại và merge vào `main` qua từng PR.

Không sửa GDG, bản Portal đang làm dở hay kho OJ độc lập. Không triển khai, chạy migration trên máy chủ thật, gửi email thật hoặc dùng dữ liệu thật. Kiểm tra tác vụ tự động của nhánh đích trước khi push và merge. Nếu thao tác sẽ triển khai lên hệ thống thật, dừng trước thao tác đó và báo rõ.

## 1. Xác định chính xác bản cần kiểm

- Làm việc tại `CSAT-UPDATE-2`. Đọc `AGENTS.md` ở gốc và trong Portal, README, `docs/PROJECT_CONTEXT.md`, `docs/KE_HOACH_DON_DEP.md`, `docs/KE_HOACH_MERGE_PORTAL.md`, `docs/AUDIT_TONG_THE_2026-12-25.md`, `docs/P1_LOCAL.md` và CI hiện hành. Dùng Ponytail Audit để rà soát, Ponytail để sửa, Ponytail Review để duyệt lại.
- Xác minh remote, quyền GitHub, nhánh, SHA local và remote, PR đang mở, trạng thái staged, unstaged, tệp mới và tệp xóa. Kiểm kê cả hai thành phần. Lưu mốc khôi phục riêng trước khi sửa. Bảo toàn công việc đang dở, tách thay đổi ngoài phạm vi. Không reset, clean, force-push, gom mù toàn bộ thư mục hoặc ghi đè phiên đang chạy.
- Xác định dịch vụ, cổng, cơ sở dữ liệu và phiên người dùng hiện có. Dựng môi trường thử cô lập, dữ liệu giả có thể tạo lại, tài khoản riêng từng vai trò. Xác minh tiến trình đang chạy đúng mã cần kiểm. Không đưa khóa, phiên đăng nhập, dữ liệu cá nhân, ảnh QA, bản sao DB, mô hình hay VM vào Git.
- Đối chiếu tính năng thực tế với tài liệu và lịch sử thay đổi. Tạo bảng theo dõi từng luồng gồm vai trò, điều kiện, kết quả mong đợi, kết quả thực tế, bằng chứng và trạng thái. Phân biệt mã chạy được trên Portal độc lập, mã cần OJ và mã chỉ hoạt động với bộ giả lập local. Không mặc định kết quả cũ còn đúng.

## 2. Kiểm thử từ thao tác đến dữ liệu lưu

Chạy trên bản hiện tại để có kết quả đối chiếu trước khi sửa. Dùng ít nhất hai lớp, hai gia sư, một gia đình có hai con, một học sinh học nhiều lớp và tài khoản ngoài lớp. Với mỗi thao tác ghi, kiểm tra dữ liệu sau khi tải lại, đăng nhập lại và mở bằng vai trò liên quan. Kiểm tra cả yêu cầu được phép và bị từ chối ở giao diện, API và cơ sở dữ liệu thử.

| Phạm vi | Ca bắt buộc |
| --- | --- |
| Trang công khai và đăng nhập | Điều hướng, biểu mẫu, phiên nhiều tab, hết phiên, đăng xuất, quay lại, tài khoản khóa và đổi vai trò. |
| Admin | Học sinh, gia đình, gia sư, tạo lớp, ghi danh, chuyển lớp, lịch trùng, đổi hoặc hủy buổi, chương trình học, giám sát giảng dạy, cài đặt và nhật ký. Giữ lịch sử khi đổi trạng thái. |
| Gia sư | Lớp được phân công, lịch, điểm danh, nội dung buổi, giao bài, nhận xét tháng, sửa và công bố. Thử khi AI tắt hoặc lỗi, kiểm tra quyền duyệt và dữ liệu đã gửi. |
| Phụ huynh | Đổi con và lớp khi có yêu cầu đang tải. Đối chiếu lịch, bài tập, điểm, nhận xét đã công bố và học phí. Không để phản hồi đến muộn ghi đè dữ liệu của lựa chọn mới. |
| Học sinh và CSATOJ | Gắn tổ chức, cấp và thu hồi quyền, đổi gia sư, bảo toàn quyền thủ công, contest riêng tư, giao ở nhiều lớp, nộp bài, chấm lại tăng và giảm điểm, đồng bộ đúng người và buổi. Thử OJ mất kết nối rồi phục hồi. |
| Tài chính và báo cáo | Đối chiếu cùng giao dịch ở Admin, gia sư và phụ huynh. Thử thu một phần, bấm hai lần, điều chỉnh, đảo giao dịch, công nợ, thù lao và kỳ đã khóa. So báo cáo và tệp Excel/JSON với sổ gốc theo bộ lọc, phân trang và phạm vi được phép xuất. |
| Dữ liệu và tác vụ nền | Dựng DB mới và nâng cấp từ nền Portal gốc có lịch sử giả. Thử phục hồi, ghi đồng thời, chạy lại tác vụ, đổi ngày, ranh giới kỳ, lỗi giữa giao dịch và khởi động lại. Kiểm tra trùng bản ghi, mất dữ liệu và tính nhất quán giữa các vai trò. |

Kiểm tra trình duyệt ở 1366×768, 390×844 và rộng 320 px. Với popup, thử mọi điểm mở tương ứng, bàn phím, nhập sai, xem trước, quay lại, hủy, xác nhận, lỗi mạng và thử lại. Kiểm tra tab, bộ lọc, bản nháp, cuộn nền, nút cuối và chữ bị cắt. Lưu bằng chứng trước và sau khi sửa UI. Không coi HTTP 200 hoặc trang mở được là đã đạt.

## 3. Sửa đến khi đạt

1. Với mỗi lỗi, ghi cách tái hiện, tác động, nguyên nhân và các nơi dùng chung. Ưu tiên sai quyền, mất dữ liệu, sai tiền, sai điểm và luồng bị chặn. Bổ sung ca hồi quy tái hiện lỗi trước khi sửa khi có thể. Sửa tại nguồn, kiểm tra tất cả nơi gọi và chạy lại luồng liên quan.
2. Chạy đầy đủ CI hiện hành trên môi trường sạch. Trong Portal, chạy `npm ci`, `npm ci --prefix database/tests`, `npm run check:repo`, `npm run test:repo`, `npm run test:db`, `npm run typecheck`, `npm run lint:strict`, `npm run build` và các bài trình duyệt của CI trên bản build.
3. Trong CSATOJ, chạy `node --test deploy/csat_v2/qa/*.test.cjs`, các bộ Django, HTTP, trình duyệt và máy chấm thử tương ứng theo tài liệu. Chạy `python -B -X utf8 deploy/csat_v2/qa/admin_dialogs.py .local/dialogs` rồi chạy lại với thư mục riêng và `--mobile`. Rà cả các bộ QA mới ngoài CI.
4. Kiểm tra Auth, RLS, Storage, email qua hộp thư thử và tích hợp OJ trên môi trường thử được phép. Đo tải theo quy mô có căn cứ, ghi ngưỡng và kết quả p95, tỷ lệ lỗi, thời gian chờ khóa và hàng đợi. Ghi riêng những gì chỉ kiểm tra bằng giả lập.
5. Tại gốc UPDATE 2, chạy `python -X utf8 scripts/check-portal-merge.py` với `main` mới nhất. Rà diff, tệp bị xóa, phụ thuộc, bí mật và tài liệu. Cập nhật ngắn gọn `docs/PROJECT_CONTEXT.md` và hướng dẫn chạy, nâng cấp, quay lui nếu thay đổi.
6. Lặp lại sửa → kiểm thử liên quan → kiểm thử toàn bộ trên bản sạch → Ponytail Review. Không tắt bài kiểm thử, hạ tiêu chuẩn hoặc sửa kết quả mong đợi để che lỗi. Nếu một bài lỗi lúc được lúc không, tìm nguyên nhân và kiểm tra lại trong điều kiện đã gây lỗi.

## 4. Chốt UPDATE 2 trên GitHub

Chỉ push nhánh kiểm thử khi đã rà đúng phạm vi, không chứa dữ liệu riêng, các bộ bắt buộc tại local đạt và không còn lỗi ảnh hưởng nghiệp vụ trong bản đề nghị chốt. Tách commit theo nghiệp vụ, ghi phụ thuộc Portal, OJ, migration, phần local và cách quay lui. Dùng nhánh `codex/` riêng, mở PR vào `main` của UPDATE 2 và theo dõi CI đến khi kết thúc. Nếu lỗi, sửa và chạy lại trên SHA mới.

Chỉ merge khi kiểm thử bắt buộc và CI đạt trên đúng phiên bản, đủ phê duyệt theo quy định kho và không còn xung đột. Sau merge, fetch lại, ghi SHA trên GitHub, xác minh cây mã và chạy lại kiểm tra trên bản lấy sạch từ SHA đó. Chốt bằng SHA đã xác minh. Chưa đạt thì tiếp tục sửa trước khi chuyển sang Portal gốc.

## 5. Ghép về Portal gốc

- Tạo bản sao sạch từ `main` mới nhất của Portal gốc và nhánh `codex/portal-integration` riêng. Đọc hướng dẫn kho đích. Đối chiếu ba phía giữa mốc chung của mã Portal, `main` mới và thư mục `CSAT-Learning-Portal/` tại SHA đã chốt. Kiểm tra lại mốc lịch sử `73e4908` và các phần đã nhập. Không ép ghép hai lịch sử Git độc lập.
- Lập danh sách tệp cho từng PR. Giữ CI, giấy phép, cấu hình triển khai và các thay đổi mới của kho gốc. Hợp nhất phụ thuộc và lockfile có chủ đích. Kiểm kê tất cả migration thực tế, không dừng ở số 67 trong kế hoạch cũ. Kiểm tra trùng số, RPC, RLS, thứ tự nâng cấp và phục hồi. Không sửa migration đã áp dụng.
- Tách PR theo thứ tự nền tảng → dữ liệu và quyền → tích hợp OJ → từng nhóm nghiệp vụ. Chỉ chuyển phần Portal phù hợp vào đúng cấu trúc kho đích. Đối chiếu riêng `scripts/local`, `qa/parent.cjs` và API thật. Nếu thiếu xử lý phía Portal, hoàn thiện trong phạm vi tính năng đã chốt rồi kiểm thử lại. Nếu thiếu API OJ bên ngoài, giữ lại phần phụ thuộc và ghi rõ ảnh hưởng. Không đưa giao diện thiếu chức năng vào bản chính.
- Với từng PR, thử trên bản cài độc lập không có thư mục UPDATE 2 hoặc CSATOJ bên cạnh. Chạy CI của Portal gốc, kiểm thử nâng cấp, quyền, luồng liên vai trò và hồi quy tính năng cũ. Khi `main` thay đổi, cập nhật nhánh và thử lại. Chỉ merge qua PR đạt yêu cầu. Không bỏ qua bảo vệ nhánh hoặc tự thay phê duyệt bắt buộc.
- Sau mỗi PR, xác minh SHA trên `main`, ghi cặp SHA nguồn và đích cùng phạm vi đã nhập. Cuối cùng kiểm thử lại toàn bộ trên bản sạch từ `main` của Portal gốc. Nếu phát hiện hồi quy, dừng PR phụ thuộc, sửa hoặc hoàn tác PR gây lỗi theo quy trình của kho rồi kiểm tra lại.

## 6. Điều kiện kết thúc và báo cáo

Tự xử lý các lỗi có thể khắc phục trong phạm vi được giao. Nếu thiếu quyền, môi trường hoặc quyết định nghiệp vụ thực sự cần thiết, tiếp tục phần độc lập. Không coi bước bị chặn, bỏ qua hoặc chỉ chạy giả lập là đã đạt trên dịch vụ thật. Không báo đã merge khi mới ghép thử hoặc mở PR.

Báo cáo ngắn bằng tiếng Việt. Ghi trạng thái riêng cho **UPDATE 2**, **Portal gốc** và **phần chưa chuyển**. Kèm link PR, SHA đã xác minh, kết quả CI, số ca đạt/lỗi/bỏ qua, lỗi chính đã sửa, nơi lưu bằng chứng, cách hoàn tác và trở ngại còn lại. Chỉ kết luận hoàn tất khi đã xác minh bản cuối trên cả hai kho.
