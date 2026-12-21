import {difficulties,targetLabels,type PeerReport,type PathNote,type LearningContext} from './learning-progress';
import type {Evidence} from './oj-mastery';

const day=86400000;
type Band={level:number;rows:Evidence[]};
function bands(rows:Evidence[]):Band[]{
 return difficulties.map(level=>({level,rows:rows.filter(r=>r.difficulty===level)}));
}
function windows(rows:Evidence[],today:string){
 const sets=[new Map<number,Evidence>(),new Map<number,Evidence>()];
 for(const r of rows){
  const age=(Date.parse(today)-Date.parse(r.day))/day;
  if(!(age>=0&&age<56)||!difficulties.includes(r.difficulty))continue;
  const set=sets[age<28?0:1],prior=set.get(r.problem_id);
  if(!prior||prior.day<r.day)set.set(r.problem_id,r);
 }
 // Keep one latest result per problem for the eight-week benchmark.
 return {current:[...sets[0].values()],previous:[...sets[1].values()],
   all:[...new Map([...sets[1],...sets[0]]).values()]};
}
const solo=(r:Evidence)=>r.solved&&r.help==='solo';
const reliable=(b:Band)=>b.rows.length>=5&&b.rows.filter(solo).length/b.rows.length>=.7;
const highest=(rows:Evidence[])=>bands(rows).filter(reliable).at(-1);
function standardNote(rows:Evidence[],target:number):PathNote|undefined{
 const index=difficulties.indexOf(target);
 if(index<0)return;
 const name=targetLabels[target],best=highest(rows);
 const goal='Mốc tham khảo của lộ trình CSAT là '+name+'. ';
 if(best){
  const delta=difficulties.indexOf(best.level)-index;
  const detail=goal+'Trong 8 tuần, con tự giải đúng '+best.rows.filter(solo).length+'/'+best.rows.length+' bài ở mức '+targetLabels[best.level]+'.';
  if(delta>=0)return {tier:3,title:delta?'Con đang vượt mốc của lộ trình':'Con đang đáp ứng tốt lộ trình',detail};
  if(delta===-1)return {tier:3,title:'Con đang tiến gần mốc của lộ trình',detail};
  if(rows.filter(r=>r.difficulty===target).length<5)
    return {tier:3,title:'Con cần thử thêm bài ở mức '+name,detail};
 }
 const at=rows.filter(r=>r.difficulty===target);
 const known=at.filter(r=>!r.solved||r.help!==null);
 if(known.length>=5&&known.length===at.length&&known.filter(solo).length/known.length<.4)
   return {tier:3,title:'Con nên củng cố thêm kiến thức nền',detail:goal+'Con tự giải đúng '+known.filter(solo).length+'/'+known.length+' bài có đủ thông tin ở mức này.'};
 if(at.length>=5&&known.length===at.length)
   return {tier:3,title:'Con đang luyện để đạt mức '+name,detail:goal+'Con tự giải đúng '+known.filter(solo).length+'/'+at.length+' bài ở mức này.'};
 return {tier:3,title:'Mốc tham khảo của con là mức '+name,detail:goal+'Chưa đủ dữ liệu để kết luận con đã tự giải ổn định ở mức này.'};
}
const median=(values:number[])=>{
 const a=values.slice().sort((x,y)=>x-y);
 return (a[Math.floor((a.length-1)/2)]+a[Math.floor(a.length/2)])/2;
};
function personalNote(current:Evidence[],previous:Evidence[]):PathNote|undefined{
 const oldIds=new Set(previous.map(r=>r.problem_id));
 const fresh=current.filter(r=>!oldIds.has(r.problem_id));
 const before=highest(previous),after=highest(fresh);
 if(before&&after&&after.level>before.level)
  return {tier:4,title:'Con đã chinh phục mức bài khó hơn',detail:'Trong 4 tuần gần nhất, mức con tự giải ổn định tăng từ '+targetLabels[before.level]+' lên '+targetLabels[after.level]+'.'};
 // Compare identical difficulty bands with the same weights for both periods.
 const pairs=bands(fresh).map(b=>[b.rows,previous.filter(r=>r.difficulty===b.level)])
   .filter(([a,b])=>Math.min(a.length,b.length)>=3);
 function compare(filter:(r:Evidence)=>boolean,measure:(a:Evidence[])=>number){
  let old=0,now=0,total=0;
  for(const [a,b] of pairs){
    const x=a.filter(filter),y=b.filter(filter),n=Math.min(x.length,y.length);
    if(n<3)continue;
    total+=n;now+=n*measure(x);old+=n*measure(y);
  }
  return total>=5?{old:old/total,now:now/total}:null;
 }
 const accuracy=compare(()=>true,a=>a.filter(r=>r.solved).length/a.length);
 if(!accuracy)return;
 const autonomy=compare(r=>r.solved&&r.help!=null,a=>a.filter(solo).length/a.length);
 const speed=compare(r=>solo(r)&&r.seconds!==null&&r.seconds>=60,a=>median(a.map(r=>r.seconds!)));
 const change=Math.round(100*(accuracy.now-accuracy.old));
 const detail='So sánh 4 tuần vừa qua với 4 tuần trước đó trên các bài cùng độ khó. ';
 const percent=(n:number)=>Math.round(100*n)+'%';
 const scores=detail+'Tỉ lệ giải đúng từ '+percent(accuracy.old)+' lên '+percent(accuracy.now)+'.';
 if(change>=15)return {tier:4,title:'Con đang tiến bộ rõ rệt',detail:scores};
 if(change>=-3&&autonomy&&Math.round((autonomy.now-autonomy.old)*100)>=15)
  return {tier:4,title:'Con ngày càng tự lập khi làm bài',detail:detail+'Trong các bài giải đúng có ghi nhận hỗ trợ, tỉ lệ tự làm tăng từ '+percent(autonomy.old)+' lên '+percent(autonomy.now)+'.'};
 if(change>=-3&&speed&&speed.now<=speed.old*.8)
  return {tier:4,title:'Con tự giải bài nhanh hơn trước',detail:detail+'Thời gian điển hình để tự giải đúng giảm khoảng '+percent(1-speed.now/speed.old)+'.'};
 if(change>=5)return {tier:4,title:'Con giải đúng nhiều hơn trước',detail:scores};
 if(Math.abs(change)<=3)return {tier:4,title:'Con đang giữ phong độ ổn định',detail:detail+'Tỉ lệ giải đúng thay đổi không quá 3 điểm phần trăm.'};
 if(change<=-10)return {tier:4,title:'Con nên ôn lại những bài còn vướng',detail:detail+'Tỉ lệ giải đúng giảm từ '+percent(accuracy.old)+' xuống '+percent(accuracy.now)+'.'};
}

export function contextualNotes(context:LearningContext|null,rows:Evidence[],today:string):PeerReport|undefined{
 const {current,previous,all}=windows(rows,today);
 const personal=personalNote(current,previous);
 const path=context?.standard?standardNote(all,context.standard):undefined;
 const peer=context?.peer??undefined;
 const notes:PathNote[]=[];
 if(peer){
  const strict=peer.tier===1;
  const titles={
   outstanding:'Con có kết quả nổi bật trong nhóm',strong:'Con làm bài tốt hơn mức thường thấy trong nhóm',
   progress:'Con tiến bộ nhanh hơn phần lớn các bạn trong nhóm',similar:'Kết quả của con gần với mặt bằng chung của nhóm',
   support:'Con nên cùng gia sư ôn lại những bài còn vướng',above:'Con đang làm bài tốt trong nhóm tham khảo',
   near:'Con đang theo kịp nhóm tham khảo',practice:'Con nên luyện thêm cùng gia sư'
  };
  const group=strict?'Ít nhất 10 bạn khác cùng khối và cùng khoảng thời gian học.':
    'Nhóm mở rộng có ít nhất 5 bạn, chênh tối đa 1 khối và 4 tháng học. Các bạn gần con hơn được tính nhiều hơn. Đây chỉ là xu hướng tham khảo.';
  notes.push({tier:peer.tier,title:titles[peer.label],detail:group+' '+(peer.label==='progress'?'So sánh mức tiến bộ trong 4 tuần.':'Dựa trên kết quả 8 tuần.')+' Cập nhật ngày '+peer.week.split('-').reverse().join('/')+'.'});
 }
 if(!peer&&path)notes.push(path);
 if(personal&&!(peer?.label==='progress'&&personal.title.includes('tiến bộ')))notes.push(personal);
 if(peer&&path)notes.push(path);
 if(!notes.length&&current.length&&(!previous.length||current.length<5||previous.length<5))
  notes.push({tier:4,title:'Con đang tích lũy kết quả luyện tập',detail:'Cần thêm bài cùng độ khó ở hai giai đoạn để nhận xét sự tiến bộ.'});
 if(!notes.length)return;
 return {grade:context?.grade,months:context?.months,notes:notes.slice(0,2),extra:notes[2]};
}
