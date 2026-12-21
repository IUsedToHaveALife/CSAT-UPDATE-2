// Private IPC worker for the disposable family preview. No network listener.
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
const file=process.argv[2];
const require=createRequire(file);
const {getLlama,LlamaChatSession,QwenChatWrapper}=await import(pathToFileURL(require.resolve('node-llama-cpp')));
const benchmark=process.argv[3]==='--benchmark';
const chatWrapper=benchmark && /Qwen3-(8|14)B-/.test(path.basename(file))
  ? new QwenChatWrapper({thoughts:'discourage'}) : undefined;
const llama=await getLlama({build:'never',gpu:false});
const model=await llama.loadModel({modelPath:file,useMmap:true});
const context=await model.createContext({contextSize:benchmark?1024:4096,threads:5,batchSize:benchmark?128:256});
process.on('disconnect',()=>process.exit());
if(benchmark)process.send({ready:true});
let idle;
process.on('message',async prompt=>{
  clearTimeout(idle);
  const sequence=context.getSequence();
  const session=new LlamaChatSession({contextSequence:sequence,...(chatWrapper?{chatWrapper}:{}),systemPrompt:'Bạn là gia sư Tin học. Luôn trả lời bằng tiếng Việt tự nhiên.'});
  let result='';
  try {
    result=await session.prompt(benchmark?prompt.body:prompt,{maxTokens:380,temperature:0.2,
      ...(benchmark?{seed:prompt.seed,budgets:{thoughtTokens:0}}:{})});
  } finally {
    session.dispose();
    sequence.dispose();
    if(process.connected)process.send(benchmark?{text:result,rss:process.memoryUsage().rss}:result);
    idle=setTimeout(()=>process.exit(),90000).unref();
  }
});
