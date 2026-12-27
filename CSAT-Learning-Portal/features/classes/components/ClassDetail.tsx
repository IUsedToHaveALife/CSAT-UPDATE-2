'use client';
import { useRef, useState, type ReactNode } from 'react';
import { FileSpreadsheet, History } from 'lucide-react';
import { format } from 'date-fns';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useAlert } from '@/components/ui/use-dialog';
import { classProgramLabel, classKind } from '@/lib/class-programs';
import { ClassProgramEditor } from '@/features/classes/components/ClassProgramEditor';
import { RenameClassDialog } from '@/features/classes/components/RenameClassDialog';
import { ClassScheduleSection } from '@/features/classes/components/ClassScheduleSection';
import { ClassStudentsSection } from '@/features/classes/components/ClassStudentsSection';
import { ClassTermsSection } from '@/features/classes/components/ClassTermsSection';
import { useClassDetail } from '@/features/classes/use-class-detail';
import { changeClass } from '@/features/classes/client';
import { formatVND } from '@/lib/format';

const historyLabels: Record<string, string> = {
  tutor_change: 'Đổi Gia Sư',
  student_fee_update: 'Đổi học phí',
  csat_fee_update: 'Đổi phí trung tâm',
  rename_class: 'Đổi tên lớp',
  drop_student: 'Học sinh nghỉ',
};

export type ClassTools = {
  data: NonNullable<ReturnType<typeof useClassDetail>['data']>;
  refresh: () => Promise<void>;
  actions: ReactNode;
  program: ReactNode;
  history: ReactNode;
};
export function ClassDetail({
  classId,
  children,
  onChange,
}: {
  classId: string;
  children?: (tools: ClassTools) => ReactNode;
  onChange?: () => void;
}) {
  const { data, error, loading, refreshing, refresh: read } = useClassDetail(classId);
  async function refresh() {
    onChange?.();
    await read();
  }
  const { alert, AlertDialog } = useAlert();
  const [exporting, setExporting] = useState(false);
  const exportBusy = useRef(false);

  async function rename(name: string) {
    if (name.length < 2) {
      await alert({
        title: 'Tên lớp không hợp lệ',
        description: 'Tên lớp phải có ít nhất 2 ký tự.',
        variant: 'warning',
      });
      return false;
    }
    try {
      const result = await changeClass('rename_class', classId, { new_name: name });
      await alert({ title: 'Đổi tên thành công', description: result.message, variant: 'success' });
      void refresh();
      return true;
    } catch (failure) {
      await alert({
        title: 'Lỗi',
        description: failure instanceof Error ? failure.message : 'Chưa đổi được tên lớp.',
        variant: 'error',
      });
      return false;
    }
  }

  async function exportReport() {
    if (!data || exportBusy.current) return;
    exportBusy.current = true;
    setExporting(true);
    try {
      const XLSX = await import('xlsx');
      const workbook = XLSX.utils.book_new();
      const c = data.classInfo;
      const students = XLSX.utils.json_to_sheet(
        data.studentsInClass.map((student) => ({
          'Mã HS': student.student_id.split('-')[0],
          'Tên Học Sinh': student.students?.name || 'Học sinh đã xóa',
          'Học Phí / Buổi': student.tuition_fee_per_session,
          'Trạng Thái': student.status === 'active' ? 'Đang học' : 'Đã nghỉ',
        })),
      );
      XLSX.utils.book_append_sheet(workbook, students, 'Danh sách học sinh');
      const sessions = XLSX.utils.json_to_sheet(
        data.classSessions.map((session) => ({
          'Ngày dạy': session.date,
          'Giờ học': `${session.start_time.slice(0, 5)} - ${session.end_time.slice(0, 5)}`,
          'Gia sư': session.tutor_id_snapshot || (session.tutor_removed ? 'Gia sư đã xóa' : 'Chưa xác minh'),
          'Phí trung tâm': session.csat_fee_snapshot ?? 'Chưa xác minh',
          'Trạng thái':
            session.status === 'completed'
              ? 'Đã dạy'
              : session.status === 'cancelled'
                ? 'Đã hủy'
                : 'Sắp diễn ra',
        })),
      );
      XLSX.utils.book_append_sheet(workbook, sessions, 'Lịch sử buổi học');
      XLSX.utils.book_append_sheet(
        workbook,
        XLSX.utils.json_to_sheet([
          {
            Lớp: c.name,
            'Loại lớp': classKind(c.class_type, c.program_code),
            'Chương trình': classProgramLabel(c.program_code),
          },
        ]),
        'Thông tin lớp',
      );
      XLSX.writeFile(workbook, `Bao_cao_lop_${data.classInfo.name}_${format(new Date(), 'dd-MM-yyyy')}.xlsx`);
    } catch {
      await alert({
        title: 'Chưa xuất được báo cáo',
        description: 'Chưa tạo được tệp Excel. Vui lòng thử lại.',
        variant: 'error',
      });
    } finally {
      exportBusy.current = false;
      setExporting(false);
    }
  }

  if (loading)
    return (
      <p role="status" className="p-4 text-center text-muted-foreground">
        Đang tải dữ liệu...
      </p>
    );
  if (!data)
    return (
      <div className="space-y-3 p-4">
        <p role="alert">{error}</p>
        <Button disabled={refreshing} onClick={() => void refresh()}>
          {refreshing ? 'Đang tải...' : 'Thử lại'}
        </Button>
      </div>
    );
  const { classInfo, allStudents, allTutors, studentsInClass, classSessions, changeLogs } = data;

  const actions = (
    <>
      <RenameClassDialog key={classId} currentName={classInfo.name} onSave={rename} />
      <Button
        variant="outline"
        disabled={exporting}
        onClick={() => void exportReport()}
        className="gap-2 border-emerald-500/30 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/10"
      >
        <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
        {exporting ? 'Đang xuất...' : 'Xuất Báo Cáo'}
      </Button>
    </>
  );
  const program = (
    <ClassProgramEditor
      key={classInfo.program_revision}
      classId={classId}
      code={classInfo.program_code}
      revision={classInfo.program_revision}
      onSaved={refresh}
    />
  );
  const history =
    changeLogs.length > 0 ? (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-foreground">
            <History className="w-5 h-5" />
            Lịch Sử Thay Đổi Lớp
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Thời Gian</TableHead>
                <TableHead>Loại Thay Đổi</TableHead>
                <TableHead>Từ</TableHead>
                <TableHead>Sang</TableHead>
                <TableHead>Ngày Hiệu Lực</TableHead>
                <TableHead>Ghi Chú</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {changeLogs.map((log) => (
                <TableRow key={log.log_id}>
                  <TableCell className="text-xs text-muted-foreground">
                    {new Date(log.created_at).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}
                  </TableCell>
                  <TableCell>
                    <span
                      className={
                        log.change_type === 'tutor_change'
                          ? 'px-2 py-1 bg-amber-500/10 text-amber-700 dark:text-amber-400 text-xs rounded-sm font-semibold border border-amber-500/20'
                          : 'px-2 py-1 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 text-xs rounded-sm font-semibold border border-emerald-500/20'
                      }
                    >
                      {historyLabels[log.change_type] || log.change_type}
                    </span>
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">{log.old_label}</TableCell>
                  <TableCell className="text-sm font-semibold text-foreground">{log.new_label}</TableCell>
                  <TableCell className="text-sm">{log.effective_date}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">{log.notes || '—'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    ) : null;
  return (
    <div className="space-y-6">
      <AlertDialog />
      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive p-4 text-destructive"
        >
          <p>{error} Dữ liệu đang hiển thị là lần tải thành công trước.</p>
          <Button variant="outline" disabled={refreshing} onClick={() => void refresh()}>
            {refreshing ? 'Đang tải...' : 'Thử lại'}
          </Button>
        </div>
      )}
      {children ? (
        children({ data, refresh, actions, program, history })
      ) : (
        <>
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="text-3xl font-bold tracking-tight text-foreground">{classInfo.name}</h2>
                {classInfo.teaching_format && <span className="text-sm">{classInfo.teaching_format === 'individual' ? 'Học 1–1' : 'Học nhóm'}</span>}
              </div>
              <p className="text-muted-foreground mt-1">
                Gia sư phụ trách:{' '}
                <span className="font-semibold text-foreground">
                  {classInfo.tutors?.name || 'Chưa phân công'}
                </span>
                <span className="mx-2 text-border">|</span>Phí trung tâm/buổi:{' '}
                <span className="font-semibold text-foreground">
                  {formatVND(classInfo.csat_fee_per_session ?? 0)}
                </span>
              </p>
            </div>
            {actions}
          </div>
          {program}
          <ClassTermsSection classInfo={classInfo} tutors={allTutors} onSaved={refresh} />
          <ClassStudentsSection
            classId={classId}
            students={studentsInClass}
            individual={classInfo.teaching_format === 'individual'}
            availableStudents={allStudents}
            onSaved={refresh}
          >
            {({ enrollment, roster }) => (
              <ClassScheduleSection classId={classId} sessions={classSessions} onSaved={refresh}>
                {({ composer, history }) => (
                  <>
                    <div className="grid gap-6 md:grid-cols-2">
                      {enrollment}
                      {composer}
                    </div>
                    {roster}
                    {history}
                  </>
                )}
              </ClassScheduleSection>
            )}
          </ClassStudentsSection>
          {history}
        </>
      )}
    </div>
  );
}
