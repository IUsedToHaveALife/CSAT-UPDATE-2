// Check the entire prompt and the maximum output fit the smaller comparison context.
const {tests,models}=require('./review_benchmark.cjs');
const {generator}=require('./review_quality.cjs');
const path=require('node:path');
const {createRequire}=require('node:module');
const {pathToFileURL}=require('node:url');
async function verify(){
 const root=path.resolve('.local/month-ai');
 const local=createRequire(path.join(root,'package.json'));
 const {getLlama,QwenChatWrapper}=await import(pathToFileURL(local.resolve('node-llama-cpp')));
 const llama=await getLlama({build:'never',gpu:false});
 const {monthReview}=await generator();
 const prompts=new Set();
 process.env.CSAT_LOCAL_REVIEW_KEY='only-local-test';
 global.fetch=async(url,options)=>{
  if(url!=='http://127.0.0.1:53668/month-model')throw Error('Offline only');
  prompts.add(options.body);
  return Response.json({text:'1'});
 };
 for(const t of tests)await monthReview(t.action,t.notes,t.context);
 for(const key of process.argv.length>2?process.argv.slice(2):Object.keys(models)){
  const model=await llama.loadModel({modelPath:path.join(root,models[key][0]),vocabOnly:true});
  const wrapper=new QwenChatWrapper({thoughts:key==='4b'?'modelInitiated':'discourage'});
  const lengths=[...prompts].map(text=>{
   const history=wrapper.generateInitialChatHistory({systemPrompt:'Bạn là gia sư Tin học. Luôn trả lời bằng tiếng Việt tự nhiên.'});
   history.push({type:'user',text},{type:'model',response:[]});
   const {contextText}=wrapper.generateContextState({chatHistory:history});
   return contextText.tokenize(model.tokenizer).length;
  });
  await model.dispose();
  const max=Math.max(...lengths);
  if(max+380>1024||prompts.size!==17)throw Error('Context or prompt count mismatch');
  console.log(key,prompts.size,'prompts, max',max,'tokens, reserve 380, fits');
 }
 await llama.dispose();
}
verify().catch(error=>{console.error(error);process.exitCode=1});
