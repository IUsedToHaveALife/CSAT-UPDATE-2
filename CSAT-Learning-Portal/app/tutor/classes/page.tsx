'use client';
import { useViewState } from '@/components/layout/ViewState';

import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { createClient } from '@/lib/supabase/client';
import { Skeleton } from '@/components/ui/skeleton';
import Link from 'next/link';
import { classProgramLabel, programFilters, classKind, CLASS_TYPES } from '@/lib/class-programs';

export default function TutorClassesPage() {
  const [classes, setClasses] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [kind,setKind]=useViewState('classes.kind', '');
  const [program, setProgram] = useViewState('classes.program', 'all');
  const supabase = createClient();

  useEffect(() => {
    async function fetchClasses() {
      setLoading(true);
      const { data: userData } = await supabase.auth.getUser();
      if (!userData?.user) return;

      const { data: tutorData } = await supabase
        .from('tutors')
        .select('tutor_id')
        .eq('auth_uid', userData.user.id)
        .single();

      if (!tutorData) {
        setLoading(false);
        return;
      }

      const { data, error } = await supabase
        .from('class_current_state')
        .select('class_id, name, status, start_date, end_date, class_type, program_code')
        .eq('tutor_id', tutorData.tutor_id);

      if (!error && data) {
        // Lỗi 1 FIX: class_students(count) không hỗ trợ filter status
        // → Fetch riêng số học sinh ACTIVE per class rồi merge vào
        const classIds = data.map(c => c.class_id);
        const { data: activeCounts } = await supabase
          .from('class_students_current')
          .select('class_id')
          .in('class_id', classIds)
          .eq('status', 'active');

        const countMap: Record<string, number> = {};
        (activeCounts || []).forEach(cs => {
          countMap[cs.class_id] = (countMap[cs.class_id] || 0) + 1;
        });

        setClasses(data.map(c => ({ ...c, activeStudentCount: countMap[c.class_id] || 0 })));
      }
      setLoading(false);
    }
    fetchClasses();
  }, []);

  const historicalCodes = Array.from(new Set<string>(classes.map(c => c.program_code)))
    .filter(code => classProgramLabel(code) && !programFilters.some(p => p.value === code));
  const visibleClasses = classes.filter(c => (!kind||classKind(c.class_type,c.program_code)===kind)&&(program === 'all' || c.program_code === program));

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight">Lớp giảng dạy</h1>
      </header>

      <Card>
        <CardHeader className="flex flex-wrap items-center justify-between gap-3">
          <CardTitle>Danh sách lớp</CardTitle>
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto" aria-label="Bộ lọc lớp">
          <label className="flex items-center gap-2 text-sm">Loại lớp <select className="h-9 max-w-[11rem] rounded-md border bg-background px-2 text-sm" value={kind} onChange={e=>setKind(e.target.value)}>
           <option value="">Tất cả</option>{CLASS_TYPES.map(t=><option key={t}>{t}</option>)}</select></label>
          <label className="flex items-center gap-2 text-sm">
            Chương trình
            <select className="h-9 min-w-0 max-w-[18rem] rounded-md border bg-background px-2 text-sm" value={program} onChange={e => setProgram(e.target.value)}>
              <option value="all">Tất cả</option>
              {programFilters.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
              {historicalCodes.map(code => <option key={code} value={code}>{classProgramLabel(code)}</option>)}
            </select>
          </label>
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
             <div className="space-y-2">
               <Skeleton className="h-10 w-full" />
               <Skeleton className="h-10 w-full" />
             </div>
          ) : classes.length === 0 ? (
             <div className="text-center py-6 text-muted-foreground">Bạn chưa được phân công lớp nào.</div>
          ) : !visibleClasses.length ? (
            <p className="py-6 text-center text-muted-foreground">Không có lớp nào trong chương trình này.</p>
          ) : (
            <div className="overflow-x-auto pb-2">
              <Table className="max-md:block">
                <TableHeader className="max-md:sr-only">
                  <TableRow>
                     <TableHead>Tên lớp</TableHead>
                     <TableHead>Trạng thái</TableHead>
                     <TableHead>Số học viên</TableHead>
                     <TableHead>Thao tác</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="max-md:block">
                  {visibleClasses.map(c => (
                    <TableRow key={c.class_id} className="max-md:grid max-md:gap-2 max-md:py-3 max-md:[&>td]:p-0">
                       <TableCell className="break-words font-semibold text-foreground">{c.name}<span className="block text-xs text-muted-foreground">{classKind(c.class_type,c.program_code)||'Chưa xác nhận'} · {classProgramLabel(c.program_code)}</span></TableCell>
                       <TableCell>
                         <span className={`px-2 py-1 rounded-sm text-xs font-semibold ${c.status === 'active' ? 'bg-green-100 text-green-700' : 'bg-secondary text-muted-foreground'}`}>
                           {c.status === 'active' ? 'Đang hoạt động' : 'Tạm dừng / Đã kết thúc'}
                         </span>
                       </TableCell>
                       <TableCell>{c.activeStudentCount} học viên đang học</TableCell>
                       <TableCell>
                         <Link href={`/tutor/classes/${c.class_id}`} aria-label={`Vào lớp ${c.name}`} className="inline-flex min-h-11 items-center text-primary font-medium hover:underline">
                           Vào lớp &rarr;
                         </Link>
                       </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
