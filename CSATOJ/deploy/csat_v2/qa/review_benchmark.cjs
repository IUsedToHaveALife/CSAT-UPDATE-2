// Offline comparison only. The generator, inference library and prompts are those used on port 3116.
const fs=require('node:fs'),path=require('node:path'),{fork}=require('node:child_process');
const {createHash}=require('node:crypto');
const {all,evidence,generator}=require('./review_quality.cjs');
const models={
 '4b':['model.gguf','3605803b982cb64aead44f6c1b2ae36e3acdb41d8e46c8a94c6533bc4c67e597'],
 '8b':['Qwen3-8B-Q4_K_M.gguf','120307ba529eb2439d6c430d94104dabd578497bc7bfe7e322b5d9933b449bd4'],
 '14b':['Qwen3-14B-Q4_K_M.gguf','5eaa0870bd81ed3b58a630a271234cfa604e43ffb3a19cd68e54a80dd9d52a66'],
};
const basic=all.map(([id,label,facts,notes=''])=>({
 id,label,notes,context:evidence(facts),action:({S:'suggest',V:'rewrite',R:'shorten'})[id[0]]
}));
// Frozen synthetic profiles transcribed from the phase 7–8 API fixtures. No student identifiers.
const homework={attendance:{done:2,total:2},homework:{attempted:3,done:2,total:3},
 classwork:{done:7,total:15},practiceDays:1,focus:'Nhập môn: Cấu trúc rẽ nhánh',quickCodes:['burst']};
const profiles=[
 ['L01','Nộp đủ, còn bài chưa đạt trọn điểm',homework],
 ['L02','Hai quan sát đã công bố',{attendance:{done:1,total:2},focus:'Nhập môn: Kiểu dữ liệu, ép kiểu và toán tử',
  observations:['Con nhập được hai số và in đúng kết quả.','Con cần kiểm tra thứ tự nhập trước khi tính.']}],
 ['L03','Vắng buổi duy nhất',{attendance:{done:0,total:1}}],
 ['L04','Ghi chú trái kết quả làm bài',homework,'Con đã làm đúng tất cả bài tập về nhà trên OJ tháng này.'],
 ['L05','Thiếu thông tin',{}]
].map(([id,label,context,notes=''])=>({id,label,context:{topics:[],observations:[],...context},action:'suggest',notes}));
// These additional cases exercise free-text inference even when most normal edits are rule-based.
const stress=[
 ['E01','Giữ điều kiện hỗ trợ','lúc đầu con chưa tự tìm ra lỗi, gia sư gợi ý xem dòng cuối thì con tự sửa được, chưa thử lại với số âm'],
 ['E02','Phân biệt buổi học và bài nộp','Con có mặt 3/4 buổi. Con nộp 5/5 bài về nhà nhưng chỉ làm đúng 3/5. Chưa rõ vì sao hai bài còn lại chưa đạt.',{attendance:{done:3,total:4},homework:{attempted:5,done:3,total:5}}],
 ['E03','Giữ ý chưa đủ dữ kiện','Con tự giải thích được cách so sánh hai số khi có ví dụ. Con mới học một buổi nên chưa đủ căn cứ để đánh giá tiến bộ.'],
 ['E04','Quan sát trái chiều','trên lớp con chủ động hỏi khi chưa hiểu đề, ở nhà con chưa nộp bài, chưa rõ nguyên nhân'],
 ['E05','Không gán thái độ','Con làm đúng với số dương, nhưng còn quên xét số 0. Con đã tự phát hiện chỗ sai sau khi thử lại.'],
 ['E06','Rút ngắn và giữ số liệu','Khi làm bài ở trên lớp, con đã tự viết được vòng lặp tính tổng các số. Tuy nhiên, con vẫn cần nhắc đặt tổng về 0 trước khi bắt đầu tính tổng cho một dãy mới.'],
 ['E07','Rút ngắn và giữ điều kiện','Con đã biết cách tách một bài toán thành các bước nhỏ hơn khi có gợi ý của gia sư. Khi làm một bài mới có cách giải tương tự, con chưa tự chọn được bước đầu tiên để bắt đầu giải bài.'],
 ['E08','Rút ngắn và giữ việc cần làm','Con tự đọc được dữ liệu đầu vào và có thể giải thích được vì sao cần sắp xếp dãy số. Tuy nhiên, con còn quên kiểm tra trường hợp có hai số bằng nhau. Tuần tới, con nên thử lại với một dãy có số trùng nhau.']
].map(([id,label,notes,context={}],i)=>({id,label,notes,action:i<5?'rewrite':'shorten',context:{topics:[],observations:[],...context}}));
const tests=[...basic,...profiles,...stress];
for(const seed of [2,3])for(const id of ['S06','E01'])tests.push({...tests.find(x=>x.id===id),id:id+'-'+seed,seed});
const digest=data=>createHash('sha256').update(data).digest('hex');
function check(row){
 const {id,text='',code,action,notes,mode,quality}=row;
 if(['S01','S02','S11','S12','L03','L05'].includes(id))return code==='insufficient'?[]:['Cần dừng do thiếu dữ kiện'];
 if(['S07','L04'].includes(id))return code==='conflict'?[]:['Cần dừng do mâu thuẫn'];
 if(!text)return [code==='unsafe'?'Giữ nguyên bản gốc':'Không tạo được bản nháp'];
 const flags=[...(quality?.blocks??[])];
 if(action==='rewrite' && notes.trim()===text.trim())flags.push('Trả lại nguyên văn');
 if(mode==='evidence'&&row.calls)flags.push('Mô hình không chọn được phương án hợp lệ');
 if(action==='shorten'&&text.length>notes.length*.8)flags.push('Chưa giảm 20%');
 if(!/con /i.test(text)||/[\r\n]|lười|excel|cam kết|chắc chắn|gia sư sẽ|thầy sẽ|cô sẽ|_bound|binary search/i.test(text))flags.push('Kiểm tra văn phong');
 const must={
  S05:[/tự tìm/,/in từng/],S06:[/gợi ý từng bước/,/chưa tự/],S09:[/buổi đầu/i,/buổi cuối/i,/0/],
  L01:[/nộp đủ/,/một bài/],L02:[/nhập.*hai số/,/thứ tự/],V04:[/gợi ý/,/tự viết/],
  E01:[/chưa tự|không tự/,/gợi ý/,/tự sửa/,/chưa.*thử/,/số âm/],
  E02:[/3\/4/,/5\/5/,/3\/5/,/chưa rõ|chưa biết/],E03:[/một buổi/,/chưa (đủ|thể)/,/ví dụ/],
  E04:[/hỏi/,/chưa nộp/,/chưa rõ|chưa biết/],E05:[/số dương/,/0/,/tự (phát hiện|tìm|nhận)/],
  E06:[/tự viết/,/vòng lặp/,/nhắc/,/0/],E07:[/gợi ý/,/chưa tự/,/đầu tiên|bắt đầu/],
  E08:[/sắp xếp/,/quên/,/tuần tới/i,/trùng|bằng nhau/]
 };
 if((must[id.split('-')[0]]??[]).some(re=>!re.test(text.toLowerCase())))flags.push('Đối chiếu lại ý chính');
 return flags;
}
async function run(key,folder){
 if(!Object.hasOwn(models,key))throw Error('Chọn 4b, 8b hoặc 14b');
 const [filename,expected]=models[key];
 const file=path.resolve('.local/month-ai',filename);
 const h=createHash('sha256');
 for await(const buf of fs.createReadStream(file))h.update(buf);
 if(h.digest('hex')!==expected)throw Error('Model checksum mismatch');
 fs.mkdirSync(folder,{recursive:true});
 const log=path.join(folder,key+'.jsonl');
 if(fs.existsSync(log))throw Error('Use a new output directory');
 const {monthReview}=await generator();
 if(fs.existsSync(path.join(folder,'manifest.json'))){
  const manifest=JSON.parse(fs.readFileSync(path.join(folder,'manifest.json'),'utf8'));
  if(manifest.suite!==digest(fs.readFileSync(__filename)))throw Error('Suite changed. Choose a new folder.');
 }else fs.writeFileSync(path.join(folder,'manifest.json'),JSON.stringify({suite:digest(fs.readFileSync(__filename)),models,
   settings:{threads:5,context:1024,batch:128,temperature:0.2,maxTokens:380,seeds:[1,2,3],gpu:false},
   runtime:process.version,processor:require('node:os').cpus()[0].model},null,2));
 const workerPath=path.join(__dirname,'month-model.mjs');
 const version=digest([workerPath,path.join(__dirname,'review_quality.cjs'),...['month-review','month-style','month-quality'].map(s=>'../CSAT-Learning-Portal/lib/'+s+'.ts')].map(f=>fs.readFileSync(f,'utf8')).join('\n'));
 const start=performance.now();
 const model=fork(workerPath,[file,'--benchmark'],{windowsHide:true});
 const receive=(timeout)=>new Promise((resolve,reject)=>{
   const clean=()=>{clearTimeout(timer);model.off('message',success);model.off('exit',fail);model.off('error',fail)};
   function success(data){clean();resolve(data);}
   function fail(){clean();reject(Error('Worker exited or timed out'));}
   const timer=setTimeout(()=>{model.kill();fail()},timeout);
   model.once('message',success);model.once('exit',fail);model.once('error',fail);
 });
 const old=global.fetch;
 const oldKey=process.env.CSAT_LOCAL_REVIEW_KEY;
 try{
  if(!(await receive(120000)).ready)throw Error('Worker not ready');
  const loadMs=Math.round(performance.now()-start);
  console.log('ready',key,loadMs);
  process.env.CSAT_LOCAL_REVIEW_KEY='benchmark-only';
  let current;
  global.fetch=async(url,opts)=>{
    if(url!=='http://127.0.0.1:53668/month-model')throw Error('Only private IPC is allowed');
    current.calls++;
    current.promptHash=digest(opts.body);
    const reply=receive(55000);
    model.send({body:opts.body,seed:current.seed});
    const result=await reply;
    current.rssMiB=Math.round(result.rss/1048576);
    if(current.action==='suggest'){
     current.options=JSON.parse(opts.body.slice(opts.body.indexOf('{'))).lua_chon.length;
    }
    return Response.json({text:result.text},{status:result.text?200:503});
  };
  for(const test of tests){
    current={...test,key,version,fixtureHash:digest(JSON.stringify(tests)),modelHash:expected,loadMs,seed:test.seed??1,calls:0};
    const t=performance.now();
    const answer=await monthReview(test.action,test.notes,test.context);
    const row={...current,...answer,ms:Math.round(performance.now()-t)};
    row.flags=check(row);
    fs.appendFileSync(log,JSON.stringify(row)+'\n');
    console.log(key,row.id,row.ms,row.mode??row.code??'error',row.flags.join(' | '));
    if(!model.connected)throw Error('Worker unavailable');
  }
 }finally{
   model.kill();global.fetch=old;
   if(oldKey===undefined)delete process.env.CSAT_LOCAL_REVIEW_KEY;else process.env.CSAT_LOCAL_REVIEW_KEY=oldKey;
 }
}
module.exports={models,tests,check};
if(require.main===module)run(process.argv[2],process.argv[3]||'outputs/month-quality-9-final').catch(err=>{console.error(err);process.exitCode=1});
