'use client';

import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { createClient } from '@/lib/supabase/client';
import { DollarSign, TrendingUp, BookOpen, FileSpreadsheet } from 'lucide-react';
import { Combobox } from '@/components/ui/combobox';
import { formatVND } from '@/lib/utils';
import { TutorFinanceHeader } from '@/components/layout/TutorFinanceHeader';
import { useViewState } from '@/components/layout/ViewState';
import { useAlert } from '@/components/ui/use-dialog';

const noLedger = 'Chưa có dữ liệu chi trả cho kỳ này.';

function salarySummary(net: number, settlement?: { paid: number; offset: number } | null) {
  const rows = [{ label: 'Thù lao đã chốt', amount: net }];
  if (!settlement) return rows;
  const { paid, offset } = settlement;
  const remaining = (Math.round(net * 100) - Math.round(paid * 100) - Math.round(offset * 100)) / 100;
  rows.push({ label: 'Đã chi', amount: paid });
  if (offset) rows.push({
    label: offset > 0 ? 'Bù trừ từ kỳ khác' : 'Bù trừ sang kỳ khác',
    amount: Math.abs(offset),
  });
  rows.push({
    label: remaining >= 0 ? 'Còn phải chi' : net < 0 ? 'Cần đối soát' : 'Đã chi vượt',
    amount: Math.abs(remaining),
  });
  return rows;
}

export default function TutorSalaryPage() {
  const { alert: showAlert, AlertDialog } = useAlert();
  const [savedPeriod, savePeriod] = useViewState('salary-period', '');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [tutorInfo, setTutorInfo] = useState<{ name: string } | null>(null);
  const [periods, setPeriods] = useState<string[]>([]);
  const [selectedPeriod, setSelectedPeriod] = useState('');
  const [salaryData, setSalaryData] = useState<any>(null);
  const [sessionDetails, setSessionDetails] = useState<any[]>([]);

  // Load tutor info & available periods
  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const supabase = createClient();
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user || !active) return;
        const { data: tutor } = await supabase
          .from('tutors')
          .select('name')
          .eq('auth_uid', user.id)
          .single();
        if (!active) return;
        setTutorInfo(tutor);
        if (!tutor) return;
        const response = await fetch('/api/tutor/salary');
        const result = await response.json();
        if (!response.ok) throw new Error(result.error);
        if (!active) return;
        setPeriods(result.periods);
        if (result.periods.length) setSelectedPeriod(result.periods.includes(savedPeriod) ? savedPeriod : result.periods[0]);
      } catch (error) {
        if (active) setLoadError((error as Error).message);
      } finally {
        if (active) setLoading(false);
      }
    }
    init();
    return () => { active = false; };
  }, []);

  // Load salary data for selected period
  useEffect(() => {
    if (!selectedPeriod || !tutorInfo) return;

    let active = true;
    async function loadSalary() {
      setLoading(true);
      setLoadError('');
      setSalaryData(null);
      setSessionDetails([]);
      try {
        const response = await fetch(
          '/api/tutor/salary?' + new URLSearchParams({ billingPeriod: selectedPeriod }),
        );
        const result = await response.json();
        if (!response.ok) throw new Error(result.error);
        if (!active) return;
        const details = result.sessions.map(
          (s: {
            session_id: string;
            class_id: string;
            class_name: string;
            date: string;
            start_time: string;
            end_time: string;
            attended: number;
            total: number;
            net: number;
          }) => ({
            session_id: s.session_id,
            date: s.date,
            start_time: s.start_time,
            end_time: s.end_time,
            className: s.class_name,
            classId: s.class_id,
            attendedCount: s.attended,
            totalStudents: s.total,
            net: Number(s.net),
          }),
        );
        const groups = new Map<string, { class_name: string; session_count: number; net: number }>();
        for (const row of details) {
          const group = groups.get(row.classId) ?? { class_name: row.className, session_count: 0, net: 0 };
          group.session_count++;
          group.net = (Math.round(group.net * 100) + Math.round(row.net * 100)) / 100;
          groups.set(row.classId, group);
        }
        if (!details.length) return;
        setSessionDetails(details);
        setSalaryData({
          period: selectedPeriod,
          sessions: details.length,
          net: result.totalTutorSalary,
          summary: salarySummary(result.totalTutorSalary, result.settlement),
          classSummary: [...groups.values()],
        });
      } catch (error) {
        if (active) setLoadError((error as Error).message);
      } finally {
        if (active) setLoading(false);
      }
    }
    loadSalary();
    return () => {
      active = false;
    };
  }, [selectedPeriod, tutorInfo]);

  async function exportExcel() {
    if (!sessionDetails.length || !salaryData) return;
    let XLSX: typeof import('xlsx');
    try {
      XLSX = await import('xlsx');
    } catch {
      await showAlert({ title: 'Chưa tải được công cụ xuất Excel. Vui lòng thử lại.' });
      return;
    }

    const wb = XLSX.utils.book_new();
    const period = salaryData.period || selectedPeriod || 'ky_luong';
    // Tên trang tính và tên tệp không dùng ký tự cấm.
    const rawSheetName = (tutorInfo?.name || 'Gia Su').replace(/[\[\]*?/\\:]/g, '').trim();
    const sheetName = rawSheetName.slice(0, 30) || 'Gia Su';

    const aoa: any[][] = [];

    // Header
    aoa.push([`BẢNG LƯƠNG: ${tutorInfo?.name || ''}`]);
    aoa.push([`Kỳ lương: ${period}`]);
    for (const row of salaryData.summary) aoa.push([row.label + ' (₫)', '', '', row.amount]);
    if (salaryData.summary.length === 1) aoa.push([noLedger]);
    aoa.push([]);

    // Gom buổi học theo lớp
    const classOrder: string[] = [];
    const byClass: Record<string, typeof sessionDetails> = {};
    sessionDetails.forEach((row) => {
      if (!byClass[row.classId]) {
        byClass[row.classId] = [];
        classOrder.push(row.classId);
      }
      byClass[row.classId].push(row);
    });

    classOrder.forEach((classId) => {
      const rows = byClass[classId];
      const clsNet = rows.reduce((sum, row) => sum + Math.round(row.net * 100), 0) / 100;

      // Dòng tiêu đề khối lớp
      aoa.push([
        `--- LỚP: ${rows[0].className}`,
        `${rows.length} buổi`,
        '',
        '',
        `Thù lao lớp: ${formatVND(clsNet)}`,
      ]);
      // Header cột
      aoa.push(['Ngày Dạy', 'Giờ', 'Số HS Có Mặt', 'Thù lao buổi (₫)']);
      // Từng buổi học
      rows.forEach((r) => {
        const giờ = r.start_time ? `${r.start_time?.substring(0, 5)} - ${r.end_time?.substring(0, 5)}` : '';
        aoa.push([r.date, giờ, r.attendedCount, r.net]);
      });
      // Dòng tổng lớp
      aoa.push(['TỔNG LỚP', '', '', clsNet]);
      aoa.push([]); // dòng trống
    });

    // Tổng kỳ
    aoa.push([]);
    aoa.push([`TỔNG KỲ ${period}`, '', '', salaryData.net]);

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    wb.SheetNames.push(sheetName);
    wb.Sheets[sheetName] = ws;
    const filename = `luong_${rawSheetName}_${period}`.replace(/[<>:"/\\|?*]/g, '_');
    XLSX.writeFile(wb, filename + '.xlsx');
  }

  if (!tutorInfo && !loading) {
    return (
      <div className="space-y-6">
        <TutorFinanceHeader active="salary" />
        <p role="alert" className="text-destructive">
          {loadError || 'Không tìm thấy thông tin gia sư. Vui lòng liên hệ admin.'}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <TutorFinanceHeader active="salary" />
      <AlertDialog />
      {loading && <p role="status">Đang tải bảng lương…</p>}
      {loadError && (
        <p role="alert" className="text-destructive">
          {loadError}
        </p>
      )}
      {/* ── Header ── */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-foreground">Bảng lương của tôi</h2>
          <p className="text-muted-foreground text-sm mt-1">{tutorInfo?.name}</p>
        </div>
        <Combobox
          triggerClassName="min-h-11 sm:w-64"
          options={periods.map((p) => ({ value: p, label: p }))}
          value={selectedPeriod}
          onValueChange={(v) => { if (v) { setSelectedPeriod(v); savePeriod(v); } }}
          placeholder="Chọn kỳ lương"
          searchPlaceholder="Tìm kỳ..."
        />
      </div>

      {/* ── Empty state ── */}
      {periods.length === 0 && !loading && !loadError && (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground/70">
            <DollarSign className="w-12 h-12 mx-auto mb-3 text-border" />
            <p className="font-semibold">Chưa có kỳ lương nào được chốt sổ.</p>
            <p className="text-sm mt-1">Liên hệ Admin để biết thêm thông tin.</p>
          </CardContent>
        </Card>
      )}

      {salaryData && salaryData.period === selectedPeriod && (
        <>
          <Card>
            <CardContent className="p-4">
              <dl className="grid grid-cols-2 gap-3 sm:flex sm:flex-wrap sm:justify-between">
                <div>
                  <dt className="text-xs font-semibold text-muted-foreground">Số buổi</dt>
                  <dd className="text-lg font-bold tabular-nums sm:text-xl">{salaryData.sessions}</dd>
                </div>
                {salaryData.summary.map(({ label, amount }: { label: string; amount: number }) => (
                  <div key={label} className="min-w-0">
                    <dt className="text-xs font-semibold text-muted-foreground">{label}</dt>
                    <dd className="mt-0.5 text-base font-bold tabular-nums [overflow-wrap:anywhere] sm:text-xl">
                      {formatVND(amount)}
                    </dd>
                  </div>
                ))}
              </dl>
              {salaryData.summary.length === 1 && <p className="mt-2 text-sm text-muted-foreground">{noLedger}</p>}
            </CardContent>
          </Card>

          {/* ── Tổng kết theo lớp ── */}
          {salaryData.classSummary?.length > 1 && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base">
                  <BookOpen className="w-4 h-4 text-indigo-500" />
                  Tổng kết theo lớp
                </CardTitle>
              </CardHeader>
              <CardContent>
                <Table className="max-sm:block">
                  <TableHeader className="max-sm:sr-only">
                    <TableRow>
                      <TableHead>Lớp</TableHead>
                      <TableHead className="text-center">Số buổi</TableHead>
                      <TableHead className="text-right font-bold">Thù lao</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody className="max-sm:block max-sm:[&_tr]:grid max-sm:[&_tr]:grid-cols-[minmax(0,1fr)_auto] max-sm:[&_tr]:py-2 max-sm:[&_td]:p-1 max-sm:[&_td]:break-words">
                    {salaryData.classSummary.map((cls: any, i: number) => (
                      <TableRow key={i}>
                        <TableCell className="font-medium">{cls.class_name}</TableCell>
                        <TableCell className="sm:text-center">
                          <Badge variant="secondary">{cls.session_count} buổi</Badge>
                        </TableCell>

                        <TableCell className="max-sm:col-start-2 max-sm:row-start-1 max-sm:row-span-2 max-sm:self-center text-right font-bold text-amber-700 dark:text-amber-400">{formatVND(cls.net)}</TableCell>
                      </TableRow>
                    ))}
                    {/* Dòng tổng */}
                    <TableRow className="bg-secondary/50 font-bold border-t-2">
                      <TableCell className="text-foreground">Tổng cộng</TableCell>
                      <TableCell className="sm:text-center">
                        <Badge variant="secondary">{salaryData.sessions} buổi</Badge>
                      </TableCell>

                      <TableCell className="max-sm:col-start-2 max-sm:row-start-1 max-sm:row-span-2 max-sm:self-center text-right text-amber-800 dark:text-amber-400 sm:text-lg">
                        {formatVND(salaryData.net)}
                      </TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}

          {/* ── Chi tiết từng buổi ── */}
          <Card>
            <CardHeader className="flex flex-col sm:flex-row items-start justify-between">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <TrendingUp className="w-5 h-5 text-indigo-500" />
                  Chi tiết từng buổi · {salaryData.period}
                </CardTitle>
                <CardDescription>Số học sinh có mặt và thù lao từng buổi.</CardDescription>
              </div>
              <Button variant="outline" size="sm" onClick={exportExcel} className="gap-2">
                <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                Xuất Excel
              </Button>
            </CardHeader>
            <CardContent>
              <div className="divide-y">
                {sessionDetails.map((row) => (
                  <div key={row.session_id} className="flex items-center justify-between gap-2 py-3">
                    <div className="min-w-0">
                      <p className="font-semibold break-words">{row.className}</p>
                      <p className="text-xs text-muted-foreground">
                        {row.date} · {row.start_time?.slice(0, 5)} – {row.end_time?.slice(0, 5)} · Có mặt{' '}
                        {row.attendedCount}/{row.totalStudents}
                      </p>
                    </div>
                    <strong className="shrink-0">{formatVND(row.net)}</strong>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </>
      )}

      {!salaryData && !loading && !loadError && selectedPeriod && (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground/70">
            <TrendingUp className="w-12 h-12 mx-auto mb-3 text-border" />
            <p>Không có dữ liệu cho kỳ này.</p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
