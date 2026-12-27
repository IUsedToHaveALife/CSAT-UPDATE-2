export type Pace = {percent:number|null;pace:'normal'|'slow'|'fast'|null;adjusted?:boolean;review?:boolean};
export function paceLabel(p:Pace){
 if(p.review)return 'Lớp đang ôn tập';
 if(p.percent===100)return 'Đã hoàn thành chương trình';
 return p.pace?{normal:'Đúng nhịp dự kiến',slow:'Chậm hơn dự kiến',fast:'Nhanh hơn dự kiến'}[p.pace]:'Chưa đủ dữ liệu đánh giá tốc độ';
}
export const percentage=(p:number|null)=>p===null?'Cần kiểm tra':p.toLocaleString('vi-VN')+'%';
export type TemplateHint={key:string;hw:string;module:string;num:number;title:string;state:string;assigned:boolean;here:boolean};
export const hintName=(x:Pick<TemplateHint,'module'|'num'|'title'>)=>x.module+' · Buổi '+x.num+' · '+(x.title||'');
export function suggested(rows:TemplateHint[]){
 return rows.find(x=>x.here&&x.state!=='done')??rows.find(x=>x.state==='started')??rows.find(x=>x.state==='new'&&!x.assigned)??rows.find(x=>x.state==='new');
}
