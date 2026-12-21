// Shared by the draft editor, class queue and server. No student data is stored.
export function monthlyQuality(value:string) {
  const text=value.normalize('NFC').trim();
  const words=text?text.split(/\s+/u).length:0;
  const hints:string[]=[];
  const blocks:string[]=[];
  if(!text)return {words,hints,blocks,multipleTips:false};
  if(words>80)hints.push('Chọn một hoặc hai ý chính để đoạn văn gọn hơn.');
  if(words<40)hints.push('Nếu có thêm quan sát, hãy nêu một việc con tự làm được hoặc còn cần giúp.');
  if(/[\r\n]/.test(text))hints.push('Gộp các ý thành một đoạn ngắn.');
  if(!/(?:^|[\s,])con(?=[\s.,!?]|$)/iu.test(text)||/(?:^|[.?!] )(?:em|bạn ấy|học sinh) /iu.test(text))
    hints.push('Gọi học sinh là “con” khi viết cho phụ huynh.');
  if(/\b(?:lower_bound|upper_bound|binary search|debug|btvn|test case|array|stack|queue|dp|dfs|bfs)\b|test biên|O\([^)]*\)/iu.test(text))
    hints.push('Diễn giải thuật ngữ bằng một thao tác cụ thể để gia đình dễ hình dung.');
  if(/phát huy hơn nữa|cố gắng hơn|chú ý hơn|tiếp tục phát huy|rất rất|tuyệt vời|xuất sắc vượt trội/iu.test(text))
    hints.push('Thay lời khen hoặc lời nhắc chung bằng một ví dụ cụ thể.');
  const multipleTips=(text.match(/con nên|con hãy|con có thể (?:thử|chọn|luyện|đọc|làm|viết|xem|dùng|xin|chia|lập|dành|tự)|gia đình có thể/giu)??[]).length>1;
  if(multipleTips)
    hints.push('Chọn một việc quan trọng nhất để con luyện tiếp.');
  const lines=text.toLowerCase().split(/[.!?]+/).map(x=>x.trim()).filter(x=>x.length>12);
  if(new Set(lines).size!==lines.length)blocks.push('Có câu bị lặp. Hãy giữ lại một lần.');
  if(/lười|kém thông minh|vô dụng|hết thuốc chữa|thiếu ý thức|không có năng khiếu|không có điểm yếu|chắc chắn (?:đỗ|đạt)|cam kết|gia sư sẽ|thầy sẽ|cô sẽ/iu.test(text))
    blocks.push('Hãy mô tả việc con làm được hoặc còn vướng và kiểm tra lại các lời hứa trước khi gửi.');
  if(/@|https?:|\[đã ẩn\]|(?:\d[ .+-]*){8,}|[<>]/iu.test(text))
    blocks.push('Kiểm tra thông tin liên hệ, đường dẫn hoặc ký hiệu trong đoạn viết.');
  return {words,hints,blocks,multipleTips};
}
