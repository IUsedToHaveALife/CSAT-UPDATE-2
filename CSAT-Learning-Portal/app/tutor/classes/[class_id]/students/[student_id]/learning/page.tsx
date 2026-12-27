import { redirect } from 'next/navigation';

export default async function Page({params}:{params:Promise<{class_id:string;student_id:string}>}) {
  const {class_id,student_id} = await params;
  redirect('/tutor/students/'+encodeURIComponent(student_id)+'?fromClass='+encodeURIComponent(class_id)+'&tab=learning');
}
