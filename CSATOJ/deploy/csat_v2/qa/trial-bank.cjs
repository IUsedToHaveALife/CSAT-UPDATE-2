const papers=[
['Lào Cai · 06/06/2024','https://ktkdlc.violet.vn/present/de-dap-an-ts-chuyen-2024-2025-14300254.html',10,[
['Tổng theo tính chẵn lẻ',20,1,[1.5,'1 < m ≤ 10⁶','Cộng cách hai'],[.5,'10⁸ < m ≤ 10⁹','Công thức tổng']],
['Số có ba ước',25,1,[1.5,'a < b ≤ 10³','Duyệt và đếm ước'],[.5,'10³ < a < b ≤ 10⁹','Đếm bình phương nguyên tố']],
['Đổi chỗ học sinh',30,1,[1,'n, q ≤ 10³','Đếm lại sau đổi chỗ'],[1,'10³ < n, q ≤ 10⁵','Cập nhật số nam ở nửa đầu']],
['Sửa xâu lặp',20,0,[1,'k ≤ 10³','Dựng xâu và xét đoạn trùng'],[1,'10⁵ < k ≤ 10⁹','Tính hiệu ứng nối biên']],
['Đoạn có hai đầu bằng nhau',25,0,[1,'2 ≤ n ≤ 10³','Duyệt cặp và cộng dồn'],[1,'10³ < n ≤ 10⁵','Lưu vị trí đầu và tổng tiền tố']]]],
['Bắc Giang · 05/06/2025','https://bumbii.tech/tuyen-sinh-10/2025-2026/bac-giang/',20,[
['Chữ số cuối của lũy thừa',20,1,[4.8,'a, b ≤ 15','Nhân lặp, giữ hàng đơn vị'],[1.2,'a, b ≤ 10⁸','Chu kỳ hoặc lũy thừa nhanh']],
['Chính phương còn thiếu',40,1,[3,'n ≤ 10³, aᵢ ≤ 10⁴','Duyệt từng bình phương từ 0'],[1.8,'10³ < n ≤ 10⁶, aᵢ ≤ 10⁶','Đánh dấu giá trị'],[1.2,'aᵢ ≤ 10¹²','Lưu căn nguyên trong phạm vi n']],
['Nhiệm vụ nguyên tố',35,1,[2,'M,N ≤ 50, aᵢ ≤ 100','Mô phỏng trực tiếp'],[1,'M ≤ 5, N ≤ 100, aᵢ ≤ 10⁸','Kiểm tra ước tới căn'],[1,'M ≤ 10⁵, N ≤ 500, aᵢ ≤ 10⁴','Gom cập nhật trước khi đếm']],
['Xóa đoạn chữ số',25,0,[2,'Độ dài ≤ 300','Thử từng đoạn xóa'],[1,'Độ dài ≤ 10⁴','Dùng tổng tiền tố'],[1,'Độ dài ≤ 10⁵','Đếm theo phần dư modulo 3']]]]];

// One principal skill per group, selected for this demo. No answer is pre-filled in the tutor form.
const codes=[
 [['A04','A03'],['B01','B05'],['A05','A05'],['A09','A09'],['C01','C01']],
 [['A04','B09'],['B03','B02','B03'],['A07','B04','C02'],['B01','C01','B02']]
];
const labels={A03:'Rẽ nhánh và công thức theo chẵn lẻ',A04:'Vòng lặp',A05:'Mảng một chiều',A07:'Mảng hai chiều',
 A09:'Xử lý xâu',B01:'Vét cạn',B02:'Mảng thống kê',B03:'Số chính phương',B04:'Kiểm tra nguyên tố',
 B05:'Sàng nguyên tố',B09:'Modulo và lũy thừa nhanh',C01:'Tổng tiền tố',C02:'Mảng hiệu'};
const templates=papers.map(([name,,max,tasks],i)=>({name,max,minutes:150,
 groups:tasks.flatMap((task,j)=>task.slice(3).map(([points,,skill],k)=>({
 task:j+1,stage:k+1,topic:codes[i][j][k],skill,points,result:'unknown'
 })))}));
module.exports={papers,templates,labels};
