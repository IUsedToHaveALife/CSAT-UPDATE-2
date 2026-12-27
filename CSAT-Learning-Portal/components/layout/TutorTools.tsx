'use client';

import { useState, type ReactNode, type MouseEvent } from 'react';
import dynamic from 'next/dynamic';
import {Dialog, DialogContent, DialogTitle, DialogDescription} from '@/components/ui/dialog';

const Session = dynamic(()=>import('@/features/attendance/TutorSession').then(m=>m.TutorSession));
const Topics = dynamic(()=>import('@/components/learning/PublicationWorkspace').then(m=>m.PublicationWorkspace));
const Contests = dynamic(()=>import('@/components/oj/LessonCatalog').then(m=>m.LessonCatalog));

type Tool = {path:string; room:string; session?:string; section:string|null; knowledge:boolean};

export function TutorTools({children}:{children:ReactNode}){
  const [tools,setTools]=useState<Tool[]>([]);
  const [active,select]=useState('');
  function open(e:MouseEvent){
    if(e.button||e.metaKey||e.ctrlKey||e.altKey||e.shiftKey||e.defaultPrevented)return;
    const a=(e.target as Element).closest('a');
    if(!a||a.origin!==location.origin||a.target||a.hasAttribute('download'))return;
    const match=a.pathname.match(/^\/tutor\/classes\/([a-f0-9-]{36})(?:\/session\/([a-f0-9-]{36})|\/knowledge)?$/i);
    if(!match)return;
    const query=new URLSearchParams(a.search);
    const knowledge=a.pathname.endsWith('/knowledge');
    if(!knowledge&&!match[2]&&query.get('contest')!=='other')return;
    e.preventDefault();
    const tool={path:a.pathname, room:match[1], session:match[2], section:query.get('section'),knowledge};
    setTools(old=>[...old.filter(t=>t.path!==tool.path),tool]);
    select(tool.path);
  }
  return <>
    <div className="contents" onClickCapture={open}>{children}</div>
    {tools.map(tool=><ToolDialog key={tool.path} tool={tool} open={active===tool.path}
      close={retain=>{
        select('');
        if(!retain)setTools(old=>old.filter(t=>t.path!==tool.path));
      }}/>)}
  </>;
}

function ToolDialog({tool,open,close}:{tool:Tool;open:boolean;close:(retain:boolean)=>void}){
  const [busy,setBusy]=useState(false);
  const [building,setBuilding]=useState(false);
  const [tab,setTab]=useState<string|null>(null);
  const title=tool.session?'Chi tiết buổi học':tool.knowledge?'Kiến thức của lớp':'Cuộc thi riêng của lớp';
  return <Dialog open={open} onOpenChange={next=>{
    if(!next&&!busy){setTab(null);close(building)}
  }}>
    <DialogContent keepMounted={building} className="max-h-[92dvh] max-w-[calc(100%-1rem)] grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)] gap-0 overflow-hidden p-0 sm:max-w-5xl">
      <div className="border-b py-3 pl-4 pr-12">
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription className="sr-only">Đóng để quay lại màn hình trước.</DialogDescription>
      </div>
      <div className="min-w-0 overflow-y-auto overscroll-contain p-3 [overflow-wrap:anywhere] sm:p-5">
        {tool.session?<Session classId={tool.room} sessionId={tool.session} section={tab??tool.section} selectSection={setTab} onBusy={setBusy} onBuilding={setBuilding}/>:
          tool.knowledge?<Topics classId={tool.room} studentId={null} embedded onBusy={setBusy}/>:
          <Contests classId={tool.room} session={null} onBusy={setBusy} onBuilding={setBuilding}/>}
      </div>
    </DialogContent>
  </Dialog>;
}
