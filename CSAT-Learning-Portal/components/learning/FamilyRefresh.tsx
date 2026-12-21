'use client';
import {useEffect} from 'react';
import {useRouter} from 'next/navigation';

export function FamilyRefresh(){
 const router=useRouter();
 useEffect(()=>{
   let last=Date.now();
   function update(){
     if(!document.hidden&&Date.now()-last>=55000){last=Date.now();router.refresh()}
   }
   const interval=setInterval(update,60000);
   document.addEventListener('visibilitychange',update);
   return ()=>{clearInterval(interval);document.removeEventListener('visibilitychange',update)};
 },[router]);
 return null;
}
