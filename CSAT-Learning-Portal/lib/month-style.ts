// Apply only wording substitutions. Keep uncertainty, the actor, negation and the level of help.
export function parentWording(value:string) {
  return value.normalize('NFC').replace(/\s+/g,' ').trim()
    .replace(/(?:,\s*|\.\s*|^)(?:chưa|không) (?:có )?(?:căn cứ|cơ sở) (?:để )?(?:nói|kết luận|cho rằng) con lười(?=[.!?]|$)/giu,'')
    .replace(/\bbtvn\b/gi,'bài tập về nhà')
    .replace(/\bdebug\b/gi,'tìm và sửa lỗi')
    .replace(/(?:test biên|test case biên)/gi,'kiểm tra các trường hợp đặc biệt')
    .replace(/\btest case\b/gi,'trường hợp thử')
    .replace(/hơi ẩu/gi,'đôi lúc còn vội')
    .replace(/lỗi vượt chỉ số mảng/gi,'lỗi truy cập vị trí nằm ngoài dãy số')
    .replace(/(?:cách|giải pháp) O\(n log n\) bằng binary search/gi,'cách chia đôi phạm vi tìm kiếm')
    .replace(/binary search/gi,'tìm kiếm bằng cách chia đôi phạm vi cần xét')
    .replace(/ nhưng (?:vẫn )?còn nhầm (?:giữa )?lower_bound và upper_bound khi mảng có (?:các )?phần tử trùng(?: nhau)?/gi,
      '. Khi dãy có số trùng nhau, con còn nhầm giữa vị trí đầu tiên có giá trị bằng hoặc lớn hơn số cần tìm và vị trí đầu tiên có giá trị lớn hơn số đó')
    .replace(/(?:giữa )?lower_bound và upper_bound/gi,'giữa vị trí đầu tiên có giá trị không nhỏ hơn số cần tìm và vị trí đầu tiên có giá trị lớn hơn số đó')
    .replace(/điều kiện dừng/gi,'thời điểm chương trình cần dừng')
    .replace(/^mới học (một|hai|ba) buổi\.\s*Chưa đủ /i,'Con mới học $1 buổi nên chưa đủ ')
    .replace(/(^|[.!?] )tháng này (chủ động|cần|hay|đã|vẫn) /gi,'$1Tháng này con $2 ')
    .replace(/^(?:em|bạn ấy|học sinh) /i,'Con ')
    .replace(/([.!?] )(?:em|bạn ấy|học sinh) /gi,'$1con ')
    .replace(/(^|[.!?] )(\p{Ll})/gu,(_,prefix,letter)=>prefix+letter.toUpperCase());
}

// A conservative local alternative when the model returns the original or drops a qualification.
export function compactWording(value:string){
  return value
    .replace(/^Tháng này[ ,]+con /i,'Con ')
    .replace(/con đã tự /gi,'con tự ')
    .replace(/trong suốt quá trình học tập/gi,'khi học')
    .replace(/trong các buổi học trên lớp/gi,'trên lớp')
    .replace(/chủ động đặt câu hỏi/gi,'chủ động hỏi')
    .replace(/còn gặp khó khăn trong việc /gi,'còn khó ')
    .replace(/mỗi khi gặp phải/gi,'khi gặp')
    .replace(/cần dành thêm thời gian để /gi,'cần thêm thời gian ')
    .replace(/đã hoàn thành được/gi,'đã hoàn thành')
    .replace(/trong chương trình của mình/gi,'trong chương trình')
    .replace(/tìm được lỗi trong chương trình/gi,'tìm ra lỗi')
    .replace(/thường xuyên đặt câu hỏi cho /gi,'thường hỏi ')
    .replace(/\. Đôi lúc con còn /g,', nhưng đôi lúc con ')
    .replace(/(?:những|các) trường hợp đặc biệt/gi,'trường hợp đặc biệt')
    .replace(/khi có gia sư hướng dẫn/gi,'khi được hướng dẫn')
    .replace(/chưa tự chọn được cách xử lý/gi,'chưa tự xử lý được')
    .replace(/khi mảng có các phần tử trùng nhau/gi,'khi có số trùng nhau')
    .replace(/khi được hướng dẫn\. Con chưa /g,'khi được hướng dẫn nhưng chưa ')
    .replace(/^(?:do |vì )?con mới tham gia (một|hai|ba) buổi học nên /i,'Con mới học $1 buổi nên ')
    .replace(/gia sư chưa thể kết luận con đã tiến bộ hay chưa/gi,'chưa thể đánh giá mức tiến bộ')
    .replace(/xử lý được khi có số trùng nhau/gi,'xử lý được số trùng')
    .replace(/trong buổi đó,? con /gi,'Con ')
    .replace(/Con đã giải đúng /g,'Con giải đúng ')
    .replace(/(?:đã có thể|đã có khả năng) tự /gi,'tự ')
    .replace(/trong quá trình (?:con )?làm bài/gi,'khi làm bài')
    .replace(/với sự hướng dẫn của gia sư/gi,'khi được hướng dẫn')
    .replace(/để có thể /gi,'để ')
    .replace(/một cách chính xác/gi,'chính xác')
    .replace(/(^|[.!?] )(\p{Ll})/gu,(_,prefix,letter)=>prefix+letter.toUpperCase());
}
