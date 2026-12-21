import {execFile} from 'node:child_process';
import {existsSync} from 'node:fs';
import {join,resolve} from 'node:path';
import type {Forecast} from './exam-forecast';

const cache=new Map<string,{at:number;index:number}>();
// The QA model is installed explicitly. Never download weights from a request.
const pending=new Map<string,Promise<number>>();
async function localRank(texts:string[]){
 const dir=process.env.CSAT_COMPANION_DIR;
 if(!dir||process.env.NODE_ENV!=='development'||process.env.APP_ORIGIN!=='http://127.0.0.1:3116')return -1;
 const root=resolve(dir,'../..');
 if(!existsSync(join(root,'exam-coach','model_quantized.onnx')))return -1;
 const data=JSON.stringify(texts),key='offline:'+data;
 const old=cache.get(key);
 if(old&&Date.now()-old.at<3600000)return old.index;
 const active=pending.get(key);
 if(active)return active;
 const work=new Promise<number>(done=>{
   const proc=execFile('python',['-X','utf8',join(process.cwd(),'scripts','local-exam-coach.py'),root],
    {windowsHide:true,timeout:6000,maxBuffer:4096},(error,stdout)=>{
     const index=error||!/^\d+$/.test(stdout.trim())?-1:Number(stdout);
     if(index<0||index>=texts.length-1)return done(-1);
     if(cache.size>=128)cache.delete(cache.keys().next().value!);
     cache.set(key,{at:Date.now(),index});done(index);
    });
   proc.stdin?.on('error',()=>done(-1));
   proc.stdin?.end(data);
 });
 pending.set(key,work);
 try{return await work}catch{return -1}finally{pending.delete(key)}
}
export async function coach(f:Forecast,names:Record<string,string>){
 const short:Record<string,string>={A03:'cấu trúc rẽ nhánh',A04:'vòng lặp',A05:'mảng một chiều'};
 const label=(code:string)=>short[code]??names[code]?.replace(/^Nhập môn: /,'').toLocaleLowerCase('vi');
 const focus=label(f.focus)??'còn thiếu',best=label(f.best)??'đã học';
 const specialized=f.goal.format==='specialized';
 const reply=(observation:string,action:string,ai=false)=>({observation,action,ai});
 if(f.expired)return reply('Đã qua ngày thi. Dự báo cho kỳ này đã dừng.','Anh/chị cùng con đối chiếu kết quả thực tế với gia sư.');
 if(f.score===null)return reply('Một số phần của đề chưa có đủ bài làm cùng mức độ để ước tính điểm.','Anh/chị nhờ gia sư bổ sung bài kiểm tra cho phần còn thiếu.');
 if(f.gap===null)return reply('Cần thêm điểm các môn còn lại để so sánh với mốc xét tuyển.','Anh/chị cập nhật điểm dự kiến của các môn chung cùng gia sư.');
 if(f.target!==null&&f.target>f.max)return reply('Ngay cả khi đạt điểm tối đa môn Tin, tổng điểm vẫn dưới mốc tham khảo.','Anh/chị cùng gia sư rà lại hệ số và kế hoạch ôn các môn chung.');
 const above=f.gap<=0,close=f.gap<=.1*f.max;
 const head=f.limited?'Con có thể thiếu thời gian để hoàn thành đề.':
   above?'Điểm dự kiến đã chạm hoặc vượt mốc mục tiêu.':close?'Con đang ở gần mốc mục tiêu.':'Con cần củng cố thêm để thu hẹp khoảng cách.';
 const index=f.goal.format==='competition'?f.goal.levels.findIndex(n=>f.score!>=n):-1;
 const summary=index>=0?'Điểm dự kiến đang ở mức giải '+['Nhất','Nhì','Ba','Khuyến khích'][index]+'.':head;
 const options=[
   [f.limited?'Con nên tập chia thời gian cho từng bài.':'Ôn phần '+focus+' có thể giúp con cải thiện điểm nhiều nhất.',
    f.limited?'Anh/chị giúp con dành một buổi làm đề đúng giờ, sau đó xem con dừng ở bài nào.':
    'Anh/chị cùng con chọn một bài về '+focus+' để con làm lại và giải thích cách sửa lỗi.'],
   ['Con nên ưu tiên phần '+focus+' khi ôn '+(specialized?'thi chuyên.':'thi HSG tỉnh.'),
    specialized?'Anh/chị nhờ con giải thích một trường hợp dễ sai trước khi chạy thử bài.':
    'Anh/chị nhờ con chỉ ra bài có thể lấy điểm trước, rồi cùng con dành thời gian cho phần khó hơn.']
 ];
 if(best!==focus)options.push(['Con làm tốt hơn ở phần '+best+'. Phần cần luyện tiếp là '+focus+'.',
   'Anh/chị nhờ con giải thích cách làm một bài đã đúng rồi thử thêm một bài cùng dạng.']);
 const trials=f.goal.trials;
 if(trials.length>=2&&(specialized||index<0||trials.at(-1)!.score<trials.at(-2)!.score)){
   const delta=trials.at(-1)!.score-trials.at(-2)!.score;
   options.push([delta>0?'Điểm lần thi thử gần nhất cao hơn lần trước.':delta===0?'Hai lần thi thử gần nhất có cùng số điểm.':'Điểm lần thi thử gần nhất thấp hơn lần trước.',
    'Anh/chị cùng con so lại hai đề, rồi chọn một bài về '+focus+' để con thử lại trong tuần.']);
 }
 const first=f.depth?.study[0];
 if(first)options.push(['Khi ôn '+focus+', con có thể bắt đầu với bài “'+first.task+'”.',
    'Con thử làm phần “'+first.name+'” trước, rồi tự tạo thêm hai ví dụ để kiểm tra.']);
 const fallback=f.limited?0:specialized&&options.length>2&&best!==focus?2:specialized?0:1;
 const pick=(index:number,ai=false)=>reply(summary+' '+options[index][0],options[index][1],ai);
 const local=async()=>{
   const trend=trials.length>=2?Math.sign(trials.at(-1)!.score-trials.at(-2)!.score):null;
   const intent=f.limited?'Tập phân chia thời gian làm đề.':above?'Duy trì điểm và thử bài khó hơn.':
    close?'Luyện lại phần mất điểm để tiến đến mục tiêu.':'Ưu tiên làm đúng bài cơ bản và kiểm tra lỗi.';
   const evidence=[specialized?'Thi chuyên Tin.':'HSG tỉnh.',intent,'Cần ôn '+focus+'.',first?.name??'',
     trend===null?'':trend>0?'Điểm thi thử đang tăng.':trend<0?'Điểm thi thử giảm.':'Điểm thi thử ổn định.'].join(' ');
   const selected=await localRank([evidence,...options.map(pair=>pair.join(' '))]);
   return selected<0?pick(fallback):pick(selected,true);
 };
 const key=process.env.CSAT_EXAM_GEMINI_KEY,model=process.env.CSAT_EXAM_GEMINI_MODEL;
 if(!key||!model||!/^[\w.-]{1,90}$/.test(model))return local();
 // Only fixed curriculum labels and aggregate evidence. No teacher text or personal data.
 const payload=JSON.stringify({format:f.goal.format,level:f.level,timed:f.limited,score:f.score,max:f.max,gap:f.gap,
   trials:trials.map(t=>t.score),options});
 const id=model+payload,hit=cache.get(id);
 if(hit&&Date.now()-hit.at<3600000)return pick(hit.index,true);
 try{
  const res=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+model+':generateContent',{
    method:'POST',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(3500),
    headers:{'Content-Type':'application/json','x-goog-api-key':key},
    body:JSON.stringify({systemInstruction:{parts:[{text:'Chọn cặp nhận xét và lời khuyên phù hợp nhất với khoảng cách điểm và kết quả thi thử. Chỉ trả về chỉ số nguyên tính từ 0.'}]},
      contents:[{role:'user',parts:[{text:payload}]}],generationConfig:{temperature:0,responseMimeType:'application/json',
       responseSchema:{type:'INTEGER',minimum:0,maximum:options.length-1}}})});
  if(!res.ok)return local();
  const out=(await res.json()).candidates?.[0];
  if(out?.finishReason!=='STOP')return local();
  const index=JSON.parse(out.content.parts.filter((p:{thought?:boolean})=>!p.thought).map((p:{text:string})=>p.text).join(''));
  if(Number.isInteger(index)&&index>=0&&index<options.length){
    if(cache.size>=128)cache.delete(cache.keys().next().value!);
    cache.set(id,{index,at:Date.now()});return pick(index,true);
  }
 }catch{/* The numerical forecast remains available offline. */}
 return local();
}

