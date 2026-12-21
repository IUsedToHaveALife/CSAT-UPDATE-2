// Re-run the duplicate detector over the same original 23 texts, including the deliberately poor ones.
const fs=require('node:fs'),path=require('node:path');
const {reviewMatch}=require('../../../../CSAT-Learning-Portal/lib/month-queue.ts');
const rows=['cases','live'].flatMap(name=>fs.readFileSync('outputs/month-quality/'+name+'.jsonl','utf8')
  .trim().split('\n').map(row=>JSON.parse(row))).filter(r=>r.text);
const pairs=[];
for(const [i,a] of rows.entries())for(const b of rows.slice(0,i)){
  const match=reviewMatch(a.text,b.text);
  if(match)pairs.push([a.id,b.id,match]);
}
const prior=JSON.parse(fs.readFileSync('outputs/month-quality/pairs.json','utf8')).filter(r=>r[2]);
const summary={total:rows.length*(rows.length-1)/2,before:prior.length,after:pairs.length,pairs};
fs.writeFileSync(path.join(process.argv[2],'pairs.json'),JSON.stringify(summary,null,2));
console.log(summary);
