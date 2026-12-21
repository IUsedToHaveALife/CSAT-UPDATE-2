import index from './exam-index.json';
const fold=(s:string)=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replaceAll('đ','d');
export function lookup(params:URLSearchParams){
 const province=params.get('province'),exam=params.get('exam'),year=params.get('year'),q=fold(params.get('q')??'').trim();
 const records=index.records.filter(r=>(!province||r.province===province)&&(!exam||r.exam===exam)
   &&(!year||r.term.includes(year))&&fold([r.area,r.title,r.province,r.id].join(' ')).includes(q));
 const scores=exam&&exam!=='Tuyển sinh 10 Chuyên'?[]:index.scores.filter(r=>(!province||r.province===province)
   &&(!year||String(r.year)===year)&&fold([r.name,r.province,r.route].join(' ')).includes(q));
 const page=Math.max(0,Number.parseInt(params.get('page')??'0',10)||0);
 return {date:index.as_of,provinces:index.provinces,
  exams:[...new Set(index.records.map(r=>r.exam))],total:records.length,records:records.slice(page*10,page*10+10),scores};
}
export type Catalog=ReturnType<typeof lookup>;
