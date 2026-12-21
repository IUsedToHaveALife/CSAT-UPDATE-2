const {test}=require('node:test'),assert=require('node:assert/strict');
const {trialPaper,trialWeights,trialAnalysis,paperScore}=require('../../lib/exam-trials.ts');
const {examSettings}=require('../../lib/exam-settings.ts');
const day='2026-12-21';
const target={school:'Mẫu',parts:[{code:'A04',points:10}]};
function row(result,date=day,topic='A04'){
 const paper={name:'Đề',minutes:120,max:20,groups:[{task:1,stage:1,skill:'Duyệt dãy',topic,points:20,result}]};
 return {paper,minutes:120,comparable:true,date,score:paperScore(paper,10)};
}
test('Match on distribution, task count and official duration, with legacy fallback and cap',()=>{
 const item=row('pass'),different=row('pass',day,'B01');
 const [same,other,legacy]=trialWeights([item,different,{...item,paper:undefined}],target,120);
 assert.equal(same.similarity,1);assert.equal(same.weight,.25);assert.ok(other.weight<same.weight);
 assert.equal(legacy.weight,.1);
 assert.ok(Math.abs(trialWeights([item,item,item],target,120).reduce((s,t)=>s+t.weight,0)-.6)<1e-9);
});
test('Distinct teaching actions and independent topic updates with no late exam credit',()=>{
 for(const [status,after,score,action] of [['pass',.6,10,undefined],['wrong',.4,0,'Ôn lại và sửa lỗi'],
  ['late',.6,0,'Luyện có giới hạn thời gian'],['untaught',.5,0,'Dạy mới'],['unknown',.5,0,'Kiểm tra trước khi dạy']]){
   const t=row(status),[step]=trialAnalysis([t],day,{A04:.5});
   assert.equal(t.score,score);
   assert.equal(step.topics[0].after,after);
   assert.equal(step.suggestions[0]?.action,action);
 }
});
test('Resolve a recommendation after success without changing the earlier report or inventing a baseline',()=>{
 const steps=trialAnalysis([row('pass'),row('wrong','2026-12-20'),row('wrong','2026-12-22'),row('wrong','2026-09-01')],day,{});
 assert.equal(steps.length,2);assert.equal(steps[0].suggestions.length,1);
 assert.equal(steps[1].topics[0].after,null);assert.equal(steps[1].topics[0].attempted,2);
 assert.equal(steps[1].suggestions.length,0);
});
test('Reject repeated group, inconsistent points, unsupported reason and mismatched trial total',()=>{
 const p=row('pass').paper;
 for(const bad of [{...p,groups:[...p.groups,...p.groups],max:40},{...p,max:19},{...p,groups:[{...p.groups[0],result:'guess'}]}])
   assert.equal(trialPaper.safeParse(bad).success,false);
 const id=x=>'20000000-0000-4000-8000-00000000000'+x;
 const common={source:'Mẫu',revision:1,minutes:120,visible:true,note:'',due:'2027-06-01',year:2026};
 const data={student:id(1),room:id(2),version:1,goals:[
  {...common,ref:id(3),format:'specialized',weight:2,other:23,cutoff:35,trials:[row('pass')]},
  {...common,ref:id(4),format:'competition',levels:[17,14,11,8],award:2,trials:[]}]};
 assert.ok(examSettings.safeParse(data).success);
 data.goals[0].trials[0].score=4;
 assert.equal(examSettings.safeParse(data).success,false);
});
