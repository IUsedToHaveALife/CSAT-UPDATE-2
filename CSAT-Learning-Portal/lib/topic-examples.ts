// Illustrative exercises, kept separate from the evidence used for recommendations.
const exercises: Record<string,string>={
  A01:'Đọc hai số và in tổng', A02:'Đổi số giây thành giờ, phút và giây', A03:'Tìm số lớn nhất trong ba số',
  A04:'Tính tổng các số chẵn từ 1 đến n', A05:'Đếm số lần xuất hiện của giá trị lớn nhất trong mảng',
  A06:'Xóa những phần tử bằng x trong mảng', A07:'Tìm hàng có tổng lớn nhất', A08:'Viết hàm kiểm tra số đối xứng',
  A09:'Đếm số từ trong câu', B01:'Tìm cặp số có tổng bằng k', B02:'Tìm giá trị xuất hiện nhiều nhất',
  B03:'Đếm số chính phương trong một đoạn', B04:'Đếm ước dương của n', B05:'Liệt kê số nguyên tố đến n',
  B06:'Tìm ước chung lớn nhất của một dãy', B07:'Phân tích n thành thừa số nguyên tố',
  B08:'Tìm số chữ số 0 tận cùng của n!', B09:'Tính lũy thừa theo môđun', B10:'Thêm và xóa phần tử cuối danh sách',
  B11:'Sắp xếp danh sách theo điểm rồi theo tên', B12:'Thống kê tần suất từng từ', B13:'Sắp xếp các số theo chữ số cuối',
  B14:'Tìm vị trí đầu tiên có giá trị từ x trở lên', B15:'Tìm xâu con đối xứng dài nhất',
  C01:'Tính tổng nhiều đoạn liên tiếp', C02:'Cộng một giá trị vào nhiều đoạn',
  C03:'Tìm đoạn dài nhất có tổng không vượt k trong dãy dương', C04:'Mô phỏng một danh sách khách chờ',
  C05:'Đếm phần tử phân biệt trong cửa sổ trượt', C06:'Kiểm tra dãy ngoặc hợp lệ',
  C07:'Tìm phần tử lớn nhất bằng chia để trị', C08:'Liệt kê tổ hợp k phần tử', C09:'Đếm cách đặt n quân hậu',
  C10:'Chọn nhiều cuộc hẹn không trùng giờ nhất', C11:'Chia dãy số dương thành k đoạn sao cho tổng lớn nhất là nhỏ nhất',
  C12:'So sánh các đoạn con của một xâu', C13:'Tìm các vị trí mẫu xuất hiện bằng băm',
  D01:'Đếm cách leo n bậc thang', D02:'Đếm đường đi trên lưới có ô cấm', D03:'Chọn đồ có tổng giá trị lớn nhất trong giới hạn cân nặng',
  D04:'Chia dãy thành hai nhóm có tổng bằng nhau', D05:'Tìm dãy con tăng dài nhất', D06:'Tìm dãy con chung dài nhất của hai xâu',
  D07:'Tìm chi phí nhỏ nhất để ghép các đoạn liên tiếp',
};
const variations:Record<number,string>={
  800:'',1000:'Xử lý thêm trường hợp dữ liệu đầu vào không hợp lệ.',
  1200:'Đọc nhiều bộ dữ liệu rồi thống kê tần suất của từng kết quả.',
  1500:'Xét nhiều truy vấn khi dữ liệu thay đổi sau từng lượt, tránh tính lại toàn bộ.',
  1800:'Tối ưu cho nhiều truy vấn trên dữ liệu lớn và phân tích độ phức tạp.',
  2000:'Giải với bộ nhớ phụ hạn chế, chứng minh tính đúng đắn và giới hạn thời gian.',
};
export function sampleTask(ref:string,target:number){
  return (exercises[ref]+'. '+variations[target]).trim();
}
