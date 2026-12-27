# CSATOJ local và báo cáo phụ huynh v2

Bản thử ngày 20/12/2026 dùng mã nguồn CSATOJ site-vnoj ngày 22/10/2026, migration judge 0246. Đây là ứng dụng Django chép vào bản làm việc của CSATOJ. Trình cài giữ API v1 và đăng ký API v2, đồng hồ trên trang đề, nộp bài và kết quả. Nguồn phát triển là thư mục CSATOJ trong kho CSAT-UPDATE-2.

## Chuẩn bị bản thử

Chạy từ thư mục CSATOJ. Đặt biến môi trường `CSAT_OJ_SITE` tới bản site-vnoj cục bộ và `CSAT_OJ_RUNTIME` tới thư mục máy ảo thử nghiệm, hoặc truyền hai tham số tương ứng khi chạy `qa/start-local.ps1`. Dùng các trang đăng nhập `.local/gia-su.html`, `.local/phu-huynh.html` và `.local/quan-tri.html` do bộ chạy sinh ra. Không chia sẻ tệp đăng nhập.

Để dùng AI tháng, cài `npm install --prefix .local/month-ai node-llama-cpp@3.22.4` và đặt tệp [Qwen3-4B Instruct 2507 Q4_K_M](https://huggingface.co/unsloth/Qwen3-4B-Instruct-2507-GGUF/resolve/main/Qwen3-4B-Instruct-2507-Q4_K_M.gguf) tại `.local/month-ai/model.gguf` trước khi khởi động. [So sánh ba mô hình](qa/REVIEW_BENCHMARK.md) chạy độc lập bằng dữ liệu giả.

Nếu cần bộ nhập giáo trình tùy chọn, cấu hình `CSAT_COURSE_SHEET_ID` cho bảng tính được phép đọc, `CSAT_COURSE_BANK` cho thư mục danh mục và `CSAT_COURSE_AUDIT` cho thư mục kiểm tra đề. Dữ liệu này không kèm theo kho.

## Xem bản thử

- Mở [hồ sơ phụ huynh](http://127.0.0.1:3126/parents). Chọn **Kiến thức** rồi mở **Năng lực theo mô hình v2**. Hồ sơ Minh Anh là dữ liệu giả, dùng liên kết gia đình thử nghiệm.
- [Đề bài cuối](http://127.0.0.1:19765/problem/v2qa24) và [kết quả lượt 25](http://127.0.0.1:19765/submission/25) nằm trên máy ảo. Tài khoản thử là `hocvien_v2`. Mật khẩu ngẫu nhiên nằm trong trường `student` của `.local/csat-qa.json`. Tệp này cũng chứa khóa máy chủ, không chia sẻ hay đưa vào Git.
- Portal cổng 3126 chạy Next.js với lớp HTTP mô phỏng Supabase Auth và PostgREST, đăng nhập bằng tệp riêng của từng vai trò trong thư mục `.local`. Các hàm SQL thực thi trên PGlite riêng. Việc cấp quyền dùng mã OJ một lần, đúng UUID yêu cầu, khóa đọc và khóa quản lý riêng. Các lệnh yêu cầu kết quả đi qua HTTPS cục bộ rồi đến Django. Không nạp điểm trực tiếp vào Portal. Google OAuth, dịch vụ Supabase từ xa, Gemini và dữ liệu thật nằm ngoài bài thử.
- Không công khai các cổng. QEMU dùng `-snapshot` và chặn đường ra Internet. Khi tắt VM hoặc dừng Node, dữ liệu chạy thử tương ứng bị mất. Chứng chỉ thử có hiệu lực 14 ngày.

## Dựng lại trên máy này

Từ thư mục `CSATOJ`, dùng PowerShell 7.3 trở lên. Cần site-vnoj, QEMU Debian với bộ chấm, OpenSSH, Node 24, Edge và Python có requests, BeautifulSoup, Playwright. Cài phụ thuộc trong Portal và `database/tests`. Không đặt tệp môi trường thật ở Portal thử.

Có thể lưu hai đường dẫn `Site` và `Runtime` trong `.local/paths.json` trên máy cá nhân. Tham số dòng lệnh được ưu tiên, sau đó đến biến môi trường rồi mới đọc tệp này. Định dạng JSON dùng dấu gạch chéo xuôi cho đường dẫn Windows.

```powershell
pwsh -NoProfile -File deploy/csat_v2/qa/start-local.ps1
```

Lệnh tạo bản sao tạm trong VM, cài phụ thuộc, tạo MariaDB csatqa, chạy migration và bộ chấm, khởi động Portal, nộp 23 bài đầu qua HTTP rồi dùng Edge cho bài 24. Kịch bản dừng nếu các cổng đã có dịch vụ. Thêm `-Verify` khi cần chạy toàn bộ kịch bản đối chiếu trước và sau lần nộp, gồm cả các kiểm tra giao diện cũ và thử chỉnh dữ liệu mẫu. Khởi động thông thường vẫn tạo đủ 25 lượt nộp mẫu và kiểm tra đăng nhập. Có thể chỉ định đường dẫn khác bằng `-Site` và `-Runtime`. Mã nguồn gốc, khóa và cơ sở dữ liệu ngoài VM không được đóng gói. Chỉ dùng setup.sh qua trình khởi động này. Bên trong máy ảo tạm, dịch vụ chấm GDG được nối sang bridge CSATOJ riêng.

Khi cần dừng, kiểm tra PID đã in lúc chạy. Chỉ dừng tiến trình Node của qa/parent.cjs. Để tắt VM thử, dùng lệnh dưới đây với runtime mặc định. Lệnh kiểm tra số sê-ri trước khi tắt.

```powershell
ssh -o 'HostKeyAlias=[127.0.0.1]:18222' -o UserKnownHostsFile=D:/gdg-oj-runtime/known_hosts -i D:/gdg-oj-runtime/vm_key -p 19222 debian@127.0.0.1 'test "$(sudo cat /sys/class/dmi/id/product_serial)" = CSAT-V2-DISPOSABLE && sudo poweroff'
```

## Cách đọc kết quả

| Mốc | Bài | Đúng | θ | SE |
|---|---:|---:|---:|---:|
| Trước bài 24 | 23 | 12 | 0,07 | 0,42 |
| Sau lượt 24 sai | 24 | 12 | −0,01 | 0,41 |
| Sau lượt 25 sửa đúng | 24 | 13 | 0,16 | 0,41 |

Chủ đề mẫu A03 là Cấu trúc rẽ nhánh. Điểm OJ tối đa 800, hệ số b của đề giả nằm từ −0,2 đến 0,2. Các hệ số này chỉ để đối chiếu phép tính. Mỗi bài cập nhật năng lực một lần theo lần đầu đạt điểm tốt nhất. Khi chấm lại, API đọc điểm mới nhất từ bộ chấm. Dùng `python -X utf8 deploy/csat_v2/qa/verify.py` để tính lại từ đáp án dự kiến và so với trang phụ huynh sau lượt 25. Báo cáo ở `outputs/csat-verified.json`.

## Dữ liệu và quyền

- Quản trị viên tối cao chọn đúng một hồ sơ trên Django Admin để cấp mã một lần có hiệu lực 10 phút hoặc thu hồi quyền. Có thể dùng lệnh `manage.py portal_grant ID` và `manage.py portal_grant ID --revoke` trên máy chủ được phép. Mỗi lần đổi hoặc thu hồi làm tăng phiên bản quyền. Khóa riêng đặt trong cấu hình cục bộ CSAT_V2 gồm instance, read và manage.
- Mục Calibration cho phép nhập hệ số b có nguồn và mã chủ đề. Nhãn sẵn có bắt đầu bằng mã A01 đến Dxx được đọc trực tiếp. Thang điểm hiển thị OJ chỉ được xếp về các mốc chương trình cho đánh giá kiến thức. Không suy b từ điểm tối đa. Nếu thiếu b, bài vẫn có kết quả luyện tập và không tham gia cập nhật θ.
- API mastery đọc 56 ngày theo giờ Việt Nam, loại chấm thử, hủy, lỗi hệ thống, tài khoản bị loại, contest không có quyền hoặc đang ẩn điểm. Chỉ trả bài công khai mà học sinh có quyền đọc. Không xuất mã nguồn. Portal chỉ hiển thị tổng hợp và chủ đề đã công bố. Chưa có nhóm đối chứng được phép hay mốc lịch sử cùng thang đo nên không hiển thị bách phân vị, so sánh người học hoặc kết luận tiến bộ 4 tuần.
- Đồng hồ chạy ngầm. Giao diện chỉ còn câu hỏi về mức hỗ trợ. Máy chủ ghi các khoảng hoạt động của một thẻ, nhịp 10 giây. Khi chuyển thẻ, mất tiêu điểm hoặc rời trang, hệ thống tạm dừng. Ngừng thao tác 15 phút sẽ tự dừng và có thể tiếp tục khi hoạt động trở lại. Khoảng mất kết nối trên 45 giây bị bỏ qua. Không ghi nội dung phím bấm, chuột hay mã nguồn vào đồng hồ.
- Migration CSATOJ 0004 cần MariaDB và quyền tạo trigger. Thời điểm bắt đầu chấm của VNOJ không phải lúc có kết quả. Trigger lưu mốc kết thúc đầu tiên và giữ nguyên khi chấm lại. Phép tính tốc độ chỉ dùng khoảng đã quan sát tới lần AC đủ điểm đầu tiên, trừ các khoảng chờ chấm kể cả khi chồng nhau. Thiếu căn cứ thì bỏ trống. Thời gian trong công thức từ lúc mở đến lần đạt điểm tốt nhất có thể khác số giây hoạt động.
- API practice, class-results, contests, organizations và lịch nộp dùng cùng kiểm tra quyền. Bảng điểm lớp chỉ xếp hạng theo điểm khi danh sách đủ và được phép. Không xếp hạng lớp cho contest riêng tư.

Portal áp dụng migration 53. Kịch bản tự bật đồng bộ mỗi phút cho contest 500. Máy chủ chỉ giữ ba mã nhận xét hợp lệ theo dấu vân tay dữ liệu. Xem [hướng dẫn nhận xét cho gia sư](../../../CSAT-Learning-Portal/docs/REVIEW_PERIODS.md).

Bản thử chỉ dùng loopback. Trước khi cân nhắc triển khai riêng, cần đối chiếu phiên bản mã CSATOJ đích, hiệu chuẩn hệ số bằng nguồn được phép, kiểm thử danh tính thật trên môi trường thử và xử lý cảnh báo nâng cấp bảo mật Next.js.

## Thử nghiệm hai cách gán thẻ

Khi chạy từ CSATOJ, có thể dùng `pwsh -NoProfile -File deploy/csat_v2/qa/start-local.ps1 -MemoryMB 2560` khi các cổng thử đang trống. Xem /parents cho cách hiện tại, /parents?preview=new cho cách mới, /parents?preview=compare cho bảng đối chiếu. Cần dùng mã Portal cùng phiên bản có lib/assessment-shadow.ts. Thư mục .local chứa khóa, dữ liệu tạm và lịch sử cục bộ, không chia sẻ thư mục này.

24 bài mẫu dùng nhãn A03, A04, A05 giả lập để thử gán thẻ. Mỗi bài có thể thuộc nhiều chủ đề. Kiểm tra so sánh dùng ảnh và JSON trong outputs/compare-parent-*. Chạy verify.py sau khi đã ghi đủ ba mốc từ browser.py.

## Đồng hành cùng con

Tình huống mẫu của Minh Anh dùng contest 500. Hồ sơ hiện tại ở http://127.0.0.1:3126/parents. Thêm ?preview=new để xem thẻ mới hoặc ?preview=compare để đối chiếu. Cần dùng cùng mã Portal tại ../CSAT-Learning-Portal. Tệp .local/gia-su-dong-hanh.html ở thư mục CSATOJ là lối vào công cụ gia sư cục bộ. Tệp có chứa khóa phiên, chỉ mở trên máy thử và không chia sẻ. Cổng 3118 dùng riêng cho công cụ này. Không dùng bộ mô phỏng tài khoản này cho dữ liệu thật.

- Chạy từ thư mục CSATOJ khi các cổng thử nghiệm đang trống bằng `pwsh -NoProfile -File deploy/csat_v2/qa/start-local.ps1 -MemoryMB 2304`. Máy ảo dùng snapshot. Dữ liệu MariaDB thử được tạo lại khi dựng máy ảo mới. Nếu máy ảo thử còn chạy và chỉ Portal đã tắt, đặt NODE_EXTRA_CA_CERTS trỏ đến .local/local.crt rồi chạy `node deploy/csat_v2/qa/parent.cjs` từ thư mục CSATOJ. Không chạy hai bản cùng cổng.
- Bộ chạy thử duyệt việc đến hạn mỗi phút theo giờ Việt Nam. Chốt lúc 22 giờ, đối soát hôm trước lúc 0 giờ 15 và thử lại khi lỗi. Chạy bù tối đa 7 ngày từ lúc bắt đầu đợt thử. Giữ cả máy ảo và Portal chạy để nhận cập nhật. Bản theo ngày nằm trong .local/companion theo phiên OJ, liên kết, lớp và học sinh. Khi không có lịch sử cùng phiên, bỏ qua so sánh 4 tuần.
- Gia sư có thể đổi hạn, cho phép nộp bù, miễn hoặc chuyển bài sang tự chọn, chọn chủ đề, đặt lịch và xác nhận, ghim, ẩn, bỏ điều chỉnh có lý do. Chọn thẻ cần xác nhận sau khi đối chiếu đúng tình huống trong mô tả. Không cho phép ghim để bỏ qua điều kiện bài nộp. Quyền kiểm soát này chỉ mô phỏng gia sư cho hồ sơ thử. Chỉnh mức kiến thức trực tiếp vẫn dùng màn hình nghiệp vụ gia sư của Portal.
- Khối Đồng hành cùng con nằm giữa Đánh giá nhanh và Kiến thức. Bài đã nộp nhưng chưa trọn điểm được tách khỏi bài chưa nộp. Khi trang đang mở, bản xem thử kiểm tra lại khoảng mỗi phút. Lời nhắc dựa vào trạng thái hiện tại có thể thay đổi trước lần chốt tiếp theo. Không gửi thông báo ra ngoài.
- Để kiểm thử lịch dùng `node --test deploy/csat_v2/qa/family-clock.test.cjs`. Bộ kiểm tra family-check.py chỉ dành cho bộ dữ liệu giả chưa chỉnh. Nó thay đổi rồi khôi phục cài đặt của gia sư và ghi nhật ký thao tác. Không dùng tập này để đánh giá hiệu quả giáo dục.
