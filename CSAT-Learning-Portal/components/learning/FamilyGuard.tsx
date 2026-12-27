'use client';
import {useEffect,useState} from 'react';
import {Bell} from 'lucide-react';
export function FamilyGuard({id,contact,identity,ids}:{id?:string;contact?:number;identity?:number;ids:string[]}){
 const fingerprint=JSON.stringify({id,contact,identity,ids});
 useEffect(()=>{
   let running=false,dead=false;
   const refresh=async()=>{
     if(dead||running||document.hidden)return;
     running=true;
     try{
       const r=await fetch('/api/parents/family',{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000)});
       const changed=!r.ok||JSON.stringify(await r.json())!==fingerprint;
       if(changed&&!dead&&[200,401,403].includes(r.status)){
         document.getElementById('parent-main')?.replaceChildren();
         window.location.replace('/parents?accessChanged=1');
       }
     }catch{/* A network interruption does not change the selected student. */}
     finally{running=false}
   };
   const timer=setInterval(refresh,30000);
   window.addEventListener('pageshow',refresh);window.addEventListener('focus',refresh);
   document.addEventListener('visibilitychange',refresh);
   return ()=>{dead=true;clearInterval(timer);window.removeEventListener('pageshow',refresh);window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',refresh)};
 },[fingerprint]);
 return null;
}

export function ChildPicker({list,current,month}:{list:{student_id:string;name:string}[];current:string;month:string}){
 const [hash,setHash]=useState('');
 useEffect(()=>{
   const update=()=>setHash(location.hash);
   update();
   window.addEventListener('hashchange',update);
   return ()=>window.removeEventListener('hashchange',update);
 },[]);
 return <nav className="family-picker print:hidden" aria-label="Chọn con">
   <a href={'/parents'}>← Các con của tôi</a>
   <a className="family-alert-link" href="/parents?panel=news#family-center"><Bell size={16}/>Thông báo gia đình</a>
   <div>{list.map((c,i)=>{
     const params=new URLSearchParams({student:c.student_id});
     if(month)params.set('month',month);
     return <a key={c.student_id} href={'/parents?'+params.toString()+hash}
        aria-current={c.student_id===current?'page':undefined}>
       {c.name}{list.some((s,j)=>i!==j&&s.name===c.name)?' · '+(i+1):''}
     </a>;
   })}</div>
 </nav>;
}

export function ClassPicker({rooms,current,month}:{month?:string;rooms:{id:string;name:string}[];current:string}){
 if(rooms.length<2)return null;
 return <label className="mt-3 flex max-w-full flex-wrap items-center gap-2 text-sm font-semibold">
   Chọn lớp
   <select aria-label="Chọn lớp" className="min-h-11 min-w-0 max-w-full rounded-lg border bg-background px-3 text-foreground"
    value={current} onChange={event=>{
      const url=new URL(window.location.href);
      url.searchParams.set('room',event.target.value);
      url.searchParams.delete('page');
      url.searchParams.delete('viewYear');
      url.searchParams.delete('viewMonth');
      if(month)url.searchParams.set('month',month);
      url.hash='';
      window.location.assign(url.href);
    }}>
    {rooms.map((r,i)=><option key={r.id} value={r.id}>{r.name}{rooms.some(s=>s.id!==r.id&&s.name===r.name)?' · '+(i+1):''}</option>)}
   </select>
 </label>;
}
