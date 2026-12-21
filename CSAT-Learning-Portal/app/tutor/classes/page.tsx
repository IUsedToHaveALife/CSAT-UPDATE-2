'use client';

import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { createClient } from '@/lib/supabase/client';
import { Skeleton } from '@/components/ui/skeleton';
import Link from 'next/link';
import { classProgramLabel, classProgramOptions } from '@/lib/class-programs';

export default function TutorClassesPage() {
  const [classes, setClasses] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [program, setProgram] = useState('all');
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
        .select('class_id, name, status, start_date, end_date, program_code')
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

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-foreground">Danh Sách Lớp Giảng Dạy</h2>

      </div>

      <label className="block text-sm">Chương trình<select className="ml-3 rounded border bg-background p-2" value={program} onChange={e => setProgram(e.target.value)}><option value="all">Tất cả</option>{classProgramOptions.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}</select></label>
      <Card>
        <CardHeader>
           <CardTitle>Danh Sách Lớp</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
             <div className="space-y-2">
               <Skeleton className="h-10 w-full" />
               <Skeleton className="h-10 w-full" />
             </div>
          ) : classes.length === 0 ? (
             <div className="text-center py-6 text-muted-foreground">Bạn chưa được phân công lớp nào.</div>
          ) : (
            <div className="overflow-x-auto pb-2">
              <Table>
                <TableHeader>
                  <TableRow>
                     <TableHead>Tên Lớp</TableHead>
                     <TableHead>Trạng Thái</TableHead>
                     <TableHead>Số Học Viên</TableHead>
                     <TableHead>Hành Động</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {classes.filter(c => program === 'all' || c.program_code === program).map(c => (
                    <TableRow key={c.class_id}>
                       <TableCell className="font-semibold text-foreground">{c.name}<span className="block text-xs text-muted-foreground">{classProgramLabel(c.program_code)}</span></TableCell>
                       <TableCell>
                         <span className={`px-2 py-1 rounded-sm text-xs font-semibold ${c.status === 'active' ? 'bg-green-100 text-green-700' : 'bg-secondary text-muted-foreground'}`}>
                           {c.status === 'active' ? 'Đang hoạt động' : 'Tạm dừng / Đã kết thúc'}
                         </span>
                       </TableCell>
                       <TableCell>{c.activeStudentCount} học viên đang học</TableCell>
                       <TableCell>
                         <Link href={`/tutor/classes/${c.class_id}`} className="text-primary font-medium hover:underline">
                           Quản lý Học viên & Lịch dạy &rarr;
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
