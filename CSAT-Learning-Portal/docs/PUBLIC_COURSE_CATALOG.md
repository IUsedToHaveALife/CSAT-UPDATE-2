# Catalog khóa học công khai

Nguồn chuẩn cho tên lớp/dữ kiện tuyển sinh và hợp đồng intake hiện hành. Nội dung học ở [chương trình](CHUONG_TRINH_DAO_TAO.md); UI ở [website](PUBLIC_WEBSITE.md). Intake v2 đã phát hành; nghiệm thu đơn hợp lệ đến admin còn chờ theo PROJECT_STATUS; quyết định 09/11 cho phép gộp A/B/C và K chọn nguồn hoặc nội dung riêng.

## Quyết định hiện hành

- Năm lớp công khai A/B/C/E/K. A/B tách riêng; A+B chỉ gộp tạm trong quản lý, không trang/tư vấn/tuyển sinh công khai.
- **C — Lập trình thi đấu nâng cao** là tên chung hai phần C/D và các lớp nâng cao tương lai. Giữ 19 chủ đề/6 chặng, C01–C12/D01–D07, scope CD; quản lý đã có mã C nhưng giữ enum advanced, template và lịch sử lớp cũ.
- **E — Chủ lực** tuyển chọn từ lớp C khi đủ năng lực và đạt bài thi riêng; không bắt buộc hoàn thành toàn bộ lớp C. Hướng chuẩn chuyên Tin/thứ hạng cao trong lập trình thi đấu; không phải PreVOI, không tự gán voi.
- **K — Kèm riêng** học 1–1/nhóm riêng với phạm vi từ khung đã duyệt; không đồng nghĩa HSGQG.
- Đội ngũ cựu học sinh chuyên Tin THPT Chuyên Phan Bội Châu; thông điệp tập thể không sửa hồ sơ cá nhân.
- Giá tuyển sinh không đổi đơn giá lớp đang vận hành hoặc học phí lịch sử. Khung không ấn định số buổi/đảm bảo kết quả thi.

## Dữ kiện lớp

| Mã | Tên | Phạm vi/đối tượng | Giá và tổ chức |
|---|---|---|---|
| A | Nhập môn lập trình | A01–A09, 9 chủ đề/3 chặng; lớp 5–7 làm quen C++ | 99.000đ/buổi; 90 phút; 5–8 học sinh |
| B | Lập trình thi đấu cơ bản | B01–B15, 15 chủ đề/4 chặng; lớp 7–9, HSG cấp Phường hoặc chuyên Tin tỉnh không quá cạnh tranh | 99.000đ/buổi; 90 phút; 5–8 học sinh |
| C | Lập trình thi đấu nâng cao | C01–D07, 19 chủ đề/6 chặng; lớp 7–9, HSG cấp Tỉnh hoặc chuyên Tin tỉnh mạnh/cạnh tranh | 109.000đ/buổi; 90 phút; 5–8 học sinh |
| E | Chủ lực | Tuyển chọn từ lớp C qua bài thi riêng; thuật toán, tư duy toán học và giải quyết vấn đề | 3–4 học sinh; 2 giờ/buổi; lịch theo thành viên; học phí trao đổi |
| K | Kèm riêng | 1–1/nhóm đăng ký riêng, nội dung tùy nhu cầu | Phạm vi/lịch/thời lượng/học phí thống nhất trước học |

Đối tượng A/B/C bám nội dung nguồn poster đã đối chiếu, không thay bằng mô tả quảng cáo hoặc kết luận năng lực theo tuổi.

E có ba trọng tâm đã duyệt:
1. Tri thức và liên hệ phương pháp: đào sâu nền C, phát triển thuật toán/tư duy toán học/lập luận và giải quyết vấn đề.
2. Gia sư từ giải Nhất cấp Tỉnh đến HSG Quốc gia; nhóm chọn lọc chung định hướng/quyết tâm, kinh nghiệm đàn anh/đàn chị tạo môi trường và động lực.
3. Bài tập chuyên sâu từ đề thi thật/đề luyện thi, ưu tiên sớm contest CSAT và cơ hội giao lưu/cọ xát.

CSATOJ luyện/chấm bài; CSAT Portal theo dõi quá trình. Không tự tạo danh mục giáo trình/học phí E, tiêu chí thi tuyển, lịch contest, chỉ số API hoặc cam kết thành tích.

## Catalog khác chương trình và hình thức

| Khái niệm | Giá trị | Quy tắc |
|---|---|---|
| Khóa công khai | A/B/C/E/K | Lựa chọn tìm hiểu; không tự chuyển lớp người học |
| Mã chương trình lớp mới | A/B/C/E/K và AB/AC/BC/ABC nội bộ | Tạo/tìm bằng năm tag; tìm theo OR; revision/audit, PREVOI chỉ đọc lịch sử |
| Chương trình quản lý | basic/advanced/voi/custom | Gán qua thao tác có quyền, không tự map mã public |
| Hình thức | group/individual | Độc lập với chương trình |
| Scope Cơ bản hiện hành | A/B/A+B, mặc định A+B | Không tự suy học sinh đã thành thạo A khi chọn B |
| Phiên bản giáo án | template_id/version | Nháp/công bố, revision và lịch sử |

A/B lấy phần tương ứng basic, AB mặc định A+B; C lấy advanced C+D. AC/BC/ABC và K phối nguồn dùng custom với snapshot riêng; E dùng custom nhưng không gộp. PREVOI/voi chỉ phục vụ dữ liệu lịch sử, không E. Một lớp 1–1 vẫn có thể dùng basic/advanced với individual. Migration25 chỉ thêm phân loại cho lớp cũ, giữ tên/giáo án/giá/lịch sử; đổi phân loại có revision và audit không tự chuyển nội dung đã công bố.

## Selector, tag và đăng ký

Selector hỏi cấp học, mục tiêu, nền tảng tự mô tả, không phải bài kiểm tra. Mới bắt đầu → A; làm quen cú pháp → A/B; đã luyện bài → B/C; chưa rõ → xem lớp và trao đổi. Người đọc được chọn lớp khác; không tự chẩn đoán cần K hoặc đủ điều kiện E.

Form chỉ vai trò Phụ huynh/Học sinh; cấp học Tiểu học/THCS/THPT. Bỏ Sinh viên, Đại học, cấp học Trao đổi thêm, mục tiêu HSG Quốc gia. URL chỉ enum whitelist, không liên hệ/free text, không nhận course=AB. Alias basic/co-ban về tổng quan, hsgqg/voi/prevoi về đăng ký chung, không gán E.

Hashtag tổng quan:
- A: #NhậpMônC++ · #Lớp5Đến7 · #NềnTảngChuyênTin.
- B: #ThiĐấuCơBản · #SốHọcVàTìmKiếm · #HSGCấpPhường.
- C: #ThuậtToánNângCao · #HSGCấpTỉnh · #ChuyênTin.
- E/K không hashtag. Đây là nhãn định hướng, không thêm giáo trình/cam kết.

Đăng ký dùng mẫu 3 thẻ, facts ngay dưới tên và tag kiến thức; E/K chỉ tag định hướng đã duyệt. CTA lớp X dẫn tới `/enroll?course=X#details`, với X là lựa chọn mặc định trên form đăng ký. Form tư vấn ngay trên trang chi tiết lấy mặc định từ route của lớp. Người dùng có thể đổi lựa chọn. PublicConsultation đăng ký có validation/consent và gửi API trực tiếp; chỉ thông báo đã tiếp nhận sau lưu thành công. Học liệu giữ sao chép/liên hệ.

## Hợp đồng intake v2 trong mã

`lib/intake.ts` → `/api/consultations` → `submit_registration` (migration24, cần18). Schema strict, giữ lựa chọn khóa độc lập với mục tiêu; không tự map E sang HSGQG. Trạng thái và nghiệm thu ở [PROJECT_STATUS](PROJECT_STATUS.md).

| Trường | Giá trị/quy tắc |
|---|---|
| `schema_version`, `request_id` | 2 và UUID idempotency; gửi lại cùng nội dung giữ một đơn, đổi nội dung cùng ID bị từ chối |
| `role`, `name`, `phone`, `email` | parent/student; tên và số di động Việt Nam hợp lệ, email tùy chọn |
| `level`, `course` | primary/thcs/thpt; undecided/A/B/C/E/K; không nhận AB public |
| `goal` | undecided/beginner/thcs/specialist/province |
| `background` | undecided/none/syntax/independent; dữ liệu cũ thiếu không suy thành none |
| `school_year`, `message`, `source_path` | Nội dung giới hạn độ dài và route whitelist |
| `consent`, `website` | consent true; honeypot website phải rỗng (chỉ ở API, không lưu trong data) |

API kiểm tra Origin/content type/body/rate limit; chỉ nhận khi `CONSULTATIONS_ENABLED=true`. Sau migration 36, RPC lưu đơn đồng thời xếp hàng thông báo tới ba Gmail đã chốt; gửi sau phản hồi, không làm mất đơn khi lỗi email. Trước 36, intake 24/34 không tạo outbox. Admin đọc dữ liệu cũ/mới và đổi trạng thái có revision/audit. Không viết lại payload cũ hoặc suy rằng hồ sơ legacy thiếu consent đã đồng ý. Học liệu không gửi API trong phạm vi này. Xem [backend](BACKEND_COMPLETION.md) và [email Vercel](EMAIL_VERCEL_SETUP_20260914.md).

## Phối nội dung — quyết định 09/11

- Chỉ giữ hai nguồn giáo trình V2: basic chứa A01–A09/B01–B15; advanced chứa C01–D07. C gồm đủ 19 chủ đề C/D.
- Lớp gộp hỗ trợ A+B, A+C, B+C, A+B+C theo thứ tự nguồn. Số chủ đề tương ứng 24, 28, 34, 43 trước khi người phụ trách loại nội dung theo lớp.
- E không gộp; chờ bổ sung nội dung riêng. Phụ huynh tạm thấy “Đang cá nhân hoá lộ trình theo trình độ học viên.” Không suy E là PreVOI.
- K là kèm riêng, chọn một/nhiều nguồn A/B/C hoặc bỏ chọn tất cả để viết nội dung riêng. Có thể loại/khôi phục chặng, chủ đề và ghi mục tiêu riêng, giữ mã và thứ tự nguồn.
- Database tạo `source_snapshot` riêng trong giáo án lớp: toàn bộ nội dung, danh sách `sources` gồm mã phần/template ID/version 2. Không tạo thêm template chuẩn hoặc sửa template nguồn. `source_parts` ghi lựa chọn A/B/C theo thứ tự chuẩn.
- RPC tự dựng snapshot từ nguồn DB, bỏ qua snapshot giả do client gửi. Lần lưu sau cùng nguồn dùng lại snapshot đã lưu; thay nguồn tạo snapshot mới. Revision, nháp/công bố và learning_history giữ mọi lần thay đổi, actor và thời điểm. Nguồn cập nhật không tự thay lớp.
- Phụ huynh chỉ nhận snapshot đã công bố qua RPC. Bài đọc/luyện tập chỉ mở cho mã chủ đề thực sự thuộc bản phối đã công bố và chưa bị loại. Không lấy dữ liệu người học từ lớp khác.
- Hai V1 được xóa bằng migration 39 khi không còn tham chiếu, V2 giữ nguyên. Migration 40 bổ sung contract gộp và E/K. Trạng thái database, local và deployment được ghi riêng trong PROJECT_STATUS; không chạy lại migration 20 hoặc reset.

## Nguồn và kiểm chứng

Nguồn nội dung: chương trình trung tâm/JSON chuẩn, poster đã đối chiếu, quyết định trực tiếp chủ trung tâm. Dữ kiện và định hướng hiện hành bên trên thay phương án cũ E PreVOI; không dùng poster cũ để phục hồi tên/giá/giáo trình hết hiệu lực.

Thành tích gia sư gắn đúng cá nhân trong component đã duyệt, không suy rộng thành kết quả học viên. Thành tích học sinh theo [danh mục riêng](PUBLIC_ACHIEVEMENTS.md). Poster/Excel nguồn giữ nội bộ; chỉ asset tối ưu có quyền vào runtime.

Kiểm chứng catalog đúng năm mã, A9/B15/C19 và thứ tự; C công khai nhưng CD nội bộ nguyên vẹn; E tuyển riêng, không mục tiêu quốc gia tự gán. Query/alias/default course phải tương thích. No-JS có nội dung/liên hệ; form không báo gửi giả.

Nghiệm thu intake cần dữ liệu cũ/mới, consent/Origin, enum sai, idempotency, giới hạn tần suất, cờ tắt, trạng thái/revision admin và thông báo đơn mới theo migration 36. Khi triển khai K phối nguồn, thử quyền/source/version/trùng chủ đề/concurrency và nguồn cập nhật không đổi bản đã công bố. Trạng thái ghi [PROJECT_STATUS](PROJECT_STATUS.md), không coi mã local là đã vận hành production.
