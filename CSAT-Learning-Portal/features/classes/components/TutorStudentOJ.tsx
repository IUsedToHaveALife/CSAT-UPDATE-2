'use client';
import {useState} from 'react';
import {postBusiness} from '@/lib/business-client';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Dialog,DialogContent,DialogTitle,DialogDescription} from '@/components/ui/dialog';

type Account={label:string;version:string};
type Candidate={label:string;id:number;issue:string};
export function TutorStudentOJ({classId,student,name,onSaved}:{classId:string; student:string; name:string; onSaved:()=>void}){
 const [open,setOpen]=useState(false),[busy,setBusy]=useState(false);
 const [account,setAccount]=useState<Account>(),[candidate,setCandidate]=useState<Candidate>();
 const [label,setLabel]=useState(''),[error,setError]=useState(''),[notice,setNotice]=useState('');
 async function run(action:'account'|'preview'|'bind'|'unlink'){
   if(busy)return;
   if(action==='unlink'&&!window.confirm('Gỡ liên kết '+account?.label+' của '+name+' ở tất cả các lớp? Tài khoản trên CSATOJ vẫn được giữ.'))return;
   setBusy(true);setError('');setNotice('');
   const payload={class_id:classId,student,action,version:account?.version};
   const url='/api/local/class-settings';
   try{
     if(action==='account'){
       setOpen(true);setCandidate(undefined);setAccount(undefined);
       const current=await postBusiness<Account>(url,payload);
       setAccount(current);setLabel(current.label);
     }else if(action==='preview'){
       setCandidate(await postBusiness<Candidate>(url,{...payload,label:label.trim()}));
     }else{
       const result=await postBusiness<{pending:boolean}>(url,action==='bind'?{...payload,...candidate}:payload);
       setOpen(false);setNotice(result.pending?'Đã lưu, đang chờ CSATOJ đồng bộ.':'Đã cập nhật liên kết.');
       onSaved();
     }
   }catch(e){setError(e instanceof Error?e.message:'Không tải được liên kết.');}
   finally{setBusy(false);}
 }
 return <div className="text-sm">
   <button className="min-h-11 font-semibold text-primary underline underline-offset-4" onClick={()=>run('account')}>Quản lý liên kết CSATOJ</button>
   {notice&&<p role="status">{notice}</p>}
   <Dialog open={open} onOpenChange={v=>{if(!busy)setOpen(v)}}>
    <DialogContent>
     <DialogTitle>Liên kết CSATOJ · {name}</DialogTitle>
     <DialogDescription>Liên kết áp dụng cho tất cả các lớp của học sinh. Khi đổi hoặc gỡ, kết quả từ tài khoản cũ sẽ ngừng hiển thị.</DialogDescription>
     {account&&<fieldset disabled={busy} className="space-y-4">
       <p className="text-sm">Hiện tại · <strong>{account.label||'Chưa liên kết'}</strong></p>
       <label className="block text-sm">Tên đăng nhập CSATOJ
         <Input className="mt-2" value={label} autoComplete="off" maxLength={150} onChange={e=>{setLabel(e.target.value);setCandidate(undefined);setError('')}}/>
       </label>
       {candidate&&<p className="text-sm [overflow-wrap:anywhere]">Xác nhận liên kết <strong>{candidate.label}</strong> với {name}?</p>}
       <div className="flex flex-wrap gap-2">
         {candidate?<Button onClick={()=>run('bind')}>Xác nhận liên kết</Button>:<Button disabled={!label.trim()||label.trim()===account.label} onClick={()=>run('preview')}>Kiểm tra tài khoản</Button>}
         {account.label&&<Button variant="outline" className="text-destructive" onClick={()=>run('unlink')}>Gỡ liên kết</Button>}
       </div>
     </fieldset>}
     {busy&&<p role="status">Đang xử lý…</p>}
     {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
    </DialogContent>
   </Dialog>
 </div>;
}
