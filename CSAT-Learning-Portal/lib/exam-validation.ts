import {z} from 'zod';
import type {Forecast} from './exam-forecast';

// One frozen forecast per independent candidate. Reserve the latest year for evaluation.
const record=z.strictObject({candidate:z.string().min(1),date:z.iso.date(),resultDate:z.iso.date(),
  gap:z.number().min(-10).max(10),passed:z.boolean(),verified:z.literal(true)});
const dataset=z.strictObject({school:z.string(),version:z.string(),model:z.literal('groups-v1'),
  source:z.string().trim().min(3),rows:z.array(record).max(50000)});
const bucket=(gap:number)=>gap>1?0:gap>.25?1:gap>-.25?2:gap>-1?3:4;
export function calibrate(input:unknown,f:Forecast){
 if(!f.depth||f.goal.format!=='specialized'||f.gap===null||f.target===null||f.target>10||Math.abs(f.gap)>10)return;
 const data=dataset.safeParse(input);
 if(!data.success||data.data.school!==f.school||data.data.version!==f.version)return;
 const {rows}=data.data;
 if(!rows.length||new Set(rows.map(r=>r.candidate)).size!==rows.length||
    rows.some(r=>r.date>=r.resultDate||r.resultDate>=f.date))return;
 const year=Math.max(...rows.map(r=>Number(r.resultDate.slice(0,4))));
 const train=rows.filter(r=>!r.resultDate.startsWith(String(year)));
 const test=rows.filter(r=>r.resultDate.startsWith(String(year)));
 if(test.length<50||train.length<150||new Set(test.map(r=>r.passed)).size<2||
    Math.max(...train.map(r=>Date.parse(r.resultDate)))>=Math.min(...test.map(r=>Date.parse(r.date))))return;
 const rate=(a:typeof rows)=>(1+a.filter(r=>r.passed).length)/(a.length+2);
 const batches=[0,1,2,3,4].map(i=>train.filter(r=>bucket(r.gap)===i));
 const rates=batches.map(rate);
 if(batches.some((b,i)=>b.length<20||(i>0&&rates[i]<rates[i-1])))return;
 const base=rate(train);
 const loss=(model:boolean)=>test.reduce((n,r)=>n+((model?rates[bucket(r.gap)]:base)-Number(r.passed))**2,0)/test.length;
 const brier=loss(true),baseline=loss(false),i=bucket(f.gap);
 const local=test.filter(r=>bucket(r.gap)===i);
 if(brier>=baseline||local.length<10||Math.abs(rate(local)-rates[i])>.15)return;
 return {percent:Math.round(rates[i]*100),year,n:train.length,validation:test.length,brier,baseline};
}
