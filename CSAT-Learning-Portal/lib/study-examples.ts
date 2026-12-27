import type {StudyRoom} from './study-report';
import type {Contest,Exercise} from './contest-feedback';

export const examples:[string,string,number,string?][]=[
 ['An','Hai lớp · học đều và tăng hạng ở A1',0],['Bình','Nghỉ không phép · bỏ BTVN',2],
 ['Chi','Dưới mục tiêu · tụt hạng',2],['Duy','Dồn bài sát hạn',1],
 ['Hà','Mất tập trung',3],['Lan','Chuyên cần và BTVN tăng',4],
 ['Minh','Nhóm thi đổi nhẹ · tăng vị trí',5],['Ngọc','Nhóm thi đổi nhiều',1],
 ['Phúc','Thiếu hạng tháng này',3],['Quân','Lớp một học sinh',1],
 ['Trang','Chưa đủ dữ liệu',6],['Vi','Nhóm thi đổi nhẹ · giảm vị trí',2],
 ['Yến','Bỏ bài về nhà · tỷ lệ nộp giảm',1],
 ['Long','Hay nộp thiếu bài',2,'partial'],['Mai','Bỏ xen kẽ cả đợt bài',1,'gaps'],
 ['Nam','Có mặt nhưng ít nộp bài',2,'blank'],['Oanh','Kết quả không đều',1,'uneven'],
 ['Phong','Thử nhiều lần vẫn sai',1,'stuck'],['Quỳnh','Nộp đủ nhưng sai nhiều',2,'homeworkErrors'],
 ['Sơn','Dồn nhiều đợt vào một ngày',1,'clustered'],['Thảo','Thường xem lời giải mẫu',1,'solution'],
 ['Uyên','Thường cần gợi ý',1,'hints'],['Vân','Tự giải bài nhiều hơn',0,'independent'],
 ['Xuân','Kiên trì sửa lỗi trên lớp',0,'repaired'],['Bảo','Đúng ngay lần nộp đầu',0,'first'],
 ['Cường','Nhóm dẫn đầu',3,'leading'],['Đạt','Hoàn thành bài sớm',0,'early'],
 ['Giang','Chia bài ra nhiều ngày',0,'spread'],['Huy','Sửa bài ở nhà tốt hơn',0,'homeRepair'],
 ['Khánh','Theo kịp lớp',1,'steady'],['Linh','Thường thiếu bài trên lớp',1,'near'],
 ['My','Giảm nộp sát hạn',0,'earlier'],['Nhân','Ít tự giải hơn',2,'lessSolo'],
 ['Trúc','Cần gia sư hướng dẫn',1,'tutor']
];

const day=86400000;
export function studyExample(k:number){
 const [name,,,kind]=examples[k];
 const room:StudyRoom={room:'demo',course:'demo',code:'A1',name:name+' · A1',today:'2026-12-25',review:false,lessons:[],route:[]};
 const contests:Contest[]=[];
 for(let i=0;i<(k===10?2:12);i++){
  const current=i>=6||k===10;
  const date='2026-'+(current?'12':'11')+'-'+(10+2*(i%6));
  const present=!((current&&k===1||!current&&k===5)&&i%6<2);
  room.lessons.push({date,id:date,present,everyone:present,distracted:k===4&&current&&i>=10});
  if(!present)continue;
  const cohort=k===9?'1':current&&k===7?'1,2,7,8,9':current&&(k===6||k===11)?'1,2,3,4,5,6':'1,2,3,4,5';
  const up=k===0||k===6||k===7,down=k===2||k===11;
  const rank=kind==='leading'||k===9?1:k===8&&current&&i>=9?undefined:up||down?(current===up?2:4)+(i%6===0?1:0):3;
  for(const home of [false,true]){
   const start=Date.parse(date+'T07:00:00+07:00');
   const clustered=home&&current&&kind==='clustered';
   const due=clustered?Date.parse('2026-12-24T07:00:00+07:00')+(i%6)*3600000:start+(home?4*day:3600000);
   const skip=home&&((current&&(k===1||k===12)||!current&&k===5)&&i%6>=3||current&&kind==='gaps'&&(i===7||i===10));
   const weak=!home&&(k===2&&current||k===0&&!current);
   const tasks=Array.from({length:4},(_,j):Exercise=>{
     const empty=skip||current&&(home?kind==='partial'&&j>=2:
       kind==='blank'||kind==='uneven'&&i%2===1&&j>0||kind==='steady'&&i===11||kind==='near'&&j===3);
     const needsFix=home?kind==='homeRepair'&&j<2:
       kind==='repaired'&&j<2||kind==='first'&&!current&&j<2||k===9&&i%2===1&&j<2;
     const stuck=!home&&current&&kind==='stuck'&&j===3;
     const failed=stuck||weak&&j>1||needsFix&&!current&&kind!=='first'&&k!==9||
       home&&current&&kind==='homeworkErrors'&&j>=2;
     const score=empty||failed?0:1;
     const wrong=empty?0:stuck?3:failed||needsFix?1:0;
     const late=home&&(current&&k===3||!current&&kind==='earlier');
     const first=empty?undefined:late?due-3600000:clustered?Date.parse('2026-12-21T17:00:00+07:00'):
       start+600000+(home&&current&&(kind==='spread'||k===6||k===11)&&j>=2?day:0);
     const finished=score&&(!home||kind==='early'||k===5||k===8||needsFix)?first!+wrong*600000:undefined;
     let solo:string|undefined;
     if(!home){
       if(kind==='independent'||kind==='lessSolo')solo=current===(kind==='independent')?'solo':'hint';
       if(current&&kind==='solution')solo='solution';
       if(current&&kind==='hints')solo='hint';
       if(current&&kind==='tutor')solo='tutor';
       if(k===0||k===7)solo='solo';
     }
     return {id:contests.length*10+j,max:1,score,tries:wrong+score,first,finished,wrong,correct:score,solo,
       level:1,topics:[],optional:false,opened:!empty,returned:false};
   });
   contests.push({id:contests.length+1,key:date+home,sessionId:date,room:room.room,date,start,due,
    category:home?'homework':'classwork',name:date,cohort,classSize:cohort.split(',').length,rank,away:false,pending:false,hidden:[],tasks});
  }
 }
 return {room,contests,now:Date.parse('2026-12-25T21:00:00+07:00')};
}
