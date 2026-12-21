const {test}=require('node:test');
const assert=require('node:assert/strict');
const {pendingAfter,similarReviews,createMonthDraft,reviewUrl}=require('../../lib/month-queue.ts');
const row={class_id:'group',student_id:'a',actionable:true,status:'missing',review_id:null};
const month='2026-06';

test('next student wraps, skips locked and published rows, and retains the month',()=>{
 const rows=[row,{...row,student_id:'b',actionable:false},{...row,student_id:'c',status:'published'},
  {...row,student_id:'d',status:'draft'}];
 assert.equal(pendingAfter(rows,'a').student_id,'d');
 assert.equal(pendingAfter(rows,'d').student_id,'a');
 assert.equal(pendingAfter(rows.slice(0,3),'a'),undefined);
 assert.equal(reviewUrl(row,month),'/tutor/classes/group/students/a/review?month=2026-06');
});

test('compare monthly prose ignoring punctuation and case without flagging a common opening',()=>{
 const a='Con biết đọc đề, tìm dữ liệu đầu vào và sửa lỗi khi chạy chương trình.';
 assert.ok(similarReviews(a,a.toUpperCase().replace(',','')));
 assert.ok(similarReviews(a,a.replace('sửa lỗi','sửa lỗi nhỏ')));
 assert.ok(!similarReviews(a,'Con biết đọc đề, tuy nhiên vẫn cần luyện cách viết vòng lặp.'));
 assert.ok(similarReviews('Con có mặt 2/3 buổi. Con có thể viết lại tóm tắt nội dung bài học vào sổ tay.',
   'Con có mặt 0/1 buổi. Con có thể viết lại tóm tắt nội dung bài học vào một tờ giấy nhỏ để xem lại.'));
 assert.ok(!similarReviews('',''));
});

test('batch saves only new drafts, never publishes or overwrites a concurrent review',async t=>{
 let existing=null;
 const writes=[];
 const signal=new AbortController().signal;
 t.mock.method(globalThis,'fetch',async(url,options)=>{
  if(!options.body)return Response.json({reviews:existing?[existing]:[]});
  if(url.endsWith('/suggest'))return Response.json({text:'Con tự kiểm tra lời giải.'});
  const body=JSON.parse(options.body);
  writes.push(body);
  existing=body;
  return Response.json({review:body});
 });
 assert.ok((await createMonthDraft(row,month,signal)).created);
 assert.equal((await createMonthDraft(row,month,signal)).created,false);
 await assert.rejects(createMonthDraft({...row,status:'published'},month,signal));
 await assert.rejects(createMonthDraft({...row,actionable:false},month,signal));
 assert.equal(writes.length,1);
 assert.equal(writes[0].review_status,'draft');
 assert.equal(writes[0].expected_updated_at,null);
 assert.equal(writes[0].month_year,month);
});

test('missing evidence does not write a draft',async t=>{
 let requests=0;
 t.mock.method(globalThis,'fetch',async()=>++requests===1?Response.json({reviews:[]}):Response.json({error:'Thiếu dữ liệu'},{status:422}));
 await assert.rejects(createMonthDraft(row,month,new AbortController().signal),/Thiếu dữ liệu/);
 assert.equal(requests,2);
});

test('ignore pure statistics, retain repeated observations after different numbers',()=>{
 const opening='Trên OJ, con đã làm đúng 8/10 bài tập về nhà trong tháng này. ';
 const other='Con có mặt 3/4 buổi đã điểm danh. ';
 const note='Con cần kiểm tra lại vị trí của phần tử cuối cùng trước khi nộp.';
 assert.equal(similarReviews(opening,opening),false);
 assert.equal(similarReviews(opening+'Con tìm được lỗi.',opening+'Con cần gợi ý.'),false);
 assert.equal(similarReviews(opening+note,other+note),true);
 const mixed='Con có mặt 2/3 buổi và tự tìm ra lỗi khi thực hiện phép chia.';
 assert.equal(similarReviews(mixed,mixed),true);
});
