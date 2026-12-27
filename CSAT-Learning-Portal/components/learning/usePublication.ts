'use client';

import {useCallback,useEffect,useRef,useState} from 'react';
import type {Suggestions} from '@/lib/topic-targets';
import type {Assessment,Exam,ProgressEntry,Topic,Progress} from '@/lib/learning-progress';

export type Change={ref:string;revision:number;published:boolean}&(
 |{kind:'topic';origin?:'auto'|'manual';body:Topic['body']}
 |{kind:'assessment';body:Assessment['body']}
 |{kind:'exam';body:Exam}
);
export type PeerProfile={grade:number|null;started:string|null;version:number;year:number;month:string};
export type Workspace={peerProfile?:PeerProfile;manual?:string[];weekly?:Record<string,{date:string;reason:string;raised:boolean}>;suggestions?:Suggestions;course:string;version:number;entries:ProgressEntry[];changes:Change[];roster:{id:string;name:string}[]};
type RequestAction='read'|'draft'|'preview'|'publish'|'copy';
export function usePublication(classId:string,studentId:string|null){
 const [data,setData]=useState<Workspace>();
 const [changes,setChanges]=useState<Change[]>([]);
 const [notice,setNotice]=useState('');
 const [error,setError]=useState('');
 const [busy,setBusy]=useState(false);
 const [preview,setPreview]=useState<Progress>();
 const [epoch,setEpoch]=useState(0);
 const version=useRef(0), draft=useRef<Change[]>(changes), saved=useRef<Change[]>(changes);
 const timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
 const queue=useRef(Promise.resolve());
 const request=useCallback(async (action:RequestAction,payload?:unknown)=>{
   const r=await fetch('/api/tutor/publication',{method:'POST',cache:'no-store',
    headers:{'Content-Type':'application/json'},keepalive:action==='draft'&&JSON.stringify(payload).length<12000,
    body:JSON.stringify({action,classId,studentId,version:version.current,payload})});
   const result=await r.json();
   if(!r.ok)throw Error(result.error||'Chưa lưu được. Hãy thử lại.');
   return result;
 },[classId,studentId]);
 const flush=useCallback(()=>{
   clearTimeout(timer.current);
   const task=queue.current.then(async()=>{
    const current=draft.current;
    if(current===saved.current)return;
    const result=await request('draft',current);
    version.current=result.version;
    saved.current=current;
    if(draft.current===current)setNotice(current.length?'Đã lưu nháp':'Đã bỏ thay đổi');
   });
   queue.current=task.catch(()=>{});
   return task;
 },[request]);
 const showError=(e:unknown)=>{setError(e instanceof Error?e.message:'Chưa tải được dữ liệu.');setNotice('')};
 useEffect(()=>{
  let active=true;
  request('read').then((value:Workspace)=>{
   if(!active)return;
   version.current=value.version;
   draft.current=saved.current=value.changes;
   setChanges(value.changes);setData(value);
  }).catch(e=>{if(active)showError(e)});
  const leave=()=>{void flush().catch(showError)};
  const warn=(e:BeforeUnloadEvent)=>{if(saved.current!==draft.current){leave();e.preventDefault();e.returnValue=true}};
  window.addEventListener('beforeunload',warn);
  return ()=>{active=false;window.removeEventListener('beforeunload',warn);leave()};
 },[request,flush]);
 function replace(next:Change[]){
   draft.current=next;setChanges(next);setNotice('Đang lưu nháp…');setError('');setPreview(undefined);
   clearTimeout(timer.current);
   timer.current=setTimeout(()=>{void flush().catch(showError)},550);
 }
 function editTopics(next:Extract<Change,{kind:'topic'}>[]){
   const refs=new Set(next.map(x=>x.ref));
   replace([...draft.current.filter(x=>x.kind!=='topic'||!refs.has(x.ref)),...next]);
 }
 function edit(c:Change){
   replace([...draft.current.filter(x=>x.kind!==c.kind||x.ref!==c.ref),c]);
 }
 function discard(kind?:Change['kind'],ref?:string){
   replace(kind?draft.current.filter(x=>x.kind!==kind||x.ref!==ref):[]);
 }
 async function run(action:Exclude<RequestAction,'read'>,payload?:unknown){
   if(busy)return;
   setBusy(true);setError('');
   try{
    await flush();
    if(action==='draft'){setNotice('Đã lưu nháp');return}
    const result=await request(action,payload);
    if(action==='preview'){setPreview(result);return}
    if(action==='copy'){setNotice('Đã sao chép vào bản nháp. Hãy mở hồ sơ từng bạn để bổ sung nhận xét.');return}
    version.current=result.version;
    draft.current=saved.current=[];
    setChanges([]);setPreview(undefined);
    setNotice('Đã công bố.');setEpoch(e=>e+1);
    setData(undefined);
    const fresh:Workspace=await request('read');
    version.current=fresh.version;
    draft.current=saved.current=fresh.changes;
    setChanges(fresh.changes);setData(fresh);
   }catch(e){showError(e)}finally{setBusy(false)}
 }
 async function saveProfile(payload:unknown){
   if(busy||!data?.peerProfile)return;
   setBusy(true);setError('');
   try{
     await flush();
     const r=await fetch('/api/tutor/publication',{method:'POST',cache:'no-store',
       headers:{'Content-Type':'application/json'},
       body:JSON.stringify({action:'profile',classId,studentId,version:data.peerProfile.version,payload})});
     const profile=await r.json();
     if(!r.ok)throw Error(profile.error||'Không lưu được thông tin học sinh.');
     setData({...data,peerProfile:profile});
     setNotice(profile.started?'Đã lưu thông tin đối chiếu.':'Đã xóa thông tin đối chiếu.');
   }catch(e){showError(e)}finally{setBusy(false)}
 }
 return {data,changes,notice,error,busy,preview,epoch,saveProfile,edit,editTopics,discard,run,closePreview:()=>setPreview(undefined)};
}
