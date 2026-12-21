'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { createClient } from '@/lib/supabase/client';
import { format, addDays } from 'date-fns';
import { Checkbox } from '@/components/ui/checkbox';
import { Trash2 } from 'lucide-react';
import { Combobox } from '@/components/ui/combobox';
import { useAlert } from '@/components/ui/use-dialog';
import { CLASS_PROGRAMS, classProgramTags, classCodeFromTags, type ClassProgramCode } from '@/lib/class-programs';
import { CurriculumSources } from '@/components/learning/CurriculumSources';
import { ClassProgramTags } from '@/features/classes/components/ClassProgramTags';

export default function NewClassPage() {
  const router = useRouter();
  const supabase = createClient();
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const request = useRef<{ fingerprint: string; id: string } | null>(null);
  const inFlight = useRef(false);
  const { alert: showAlert, AlertDialog } = useAlert();

  // Data needed for forms
  const [tutors, setTutors] = useState<any[]>([]);
  const [allStudents, setAllStudents] = useState<any[]>([]);

  // Step 1: Class Info & Students
  const [className, setClassName] = useState('');
  const [classType, setClassType] = useState('');
  const [sourceParts,setSourceParts]=useState<('A'|'B'|'C')[]>([]);
  const [teachingFormat, setTeachingFormat] = useState('group');
  const [tutorId, setTutorId] = useState('');
  const [csatFee, setCsatFee] = useState<number>(0);
  const [selectedStudents, setSelectedStudents] = useState<{ id: string, name: string, fee: number }[]>([]);

  // Step 2: Fixed Schedule
  const [startDate, setStartDate] = useState<string>(format(new Date(), 'yyyy-MM-dd'));
  const [endDate, setEndDate] = useState<string>(format(addDays(new Date(), 30), 'yyyy-MM-dd'));
  const [schedules, setSchedules] = useState<{ dayOfWeek: string, startTime: string, endTime: string }[]>([]);
  
  const daysOfWeek = [
    { value: '1', label: 'Thứ Hai' },
    { value: '2', label: 'Thứ Ba' },
    { value: '3', label: 'Thứ Tư' },
    { value: '4', label: 'Thứ Năm' },
    { value: '5', label: 'Thứ Sáu' },
    { value: '6', label: 'Thứ Bảy' },
    { value: '0', label: 'Chủ Nhật' }
  ];

  useEffect(() => {
    async function fetchData() {
      const [{ data: tuts }, { data: stds }] = await Promise.all([
        supabase.from('tutors').select('*').neq('is_deleted', true),
        supabase.from('students').select('*').neq('is_deleted', true)
      ]);
      if (tuts) setTutors(tuts);
      if (stds) setAllStudents(stds);
      setLoading(false);
    }
    fetchData();
  }, []);

  const handleStudentToggle = (student: any) => {
    const isSelected = selectedStudents.find(s => s.id === student.student_id);
    if (isSelected) {
      setSelectedStudents(prev => prev.filter(s => s.id !== student.student_id));
    } else {
      setSelectedStudents(prev => [...prev, { id: student.student_id, name: student.name, fee: 100000 }]);
    }
  };

  const handleFeeChange = (id: string, newFee: number) => {
    setSelectedStudents(prev => prev.map(s => s.id === id ? { ...s, fee: newFee } : s));
  };

  const addScheduleRow = () => {
    setSchedules([...schedules, { dayOfWeek: '1', startTime: '18:00', endTime: '19:30' }]);
  };

  const updateSchedule = (index: number, field: string, value: string) => {
    const newSch = [...schedules];
    (newSch[index] as any)[field] = value;
    if (field === 'startTime' && newSch[index].endTime === '19:30') {
      // auto set end time (+1.5 hours) ONLY IF it hasn't been manually changed much
      const [h, m] = value.split(':').map(Number);
      const startD = new Date();
      startD.setHours(h, m, 0);
      startD.setMinutes(startD.getMinutes() + 90); // 1h30m
      newSch[index].endTime = `${startD.getHours().toString().padStart(2, '0')}:${startD.getMinutes().toString().padStart(2, '0')}`;
    }
    setSchedules(newSch);
  };

  const removeSchedule = (index: number) => {
    setSchedules(schedules.filter((_, i) => i !== index));
  };

  const { generatedSessionsCount, isValidDuration } = useMemo(() => {
    const parseLocalDate = (dateStr: string) => {
      const [y, m, d] = dateStr.split('-');
      return new Date(parseInt(y), parseInt(m) - 1, parseInt(d));
    };
    
    let currentDate = parseLocalDate(startDate);
    const endGenerationDate = parseLocalDate(endDate);
    
    const diffTime = endGenerationDate.getTime() - currentDate.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    const valid = Number.isFinite(diffDays) && diffDays >= 0 && diffDays <= 93;

    let count = 0;
    if (valid) {
      while (currentDate <= endGenerationDate) {
        const dayIndex = currentDate.getDay().toString();
        const foundSchedules = schedules.filter(s => s.dayOfWeek === dayIndex);
        count += foundSchedules.length;
        currentDate = addDays(currentDate, 1);
      }
    }
    return { generatedSessionsCount: count, isValidDuration: valid };
  }, [startDate, endDate, schedules]);

  const checkConflictAndSubmit = async () => {
    if (inFlight.current) return;
    if (!className.trim() || !tutorId || !classType) {
      await showAlert({ title: 'Thiếu thông tin', description: 'Vui lòng điền tên lớp, chọn tag loại lớp và gia sư.', variant: 'warning' });
      return;
    }
    if (schedules.length === 0) {
      await showAlert({ title: 'Chưa có lịch học', description: 'Vui lòng thêm ít nhất 1 buổi học cố định.', variant: 'warning' });
      return;
    }
    if (!isValidDuration) {
      await showAlert({ title: 'Khoảng thời gian không hợp lệ', description: 'Ngày kết thúc phải từ ngày bắt đầu, trong tối đa 93 ngày.', variant: 'warning' });
      return;
    }

    inFlight.current = true;
    setSubmitting(true);
    
    // Ensure timezone-safe parsing: YYYY-MM-DD to local Midnight
    const parseLocalDate = (dateStr: string) => {
      const [y, m, d] = dateStr.split('-');
      return new Date(parseInt(y), parseInt(m) - 1, parseInt(d));
    };

    // 1. Generate dates based on selected days of week
    const generatedSessions: { date: string, start_time: string, end_time: string }[] = [];
    let currentDate = parseLocalDate(startDate);
    const endGenerationDate = parseLocalDate(endDate);
    
    while (currentDate <= endGenerationDate) {
      const dayIndex = currentDate.getDay().toString(); // 0-6
      
      const foundSchedules = schedules.filter(s => s.dayOfWeek === dayIndex);
      for (const sch of foundSchedules) {
        generatedSessions.push({
          date: format(currentDate, 'yyyy-MM-dd'),
          start_time: sch.startTime,
          end_time: sch.endTime
        });
      }
      currentDate = addDays(currentDate, 1);
    }

    try {
      const payload = {
        action: 'create',
        name: className,
        class_type: CLASS_PROGRAMS[classType as ClassProgramCode].classType,
        program_code: classType,
        ...(classType==='K'&&sourceParts.length?{source_parts:sourceParts}:{}),
        program: CLASS_PROGRAMS[classType as ClassProgramCode].program,
        teaching_format: teachingFormat,
        tutor_id: tutorId,
        csat_fee_per_session: csatFee,
        start_date: startDate,
        end_date: endDate,
        students: selectedStudents.map(s => ({
          student_id: s.id,
          tuition_fee_per_session: s.fee
        })),
        sessions: generatedSessions
      };

      const fingerprint = JSON.stringify(payload);
      if (request.current?.fingerprint !== fingerprint) request.current = { fingerprint, id: crypto.randomUUID() };
      const res = await fetch('/api/admin/classes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...payload, requestId: request.current.id })
      });
      
      const data = await res.json();
      
      if (!res.ok) {
        throw new Error(data.error || 'Lỗi hệ thống');
      }

      await showAlert({ title: 'Tạo lớp thành công!', description: data.message || 'Lớp học và lịch đã được tạo.', variant: 'success' });
      router.push(`/admin/classes/${data.data?.class_id || ''}`);

    } catch (error: any) {
      await showAlert({ title: 'Lỗi', description: error.message, variant: 'error' });
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  };

  if (loading) return <div className="p-8">Đang tải...</div>;

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <AlertDialog />
      <div className="flex items-center gap-4">
        <Button variant="outline" size="sm" onClick={() => router.push('/admin/classes')}>Tắt</Button>
        <h2 className="text-2xl font-bold tracking-tight text-foreground">Tạo Lớp Học Mới</h2>
      </div>

      {step === 1 && (
        <Card className="animate-in fade-in slide-in-from-bottom-4">
          <CardHeader>
            <CardTitle>Bước 1: Thông tin Lớp & Học Sinh</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label htmlFor="class-name" className="text-sm font-medium">Tên lớp học <span className="text-destructive">*</span></label>
                <Input 
                  id="class-name"
                  placeholder="Ví dụ: TOAN_01" 
                  value={className} 
                  onChange={(e) => setClassName(e.target.value)} 
                  required 
                />
              </div>
              <div className="space-y-2">
                <ClassProgramTags value={classProgramTags(classType)} onChange={tags => setClassType(classCodeFromTags(tags))} disabled={submitting}/>
                {classType==='K'&&<CurriculumSources value={sourceParts} onChange={setSourceParts} disabled={submitting}/>}
              </div>
              <div className="space-y-2">
                <label className="mb-4 block space-y-2 text-sm font-medium">Hình thức học<select className="block min-h-11 w-full rounded-lg border bg-background px-3" value={teachingFormat} onChange={e=>setTeachingFormat(e.target.value)}><option value="group">Học nhóm</option><option value="individual">Học 1–1</option></select></label>
                <label className="text-sm font-medium">Gia sư <span className="text-destructive">*</span></label>
                <Combobox
                  options={tutors.map(t => ({ value: t.tutor_id, label: t.name }))}
                  value={tutorId}
                  onValueChange={(val) => val && setTutorId(val)}
                  placeholder="Chọn gia sư"
                  searchPlaceholder="Tìm gia sư..."
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Phí trung tâm / buổi (VND) <span className="text-destructive">*</span></label>
                <Input 
                  type="number"
                  placeholder="Ví dụ: 30000" 
                  value={csatFee} 
                  onChange={(e) => setCsatFee(Number(e.target.value))} 
                  required 
                />
              </div>
            </div>

            <div className="space-y-3 pt-4 border-t">
              <label className="text-sm font-bold text-foreground">Chọn Học Sinh Trong Lớp (Tùy chọn)</label>
              <div className="border rounded-md overflow-hidden max-h-64 overflow-y-auto">
                <Table>
                  <TableHeader className="bg-secondary/50 sticky top-0">
                    <TableRow>
                      <TableHead className="w-12 text-center">Chọn</TableHead>
                      <TableHead>Tên Học Sinh</TableHead>
                      <TableHead>Tuổi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {allStudents.map(s => {
                      const isSelected = !!selectedStudents.find(sel => sel.id === s.student_id);
                      return (
                        <TableRow key={s.student_id} className={isSelected ? 'bg-primary/10' : ''}>
                          <TableCell className="text-center">
                            <Checkbox 
                              checked={isSelected}
                              onCheckedChange={() => handleStudentToggle(s)} 
                            />
                          </TableCell>
                          <TableCell className="font-medium">{s.name}</TableCell>
                          <TableCell>{s.age || '---'}</TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            </div>

            {selectedStudents.length > 0 && (
              <div className="space-y-3 pt-2">
                <label className="text-sm font-bold text-foreground">Cấu hình Học Phí (VND/Buổi)</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {selectedStudents.map(student => (
                    <div key={student.id} className="flex items-center gap-3 bg-secondary/50 p-2.5 rounded-lg border">
                      <span className="flex-1 text-sm font-medium truncate">{student.name}</span>
                      <Input 
                        type="number" 
                        value={student.fee} 
                        onChange={(e) => handleFeeChange(student.id, Number(e.target.value))} 
                        className="w-32 h-8"
                        min="0"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex justify-end pt-4">
               <Button onClick={async () => {
                 if (!className) { await showAlert({ title: 'Thiếu thông tin', description: 'Vui lòng nhập tên lớp.', variant: 'warning' }); return; }
                 if (!classType) { await showAlert({ title: 'Thiếu thông tin', description: 'Chọn ít nhất một tag loại lớp.', variant: 'warning' }); return; }
                 if (!tutorId) { await showAlert({ title: 'Thiếu thông tin', description: 'Vui lòng chọn gia sư.', variant: 'warning' }); return; }
                 setStep(2);
               }}>Tiếp tục Lên Lịch Dạy</Button>
            </div>
          </CardContent>
        </Card>
      )}

      {step === 2 && (
        <Card className="animate-in fade-in slide-in-from-right-4">
          <CardHeader>
             <CardTitle>Bước 2: Lịch Dạy Cố Định</CardTitle>
             <CardDescription>Lịch tối đa 93 ngày; tự kiểm tra trùng giờ.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label htmlFor="class-start-date" className="text-sm font-medium">Bắt đầu học từ ngày</label>
                <Input id="class-start-date" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} required />
              </div>
              <div className="space-y-2">
                <label htmlFor="class-end-date" className="text-sm font-medium">Kết thúc ngày</label>
                <Input id="class-end-date" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} required />
              </div>
            </div>

            {!isValidDuration ? (
              <div className="bg-destructive/10 text-destructive p-4 rounded-md border border-destructive/20 text-sm">
                Ngày kết thúc phải từ ngày bắt đầu, trong tối đa 93 ngày.
              </div>
            ) : (
              <div className="bg-primary/10 text-primary p-4 rounded-md border border-primary/20 flex justify-between items-center">
                <span className="font-medium">Tổng số buổi học dự kiến:</span>
                <span className="text-xl font-bold">{generatedSessionsCount} buổi</span>
              </div>
            )}

            <div className="space-y-4">
              {schedules.map((schedule, index) => (
                <div key={index} className="flex flex-wrap items-center gap-3 bg-secondary/50 p-4 rounded-lg border border-border">
                  <div className="space-y-1.5 w-full sm:w-auto sm:flex-1 min-w-0">
                    <label className="text-xs font-semibold uppercase text-muted-foreground tracking-wider">Ngày Trong Tuần</label>
                    <Combobox
                      options={daysOfWeek.map(d => ({ value: d.value, label: d.label }))}
                      value={schedule.dayOfWeek}
                      onValueChange={(val) => val && updateSchedule(index, 'dayOfWeek', val)}
                      placeholder="Chọn ngày"
                      searchPlaceholder="Tìm ngày..."
                    />
                  </div>
                  <div className="space-y-1.5 flex-1 sm:flex-none sm:w-32 min-w-0">
                    <label className="text-xs font-semibold uppercase text-muted-foreground tracking-wider">Bắt Đầu</label>
                    <Input type="time" value={schedule.startTime} onChange={(e) => updateSchedule(index, 'startTime', e.target.value)} className="bg-card" />
                  </div>
                  <div className="space-y-1.5 flex-1 sm:flex-none sm:w-32 min-w-0">
                    <label className="text-xs font-semibold uppercase text-muted-foreground tracking-wider">Kết Thúc</label>
                    <Input type="time" value={schedule.endTime} onChange={(e) => updateSchedule(index, 'endTime', e.target.value)} className="bg-card" />
                  </div>
                  <div className="pt-6">
                    <Button variant="ghost" size="icon" aria-label="Xóa lịch cố định" onClick={() => removeSchedule(index)} className="text-destructive hover:text-destructive hover:bg-destructive/10">
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              ))}

              <Button variant="outline" type="button" onClick={addScheduleRow} className="w-full border-dashed border-2 py-8 text-muted-foreground hover:text-primary hover:bg-primary/5 hover:border-primary/30 transition-colors">
                + Thêm Lịch Cố Định
              </Button>
            </div>

            <div className="flex justify-between pt-4 border-t">
               <Button variant="outline" onClick={() => setStep(1)} disabled={submitting}>Quay lại</Button>
               <Button onClick={checkConflictAndSubmit} disabled={submitting} className="min-w-[150px]">
                 {submitting ? 'Đang xử lý...' : 'Hoàn tất & Tạo Lớp'}
               </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
