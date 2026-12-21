import {logistic,studentModel} from './student-model';
import {buildTopicScores,publishedTopics,type Evidence} from './oj-mastery';
import {candidates,performanceInsights,type Opening,type Performance,type Snapshot} from './learning-insights';
import type {Progress} from './learning-progress';

const day=86400000;
const support={solo:1,hint:.7,tutor:.4,solution:.1};
const id=(row:Evidence)=>'p'+row.problem_id;

// Never use a raw OJ point value as a logit. Only use observed, calibrated
// problems in the same target band. Do not extrapolate into unseen bands.
export function targetScale(bands:Map<number,number[]>){
  const scale=new Map<number,number>();
  for(const [band,xs] of [...bands].sort(([a],[b])=>a-b)){
    if(xs.length<5)continue;
    const sorted=xs.slice().sort((a,b)=>a-b);
    const b=(sorted[Math.floor((xs.length-1)/2)]+sorted[Math.floor(xs.length/2)])/2;
    if([...scale.values()].some(lower=>lower>b))return new Map<number,number>();
    scale.set(band,b);
  }
  return scale;
}

export function evaluateShadow(raw:unknown,rows:Evidence[],openings:Opening[],progress:Progress,
  targets:Record<string,number>,today:string,asOf:string,previous?:Snapshot){
  const boundary=Date.parse(today+'T00:00:00+07:00')-27*day;
  const windows=[new Map<string,Evidence>(),new Map<string,Evidence>()];
  for(const row of rows)windows[Number(Date.parse(row.day+'T00:00:00+07:00')>=boundary)].set(id(row),row);
  function weight(key:string,bestAt:number){
    const row=windows[Number(bestAt>=boundary)].get(key);
    if(!row)throw new Error('Thiếu kết quả cùng kỳ với điểm tốt nhất.');
    return row.help?support[row.help]:1;
  }
  const report=studentModel(raw,asOf,boundary-28*day,weight);
  if(!report.sufficient||report.theta===null||report.se===null)return;
  const current={theta:report.theta,se:report.se,n:report.n};
  const bands=new Map<number,number[]>(),observed:Performance[]=[];
  const predictions=new Map<string,number>();
  const performance=new Map<string,Performance>();

  for(const problem of report.problems){
    const row=windows[Number(problem.bestAt>=boundary)].get(problem.id);
    if(!row)throw new Error('Không khớp dữ liệu bài làm.');
    if(!problem.prediction||problem.calibration.b===null)continue;
    const band=bands.get(row.difficulty)??[];
    band.push(problem.calibration.b);
    bands.set(row.difficulty,band);
    const {p,residual}=problem.prediction;
    predictions.set(problem.id,p);
    const info={p,residual,solved:row.solved,weight:weight(problem.id,problem.bestAt)};
    const recent=problem.bestAt>=boundary;
    performance.set(problem.id+':'+Number(recent),info);
    if(recent) observed.push(info);
  }
  const scale=targetScale(bands);
  // Keep calibrated exam probabilities independent of the class target.
  const examBands=new Map<string,number>();
  const probabilities=new Map<string,number>();
  const signals=new Map<string,'strong'|'weak'|null>();
  for(const topic of publishedTopics(progress)){
    const b=scale.get(topic.body.target);
    const stats=report.topics.find(t=>t.code===topic.ref);
    if(!stats||stats.n<5||stats.se===null)continue;
    const key=topic.class_id+':'+topic.ref;
    for(const [band,difficulty] of scale)examBands.set(key+':'+band,logistic(current.theta+stats.offset-difficulty));
    if(b===undefined)continue;
    probabilities.set(key,logistic(current.theta+stats.offset-b));
    signals.set(key,stats.label);
  }
  const topics=buildTopicScores(rows,progress,today,probabilities);
  for(const [key,p] of probabilities){
    topics[key]={...topics[key],probability:p,signal:signals.get(key)};
  }
  const behavior=candidates(rows,targets,today,asOf,openings,(item,destination)=>{
    if(!destination&&predictions.has('p'+item.problem_id))return predictions.get('p'+item.problem_id);
    const b=destination?item.destination_b:item.b;
    if(b!==undefined)return logistic(current.theta-b);
    return undefined;
  });
  return {current,topics,examBands,performance,recent:observed.length,choices:performanceInsights(observed,current,previous,behavior)};
}
