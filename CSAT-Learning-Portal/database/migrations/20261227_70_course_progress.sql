BEGIN;
SET LOCAL lock_timeout='5s';
-- Only display names are shared. The pinned class catalog remains authoritative.
CREATE TABLE csat_internal.lesson_names(code text PRIMARY KEY,title text NOT NULL);
INSERT INTO csat_internal.lesson_names VALUES
 ('A1-khoa-2026-02-L01-TL','C++ đầu tiên: nhập xuất, biến và số nguyên'),
 ('A1-khoa-2026-02-L02-TL','Chia dư, chu kỳ và chữ số cố định'),
 ('A1-khoa-2026-02-L03-TL','Số thực, ép kiểu và độ chính xác'),
 ('A1-khoa-2026-02-L04-TL','Logic và rẽ nhánh từ đơn đến nhiều trường hợp'),
 ('A1-khoa-2026-02-L05-TL','Luyện rẽ nhánh: ưu tiên, ngưỡng và mô hình'),
 ('A1-khoa-2026-02-L06-TL','Tổng hợp 1: công thức, chữ số và điều kiện'),
 ('A1-khoa-2026-02-L07-TL','Vòng for: đếm, tổng, tích và lọc'),
 ('A1-khoa-2026-02-L08-TL','Vòng while và mô phỏng trạng thái'),
 ('A1-khoa-2026-02-L09-TL','Quay lại chữ số: độ dài thay đổi và số đảo'),
 ('A1-khoa-2026-02-L10-TL','Vòng lặp lồng và liệt kê phương án'),
 ('A1-khoa-2026-02-L11-TL','Luyện vòng lặp: chỉ số, bộ đếm và mô phỏng'),
 ('A1-khoa-2026-02-L12-TL','Hàm tham trị, cặp ước và Euclid'),
 ('A1-khoa-2026-02-L13-TL','Mảng một chiều: lưu, duyệt và vị trí'),
 ('A1-khoa-2026-02-L14-TL','Luyện mảng: điều kiện, cực trị và truy vấn'),
 ('A1-khoa-2026-02-L15-TL','Quay lại liệt kê: cặp và bộ ba trong mảng'),
 ('A1-khoa-2026-02-L16-TL','Biến đổi mảng và bảo toàn thứ tự'),
 ('A1-khoa-2026-02-L17-TL','Mảng hai chiều: hàng, cột, biên và chéo'),
 ('A1-khoa-2026-02-L18-TL','Ký tự, xâu và số rất dài'),
 ('A1-khoa-2026-02-L19-TL','Quay lại thống kê: tần suất và đánh dấu'),
 ('A1-khoa-2026-02-L20-TL','Quay lại mảng: khối, xoay, nén và trộn'),
 ('A1-khoa-2026-02-L21-TL','Xâu theo từ, trường dữ liệu và khối số'),
 ('A1-khoa-2026-02-L22-TL','Luyện xâu: so khớp, chuẩn hóa và định dạng'),
 ('A1-khoa-2026-02-L23-TL','Quay lại hàm: tham chiếu và nhiều kết quả'),
 ('A1-khoa-2026-02-L24-TL','Quay lại ma trận: tọa độ, biến đổi và hình con'),
 ('A1-khoa-2026-02-L25-TL','Tổng hợp cuối khóa: tự chọn cách giải'),
 ('A2-khoa-2026-01-L01-TL','Làm quen C++: xuất dữ liệu, biến và nhập lại'),
 ('A2-khoa-2026-01-L01C-TL','Tính toán số nguyên: cộng, trừ, nhân và ngoặc'),
 ('A2-khoa-2026-01-L02-TL','Chia nguyên, phần dư và chia nhóm'),
 ('A2-khoa-2026-01-L04-TL','Số thực: chia đúng và định dạng kết quả'),
 ('A2-khoa-2026-01-L03-TL','Luyện công thức: đọc đề, đơn vị và miền kết quả'),
 ('A2-khoa-2026-01-L05-TL','Tách và ghép chữ số cố định'),
 ('A2-khoa-2026-01-L06-TL','Biểu thức so sánh và logic'),
 ('A2-khoa-2026-01-L07-TL','Rẽ nhánh và ưu tiên trường hợp'),
 ('A2-khoa-2026-01-L07P-TL','Luyện rẽ nhánh: thiếu dữ liệu, nhiều mốc và trường hợp biên'),
 ('A2-khoa-2026-01-L08-TL','Tổng hợp biểu thức, chữ số và rẽ nhánh'),
 ('A2-khoa-2026-01-L09-TL','Vòng for: số lượt và bộ tích lũy'),
 ('A2-khoa-2026-01-L10-TL','Luyện for: tổng, đếm và dữ liệu lần lượt'),
 ('A2-khoa-2026-01-L11-TL','Vòng while và điều kiện dừng'),
 ('A2-khoa-2026-01-L11P-TL','Luyện while: điều kiện dừng và thứ tự cập nhật'),
 ('A2-khoa-2026-01-L12-TL','Quay lại chữ số: độ dài thay đổi'),
 ('A2-khoa-2026-01-L13-TL','Quay lại rẽ nhánh: quét có trạng thái'),
 ('A2-khoa-2026-01-L14-TL','Vòng lặp lồng và số phép thử'),
 ('A2-khoa-2026-01-L15-TL','Hàm tham trị và phân rã chương trình'),
 ('A2-khoa-2026-01-L16-TL','Quay lại vòng lặp: hàm ước và nguyên tố'),
 ('A2-khoa-2026-01-L16G-TL','Quay lại hàm: Euclid và kiểm tra chính phương'),
 ('A2-khoa-2026-01-L17-TL','Mảng một chiều và quét dữ liệu'),
 ('A2-khoa-2026-01-L18-TL','Luyện mảng: điều kiện và vị trí'),
 ('A2-khoa-2026-01-L18P1-TL','Luyện mảng một chiều 2: quét có điều kiện và dùng hàm'),
 ('A2-khoa-2026-01-L18P2-TL','Luyện mảng một chiều 3: dùng lại dữ liệu, truy vấn và mô phỏng'),
 ('A2-khoa-2026-01-L19-TL','Chèn, xóa và dựng mảng kết quả'),
 ('A2-khoa-2026-01-L19F-TL','Mảng đếm/tần suất cơ bản: hướng dẫn và luyện tập'),
 ('A2-khoa-2026-01-L20-TL','Mảng hai chiều và thống kê bảng'),
 ('A2-khoa-2026-01-L20S-TL','Xâu cơ bản: đọc dòng, chỉ số và duyệt ký tự'),
 ('A2-khoa-2026-01-L21-TL','Quay lại ký tự: ASCII, chữ số và đổi hoa thường'),
 ('A2-khoa-2026-01-L21P-TL','Luyện xâu 1: duyệt, lọc và dựng kết quả'),
 ('A2-khoa-2026-01-L22-TL','Tổng hợp quét mảng, bảng và xâu'),
 ('A2-khoa-2026-01-L23-TL','Quay lại vòng lặp: cặp và bộ ba trong mảng'),
 ('A2-khoa-2026-01-L24-TL','Quay lại mảng đếm: ký tự và thống kê mở rộng'),
 ('A2-khoa-2026-01-L25-TL','Từ và trường dữ liệu: tách, chuẩn hóa và trích đoạn'),
 ('A2-khoa-2026-01-L26-TL','Luyện xâu: chuẩn hóa và so khớp'),
 ('A2-khoa-2026-01-L26P-TL','Luyện xâu 2: tách từ, giải mã và bản ghi'),
 ('A2-khoa-2026-01-L27-TL','Quay lại mảng: đoạn, khối và hai dãy tăng'),
 ('A2-khoa-2026-01-L28-TL','Quay lại xâu: luồng bản ghi và dựng kết quả'),
 ('A2-khoa-2026-01-L29-TL','Quay lại hàm: tham chiếu và nhiều kết quả'),
 ('A2-khoa-2026-01-L30-TL','Quay lại ma trận: tọa độ, cửa sổ và truy vấn'),
 ('A2-khoa-2026-01-L31-TL','Tổng hợp mô phỏng và biến đổi dữ liệu'),
 ('A2-khoa-2026-01-L32-TL','Tổng kết Rank A và chuẩn bị Rank B'),
 ('B2-khoa-2026-01-L01-TL','Đầu vào Rank B và mô hình vét cạn'),
 ('B2-khoa-2026-01-L02-TL','Vét cạn có điều kiện và chống đếm trùng'),
 ('B2-khoa-2026-01-L03-TL','Vector từ thao tác nhỏ'),
 ('B2-khoa-2026-01-L04-TL','Mảng tần suất và miền giá trị'),
 ('B2-khoa-2026-01-L05-TL','Luyện vét cạn và thống kê'),
 ('B2-khoa-2026-01-L06-TL','Số chính phương và cận nguyên'),
 ('B2-khoa-2026-01-L07-TL','Pair: giữ các dữ liệu đi cùng nhau'),
 ('B2-khoa-2026-01-L08-TL','Quay lại đếm cặp bằng tần suất'),
 ('B2-khoa-2026-01-L09-TL','Quay lại vector: lọc ổn định'),
 ('B2-khoa-2026-01-L10-TL','Tổng hợp 1: miền duyệt, nhóm đếm và chứng cứ'),
 ('B2-khoa-2026-01-L11-TL','Số nguyên tố bằng ước thử'),
 ('B2-khoa-2026-01-L12-TL','Euclid, ƯCLN và BCNN'),
 ('B2-khoa-2026-01-L13-TL','Sắp xếp cơ bản và bất biến'),
 ('B2-khoa-2026-01-L14-TL','Quay lại ước thử: cặp ước và tổng ước'),
 ('B2-khoa-2026-01-L15-TL','std::sort trên số và pair'),
 ('B2-khoa-2026-01-L16-TL','Sàng nguyên tố cho nhiều truy vấn'),
 ('B2-khoa-2026-01-L17-TL','Xâu: tách từ bằng trạng thái'),
 ('B2-khoa-2026-01-L18-TL','Luyện số học: chọn ước thử, sàng hay Euclid'),
 ('B2-khoa-2026-01-L19-TL','Phân tích thừa số nguyên tố'),
 ('B2-khoa-2026-01-L20-TL','Tổng hợp 2: số học và dữ liệu có thứ tự'),
 ('B2-khoa-2026-01-L21-TL','Modulo: phép toán và hợp đồng miền số'),
 ('B2-khoa-2026-01-L22-TL','Quay lại chính phương bằng số mũ'),
 ('B2-khoa-2026-01-L23-TL','Struct: mô hình bản ghi'),
 ('B2-khoa-2026-01-L24-TL','Quay lại thừa số: số ước và tổng ước'),
 ('B2-khoa-2026-01-L25-TL','Lũy thừa nhanh lặp'),
 ('B2-khoa-2026-01-L26-TL','Map từ tra cứu đến cập nhật'),
 ('B2-khoa-2026-01-L27-TL','Quay lại xâu: chuẩn hóa có hợp đồng'),
 ('B2-khoa-2026-01-L28-TL','Luyện modulo và biểu diễn số'),
 ('B2-khoa-2026-01-L29-TL','Legendre: số mũ nguyên tố trong giai thừa'),
 ('B2-khoa-2026-01-L30-TL','Tổng hợp 3: công thức, modulo và khóa dữ liệu'),
 ('B2-khoa-2026-01-L31-TL','Quay lại sắp xếp: comparator nhiều khóa'),
 ('B2-khoa-2026-01-L32-TL','Tìm kiếm nhị phân trên mảng đã sắp'),
 ('B2-khoa-2026-01-L33-TL','Quay lại map: tần suất khóa xâu'),
 ('B2-khoa-2026-01-L34-TL','Quay lại Legendre: cơ số hợp số'),
 ('B2-khoa-2026-01-L35-TL','Quay lại vector: chèn, xóa và tính lại vị trí'),
 ('B2-khoa-2026-01-L36-TL','Luyện sắp xếp và tìm kiếm'),
 ('B2-khoa-2026-01-L37-TL','Đổi hệ cơ số và đọc chữ số'),
 ('B2-khoa-2026-01-L38-TL','Quay lại nhị phân: tìm hai biên'),
 ('B2-khoa-2026-01-L39-TL','Đối xứng xâu và khái niệm xâu con'),
 ('B2-khoa-2026-01-L40-TL','Tổng hợp 4: tra cứu và văn bản'),
 ('B2-khoa-2026-01-L41-TL','Quay lại sàng: bảng ước nguyên tố nhỏ nhất'),
 ('B2-khoa-2026-01-L42-TL','Quay lại tìm biên: đếm trong khoảng giá trị'),
 ('B2-khoa-2026-01-L43-TL','Quay lại modulo: nhân an toàn bằng nhân đôi'),
 ('B2-khoa-2026-01-L44-TL','Quay lại đối xứng: mở rộng tâm'),
 ('B2-khoa-2026-01-L45-TL','Luyện tìm biên và đối xứng'),
 ('B2-khoa-2026-01-L46-TL','Quay lại thống kê: số lượng và trọng số'),
 ('B2-khoa-2026-01-L47-TL','Quay lại tách từ: đọc số có dấu an toàn'),
 ('B2-khoa-2026-01-L48-TL','Quay lại thừa số: nhiều truy vấn GCD/LCM'),
 ('B2-khoa-2026-01-L49-TL','Tổng hợp 5: số học đủ điều kiện'),
 ('B2-khoa-2026-01-L50-TL','Tổng hợp 6: bản ghi và văn bản'),
 ('B2-khoa-2026-01-L51-TL','Quay lại vét cạn: cố định một phía, tìm biên phía còn lại'),
 ('B2-khoa-2026-01-L52-TL','Quay lại đối xứng: chọn tối ưu và trả chứng cứ'),
 ('B2-khoa-2026-01-L53-TL','Luyện số học tầm trung và kiểm tra giới hạn'),
 ('B2-khoa-2026-01-L54-TL','Luyện dữ liệu có thứ tự và đếm cặp'),
 ('B2-khoa-2026-01-L55-TL','Tổng hợp: số học trong tập bản ghi'),
 ('B2-khoa-2026-01-L56-TL','Tổng hợp: văn bản, đối xứng và tra cứu'),
 ('B2-khoa-2026-01-L57-TL','Củng cố nền phụ thuộc trước thi thử'),
 ('B2-khoa-2026-01-L58-TL','Thi thử 1: tự chọn công cụ'),
 ('B2-khoa-2026-01-L59-TL','Chữa thi thử và xác nhận lại nền'),
 ('B2-khoa-2026-01-L60-TL','Tổng kết Rank B: chọn công cụ và giải thích cách làm'),
 ('C1-khoa-2026-01-L01-TL','Kiểm tra đầu vào và ước lượng độ phức tạp'),
 ('C1-khoa-2026-01-L02-TL','Vector, pair và giữ chỉ số gốc'),
 ('C1-khoa-2026-01-L03-TL','Cộng dồn một chiều'),
 ('C1-khoa-2026-01-L04-TL','Prefix có trọng số và kiểm tra kiểu số'),
 ('C1-khoa-2026-01-L05-TL','Mảng hiệu một chiều'),
 ('C1-khoa-2026-01-L06-TL','Phân biệt tổng đoạn và cập nhật đoạn'),
 ('C1-khoa-2026-01-L07-TL','Cộng dồn hai chiều'),
 ('C1-khoa-2026-01-L08-TL','Mảng hiệu hai chiều và luyện tiền xử lý trên bảng'),
 ('C1-khoa-2026-01-L09-TL','Hai con trỏ trên hai dãy đã sắp'),
 ('C1-khoa-2026-01-L10-TL','Hai đầu và ghép cặp theo tổng'),
 ('C1-khoa-2026-01-L13-TL','Nén tọa độ bằng sort và unique'),
 ('C1-khoa-2026-01-L14-TL','Cửa sổ cố định và điều kiện đơn điệu'),
 ('C1-khoa-2026-01-L15-TL','Luyện tổng hợp mảng và tiền xử lý'),
 ('C1-khoa-2026-01-L17-TL','Map: tần suất và trạng thái theo khóa'),
 ('C1-khoa-2026-01-L18-TL','Cửa sổ có điều kiện tần suất'),
 ('C1-khoa-2026-01-L19-TL','Set và multiset có thứ tự'),
 ('C1-khoa-2026-01-L20-TL','Đếm trạng thái: cặp và tổng đoạn'),
 ('C1-khoa-2026-01-L21-TL','Giá trị lặp và mã hóa trạng thái'),
 ('C1-khoa-2026-01-L22-TL','Bảng băm và trạng thái theo khóa'),
 ('C1-khoa-2026-01-L23-TL','Đếm đoạn và cập nhật tần suất'),
 ('C1-khoa-2026-01-L24-TL','Tổng kết mảng, tần suất và đoạn liên tiếp'),
 ('C1-khoa-2026-01-L31-TL','Đệ quy: hợp đồng và cấu trúc phân cấp'),
 ('C1-khoa-2026-01-L25-TL','Stack và mô phỏng trạng thái lồng nhau'),
 ('C1-khoa-2026-01-L26-TL','Queue và xử lý theo thứ tự đến'),
 ('C1-khoa-2026-01-L27-TL','Stack đơn điệu và lựa chọn có bất biến'),
 ('C1-khoa-2026-01-L28-TL','Deque và cực trị cửa sổ'),
 ('C1-khoa-2026-01-L29-TL','Priority queue và lấy phần tử ưu tiên'),
 ('C1-khoa-2026-01-L33-TL','Chia để trị và merge sort'),
 ('C1-khoa-2026-01-L34-TL','Đếm khi merge và tổng hợp biểu diễn'),
 ('C1-khoa-2026-01-L37-TL','Quay lui sinh dãy nhị phân'),
 ('C1-khoa-2026-01-L38-TL','Sinh tổ hợp bằng chỉ số tăng'),
 ('C1-khoa-2026-01-L39-TL','Hoán vị và phần tử lặp'),
 ('C1-khoa-2026-01-L41-TL','Quay lui có ràng buộc từng bước'),
 ('C1-khoa-2026-01-L42-TL','Quân hậu và ràng buộc trên bảng'),
 ('C1-khoa-2026-01-L43-TL','Quay lui đường đi và trạng thái hành trình'),
 ('C1-khoa-2026-01-L44-TL','Cận đơn giản cho bài toán tối ưu quay lui'),
 ('C1-khoa-2026-01-L45-TL','Luyện kiểm tra ràng buộc và đếm đủ nghiệm'),
 ('C1-khoa-2026-01-L46-TL','Quay lui trở lại: bảo đảm và chuẩn hóa cấu hình'),
 ('C1-khoa-2026-01-L48-TL','Kiểm tra giữa khóa và chữa theo bằng chứng'),
 ('C1-khoa-2026-01-L49-TL','Tham lam trở lại: chứng minh và phản ví dụ'),
 ('C1-khoa-2026-01-L50-TL','Chọn hoạt động trở lại và bao phủ đoạn'),
 ('C1-khoa-2026-01-L51-TL','Ghép tối ưu và thứ tự sắp xếp'),
 ('C1-khoa-2026-01-L52-TL','Tham lam với heap: đổi lựa chọn và quét hạn'),
 ('C1-khoa-2026-01-L53-TL','Chặt nhị phân trên đáp án'),
 ('C1-khoa-2026-01-L55-TL','Chặt đáp án trở lại: phân đoạn và check có cấu trúc'),
 ('C1-khoa-2026-01-L56-TL','Khoảng cách trở lại: chọn vị trí và miền khả thi'),
 ('C1-khoa-2026-01-L57-TL','Độ chính xác số học và tìm theo thứ hạng'),
 ('C1-khoa-2026-01-L60-TL','Tổng kết lựa chọn chiến lược tối ưu'),
 ('C1-khoa-2026-01-L61-TL','Hash số và đối chiếu tĩnh chính xác'),
 ('C1-khoa-2026-01-L62-TL','Khóa nội dung trở lại: nhóm và cửa sổ'),
 ('C1-khoa-2026-01-L63-TL','Đọc ngược, dịch vòng và chu kỳ xâu'),
 ('C1-khoa-2026-01-L65-TL','DP nhập môn: trạng thái, đếm và tối ưu'),
 ('C1-khoa-2026-01-L70-TL','DP lưới: hướng đi, trạm và điểm dừng'),
 ('C1-khoa-2026-01-L67-TL','DP tối ưu: truy vết và các nghiệm đồng hạng'),
 ('C1-khoa-2026-01-L68-TL','DP đoạn liên tiếp và trạng thái ở biên'),
 ('C1-khoa-2026-01-L72-TL','Tổng hợp hash và DP: tự chọn mô hình'),
 ('C1-khoa-2026-01-L73-TL','Cái túi 0/1: lớp vật, chiều duyệt và trục trạng thái'),
 ('C1-khoa-2026-01-L76-TL','Số lượng vật: vô hạn, tồn kho và chia gói'),
 ('C1-khoa-2026-01-L77-TL','Tập con theo tổng và chia hai nhóm'),
 ('C1-khoa-2026-01-L78-TL','Đổi tiền: số lượng, thứ tự và phí mở loại'),
 ('C1-khoa-2026-01-L79-TL','Tổng hợp: nguồn hàng, tập chọn và cấu hình'),
 ('C1-khoa-2026-01-L80-TL','Dãy con theo điểm cuối: độ dài, lợi ích và hai phía'),
 ('C1-khoa-2026-01-L81-TL','LIS: mảng đuôi, truy vết và chuỗi hai chiều'),
 ('C1-khoa-2026-01-L84-TL','Tổng hợp cái túi, tập chọn và LIS'),
 ('C1-khoa-2026-01-L85-TL','Dãy chung: hai tiền tố, nhân chứng và mô hình đếm'),
 ('C1-khoa-2026-01-L87-TL','Hai tiền tố trở lại: sửa và ghép thứ tự'),
 ('C1-khoa-2026-01-L89-TL','Trạng thái hữu hạn: nhiều tài nguyên và lịch sử ngắn'),
 ('C1-khoa-2026-01-L90-TL','DP trên tiền tố: chọn vị trí và chia mẻ'),
 ('C1-khoa-2026-01-L92-TL','Lưới trở lại: tài nguyên, hướng và năng lượng ngược'),
 ('C1-khoa-2026-01-L93-TL','DP xâu: đoạn cuối, đoạn chung và đối xứng'),
 ('C1-khoa-2026-01-L96-TL','Tổng kết C1: tự chọn mô hình và chứng minh');

CREATE TABLE csat_internal.lesson_sources(
 sid uuid REFERENCES public.sessions(session_id) ON DELETE CASCADE, contest bigint, category text, source text NOT NULL,
 PRIMARY KEY(sid,contest,category)
);
CREATE TABLE csat_internal.course_events(
 seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 course uuid NOT NULL REFERENCES csat_internal.class_courses ON DELETE CASCADE,
 target text NOT NULL, action text NOT NULL, payload jsonb NOT NULL,
 actor uuid NOT NULL, stamp timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX course_event_latest ON csat_internal.course_events(course,target,seq DESC);
REVOKE ALL ON csat_internal.course_events,csat_internal.lesson_names,csat_internal.lesson_sources FROM PUBLIC,anon,authenticated,service_role;
ALTER TABLE csat_internal.course_events ENABLE ROW LEVEL SECURITY;

-- An assignment is live only while the exact OJ group and session still exist.
CREATE FUNCTION csat_internal.course_state(h csat_internal.class_courses) RETURNS jsonb
LANGUAGE sql STABLE SET search_path='' AS $$
WITH ev AS MATERIALIZED (
 SELECT DISTINCT ON(target) * FROM csat_internal.course_events WHERE course=h.id ORDER BY target,seq DESC
), catalog AS MATERIALIZED (
 SELECT x->>'classwork' AS key,x->>'homework' AS hw,x->>'module' AS module,
  (x->>'number')::int AS num,n.title,ord
 FROM jsonb_array_elements(h.catalog->'lessons') WITH ORDINALITY l(x,ord)
 LEFT JOIN csat_internal.lesson_names n ON n.code=x->>'classwork'
), actual AS MATERIALIZED (
 SELECT s.session_id sid,s.date,s.start_time,s.end_time,
   (s.status='completed' AND s.date+s.end_time<=now() AT TIME ZONE 'Asia/Ho_Chi_Minh') completed,
   extract(epoch FROM s.end_time-s.start_time)/60 mins,e.payload AS mark,e.actor,e.stamp
 FROM public.sessions s LEFT JOIN ev e ON e.target='s:'||s.session_id
 WHERE s.class_id=h.class_id AND s.date>=h.started AND s.status<>'cancelled'
 AND NOT EXISTS(SELECT FROM csat_internal.class_courses prev WHERE prev.class_id=h.class_id
   AND prev.closed IS NOT NULL AND prev.snapshot->'sessions' ? s.session_id::text)
), links AS (
 SELECT a.sid,g.contest_id::text contest,g.category,k.key
 FROM actual a JOIN csat_internal.oj_contest_groups g ON g.session_id=a.sid
 LEFT JOIN csat_internal.lesson_sources src ON src.sid=a.sid AND src.contest=g.contest_id AND src.category=g.category
 LEFT JOIN ev e ON e.target='m:'||a.sid||':'||g.contest_id||':'||g.category
 LEFT JOIN catalog k ON coalesce(e.payload->>'key',src.source) IN (k.key,k.hw)
 WHERE g.category IN ('classwork','homework')
), taught AS (
 SELECT a.sid,a.date,a.start_time,k.key,t.value AS state
 FROM actual a CROSS JOIN LATERAL jsonb_each_text(coalesce(a.mark->'items','{}')) t JOIN catalog k ON k.key=t.key
 WHERE a.completed
), items AS MATERIALIZED (
 SELECT k.*,w.payload->>'reason' reason,
 CASE WHEN w.action='approve' THEN 'waived' WHEN w.action='skip' THEN 'pending'
  WHEN EXISTS(SELECT FROM taught t WHERE t.key=k.key AND t.state='done') THEN 'done'
  WHEN EXISTS(SELECT FROM taught t WHERE t.key=k.key) THEN 'started' ELSE 'new' END AS state,
 ARRAY(SELECT DISTINCT sid FROM links l WHERE l.key=k.key) assigned,
 ARRAY(SELECT sid FROM taught t WHERE t.key=k.key ORDER BY date,start_time) sessions
 FROM catalog k LEFT JOIN ev w ON w.target='w:'||k.key
), totals AS (
 SELECT count(*) n,count(*) FILTER(WHERE state='done') d,count(*) FILTER(WHERE state='pending') pending,
 count(*) FILTER(WHERE state='waived') waived FROM items
), usage AS (
 SELECT count(*) FILTER(WHERE mark IS NULL) missing,
 coalesce((SELECT (payload->>'minutes')::int FROM ev WHERE target='standard'),
  CASE WHEN min(mins)=max(mins) THEN min(mins) END) standard
 FROM actual WHERE completed AND mark->>'mode' IS DISTINCT FROM 'outside'
), first_done AS (
 SELECT DISTINCT ON(t.key) t.key,t.sid FROM taught t WHERE t.state='done' ORDER BY t.key,t.date,t.start_time,t.sid
), series AS (
 SELECT a.sid,a.date,a.start_time,
 sum((SELECT count(*) FROM first_done f WHERE f.sid=a.sid)) OVER win AS earned,
 sum(a.mins) OVER win AS minutes
 FROM actual a WHERE completed AND mark->>'mode' IN ('teach','review')
 WINDOW win AS (ORDER BY a.date,a.start_time,a.sid)
), bands AS (
 SELECT s.*,CASE WHEN earned*u.standard<minutes*0.85 THEN 'slow'
 WHEN earned*u.standard>minutes*1.15 THEN 'fast' ELSE 'normal' END band
 FROM series s CROSS JOIN usage u WHERE u.standard>0 AND minutes>=4*u.standard
), stable AS (
 SELECT *,lag(band) OVER(ORDER BY date,start_time,sid) prev,row_number() OVER(ORDER BY date,start_time,sid) rn FROM bands
), report AS (
 SELECT t.*,u.*,CASE WHEN n>waived AND d=n-waived THEN 100 WHEN n>waived THEN least(99.9,round(100.0*d/(n-waived),1)) END percent,
 CASE WHEN missing=0 THEN (SELECT band FROM stable WHERE rn=1 OR prev=band ORDER BY rn DESC LIMIT 1) END pace,
 (SELECT payload->>'choice' FROM ev WHERE target='proposal' AND seq>coalesce((SELECT max(seq) FROM ev WHERE target='phase'),0)) proposal,
 (SELECT action FROM ev WHERE target='phase') phase,
 (SELECT (payload->>'minutes')::int FROM ev WHERE target='standard') configured
 FROM totals t CROSS JOIN usage u
)
SELECT jsonb_build_object(
 'id',h.id,'code',h.code,'revision',coalesce((SELECT max(seq) FROM ev),0),'updated',(SELECT max(stamp) FROM ev),
 'stats', (SELECT to_jsonb(r)||jsonb_build_object('pace',CASE WHEN phase='review' THEN NULL ELSE pace END) FROM report r),
 'items',coalesce((SELECT jsonb_agg(to_jsonb(i)-'ord' ORDER BY ord) FROM items i),'[]'),
 'sessions',coalesce((SELECT jsonb_agg(jsonb_build_object('id',a.sid,'date',a.date,'start',left(a.start_time::text,5),
  'end',left(a.end_time::text,5),'completed',a.completed,'mark',a.mark,'links',
  coalesce((SELECT jsonb_agg(to_jsonb(l)-'sid' ORDER BY contest,category) FROM links l WHERE l.sid=a.sid),'[]'))
  ORDER BY date DESC,start_time DESC) FROM actual a),'[]'))
$$;
REVOKE ALL ON FUNCTION csat_internal.course_state(csat_internal.class_courses) FROM PUBLIC;

-- Store a frozen report on transition, independent of later attendance or catalog changes.
CREATE FUNCTION csat_internal.freeze_course() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF NEW.closed IS NOT NULL AND OLD.closed IS NULL THEN
  NEW.snapshot:=NEW.snapshot||jsonb_build_object('tracking',csat_internal.course_state(OLD));
 ELSIF NEW.code IS DISTINCT FROM OLD.code AND EXISTS(SELECT FROM csat_internal.course_events WHERE course=OLD.id) THEN
  RAISE EXCEPTION 'Khóa đã ghi tiến độ. Hãy mở khóa tiếp theo để giữ lịch sử.' USING ERRCODE='22023';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER freeze_course BEFORE UPDATE ON csat_internal.class_courses FOR EACH ROW EXECUTE FUNCTION csat_internal.freeze_course();

CREATE FUNCTION public.course_progress(p_class uuid,p_input jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 h csat_internal.class_courses; c public.classes; admin boolean:=public.is_admin() IS TRUE; lead_teacher boolean;
 op text:=p_input->>'action'; sid uuid:=(p_input->>'sid')::uuid; cover boolean:=false;
 doc jsonb; stats jsonb; slot jsonb; row_data jsonb; dest text; body jsonb:='{}';
 k text:=p_input->>'key'; why text:=btrim(coalesce(p_input->>'reason',''));
 choice text:=p_input->>'choice'; mode text:=p_input->>'mode'; work jsonb:=p_input->'items';
BEGIN
 SELECT * INTO c FROM public.classes WHERE class_id=p_class FOR UPDATE;
 lead_teacher:=public.is_current_class_tutor(p_class) IS TRUE AND c.status='active';
 IF NOT admin AND NOT lead_teacher AND sid IS NOT NULL AND public.current_tutor_id() IS NOT NULL
   AND to_regclass('csat_internal.cover') IS NOT NULL AND c.status='active' THEN
  EXECUTE 'SELECT EXISTS(SELECT FROM csat_internal.cover x JOIN public.sessions s ON s.session_id=x.sid
    WHERE x.sid=$1 AND x.tutor=$2 AND s.tutor_id_snapshot=x.tutor AND s.class_id=$3 AND s.date=(now() AT TIME ZONE ''Asia/Ho_Chi_Minh'')::date)'
    INTO cover USING sid,public.current_tutor_id(),p_class;
 END IF;
 IF NOT admin AND NOT lead_teacher AND NOT cover THEN RAISE EXCEPTION 'Không có quyền phụ trách lớp.' USING ERRCODE='42501'; END IF;
 SELECT * INTO h FROM csat_internal.class_courses WHERE class_id=p_class AND closed IS NULL;
 IF h.id IS NULL THEN
  IF op='read' THEN RETURN NULL; END IF;
  RAISE EXCEPTION 'Khóa đã đóng. Hãy tải lại.' USING ERRCODE='40001';
 END IF;
 doc:=csat_internal.course_state(h);
 stats:=doc->'stats';
 SELECT x INTO slot FROM jsonb_array_elements(doc->'sessions') x WHERE x->>'id'=sid::text;
 SELECT x INTO row_data FROM jsonb_array_elements(doc->'items') x WHERE x->>'key'=k;
 IF cover AND (slot IS NULL OR coalesce(op,'') NOT IN ('read','record')) THEN RAISE EXCEPTION 'Chỉ được ghi buổi dạy thay.' USING ERRCODE='42501'; END IF;
 IF op='read' THEN
  IF cover THEN RETURN doc||jsonb_build_object('limited',true,'sessions',jsonb_build_array(slot-'links'||jsonb_build_object('links','[]'::jsonb)),
   'items',(SELECT jsonb_agg((x-'reason')||jsonb_build_object('assigned','[]'::jsonb,'sessions','[]'::jsonb)) FROM jsonb_array_elements(doc->'items') x)); END IF;
  RETURN doc||jsonb_build_object('admin',admin,'log',coalesce((SELECT jsonb_agg(to_jsonb(l) ORDER BY seq DESC) FROM
   (SELECT seq,action,target,actor,stamp,payload FROM csat_internal.course_events WHERE course=h.id ORDER BY seq DESC LIMIT 50) l),'[]'));
 END IF;
 IF c.status<>'active' OR p_input->>'course' IS DISTINCT FROM h.id::text OR p_input->>'revision' IS DISTINCT FROM doc->>'revision' THEN
  RAISE EXCEPTION 'Khóa vừa thay đổi. Hãy tải lại.' USING ERRCODE='40001';
 END IF;
 IF length(why)>500 THEN RAISE EXCEPTION 'Lý do tối đa 500 ký tự.' USING ERRCODE='22023'; END IF;
 IF stats->>'phase'='review' AND op NOT IN ('resume','proposal','finish') AND NOT (op='record' AND mode='review' AND slot->>'mark' IS NULL) THEN
  RAISE EXCEPTION 'Đang ôn tập. Cần mở lại khóa trước khi sửa tiến độ.' USING ERRCODE='22023';
 END IF;
 CASE
 WHEN op='record' THEN
  IF slot IS NULL OR slot->>'completed' IS DISTINCT FROM 'true' OR coalesce(mode,'') NOT IN ('teach','review','outside')
   OR jsonb_typeof(work) IS DISTINCT FROM 'object' OR (mode='teach')<>(work<>'{}'::jsonb)
   OR EXISTS(SELECT FROM jsonb_each_text(work) t WHERE coalesce(t.value,'') NOT IN ('started','done') OR NOT EXISTS(
    SELECT FROM jsonb_array_elements(doc->'items') x WHERE x->>'key'=t.key AND x->>'state' NOT IN ('waived','pending'))) THEN
    RAISE EXCEPTION 'Kiểm tra lại buổi đã dạy và nội dung được chọn.' USING ERRCODE='22023';
  END IF;
  IF (mode='outside' OR slot->>'mark' IS NOT NULL) AND why='' THEN RAISE EXCEPTION 'Ghi lý do điều chỉnh.' USING ERRCODE='22023'; END IF;
  dest:='s:'||sid;body:=jsonb_build_object('items',work,'mode',mode);
 WHEN op='map' THEN
  IF (row_data IS NULL AND k IS DISTINCT FROM '') OR NOT EXISTS(SELECT FROM jsonb_array_elements(slot->'links') l
   WHERE l->>'contest'=p_input->>'contest' AND l->>'category'=p_input->>'category') THEN
    RAISE EXCEPTION 'Liên kết contest không còn hợp lệ.' USING ERRCODE='22023';
  END IF;
  dest:='m:'||sid||':'||(p_input->>'contest')||':'||(p_input->>'category');body:=jsonb_build_object('key',k);
 WHEN op IN ('skip','approve','reject','reopen') THEN
  IF op<>'skip' AND NOT admin THEN RAISE EXCEPTION 'Cần quyền quản trị.' USING ERRCODE='42501'; END IF;
  IF row_data IS NULL OR why='' OR NOT (CASE op WHEN 'skip' THEN row_data->>'state' IN ('new','started')
    WHEN 'reopen' THEN row_data->>'state'='waived' ELSE row_data->>'state'='pending' END) THEN
   RAISE EXCEPTION 'Kiểm tra lý do và trạng thái buổi mẫu.' USING ERRCODE='22023';
  END IF;
  IF op='approve' AND (stats->>'n')::int-(stats->>'waived')::int<=1 THEN
   RAISE EXCEPTION 'Không thể miễn toàn bộ chương trình.' USING ERRCODE='22023';
  END IF;
  dest:='w:'||k;
 WHEN op='standard' THEN
  IF NOT admin OR coalesce(p_input->>'minutes','') !~ '^[1-9][0-9]{0,2}$' THEN RAISE EXCEPTION 'Admin chọn thời lượng chuẩn từ 1 đến 999 phút.' USING ERRCODE='22023'; END IF;
  dest:='standard';body:=jsonb_build_object('minutes',(p_input->>'minutes')::int);
 WHEN op IN ('proposal','review','resume','finish') THEN
  IF op<>'proposal' AND NOT admin THEN RAISE EXCEPTION 'Cần quyền quản trị.' USING ERRCODE='42501'; END IF;
  IF op='resume' THEN
   IF stats->>'phase' IS DISTINCT FROM 'review' OR why='' THEN RAISE EXCEPTION 'Cần lý do mở lại khóa ôn tập.' USING ERRCODE='22023'; END IF;
  ELSIF stats->>'percent' IS NULL OR (stats->>'percent')::numeric<>100 OR stats->>'pending'<>'0' OR stats->>'missing'<>'0' THEN
    RAISE EXCEPTION 'Khóa chưa hoàn tất hoặc còn buổi chưa chốt.' USING ERRCODE='22023';
  END IF;
  IF op='proposal' THEN
   IF coalesce(choice,'') NOT IN ('review','finish','next') THEN RAISE EXCEPTION 'Chọn hướng tiếp theo.' USING ERRCODE='22023'; END IF;
   dest:='proposal';body:=jsonb_build_object('choice',choice);
  ELSE
   IF op='finish' AND length(why) BETWEEN 1 AND 4 THEN RAISE EXCEPTION 'Ghi lý do từ 5 ký tự.' USING ERRCODE='22023'; END IF;
   dest:='phase';
  END IF;
 ELSE RAISE EXCEPTION 'Thao tác không hợp lệ.' USING ERRCODE='22023';
 END CASE;
 INSERT INTO csat_internal.course_events(course,target,action,payload,actor) VALUES(h.id,dest,op,body||jsonb_build_object('reason',why),auth.uid());
 IF op='finish' THEN
  PERFORM public.class_course(p_class,jsonb_build_object('action','finish','revision',c.program_revision,'type',c.class_type,'code',h.code,'reason',coalesce(nullif(why,''),'Hoàn thành khóa học')));
  RETURN NULL;
 END IF;
 RETURN public.course_progress(p_class,jsonb_build_object('action','read','sid',sid));
END $$;
REVOKE ALL ON FUNCTION public.course_progress(uuid,jsonb) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.course_progress(uuid,jsonb) TO authenticated;

-- Reuse the same close, snapshot and reset transaction for finish and promotion.
DO $$
DECLARE d text;
BEGIN
 d:=pg_get_functiondef('public.class_course(uuid,jsonb)'::regprocedure);
 IF strpos(d,'IF action=''next'' THEN')=0 THEN RAISE EXCEPTION 'Unexpected transition'; END IF;
 d:=replace(d,'''configure'',''next'',''type''','''configure'',''next'',''finish'',''type''');
 d:=replace(d,'    IF action=''next'' THEN',$a$
    IF action IN ('finish','next') THEN
     IF action='finish' AND NOT EXISTS(SELECT FROM csat_internal.course_events WHERE course=cur.id AND course_events.action='finish') THEN
      RAISE EXCEPTION 'Cần xác nhận hoàn thành.' USING ERRCODE='42501';
     END IF;
     IF EXISTS(SELECT FROM jsonb_array_elements(csat_internal.course_state(cur)->'items') x WHERE x->>'state'='pending') THEN
      RAISE EXCEPTION 'Cần xử lý các đề nghị bỏ qua trước khi chuyển khóa.' USING ERRCODE='22023';
     END IF;$a$);
 d:=replace(d,'IF cur.id IS NULL OR action=''next'' THEN',$a$IF action='finish' THEN
     code:=NULL;
    ELSIF cur.id IS NULL OR action='next' THEN$a$);
 d:=replace(d,'CASE WHEN action=''next'' THEN now_day','CASE WHEN action=''next'' OR EXISTS(SELECT FROM csat_internal.class_courses WHERE class_id=p_class AND closed IS NOT NULL) THEN now_day');
 d:=replace(d,'''sessions'',jsonb_array_length(h.snapshot->''sessions'')','''stats'',h.snapshot->''tracking''->''stats'',''sessions'',jsonb_array_length(h.snapshot->''sessions'')');
 EXECUTE d;
END $$;

CREATE FUNCTION csat_internal.family_pace(h csat_internal.class_courses) RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT jsonb_build_object('percent',s->'percent','pace',s->'pace','adjusted',(s->>'waived')::int>0,'review',s->>'phase'='review')
 FROM (SELECT CASE WHEN h.closed IS NULL THEN csat_internal.course_state(h)->'stats' ELSE h.snapshot->'tracking'->'stats' END s) t
$$;
REVOKE ALL ON FUNCTION csat_internal.family_pace(csat_internal.class_courses) FROM PUBLIC;
DO $$
DECLARE d text;
BEGIN
 d:=pg_get_functiondef('public.parent_courses(uuid)'::regprocedure);
 IF strpos(d,'''id'',h.id')=0 THEN RAISE EXCEPTION 'Unexpected family projection'; END IF;
 d:=replace(d,$a$jsonb_array_elements(h.snapshot->'progress')$a$,$a$jsonb_array_elements(nullif(h.snapshot->'progress','null'::jsonb))$a$);
 EXECUTE replace(d,'''id'',h.id','''id'',h.id,''tracking'',csat_internal.family_pace(h)');
END $$;
INSERT INTO csat_internal.schema_migrations(version) VALUES('20261227_70');
NOTIFY pgrst,'reload schema';
COMMIT;
