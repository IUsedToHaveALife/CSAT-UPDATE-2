'use client';
import {useEffect,useRef,useState} from 'react';
import {LessonCatalog} from './LessonCatalog';
import {assignPage} from '@/features/classes/components/teachingModel';

export function AdminAssignment({room,session,title,onBusy,onSaved}:{
 room:string;session:string;title:string;onBusy?:(v:boolean)=>void;onSaved?:()=>void
}){
 const frame=useRef<HTMLIFrameElement>(null);
 const [advanced,show]=useState(false);
 const [busy,setBusy]=useState(false);
 const [building,setBuilding]=useState(false);
 const [version,refresh]=useState(0);
 useEffect(()=>{
   function changed(event:MessageEvent){
     if(event.origin!==location.origin||event.source!==frame.current?.contentWindow||event.data!=='class-contests-saved')return;
     refresh(v=>v+1);
     onSaved?.();
   }
   function saved(){onSaved?.()}
   window.addEventListener('course-assignment',saved);
   window.addEventListener('message',changed);
   return ()=>{
     window.removeEventListener('message',changed);
     window.removeEventListener('course-assignment',saved);
   };
 },[onSaved]);
 return <>
   <button type="button" className="mb-2 min-h-10 text-sm font-semibold text-primary underline" disabled={busy||building}
     onClick={()=>show(!advanced)}>{advanced?'Quay lại danh sách contest':'Giao theo lộ trình và thiết lập nâng cao'}</button>
   {advanced?<iframe ref={frame} title={title} className="block h-[65dvh] w-full" src={assignPage(room,session)+'&embedded=1'}/>:
    <LessonCatalog key={session+version} classId={room} session={session} onBusy={v=>{setBusy(v);onBusy?.(v)}} onBuilding={setBuilding}/>}
 </>;
}
