'use client';
import { postBusiness } from '@/lib/business-client';

import { ReviewContent } from '@/components/reviews/ReviewContent';
import { reviewPeriodLabel } from '@/lib/student-reviews';


import { useState, useEffect, useCallback, useRef } from 'react';
import type { StudentDetail } from '@/features/students/detail';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { createClient } from '@/lib/supabase/client';
import { ArrowLeft, User, Phone, MapPin, ExternalLink, Calendar, BookOpen, CreditCard, Activity, MessageSquare, Users } from 'lucide-react';
import { format } from 'date-fns';
import { formatNumber, formatVND } from '@/lib/format';
import { useAlert, useConfirm } from '@/components/ui/use-dialog';

const related = <T,>(value: T | T[] | null | undefined): T | null => Array.isArray(value) ? value[0] ?? null : value ?? null;

/** Tính tuổi từ date_of_birth */
function calcAge(dob: string | null): number | null {
  if (!dob) return null;
  const today = new Date();
  const birth = new Date(dob);
  const age = today.getFullYear() - birth.getFullYear();
  const m = today.getMonth() - birth.getMonth();
  return (m < 0 || (m === 0 && today.getDate() < birth.getDate())) ? age - 1 : age;
}

/** Hiển thị liên lạc: link → <a>, số điện thoại/text → text */
function ContactDetail({ value, fallbackText }: { value: string | null; fallbackText?: string }) {
  if (!value) return <span className="text-muted-foreground/70">{fallbackText || '---'}</span>;
  const isLink = value.startsWith('http://') || value.startsWith('https://');
  if (isLink) {
    return (
      <a href={value} target="_blank" rel="noopener noreferrer"
        className="text-primary hover:underline flex items-center gap-1 font-medium">
        <ExternalLink className="h-3 w-3" /> Truy cập liên kết
      </a>
    );
  }
  return (
    <span className="font-medium text-foreground flex items-center gap-1">
      <Phone className="w-3 h-3 text-muted-foreground/70" /> {value}
    </span>
  );
}

export function StudentDetailView({ studentId, scope, fromClass }: { fromClass?: string; studentId: string; scope: 'admin' | 'tutor' }) {
  const router = useRouter();
  const { alert: showAlert, AlertDialog } = useAlert();
  const { confirm, ConfirmDialog } = useConfirm();
  const [snapshot, setSnapshot] = useState<{ id: string; data: StudentDetail } | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [paying, setPaying] = useState(false);
  const paymentBusy = useRef(false);
  const request = useRef<AbortController | null>(null);
  const back = scope === 'admin' ? '/admin/students' : fromClass ? `/tutor/classes/${fromClass}?tab=students` : '/tutor/classes';
  const load = useCallback(async () => {
    request.current?.abort();
    const controller = new AbortController(); request.current = controller;
    setLoading(true); setError('');
    try {
      let data: StudentDetail;
      if (scope === 'tutor') {
        const response = await fetch('/api/tutor/students/' + encodeURIComponent(studentId), { cache: 'no-store', signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]) });
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || 'Chưa tải được hồ sơ.');
        data = body;
      } else {
        const supabase = createClient();
        const result = await supabase.rpc('student_detail', { p_student_id: studentId }).abortSignal(controller.signal);
        if (result.error?.code === 'PGRST202') {
          // Keep the existing admin screen usable before migration 43 is rolled out.
          // Every query still uses the signed-in admin and its existing RLS/RPC guards.
          const results = await Promise.all([
            supabase.from('students').select('*').eq('student_id', studentId).abortSignal(controller.signal).single(),
            supabase.from('class_students_current').select('class_id,status,tuition_fee_per_session,classes(class_id,name,status,tutors(name))').eq('student_id', studentId).abortSignal(controller.signal),
            supabase.from('attendance_current').select('attendance_id,status,notes,tuition_fee_snapshot,sessions(date,start_time,end_time,status,classes(name))').eq('student_id', studentId).abortSignal(controller.signal),
            supabase.rpc('payment_accounts', { p_student_id: studentId }).abortSignal(controller.signal),
            supabase.from('student_reviews').select('*,tutors(name),classes(name)').eq('student_id', studentId).order('month_year', { ascending: false }).abortSignal(controller.signal),
          ]);
          if (results.some(row => row.error)) throw new Error('Chưa tải đủ hồ sơ. Vui lòng thử lại.');
          data = {
            student: results[0].data,
            enrolledClasses: (results[1].data ?? []).map(row => { const cls = related(row.classes); return { ...row, classes: { ...cls, tutors: related(cls?.tutors) } }; }),
            attendance: (results[2].data ?? []).map(row => { const sess = related(row.sessions); return { ...row, sessions: { ...sess, classes: related(sess?.classes) } }; }),
            payments: results[3].data,
            reviews: (results[4].data ?? []).map(row => ({ ...row, tutors: related(row.tutors), classes: related(row.classes) })),
          } as unknown as StudentDetail;
          data.attendance.sort((a, b) => b.sessions.date.localeCompare(a.sessions.date) || b.sessions.start_time.localeCompare(a.sessions.start_time));
        } else {
          if (result.error) throw new Error('Chưa tải được hồ sơ. Vui lòng thử lại hoặc liên hệ CSAT.');
          data = result.data as StudentDetail;
        }
      }
      if (!data?.student || !Array.isArray(data.attendance) || !Array.isArray(data.payments) || !Array.isArray(data.enrolledClasses) || !Array.isArray(data.reviews)) throw new Error('Dữ liệu hồ sơ chưa đầy đủ.');
      if (!controller.signal.aborted) setSnapshot({ id: studentId, data });
    } catch (e) {
      if (!controller.signal.aborted) { setSnapshot(null); setError(e instanceof Error && !(e instanceof TypeError) && !(e instanceof SyntaxError) && !(e instanceof DOMException) ? e.message : 'Kết nối bị gián đoạn hoặc phản hồi chưa đầy đủ. Vui lòng thử lại.'); }
    } finally { if (!controller.signal.aborted) setLoading(false); }
  }, [scope, studentId]);
  useEffect(() => { void load(); return () => request.current?.abort(); }, [load]);
  useEffect(() => {
    if (scope !== 'tutor') return;
    const check = () => { if (document.visibilityState !== 'hidden') { setSnapshot(null); void load(); } };
    window.addEventListener('pageshow', check); document.addEventListener('visibilitychange', check);
    return () => { window.removeEventListener('pageshow', check); document.removeEventListener('visibilitychange', check); };
  }, [scope, load]);
  const data = snapshot?.id === studentId ? snapshot.data : null;
  const student = data?.student;
  const enrolledClasses = data?.enrolledClasses ?? [];
  const attendance = data?.attendance ?? [];
  const payments = data?.payments ?? [];
  const reviews = data?.reviews ?? [];
  async function handleMarkAsPaid(paymentId: string) {
    if (scope !== 'admin' || paymentBusy.current) return;
    const payment = payments.find(p=>p.payment_id===paymentId);
    if (!payment || payment.balance === 0) return;
    paymentBusy.current = true;
    const ok = await confirm({
      title: payment.balance < 0 ? 'Ghi nhận đã hoàn tiền?' : 'Ghi nhận đã thu học phí?',
      description: `Xác nhận số tiền thực tế ${payment.balance < 0 ? 'đã hoàn' : 'đã thu'}: ${formatVND(Math.abs(payment.balance))}.`,
      confirmText: 'Xác nhận',
    });
    if (!ok) { paymentBusy.current = false; return; }
    setPaying(true);
    try {
      const payment=payments.find(p=>p.payment_id===paymentId);
      if(!payment)throw new Error('Không tìm thấy chứng từ.');
      await postBusiness('/api/admin/billing/payments',{paymentId,expectedBalance:payment.balance});
      await showAlert({ title: 'Cập nhật thành công', description: 'Trạng thái đã được cập nhật.', variant: 'success' });
      await load();
    } catch (err) {
      await showAlert({ title: 'Lỗi', description: err instanceof Error ? err.message : 'Chưa ghi nhận được thanh toán.', variant: 'error' });
    } finally { paymentBusy.current = false; setPaying(false); }
  }

  const statusColor = (status: string) => {
    if (status === 'Đang học') return 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20';
    if (status === 'Đã nghỉ') return 'bg-rose-500/10 text-rose-700 dark:text-rose-400 border border-rose-500/20';
    if (status === 'Tạm dừng') return 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20';
    return 'bg-secondary text-foreground';
  }

  if (!data) return <div className="space-y-3" data-student-detail>
    <Button variant="outline" onClick={() => router.push(back)}>Về danh sách</Button>
    <p role={error ? 'alert' : 'status'}>{error || 'Đang tải hồ sơ học sinh…'}</p>
    {error && <Button onClick={() => void load()} disabled={loading}>Thử lại</Button>}
  </div>;

  return (
    <div className="space-y-6" data-student-detail>
      <AlertDialog />
      <ConfirmDialog />
      <div className="flex items-center gap-4">
        <Button variant="outline" size="icon" aria-label="Về danh sách" onClick={() => router.push(back)}>
            <ArrowLeft className="h-4 w-4" />
        </Button>
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Hồ sơ học sinh: {student?.name}</h1>
          <p className="text-sm text-muted-foreground mt-1">{scope === 'tutor' ? 'Chỉ xem · Toàn bộ lịch sử của học sinh đang phụ trách' : student?.student_id}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Cột trái: Thông tin cơ bản */}
          <div className="col-span-1 space-y-6">
                 <Card>
                     <CardHeader>
                         <CardTitle className="flex items-center gap-2"><User className="w-5 h-5 text-primary"/>Thông tin cá nhân</CardTitle>
                     </CardHeader>
                     <CardContent className="space-y-4">
                         {/* Trạng thái */}
                         <div className="flex justify-between items-center pb-3 border-b border-border/60">
                             <span className="text-muted-foreground">Trạng thái</span>
                             <Badge variant="secondary" className={statusColor(student?.status ?? '')}>{student?.status}</Badge>
                         </div>

                         {/* Ngày sinh / Tuổi */}
                         <div className="flex justify-between items-center pb-3 border-b border-border/60">
                             <span className="text-muted-foreground flex items-center gap-1"><Calendar className="w-3 h-3" /> Ngày sinh</span>
                             <span className="font-medium text-foreground text-right">
                               {student?.date_of_birth
                                 ? (() => {
                                     const [y, m, d] = student.date_of_birth.split('-');
                                     const age = calcAge(student.date_of_birth);
                                     return <>{d}/{m}/{y}{age != null ? <span className="text-muted-foreground/70 text-xs ml-1">({age} tuổi)</span> : null}</>;
                                   })()
                                 : (student?.old_age ? `${student.old_age} tuổi` : '---')
                               }
                             </span>
                         </div>

                         {/* Tỉnh/Thành */}
                         <div className="flex justify-between items-center pb-3 border-b border-border/60">
                             <span className="text-muted-foreground flex items-center gap-1"><MapPin className="w-3 h-3" /> Tỉnh/Thành</span>
                             <span className="font-medium text-foreground">{student?.province || '---'}</span>
                         </div>

                         {/* Liên lạc học sinh */}
                         <div className="flex flex-col gap-1 pb-3 border-b border-border/60">
                             <span className="text-muted-foreground">Liên lạc học sinh</span>
                             <ContactDetail value={student?.student_contact ?? null} />
                         </div>

                         {/* Liên lạc phụ huynh */}
                         <div className="flex flex-col gap-1 pb-3 border-b border-border/60">
                             <span className="text-muted-foreground flex items-center gap-1"><Users className="w-3 h-3" /> Liên lạc phụ huynh</span>
                             <span className="font-medium text-foreground">{student?.parent_name || '---'}</span>
                             {student?.parent_number && <ContactDetail value={student?.parent_number} />}
                             {student?.parent_link && <ContactDetail value={student?.parent_link} />}
                             {!student?.parent_number && !student?.parent_link && <span className="text-sm font-medium">---</span>}
                         </div>

                         {/* Ghi chú */}
                         <div className="flex flex-col gap-1">
                             <span className="text-muted-foreground">Ghi chú</span>
                             <span className="text-foreground whitespace-pre-wrap text-sm">{student?.notes || '---'}</span>
                         </div>
                     </CardContent>
                 </Card>
          </div>

          {/* Cột phải: Các Tabs */}
          <div className="col-span-1 md:col-span-2">
             <Card className="h-full">
                 <CardContent className="p-0">
                    <Tabs defaultValue="attendance" className="w-full">
                        <TabsList className="grid w-full grid-cols-2 justify-start rounded-none border-b bg-transparent p-0 group-data-horizontal/tabs:h-auto sm:grid-cols-4">
                            <TabsTrigger value="attendance" className="data-active:border-b-2 data-active:border-primary rounded-none h-14 data-active:shadow-none"><Activity className="w-4 h-4 mr-2"/>Điểm danh</TabsTrigger>
                            <TabsTrigger value="classes" className="data-active:border-b-2 data-active:border-primary rounded-none h-14 data-active:shadow-none"><BookOpen className="w-4 h-4 mr-2"/>Lớp học</TabsTrigger>
                            <TabsTrigger value="payments" className="data-active:border-b-2 data-active:border-primary rounded-none h-14 data-active:shadow-none"><CreditCard className="w-4 h-4 mr-2"/>Học phí</TabsTrigger>
                            <TabsTrigger value="reviews" className="data-active:border-b-2 data-active:border-primary rounded-none h-14 data-active:shadow-none"><MessageSquare className="w-4 h-4 mr-2"/>Nhận xét</TabsTrigger>
                        </TabsList>

                        <TabsContent value="attendance" className="p-6 m-0 border-none outline-none">
                            <div className="space-y-4">
                                <h3 className="text-lg font-bold">Lịch sử điểm danh gần đây</h3>
                                {attendance.length === 0 ? (
                                    <p className="text-sm text-muted-foreground">Chưa có dữ liệu điểm danh.</p>
                                ) : (
                                    <div className="border border-border rounded-lg overflow-x-auto pb-2">
                                        <Table>
                                            <TableHeader className="bg-secondary/50">
                                                <TableRow>
                                                    <TableHead>Ngày học</TableHead>
                                                    <TableHead>Lớp</TableHead>
                                                    <TableHead>Trạng thái</TableHead>
                                                    <TableHead>Ghi chú</TableHead>
                                                </TableRow>
                                            </TableHeader>
                                            <TableBody>
                                                {attendance.map((att, idx) => {
                                                    const sess = att.sessions;
                                                    const className = sess?.classes?.name;
                                                    return (
                                                        <TableRow key={idx}>
                                                            <TableCell>
                                                                <div className="font-medium">{sess?.date ? format(new Date(sess.date), 'dd/MM/yyyy') : '---'}</div>
                                                                <div className="text-xs text-muted-foreground">{sess?.start_time?.substring(0,5)} - {sess?.end_time?.substring(0,5)}</div>
                                                            </TableCell>
                                                            <TableCell className="font-medium text-foreground">{className}</TableCell>
                                                            <TableCell>
                                                                <Badge variant="outline" className={att.status === 'attended' ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20' : 'bg-destructive/10 text-destructive border-destructive/20'}>
                                                                    {att.status === 'attended' ? 'Có mặt' : 'Vắng mặt'}
                                                                </Badge>
                                                            </TableCell>
                                                            <TableCell className="text-muted-foreground text-sm max-w-[200px] truncate" title={att.notes ?? undefined}>{att.notes || '-'}</TableCell>
                                                        </TableRow>
                                                    )
                                                })}
                                            </TableBody>
                                        </Table>
                                    </div>
                                )}
                            </div>
                        </TabsContent>

                        <TabsContent value="classes" className="p-6 m-0 border-none outline-none">
                            <div className="space-y-4">
                                <h3 className="text-lg font-bold">Lịch sử lớp học</h3>
                                {enrolledClasses.length === 0 ? (
                                    <p className="text-sm text-muted-foreground">Chưa tham gia lớp nào.</p>
                                ) : (
                                    <div className="space-y-3">
                                        {enrolledClasses.map((c, idx) => {
                                            const classData = c.classes;
                                            const tutorName = classData?.tutors?.name;
                                            return (
                                            <div key={idx} className="flex justify-between items-start p-4 border border-border rounded-lg hover:border-primary/30 transition-colors bg-card">
                                                <div>
                                                    <h4 className="font-bold text-foreground">{classData?.name}</h4>
                                                    <div className="text-sm text-muted-foreground mt-1">Gia sư: <span className="font-medium">{tutorName || '---'}</span></div>
                                                    <div className="text-sm text-muted-foreground flex items-center gap-2 mt-2">
                                                        <Badge variant="secondary" className={c.status === 'active' ? 'bg-primary/10 text-primary border border-primary/20' : 'bg-secondary text-foreground'}>
                                                            {c.status === 'active' ? 'Đang học' : 'Đã ra khỏi lớp'}
                                                        </Badge>
                                                    </div>
                                                </div>
                                                <div className="text-right">
                                                    <div className="text-xs uppercase font-semibold text-muted-foreground tracking-wider">Học phí tại lớp</div>
                                                    <div className="font-bold text-emerald-600 dark:text-emerald-400 mt-1">{c.tuition_fee_per_session == null ? '—' : formatNumber(c.tuition_fee_per_session) + 'đ/b'}</div>
                                                </div>
                                            </div>
                                            )
                                        })}
                                    </div>
                                )}
                            </div>
                        </TabsContent>

                        <TabsContent value="payments" className="p-6 m-0 border-none outline-none">
                            <div className="space-y-4">
                                <h3 className="text-lg font-bold">Lịch sử thanh toán</h3>
                                {payments.length === 0 ? (
                                    <p className="text-sm text-muted-foreground">Chưa có dữ liệu thanh toán.</p>
                                ) : (
                                    <div className="border border-border rounded-lg overflow-x-auto pb-2">
                                        <Table>
                                            <TableHeader className="bg-secondary/50">
                                                <TableRow>
                                                    <TableHead>Kỳ HĐ (Tháng)</TableHead>
                                                    <TableHead>Lớp</TableHead>
                                                    <TableHead>Trạng thái</TableHead>
                                                    <TableHead className="text-right">Số tiền</TableHead>
                                                    {scope === 'admin' && <TableHead className="text-right">Thao tác</TableHead>}
                                                </TableRow>
                                            </TableHeader>
                                            <TableBody>
                                                {payments.map((p, idx) => {
                                                    const className = p.classes?.name;
                                                    return (
                                                    <TableRow key={idx}>
                                                        <TableCell className="font-medium text-foreground">{p.billing_period}</TableCell>
                                                        <TableCell>{className || '---'}</TableCell>
                                                        <TableCell>
                                                            <Badge variant="outline" className={p.balance === 0 ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20' : 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20'}>
                                                                {p.balance < 0 ? 'Cần hoàn' : p.balance === 0 ? 'Đã quyết toán' : 'Còn phải thu'}
                                                            </Badge>
                                                        </TableCell>
                                                        <TableCell className="text-right font-bold text-foreground">
                                                            <div>Gốc: {formatVND(p.amount)}</div><div>Điều chỉnh: {formatVND(p.adjustment_amount ?? 0)}</div><div>{p.balance < 0 ? 'Cần hoàn' : 'Còn phải thu'}: {formatVND(Math.abs(p.balance))}</div>
                                                        </TableCell>
                                                        {scope === 'admin' && <TableCell className="text-right">
                                                            {p.balance !== 0 && (
                                                                <Button size="sm" variant="outline" className="border-emerald-500/30 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/10" disabled={paying} onClick={() => handleMarkAsPaid(p.payment_id)}>{p.balance < 0 ? 'Ghi nhận đã hoàn' : 'Ghi nhận đã thu'}</Button>
                                                            )}
                                                        </TableCell>}
                                                    </TableRow>
                                                    )
                                                })}
                                            </TableBody>
                                        </Table>
                                    </div>
                                )}
                            </div>
                        </TabsContent>

                        <TabsContent value="reviews" className="p-6 m-0 border-none outline-none">
                            <div className="space-y-4">
                                <h3 className="text-lg font-bold">Lịch sử Đánh giá Định kỳ</h3>
                                {reviews.length === 0 ? (
                                    <p className="text-sm text-muted-foreground">Chưa có nhận xét nào từ Gia sư.</p>
                                ) : (
                                    <div className="space-y-4">
                                        {reviews.map((r, idx) => {
                                            const tutorName = r.tutors?.name;
                                            const className = r.classes?.name;
                                            return (
                                            <div key={idx} className="p-4 border border-border rounded-lg bg-card space-y-3 shadow-sm">
                                                <div className="flex justify-between items-center pb-2 border-b">
                                                    <div>
                                                        <h4 className="font-bold text-primary text-lg">Kỳ đánh giá: {reviewPeriodLabel(r)}</h4>
                                                        <p className="text-sm text-muted-foreground">Gia sư: <span className="font-medium">{tutorName || '---'}</span> | Lớp: {className || '---'}</p>
                                                    </div>
                                                    <div className="text-sm text-muted-foreground/70">
                                                        {format(new Date(r.created_at), 'dd/MM/yyyy')}
                                                    </div>
                                                </div>
                                                <p className="text-xs font-semibold text-primary">{r.review_status === 'draft' ? 'Bản nháp · chưa hiển thị cho phụ huynh' : 'Đã gửi'}</p>
                                                <ReviewContent review={r} />
                                            </div>
                                            )
                                        })}
                                    </div>
                                )}
                            </div>
                        </TabsContent>
                    </Tabs>
                 </CardContent>
             </Card>
          </div>
      </div>
    </div>
  );
}
