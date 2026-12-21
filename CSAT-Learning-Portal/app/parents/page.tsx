import {FamilyOverview} from '@/components/learning/FamilyOverview';
import type {FamilyData} from '@/lib/family-board';
import {liveHomework} from '@/lib/companion-local';
import {FamilyGuard} from '@/components/learning/FamilyGuard';
import { Suspense } from 'react';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { LoadingStatus } from '@/components/ui/LoadingStatus';
import Link from 'next/link';
import { z } from 'zod';
import { ParentLinkForm } from '@/components/auth/ParentLinkForm';
import { parentAssessment } from '@/lib/parent-assessment';
import { familyRevision, parentSession } from '@/lib/parent-auth';
import { monthSchema } from '@/lib/learning';
import type { ParentLearningData } from '@/lib/parent-learning';
import { ParentShell } from '@/components/learning/ParentShell';
import { ParentLogoutButton } from './logout-button';
import { ParentPortalView } from '@/components/learning/ParentPortalView';
export const dynamic = 'force-dynamic';
const localUpdate = process.env.NODE_ENV==='development' && process.env.APP_ORIGIN==='http://127.0.0.1:3116';
export const metadata=localUpdate?{title:{absolute:'CSAT UPDATE 2 · Cổng phụ huynh'}}:{};
type PortalProps = { searchParams: Promise<{student?:string;month?:string;viewMonth?:string;viewYear?:string;page?:string;preview?:string;accessChanged?:string;panel?:string;view?:string}> };
export default async function ParentPortal(props: PortalProps) {
 // A full document must remain readable without the script that reveals streamed HTML.
 if ((await headers()).get('sec-fetch-dest') !== 'empty') return <ParentOverview {...props} />;
 return <Suspense fallback={<LoadingStatus>Đang mở cổng phụ huynh…</LoadingStatus>}><ParentOverview {...props} /></Suspense>;
}
async function ParentOverview({searchParams}: PortalProps){
 const session=await parentSession();if(!session)redirect('/login');
 if(session.access.state==='unlinked')return <ParentShell navigationEnabled={false}><ParentLinkForm/></ParentShell>;
 if(session.access.state!=='active')return <AccessMessage message="Liên kết đã bị khóa. Vui lòng liên hệ CSAT để kiểm tra."/>;
 const params=await searchParams;
 const parsed=z.object({student:z.string().uuid().optional(),month:monthSchema.optional(),page:z.coerce.number().int().min(0).max(10000).default(0)}).safeParse({
   ...params,month:params.viewYear!==undefined||params.viewMonth!==undefined
    ? (typeof params.viewYear==='string'&&typeof params.viewMonth==='string'?params.viewYear+'-'+params.viewMonth:null)
    : params.month
 });
 if(!parsed.success)redirect('/parents');
 const access=session.access;
 const children=access.children??[];
 const guard=<><FamilyGuard {...familyRevision(access)}/>{params.accessChanged==='1'&&<p className="p-3 text-center bg-amber-50" role="status">Danh sách hồ sơ bạn có thể xem vừa thay đổi.</p>}</>;
 // The local app opens the upgraded report without a preview query. Keep the baseline for QA.
 const mode=localUpdate&&params.preview==='legacy'?'legacy':params.preview==='compare'?'compare':undefined;
 if(!parsed.data.student&&children.length>1){
   const family=await session.supabase.rpc('parent_family_board',{p_month:parsed.data.month??null});
   if(family.error||!family.data?.children?.length)return <AccessMessage message="Chưa tải được danh sách các con. Vui lòng thử lại."/>;
   const board=family.data as FamilyData;
   if(localUpdate&&mode!=='legacy'){
     for(const child of board.children){
       const bill=await session.supabase.rpc('parent_tuition',{p_student:child.student_id});
       if(!bill.error&&bill.data){
         child.tuition=bill.data;
         child.invoices=bill.data.invoices;
         child.provisional=bill.data.provisional;
       }
     }
   }
   const now=Date.now();
   const homework=await Promise.all(board.children.map(c=>c.oj?liveHomework(c.student_id,session.user.id,now).catch(()=>null):null));
   const current=await session.supabase.rpc('parent_access');
   if(current.error||current.data?.state!=='active'||JSON.stringify(familyRevision(current.data))!==JSON.stringify(familyRevision(access)))
     return <AccessMessage message="Quyền xem đã thay đổi. Hãy mở lại danh sách các con."/>;
   const panel=params.panel==='calendar'||params.panel==='fees'||params.panel==='news'?params.panel:undefined;
   return <>{guard}<FamilyOverview family={board} preview={mode} homework={homework} panel={panel} monthView={params.view==='month'}/></>;
 }
 const {data,error}=await session.supabase.rpc('parent_portal',{p_student_id:parsed.data.student||null,p_month:parsed.data.month||null,p_review_page:parsed.data.page});
 if(error){
  if(error.code==='42501')return <AccessMessage message="Phiên đăng nhập đã hết hạn hoặc bạn không còn quyền xem hồ sơ này. Vui lòng đăng nhập lại bằng Google." />;
  return <AccessMessage message="Chưa tải được đầy đủ thông tin. Vui lòng thử lại sau hoặc liên hệ CSAT." />;
 }
 const portal=data as ParentLearningData;
 if(!portal?.student)return <AccessMessage message="Hồ sơ chưa được liên kết với học sinh. Vui lòng liên hệ CSAT để kiểm tra." />;
 const progress=await session.supabase.rpc('learning_progress_view',{p_student:portal.student.student_id,p_class:null});
 if(progress.error?.code==='42501')return <AccessMessage message="Liên kết vừa thay đổi. Hãy mở lại hồ sơ."/>;
 const view=!progress.error&&Array.isArray(progress.data?.entries)?progress.data:undefined;
 const assessment=view?await parentAssessment(portal.student.student_id,session.user.id,view):undefined;
 const preview=mode;
 if(localUpdate&&preview!=='legacy'){
   const bill=await session.supabase.rpc('parent_tuition',{p_student:portal.student.student_id});
   if(!bill.error&&bill.data)portal.tuition=bill.data;
   const periods=await session.supabase.rpc('parent_growth',{p_student:portal.student.student_id});
   if(!periods.error&&Array.isArray(periods.data)&&periods.data.length===2)portal.growthPeriods=periods.data;
 }
 const check=await session.supabase.rpc('parent_access');
 if(check.error||check.data?.state!=='active'||check.data?.parent_id!==access.parent_id||check.data?.contact_revision!==access.contact_revision||
   check.data?.revision!==access.revision||!(check.data?.student_id===portal.student.student_id||check.data?.children?.some((c:{student_id:string})=>c.student_id===portal.student!.student_id)))
   return <AccessMessage message="Liên kết đã thay đổi. Mở lại danh sách các con."/>;
 portal.students=children;
 return <>{guard}<ParentPortalView localUpdate={localUpdate} key={portal.student.student_id} preview={preview} portal={{...portal, progress:assessment?{...view,assessment}:view, progressUnavailable:!!progress.error&&progress.error.code!=='PGRST202'}}/></>;
}
function AccessMessage({message}:{message:string}){return <ParentShell navigationEnabled={false}><div className="parent-card space-y-5"><h1 className="text-2xl font-bold">Cổng phụ huynh</h1><p role="status">{message}</p><div className="flex gap-3"><Link className="csat-btn" href="/parents">Thử lại</Link><ParentLogoutButton/></div></div></ParentShell>;}
