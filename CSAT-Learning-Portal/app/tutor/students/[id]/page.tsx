'use client';

import { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { StudentHandoff } from '@/features/students/components/StudentAdmin';
import { localOJ } from '@/components/oj/AdminLinks';
import { StudentDetailView } from '@/features/students/components/StudentDetailView';
import { PublicationWorkspace } from '@/components/learning/PublicationWorkspace';
import { createClient } from '@/lib/supabase/client';

// Direct profile links can omit the class. Only offer this tutor's active classes.
function LearningClasses({ id }: { id: string }) {
  const [classes, setClasses] = useState<{class_id:string; name:string}[]>();
  const [error, setError] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      const db = createClient();
      const [teacher, memberships] = await Promise.all([
        db.rpc('current_tutor_id'),
        db.from('class_students_current').select('class_id').eq('student_id',id).eq('status','active').abortSignal(controller.signal),
      ]);
      if (teacher.error || !teacher.data || memberships.error) throw Error();
      if (!memberships.data.length) return [];
      const rooms = await db.from('class_current_state').select('class_id,name')
        .eq('tutor_id',teacher.data).eq('status','active')
        .in('class_id',memberships.data.map(row=>row.class_id)).abortSignal(controller.signal);
      if (rooms.error) throw rooms.error;
      return rooms.data;
    }
    load().then(rows=>{if(!controller.signal.aborted) setClasses(rows);})
      .catch(()=>{if(!controller.signal.aborted) setError(true);});
    return () => controller.abort();
  },[id]);
  if (error) return <p role="alert">Không tải được danh sách lớp. Hãy mở hồ sơ từ lớp học.</p>;
  if (!classes) return <p role="status">Đang tải lớp học…</p>;
  if (!classes.length) return <p>Không có lớp đang phụ trách.</p>;
  if (classes.length===1) return <PublicationWorkspace classId={classes[0].class_id} studentId={id}/>;
  return <div className="space-y-3"><h2 className="font-semibold">Chọn lớp để xem hồ sơ học tập</h2>
    {classes.map(c=><a key={c.class_id} className="block rounded-lg border p-3" href={'?fromClass='+c.class_id+'&tab=learning'}>{c.name}</a>)}
  </div>;
}

export default function TutorStudentPage() {
  const { id } = useParams<{ id: string }>();
  const query = useSearchParams();
  const room = query.get('fromClass');
  const fromClass = room && /^[0-9a-f-]{36}$/i.test(room) ? room : undefined;
  const learning = query.get('tab') === 'learning';
  const [opened, setOpened] = useState(learning);
  return (
    <Tabs key={id} value={learning ? 'learning' : 'profile'} className="min-w-0 gap-4" onValueChange={value=>{
      const url = new URL(window.location.href);
      if (value==='learning') {
        setOpened(true);
        url.searchParams.set('tab','learning');
      } else url.searchParams.delete('tab');
      window.history.replaceState(null,'',url);
    }}>
      <TabsList aria-label="Hồ sơ học sinh" className="grid h-12 w-full grid-cols-2 sm:max-w-md">
        <TabsTrigger value="profile">Thông tin chung</TabsTrigger>
        <TabsTrigger value="learning">Hồ sơ học tập</TabsTrigger>
      </TabsList>
      <TabsContent value="profile" className="min-w-0">
        {localOJ && <StudentHandoff id={id} />}
        <StudentDetailView fromClass={fromClass} studentId={id} scope="tutor" />
      </TabsContent>
      <TabsContent value="learning" keepMounted className="min-w-0">
        {(learning || opened) && (fromClass
          ? <PublicationWorkspace key={fromClass+id} classId={fromClass} studentId={id}/>
          : <LearningClasses id={id}/>)}
      </TabsContent>
    </Tabs>
  );
}
