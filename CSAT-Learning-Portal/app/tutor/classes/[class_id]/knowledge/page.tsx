import { PublicationWorkspace } from '@/components/learning/PublicationWorkspace';

export default async function Page({params}:{params:Promise<{class_id:string}>}){
 const ids=await params;
 return <PublicationWorkspace key={ids.class_id} classId={ids.class_id} studentId={null}/>;
}
