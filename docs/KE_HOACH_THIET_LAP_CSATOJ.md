# Thiết lập CSATOJ · Kế hoạch điều chỉnh Portal Admin

**Đã triển khai cả ba đợt trên UPDATE 2 local ngày 27/12/2026.** Xem [kết quả kiểm thử và giới hạn](PROJECT_CONTEXT.md). Các quan sát ở mục 2 mô tả bản trước khi sửa.

Giữ mục Tài khoản → Thiết lập CSATOJ và đường dẫn `/admin/oj/access` trong UPDATE 2. Khi mở trang, Admin thấy ai đang gặp vướng mắc, ở lớp nào và có thể làm gì ngay. Các thao tác theo từng người hoặc lớp tiếp tục dùng được tại hồ sơ.

## 1. Màn hình đề xuất

Ví dụ minh họa với dữ liệu giả. Giữ bốn tab, đổi **Tổng quan** thành **Cần xử lý**. Đưa danh sách việc lên trước, giữ thống kê và quyền theo lớp để tra cứu.

~~~text
Thiết lập CSATOJ                      OJ xác nhận lúc 09:42   [Tác vụ ▾]
[Cần xử lý]       Liên kết       Đối soát quyền       Nhật ký

Học viên  18/20       Gia sư  4/4       Lớp  5/6       Đã liên kết · Đang hoạt động

[Tìm tên, tài khoản, lớp…]   [Tất cả lớp ▾]   [Tất cả vấn đề ▾]
Đối tượng         Lớp           Vấn đề                         Thao tác
Lớp C             Lớp C         Chưa có tổ chức                [Thiết lập tổ chức]
An                Lớp A         Chưa liên kết tài khoản        [Liên kết]
Bình              Lớp B         Thiếu quyền quản trị           [Đối soát lớp B]

[Quyền theo lớp ▾]                       [Xem quyền cấp riêng trên OJ]
~~~

- Mỗi dòng có một hành động chính. Nếu lớp thiếu tổ chức, hiển thị một việc cho lớp kèm số người bị ảnh hưởng. Nếu một người thiếu tài khoản ở nhiều lớp, gom theo hồ sơ và liệt kê các lớp. Chỉ tách theo người và lớp khi thực sự có sai lệch quyền. Bấm số thống kê phải mở đúng tập hồ sơ đang đếm.
- Hiển thị riêng lỗi tạo tổ chức, tài khoản bị khóa, thiếu nhóm giáo viên, quyền đọc bị thu hồi và cảnh báo quyền cấp riêng. Nêu cách xử lý khả thi. Khi OJ chưa phản hồi, giữ mốc xác nhận cuối, báo quyền cũ có thể vẫn còn hiệu lực. Phân biệt đang tải, lỗi tải, không có kết quả lọc và đã kiểm tra hết.
- Trên máy tính dùng bảng gọn. Trên điện thoại mỗi dòng là một khối có tên, lớp, vấn đề và nút xử lý. Mở biểu mẫu ngay tại chỗ. Đóng xong quay về dòng vừa chọn, nếu dòng đã xử lý biến mất thì chuyển tiêu điểm sang dòng kế tiếp và thông báo kết quả.
- Dùng giao diện, màu sáng/tối và hàng nút chung của Admin. Giữ tiêu đề và thao tác chính trong tầm nhìn. Chỉ cuộn phần nội dung dài. Dùng một hộp thoại cho các bước xem, sửa, xem trước và quay lại.

## 2. Những việc cần sửa trước

Đã mở trang Admin local bằng Edge và mô phỏng phản hồi API quyền bằng dữ liệu giả gồm ba lớp, ba học viên và một gia sư. Không gửi lệnh thay đổi quyền. Các trường hợp dưới đây dùng để kiểm thử lại sau khi sửa.

| Quan sát | Quyết định đề xuất |
|---|---|
| Mở `?view=audit&class=RoomC` khi C chưa có tổ chức. Bộ lọc hiện “Tất cả tổ chức” và cho chọn cả hai thay đổi của A và B. | Xác định lớp trước khi hiện dữ liệu. Nếu lớp chưa liên kết, chỉ dẫn thiết lập tổ chức. Nếu mã sai, lớp ngoài phạm vi hoặc vừa bị gỡ, dừng và báo rõ. Chỉ cho xem toàn bộ khi Admin chủ động chọn ở trang chung. Khóa lớp trong popup mở từ hồ sơ lớp. |
| Cùng dữ liệu, Tổng quan ghi 1/2 học viên đã liên kết. Bấm vào thấy 1/3 và có cả hồ sơ ngừng hoạt động. | Mặc định cùng tính trên hồ sơ đang hoạt động. Có lựa chọn xem cả hồ sơ ngừng hoạt động và nhãn ghi rõ phạm vi. Giữ truy cập trực tiếp hồ sơ cũ để tra cứu hoặc gỡ khi được phép. |
| Lọc thiếu quyền vẫn thấy nhãn “Đã liên kết”. Phải đọc từng phân công mới thấy thiếu quyền ở đâu. | Tách hai thông tin trên cùng dòng, ví dụ “Đã liên kết · Thiếu quyền tại lớp A”. Dùng chung cách tính ở tổng quan, danh sách, bộ lọc và hồ sơ lớp. Nếu chưa có phân công, ghi rõ điều đó. |
| Đổi Học viên → Gia sư, URL vẫn chỉ học viên. Quay lại mất lý do đang nhập. Với ba học viên, ô tên đăng nhập nằm cách đầu trang khoảng 1.086 px trên màn hình rộng 390 px và 1.118 px trên màn hình rộng 320 px. | Bỏ tự chọn dòng đầu và biểu mẫu dài bên dưới danh sách. Chọn đúng dòng mới mở popup. Đồng bộ URL với tab, nhóm, bộ lọc và đối tượng. Giữ nháp riêng trong phiên trang, không đưa lý do hoặc danh sách dán vào URL. |

**Hai điểm cần xử lý từ mã nguồn**

1. Nút “Đồng bộ ngay” trong popup hồ sơ gọi `sync` cho toàn bộ danh mục. Đưa lệnh này vào **Tác vụ → Đồng bộ tất cả lớp** ở trang chung, xác nhận rõ phạm vi và khả năng cấp hoặc thu hồi. Điểm mở cũ ở hồ sơ lớp vẫn dẫn được tới thao tác này với cùng xác nhận. Trong popup một người chỉ cho xem trạng thái và mở đúng phần đối soát liên quan.
2. `read` có thể kích hoạt đồng bộ khi chưa có kết quả trước đó. `sync` trả tập quyền dự kiến sau đồng bộ, còn `inspect` đối chiếu với quyền thực tế. Tránh gọi `sync` khi người dùng chỉ muốn kiểm tra. Khi chưa có dữ liệu, trả trạng thái chờ thay vì gọi đồng bộ từ lệnh đọc, kiểm tra các nơi gọi `read` lúc khởi động. Giữ tác vụ nền độc lập và thông báo rõ khi lưu liên kết có thể kích hoạt đồng bộ toàn danh mục.

## 3. Luồng thao tác cần giữ

| Tab | Cách dùng sau điều chỉnh |
|---|---|
| **Cần xử lý** | Chọn một việc → mở đúng hồ sơ hoặc đối soát đúng lớp → xử lý → cập nhật danh sách và số đếm. Giữ lối vào quyền theo lớp, hồ sơ lớp và liên kết tới tổ chức trên OJ. |
| **Liên kết** | Chọn Học viên, Gia sư hoặc Lớp học → tìm theo tên, mã hoặc tài khoản → mở hộp thoại. Hiện liên kết hiện tại, lớp bị ảnh hưởng và quyền đã xác nhận. Chỉ mở trường sửa khi chọn liên kết, thay hoặc gỡ. Giữ nút mở hồ sơ gốc. |
| **Đối soát quyền** | Chọn lớp → kiểm tra với OJ → xem nhóm cần cấp, cần thu hồi, thiếu điều kiện và quyền cấp riêng → chọn người → xem trước → ghi lý do → xác nhận. Hiện số người theo từng tổ chức và số thay đổi quyền riêng biệt. Chọn tất cả chỉ lấy các dòng trong phạm vi đang xem. |
| **Nhật ký** | Giữ tìm kiếm, lọc người thao tác, hệ thống, mục cần kiểm tra và xem thêm. Mỗi dòng hiện thời điểm theo giờ Việt Nam, đối tượng, hành động và kết quả. Mở chi tiết xem trước/sau, lý do, quyền thay đổi và lỗi. Ghi rõ phạm vi 300 bản ghi gần nhất toàn hệ thống, kể cả khi lọc theo lớp. Giữ nhật ký lớp và lối sang toàn hệ thống. |

### Biểu mẫu dùng chung

- **Một tài khoản.** Nhập tên đăng nhập → Kiểm tra → đối chiếu tên và tài khoản OJ → ghi lý do → xác nhận. Khi thay hoặc gỡ, hiển thị đúng người, liên kết cũ, liên kết mới và các lớp liên quan. Không hứa đã thu hồi trước khi OJ xác nhận. Tài khoản thiếu nhóm giáo viên có thể liên kết riêng theo quy tắc hiện tại, phải báo chưa được cấp quyền quản trị. Không tự khôi phục quyền đọc đã bị thu hồi.
- **Hàng loạt.** Giữ điểm mở tại danh sách Học viên và Gia sư. Dùng chung biểu mẫu dán hai cột, điền mã còn thiếu, sao chép mã và tên cho Excel. Kiểm tra 1–100 dòng. Tách hợp lệ và bị bỏ qua kèm số dòng, lý do. Chỉ ghi dòng hợp lệ sau xác nhận, không ghi đè liên kết cũ. Giữ dòng lỗi để sửa. Đổi dữ liệu phải kiểm tra lại. Lớp học dùng luồng tổ chức riêng.
- **Tổ chức của lớp.** Tách lựa chọn “Liên kết tổ chức có sẵn” và “Tạo tổ chức đóng”. Điền sẵn tên lớp, hiển thị mã tổ chức và lý do. Khi đang tạo, hiển thị trạng thái và ngăn gửi trùng. Giữ thay, gỡ, kiểm tra lỗi, thêm hoặc gỡ gia sư đồng phụ trách. Phân biệt người phụ trách chính và đồng phụ trách.
- **Quyền.** Một lần chọn bao gồm mọi thay đổi của cùng một người trong một tổ chức. Giữ quyền thành viên và quản trị đi cùng nhau theo kết quả OJ. Quyền cấp riêng chỉ để tra cứu. Đổi lớp, dữ liệu hoặc phiên bản phải bỏ lựa chọn và bản xem trước cũ. Khi quay lại cùng đối tượng có thể giữ nháp, luôn xác minh lại trước khi ghi.
- **Sau khi lưu.** Phân biệt “Đã lưu, chờ OJ xác nhận”, “OJ đã xác nhận”, “Đã lưu nhưng chưa tải lại được” và “Chưa xác nhận được kết quả”. Nếu mất kết nối sau khi gửi, kiểm tra lại dữ liệu trước khi cho gửi tiếp. Cập nhật nơi mở popup, giữ bộ lọc, trang và vị trí. Tránh lấy kết quả đến chậm của hồ sơ trước cho hồ sơ mới.

## 4. Trình tự triển khai và nghiệm thu

| Đợt | Phạm vi | Điều kiện hoàn thành |
|---|---|---|
| **1 · Đúng phạm vi và trạng thái** | Sửa bộ lọc lớp, phân biệt kiểm tra và đồng bộ, thống nhất số đếm và trạng thái. Tách lệnh đồng bộ toàn bộ khỏi hồ sơ cá nhân. | Với A, B, C như trên, mở C không thấy thay đổi của A/B. Mở A chỉ chọn được A. Thử lớp sai, mất liên kết, phản hồi chậm, lần đọc đầu, OJ mất kết nối. Kiểm tra không phát sinh lệnh ghi từ thao tác chỉ xem. |
| **2 · Xử lý tại chỗ** | Làm lại màn hình mặc định, danh sách liên kết, popup cá nhân, hàng loạt và tổ chức. Dùng chung với danh sách và hồ sơ hiện có. | Bấm một việc mở đúng biểu mẫu. Đổi tab, quay lại, hủy và báo lỗi không làm mất nháp ngoài ý muốn. Liên kết thành công cập nhật cả danh sách gốc. Thử 0, 1, 100, 101 dòng, tên trùng, tài khoản đã dùng và lô có dòng lỗi. |
| **3 · Đối soát và truy vết** | Hoàn thiện chọn nhóm, xem trước cấp/thu hồi, kết quả sau ghi và nhật ký. Kiểm tra toàn bộ điểm mở. | Một người ở hai lớp, gia sư có hai quyền, quyền cấp tay và contest riêng tư. Chỉ áp dụng cặp người–tổ chức đã duyệt. Thử bấm hai lần, hai Admin cùng sửa, đồng bộ nền chen giữa, ghi thành công rồi đọc lại lỗi. Đối chiếu nhật ký và quyền OJ sau thao tác. |

**Mỗi đợt** dùng dữ liệu giả và môi trường riêng cho ca ghi. Kiểm tra trước/sau ở 1366×768, 390×844 và rộng 320 px, sáng/tối, bàn phím, nút cuối, đóng và trả tiêu điểm. Thử các đường dẫn cũ có `view`, `kind`, `scope`, `owner`, `class`, nút lùi/tiến, Trang chủ, Báo cáo, danh sách và hồ sơ. Admin hợp lệ được thao tác. Gia sư, phụ huynh, phiên thiếu quyền hoặc sai nguồn bị từ chối.

## 5. Phạm vi kỹ thuật và bàn giao

- **Portal.** Giữ [đường dẫn và hai chế độ](../CSAT-Learning-Portal/app/admin/oj/access/page.tsx). Dùng lại [Access, ProfileAccess và Bulk](../CSAT-Learning-Portal/components/oj/Access.tsx), [Overview, Audit, Journal và ClassAccess](../CSAT-Learning-Portal/components/oj/AccessConsole.tsx). Gom cách tính trạng thái vào [access-data.ts](../CSAT-Learning-Portal/components/oj/access-data.ts), đối chiếu [AdminLinks](../CSAT-Learning-Portal/components/oj/AdminLinks.tsx). Rà việc khởi tạo lại theo URL, callback làm mới ở [danh sách học viên](../CSAT-Learning-Portal/features/students/components/StudentAdmin.tsx) và popup nhúng trong [hồ sơ lớp](../CSAT-Learning-Portal/features/classes/components/TeachingAdmin.tsx). Dùng Dialog, useConfirm, useAlert và hàng nút chung.
- **Chỉ trên local.** [Dịch vụ quyền](../CSAT-Learning-Portal/scripts/local/oj-access.cjs) và [máy chủ thử](../CSATOJ/deploy/csat_v2/qa/parent.cjs) phục vụ `/api/local/oj-access`. Giữ kiểm tra Admin, nguồn yêu cầu, phiên bản, mã xác nhận và lý do. Không xem bộ lọc giao diện là phân quyền máy chủ. Giữ [OJWorkspace](../CSAT-Learning-Portal/components/oj/OJWorkspace.tsx) và luồng mã kết nối khi tắt chế độ local.
- **CSATOJ.** Đối chiếu [quy tắc cấp và thu hồi](../CSATOJ/deploy/csat_v2/access.py). Chưa dự kiến sửa Django, cấu trúc dữ liệu, lịch chạy nền, cấu hình contest hoặc trang Cài đặt chung. Chưa đưa API thử vào Portal chính thức.
- **Kiểm thử khi sửa mã.** Bổ sung ca vào `oj-access-local.test.cjs`, `admin_console_browser.py`, `compact_admin_browser.py` và `portal_roles.py`. Chỉ chạy `access_browser.py` trên bản thử riêng vì có gỡ và tạo lại liên kết. Tại CSATOJ chạy `python -B -X utf8 deploy/csat_v2/qa/admin_dialogs.py .local/dialogs`, chạy lại với `.local/dialogs-mobile --mobile`. Kiểm tra TypeScript, lint, build và chạy `python -X utf8 scripts/check-portal-merge.py` từ gốc theo [quy trình ghép](KE_HOACH_MERGE_PORTAL.md).
- **Quay lui.** Tách thay đổi theo ba đợt, hoàn tác đúng đợt gặp lỗi. Hoàn tác mã không đảo ngược quyền đã ghi. Nếu có sai lệch, đối chiếu nhật ký với OJ và duyệt lại từng cặp người–tổ chức. Không khôi phục hàng loạt hoặc gỡ quyền cấp riêng.
