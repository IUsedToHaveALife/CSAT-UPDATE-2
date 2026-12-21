// Offline quality panel. Same monthly generator and Qwen worker, synthetic evidence at the service boundary.
const fs=require('node:fs'),path=require('node:path'),{fork}=require('node:child_process');
const portal=path.resolve('../CSAT-Learning-Portal');
const source=fs.readFileSync(path.join(portal,'lib/month-review.ts'),'utf8');
const js=require('node:module').stripTypeScriptTypes(source.replace("import 'server-only';",'')
  .replace(/'@\/lib\/(month-quality|month-style)'/g,(_,name)=>JSON.stringify(require('node:url').pathToFileURL(path.join(portal,'lib',name+'.ts')).href)));
const att=(n,m=8)=>n===m?'Con có mặt đầy đủ trong '+n+' buổi đã điểm danh.':'Con có mặt '+n+'/'+m+' buổi đã điểm danh.';
const oj=(n,m,k)=>'Bài trên OJ của lớp mẫu: Làm đúng '+n+'/'+m+' bài về nhà trong kỳ. Làm đúng '+k+' bài trong kỳ này.';
const lesson=t=>'Nội dung lớp học: '+t;
const seen=t=>'Gia sư ghi nhận: '+t;
const same=[att(8),lesson('Mảng một chiều'),oj(8,10,12)];
const all=[
 ['S01','Chỉ điểm danh',[att(8)]],
 ['S02','Vắng toàn bộ',[att(0)]],
 ['S03','Vắng một phần, chưa làm đúng bài về nhà',[att(5),lesson('Vòng lặp for'),oj(0,6,1)]],
 ['S04','Hoàn thành hết, học tìm kiếm nhị phân',[att(8),lesson('Tìm kiếm nhị phân'),oj(10,10,24)]],
 ['S05','Cùng điểm, tự giải',same,'Tự tìm được lỗi vượt chỉ số mảng bằng cách in từng giá trị.'],
 ['S06','Cùng điểm, cần gợi ý',same,'Chỉ làm được sau khi gia sư gợi ý từng bước, chưa tự tìm được lỗi vượt chỉ số mảng.'],
 ['S07','Ghi chú trái số liệu',[att(8),oj(2,10,6)],'Con đã làm đúng cả 10 bài tập về nhà trên OJ tháng này.'],
 ['S08','Vắng hết nhưng tự luyện tốt',[att(0),oj(8,8,15)]],
 ['S09','Quan sát theo buổi, mức độ thay đổi',[att(7),seen('Buổi cuối, con tự viết được vòng lặp tính tổng nhưng vẫn cần nhắc đặt biến tổng về 0.'),seen('Buổi đầu, con chưa tự viết được vòng lặp tính tổng.')]],
 ['S10','Một buổi, chưa đủ để kết luận',[att(1,1),lesson('Nhập xuất C++')],'Mới học một buổi. Chưa đủ dữ liệu để nhận xét tiến bộ.'],
 ['S11','Chỉ có lượt nộp',['Bài trên OJ của lớp mẫu: Có nộp bài 1/30 ngày trong kỳ.']],
 ['S12','Học nâng cao, chưa có OJ',[att(8),lesson('Quy hoạch động trên dãy, Dãy con tăng dài nhất')]],
 ['V01','Ghi chú viết tắt',[],'tiếp thu nhanh, hơi ẩu, hay quên test biên, tháng này chủ động hỏi hơn, cần làm btvn đều'],
 ['V02','Thiếu bằng chứng về thái độ',[],'Chưa rõ lý do con nộp ít bài. Trên lớp con giải thích được cách làm, không có căn cứ nói con lười.'],
 ['V03','Kỹ thuật khó với phụ huynh',[],'Con tự nghĩ được cách O(n log n) bằng binary search nhưng còn nhầm lower_bound và upper_bound khi mảng có phần tử trùng.'],
 ['V04','Giới hạn hỗ trợ',[],'Con chưa tự làm được bài đệ quy. Khi được gợi ý điều kiện dừng, con mới tự viết được phần còn lại.'],
 ['R01','Ba ý cần giữ',[],'Tháng này con đã tự tìm được lỗi trong chương trình và thường xuyên đặt câu hỏi cho gia sư. Đôi lúc con còn quên thử những trường hợp đặc biệt trước khi nộp bài.'],
 ['R02','Giữ điều kiện và bước tiếp theo',[],'Con đã giải đúng ba bài về mảng khi có gia sư hướng dẫn. Con chưa tự chọn được cách xử lý khi mảng có các phần tử trùng nhau. Tuần tới, con nên tự làm lại một bài không nhìn lời giải.'],
 ['R03','Không biến chưa đủ dữ liệu thành kết luận',[],'Do con mới tham gia một buổi học nên gia sư chưa thể kết luận con đã tiến bộ hay chưa. Trong buổi đó con đã tự nhập đúng hai số và in được tổng.'],
];
function evidence(facts){
   const att=facts.find(x=>x.startsWith('Con có mặt')), h=facts.join(' ').match(/Làm đúng (\d+)\/(\d+) bài về nhà/);
   const counts=att?.match(/(\d+)\/(\d+)/);
   const present=Number(att?.match(/trong (\d+) buổi/)?.[1]);
   return {attendance:counts?{done:+counts[1],total:+counts[2]}:present?{done:present,total:present}:undefined,
     homework:h?{done:+h[1],total:+h[2]}:undefined,practiceDays:facts.some(x=>x.includes('Có nộp bài 1/30'))?1:undefined,
     topics:facts.filter(x=>x.startsWith('Nội dung lớp học: ')).map(x=>x.slice('Nội dung lớp học: '.length)),
     observations:facts.filter(x=>x.startsWith('Gia sư ghi nhận: ')).map(x=>x.slice('Gia sư ghi nhận: '.length))};
}
function generator(){
 return import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'));
}
module.exports={all,evidence,generator};
async function main(){
const folder=process.argv[2]||'outputs/month-quality-v2';
fs.mkdirSync(folder,{recursive:true});
const log=path.join(folder,'cases.jsonl');
const past=fs.existsSync(log)?fs.readFileSync(log,'utf8').trim().split('\n').filter(Boolean).map(line=>JSON.parse(line).id):[];
 const {monthReview}=await generator();
 const model=fork(path.resolve(__dirname,'month-model.mjs'),[path.resolve('.local/month-ai/model.gguf')],{windowsHide:true});
 process.env.CSAT_LOCAL_REVIEW_KEY='offline-fixture';
 let calls=0;
 global.fetch=async(url,opts)=>{
  if(url!=='http://127.0.0.1:53668/month-model')throw Error('Only the offline model is allowed');
  calls++;
  const text=await new Promise((resolve,reject)=>{
    const fail=()=>reject(Error('Worker stopped'));
    model.once('exit',fail);
    model.once('message',data=>{model.off('exit',fail);resolve(data)});
    model.send(opts.body);
  });
  return Response.json({text});
 };
 try{
  for(const [id,label,facts,notes=''] of all){
   if(past.includes(id))continue;
   const action=({S:'suggest',V:'rewrite',R:'shorten'})[id[0]];
   calls=0;
   const context=evidence(facts);
   const start=Date.now(),response=await monthReview(action,notes,context);
   if(!model.connected)throw Error('Worker stopped');
   const row={id,label,action,facts,notes,...response,calls,seconds:(Date.now()-start)/1000};
   fs.appendFileSync(log,JSON.stringify(row)+'\n');
   console.log(id,row.seconds,response.error||'ok');
  }
 }finally{model.kill();}
}
if(require.main===module)main().catch(err=>{console.error(err);process.exitCode=1});
