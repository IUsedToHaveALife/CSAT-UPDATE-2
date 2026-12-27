'use client';

import {LockKeyhole,Sparkles} from 'lucide-react';
import {useState,useEffect} from 'react';
import {classCourse,type Course} from '@/lib/class-course';
import {Button} from '@/components/ui/button';
import {Card,CardContent,CardHeader,CardTitle} from '@/components/ui/card';
import {classProgramLabel} from '@/lib/class-programs';
import {difficulties,subjects,type Topic} from '@/lib/learning-progress';
import {recommendTopics,targetHints,targetLabels} from '@/lib/topic-targets';
import {sampleTask} from '@/lib/topic-examples';
import {topicName} from './ParentProgress';
import type {Editor} from './PublicationWorkspace';
import type {Workspace,Change} from './usePublication';

const field='min-h-11 rounded-lg border bg-background px-3 text-sm';
const colors:Record<number,string>={
  800:'bg-emerald-50 text-emerald-900 border-emerald-200',
  1000:'bg-blue-50 text-blue-900 border-blue-200',
  1200:'bg-yellow-50 text-yellow-900 border-yellow-200',
  1500:'bg-orange-50 text-orange-900 border-orange-200',
  1800:'bg-rose-50 text-rose-900 border-rose-200',
  2000:'bg-rose-100 text-rose-950 border-rose-300'
};
type Draft=Extract<Change,{kind:'topic'}>;
const fallback=recommendTopics('',[]);

export function ClassTopics({classId,data,editor}:{classId:string;data:Workspace;editor:Editor}){
  const [filter,setFilter]=useState('');
  const [course,setCourse]=useState<Course>();
  const [scope,setScope]=useState<string[]>([]);
  const [view,setView]=useState('all');
  const [saving,setSaving]=useState(false),[notice,setNotice]=useState('');
  const [expanded,setExpanded]=useState<Record<string,boolean>>({});
  useEffect(()=>{
    let active=true;
    classCourse(classId).then(c=>{
      if(active){setCourse(c);setScope(c.topics??[]);if(c.id)setView('scope')}
    }).catch(e=>{if(active)setNotice(e.message)});
    return ()=>{active=false};
  },[classId]);
  async function saveScope(){
    if(!course||saving)return;
    setSaving(true);setNotice('');
    try{
      const updated=await classCourse(classId,'scope',{revision:course.revision,topics:scope});
      setCourse(updated);setScope(updated.topics??[]);setNotice('Đã lưu phạm vi kiến thức.');
    }catch(e){setNotice((e as Error).message)}finally{setSaving(false)}
  }
  const [learned,setLearned]=useState(false);
  const [example,setExample]=useState('');
  const [selected,setSelected]=useState<string[]|null>(null);
  const program=classProgramLabel(course?.code??data.suggestions?.program,'Chưa phân loại');
  const latest=Object.values(data.weekly??{}).map(w=>w.date).sort().at(-1);
  const all=Object.keys(subjects).sort((a,b)=>a.localeCompare(b,'vi',{numeric:true})).map((ref,i)=>{
    const topic=data.entries.find((t):t is Topic=>t.kind==='topic'&&t.ref===ref);
    const change=editor.changes.find((t):t is Draft=>t.kind==='topic'&&t.ref===ref);
    const suggestion=data.suggestions?.topics[ref]??fallback[ref];
    const body=change?.body??topic?.body;
    const taught=!!((change?.published??topic?.published)&&body?.taught);
    const target=body?.target??suggestion.target;
    const locked=data.manual?.includes(ref)??false;
    const manual=change?change.origin!=='auto':locked;
    return {ref,manual,locked,title:topicName(ref),topic,change,suggestion,taught,target,position:body?.position??i+1};
  });
  type Row=typeof all[number];
  const taught=all.filter(t=>t.taught);
  const prefix=(ref:string)=>ref.match(/^[A-Z]+/)?.[0]??'Khác';
  const standard=(ref:string)=>course?.defaults?.includes(ref);
  const basis=(ref:string)=>!!course?.defaults?.length&&prefix(ref)<prefix(course.defaults[0]);
  const dirty=!!course?.id&&(scope.length!==course.topics?.length||scope.some(x=>!course.topics?.includes(x)));
  const rows=(learned?taught:all).filter(t=>{
    if(filter.trim())return [t.title,t.ref,subjects[t.ref]].join(' ').toLowerCase().includes(filter.trim().toLowerCase());
    if(view==='scope')return scope.includes(t.ref)||course?.topics?.includes(t.ref);
    if(view==='extra')return !standard(t.ref)&&(scope.includes(t.ref)||course?.topics?.includes(t.ref));
    if(view==='base')return basis(t.ref);
    return true;
  });
  const groups=[...new Set(rows.map(t=>prefix(t.ref)))];
  const activeGroup=prefix(rows.find(t=>!t.taught&&scope.includes(t.ref))?.ref??rows[0]?.ref??'');
  const candidates=taught.filter(t=>t.target!==t.suggestion.target&&!t.manual);

  function draft(t:Row,on:boolean,target:number,origin:Draft['origin']):Draft{
    return {kind:'topic',ref:t.ref,revision:t.change?.revision??t.topic?.revision??0,published:true,origin,
      body:{taught:on,target,position:t.position}};
  }
  function modify(t:Row,on:boolean,target:number,origin:Draft['origin']){
    const prev=t.topic;
    if((!on&&!prev?.published)||(prev?.published&&prev.body.taught===on&&prev.body.target===target&&t.locked===(origin==='manual'))){
      editor.discard('topic',t.ref);
    }else editor.edit(draft(t,on,target,origin));
  }
  function apply(){
    const changes=candidates.filter(t=>selected?.includes(t.ref)).map(t=>draft(t,true,t.suggestion.target,'auto'));
    if(changes.length)editor.editTopics(changes);
    setSelected(null);
  }
  return <Card>
    <CardHeader className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <CardTitle>Đã học {taught.length} chủ đề</CardTitle>
        <p className="mt-2 text-sm text-muted-foreground">Chương trình {program}</p>
      </div>
      <Button variant="outline" className="h-auto min-h-11 whitespace-normal" aria-expanded={selected!==null}
        onClick={()=>setSelected(selected?null:candidates.filter(t=>!t.topic?.published).map(t=>t.ref))}>
        Áp dụng mức đề xuất cho cả lớp
      </Button>
    </CardHeader>
    <CardContent className="space-y-4">
      <p className="text-sm"><span className="inline-flex items-center gap-2 font-semibold"><Sparkles size={16} aria-hidden/> Tự động cập nhật lúc 23:59 Chủ nhật</span>
        {latest&&<span className="ml-2 text-muted-foreground">· Đã kiểm tra {latest.split('-').reverse().join('/')}</span>}
        <span className="mt-1 block text-muted-foreground">Đổi mức để khóa theo lựa chọn của bạn. Chỉ các chủ đề đã học và công bố mới được tự động nâng mức.</span></p>
      {data.suggestions?.partial&&<p className="text-sm text-muted-foreground">Chưa lấy đủ dữ liệu CSATOJ. Chủ đề có dưới 3 bài sẽ dùng mức của chương trình.</p>}
      {selected&&<div className="space-y-3 rounded-xl border p-4 text-sm">
        <strong>{candidates.length?'Chọn chủ đề để cập nhật bản nháp':'Không có đề xuất mới cần áp dụng'}</strong>
        <p>Giữ nguyên bản nháp đã chỉnh tay. Mức đã công bố chỉ thay đổi khi bạn chọn lại chủ đề và công bố cho cả lớp.</p>
        {candidates.map(t=><label key={t.ref} className="flex items-center gap-2">
          <input type="checkbox" checked={selected.includes(t.ref)}
            onChange={e=>setSelected(e.target.checked?[...selected,t.ref]:selected.filter(x=>x!==t.ref))}/>
          {t.title} · {targetLabels[t.target]} → {targetLabels[t.suggestion.target]}
        </label>)}
        <div className="flex flex-wrap gap-2">
          {!!candidates.length&&<Button disabled={!selected.length} onClick={apply}>Áp dụng vào bản nháp</Button>}
          <Button variant="outline" onClick={()=>setSelected(null)}>Đóng</Button>
        </div>
      </div>}
      <div className="flex flex-wrap items-center gap-4">
        <input className={field+' w-full sm:w-72'} aria-label="Tìm chủ đề" placeholder="Tìm theo tên hoặc mã chủ đề" value={filter} onChange={e=>{setFilter(e.target.value);setExpanded({})}}/>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={learned} onChange={e=>{setLearned(e.target.checked);setExpanded({})}}/> Chỉ xem đã học</label>
      </div>
      {course?.id?<div className="space-y-3 rounded-xl border bg-muted/30 p-3 text-sm">
        <p><b>{scope.length} chủ đề trong khóa</b> · Chọn phạm vi trước khi dạy. Dấu “Đã học” được công bố riêng và không quyết định mức nắm bài của từng em.</p>
        <div className="flex flex-wrap gap-2">
          {Object.entries({scope:'Trong khóa',base:'Kiến thức nền',extra:'Bổ sung',all:'Tất cả'}).map(([key,title])=>
            <button key={key} type="button" aria-pressed={view===key&&!filter} className={'rounded-lg border px-3 py-2 '+(view===key&&!filter?'bg-primary text-primary-foreground':'bg-background')}
              onClick={()=>{setView(key);setFilter('');setExpanded({})}}>{title}</button>)}
        </div>
        {view==='base'&&<p>Chỉ chọn nội dung cần ôn trong khóa. Việc chọn không xác nhận học sinh đã nắm kiến thức.</p>}
        {dirty&&<div className="flex flex-wrap gap-3">
          <Button type="button" disabled={saving} onClick={saveScope}>Lưu phạm vi</Button>
          <Button type="button" variant="outline" disabled={saving} onClick={()=>setScope(course.topics??[])}>Hoàn tác</Button>
        </div>}
      </div>:course&&<a href={'/tutor/classes/'+classId} className="block text-sm text-primary underline">Xác nhận chương trình ở trang lớp để chọn trước kiến thức</a>}
      {notice&&<p role="status">{notice}</p>}
      <div className="space-y-2">
       {groups.map(group=>{
        const items=rows.filter(t=>prefix(t.ref)===group);
        const show=expanded[group]??(!!filter.trim()||learned||group===activeGroup||groups.length===1);
        return <section key={group} className="rounded-xl border bg-card">
         <button type="button" aria-expanded={show} className="flex w-full flex-wrap items-center justify-between gap-2 p-4 text-left" onClick={()=>setExpanded({...expanded,[group]:!show})}>
          <b>{show?'▾':'▸'} Nhóm {group}</b>
          <span className="text-sm text-muted-foreground">{items.filter(t=>t.taught).length}/{items.length} đã học</span>
         </button>
         {show&&<div className="divide-y border-t px-4">
        {items.map(t=>{
          const {ref,target,suggestion:s}=t;
          const open=example===ref;
          return <div key={ref} className="py-3">
            {course?.id&&<label className="mb-1 flex items-center gap-2 text-sm text-muted-foreground">
              <input type="checkbox" aria-label={'Trong khóa '+ref} checked={scope.includes(ref)} disabled={saving}
                onChange={e=>{setScope(e.target.checked?[...scope,ref]:scope.filter(x=>x!==ref));setNotice('')}}/>
              Trong khóa · {standard(ref)?'Theo chương trình':scope.includes(ref)?'Bổ sung':basis(ref)?'Kiến thức nền':'Ngoài chương trình'}
            </label>}
            <div className="flex min-h-11 flex-wrap items-center gap-x-4 gap-y-2">
              <label className="flex min-w-0 flex-1 basis-full items-center gap-3 md:basis-52">
                <input aria-label={'Đã học '+ref} type="checkbox" className="size-5 shrink-0" checked={t.taught}
                  onChange={e=>modify(t,e.target.checked,t.change?.body.target??(t.topic?.body.taught?t.target:s.target),t.manual?'manual':'auto')}/>
                <span><span className="text-muted-foreground">{t.taught?'Đã học':'Chưa học'} · {ref} · </span>{t.title}
                {t.change&&<small className="block text-amber-700">{t.change.origin==='manual'?'Đã chỉnh tay · ':''}Chưa công bố</small>}</span>
              </label>
              {t.taught&&<button type="button" aria-label={(t.manual?'Trả về tự động ':'Khóa mức ')+ref}
                onClick={()=>modify(t,true,t.target,t.manual?'auto':'manual')}
                className={'inline-flex min-h-11 items-center gap-1 text-sm '+(t.manual?'text-amber-800':'text-primary')}>
                {t.manual?<><LockKeyhole size={15}/>Trả về tự động</>:<><Sparkles size={15}/>Tự động</>}
              </button>}
              {t.change&&<button className="text-xs underline" onClick={()=>editor.discard('topic',ref)}>Hoàn tác</button>}
              {t.taught&&<div className="flex max-w-full flex-wrap items-center gap-3">
                <button className="min-h-11 text-sm text-primary underline" aria-expanded={open} aria-label={'Bài mẫu '+ref}
                  onClick={()=>setExample(open?'':ref)}>{open?'Thu gọn':'Bài mẫu'}</button>
                <select className={'min-h-11 w-52 max-w-full rounded-lg border px-2 text-sm font-semibold '+colors[target]}
                  aria-label={'Mức mục tiêu '+ref} value={target} onChange={e=>modify(t,true,Number(e.target.value),'manual')}>
                  {difficulties.map(n=><option className="bg-background text-foreground" key={n} value={n}>{targetLabels[n]}</option>)}
                </select>
              </div>}
            </div>
            {t.taught&&!t.manual&&data.weekly?.[ref]?.reason.startsWith('Nhiều học sinh')&&
              <p className="mt-1 text-sm text-amber-800">{data.weekly[ref].reason}</p>}
            {open&&t.taught&&<div className="mt-2 space-y-2 rounded-xl bg-muted/60 p-4 text-sm">
              <p><strong>{targetLabels[target]}</strong> · {targetHints[target]}</p>
              <p>{s.examples[target]?'Bài đã giao · '+s.examples[target]:'Bài minh họa · '+sampleTask(ref,target)}</p>
              <p className="text-muted-foreground">Đề xuất <strong>{targetLabels[s.target]}</strong> · {s.count<3?
                'Có '+s.count+' bài phù hợp, dùng mức mặc định của chương trình.':
                'Dựa trên độ khó của '+s.count+' bài khác nhau và mức của chương trình ('+targetLabels[s.base]+').'}</p>
              {data.weekly?.[ref]&&<p>Đánh giá tuần · {data.weekly[ref].reason}</p>}
              {target!==s.target&&<Button variant="outline" onClick={()=>modify(t,true,s.target,'auto')}>Dùng mức đề xuất</Button>}
            </div>}
          </div>;
        })}
         </div>}
        </section>;
       })}
        {!rows.length&&<p>Không có chủ đề phù hợp.</p>}
      </div>
      <p className="text-sm text-muted-foreground">Đổi mức hoặc bỏ đánh dấu chủ đề đã công bố sẽ yêu cầu xác nhận lại đánh giá của chủ đề đó.</p>
    </CardContent>
  </Card>;
}
