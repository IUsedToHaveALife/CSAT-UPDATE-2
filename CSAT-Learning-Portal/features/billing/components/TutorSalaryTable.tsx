'use client';
import { useAlert } from '@/components/ui/use-dialog';

import s from './Period.module.css';
import { simplify } from '../funds';
import { useState } from 'react';
import { TutorPayoutLedger } from './TutorPayoutLedger';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { TrendingUp, FileSpreadsheet, ChevronDown, ChevronRight, BookOpen } from 'lucide-react';
import { formatVND } from '@/lib/utils';

interface TutorSalaryTableProps {
  stats: any;
  viewMode: 'preview' | 'historical';
  loading: boolean;
  selectedHistoricalPeriod: string;
  ITEMS_PER_PAGE: number;
  onUpdated: () => void;
}

export function TutorSalaryTable({
  stats,
  viewMode,
  loading,
  selectedHistoricalPeriod,
  ITEMS_PER_PAGE,
  onUpdated,
}: TutorSalaryTableProps) {
  const compact = process.env.NEXT_PUBLIC_CSAT_LOCAL_LESSONS === '1' && viewMode === 'historical';
  const [query, search] = useState('');
  const term = simplify(query);
  const { alert: showAlert, AlertDialog } = useAlert();
  const [salaryPage, setSalaryPage] = useState(1);
  const [expandedTutors, setExpandedTutors] = useState<Record<string, boolean>>({});
  const [expandedClasses, setExpandedClasses] = useState<Record<string, boolean>>({});

  const toggleTutor = (id: string) => setExpandedTutors(p => ({ ...p, [id]: !p[id] }));
  const toggleClass = (id: string) => setExpandedClasses(p => ({ ...p, [id]: !p[id] }));

  const dataList = (stats?.tutorSalaryDetail ?? stats?.tutorSalaries ?? []).filter((t: any) =>
    !term || simplify([t.name, t.tutor_id, ...(t.classes ?? []).map((c: any) => c.class_name)].join(' ')).includes(term)
  );

  const exportTutorSalaries = async () => {
    try {
      const detail = dataList;
      if (!detail?.length) {
        void showAlert({title: 'Xuất Excel', description: 'Không có dữ liệu lương gia sư để xuất!', variant: 'error'});
        return;
      }

      const XLSX = await import('xlsx');
      const wb = XLSX.utils.book_new();
      const period = selectedHistoricalPeriod || 'preview';
      const safePeriod = String(period).replace(/[\[\]*?/\\:|<>"]/g, '_');

      const summaryRows = detail.map((t: any) => ({
        'Tên Gia Sư': t.name || '---',
        'Số Buổi': t.classes ? t.classes.reduce((s: number, c: any) => s + (c.session_count || 0), 0) : '---',
        [compact ? 'Học phí đã chốt (₫)' : 'Học Phí Thu Vào (₫)']: t.tuition_collected || 0,
        'Battle Pass CSAT (₫)': t.csat_deducted || 0,
        [compact ? 'Thù lao đã chốt (₫)' : 'Thực Nhận (₫)']: t.salary || 0,
        ...(t.ledger && { 'Đã chi (₫)': t.ledger.paid, 'Còn phải trả (₫)': t.ledger.remaining }),
      }));
      const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
      XLSX.utils.book_append_sheet(wb, wsSummary, 'TỔNG HỢP CHUNG');

      detail.forEach((tutor: any) => {
        const rawName = String(tutor.name || 'Gia Su').replace(/[\[\]*?/\\:]/g, '').trim();
        let sheetName = rawName.slice(0, 30) || 'Gia Su';
        let count = 1;
        while (wb.SheetNames.some(name => name.toLowerCase() === sheetName.toLowerCase())) {
          const suffix = ` (${count++})`;
          sheetName = rawName.slice(0, 30 - suffix.length) + suffix;
        }

        const aoa: any[][] = [];
        aoa.push([`GIA SƯ: ${tutor.name || ''}`]);
        aoa.push([`Kỳ lương: ${period}`]);
        aoa.push([`${compact ? 'Thù lao đã chốt' : 'Tổng thực nhận'}: ${formatVND(tutor.salary || 0)}`]);
        aoa.push([]);

        const classes = tutor.classes ?? [];
        if (classes.length === 0) {
          aoa.push(['Không có dữ liệu chi tiết buổi dạy.']);
        } else {
          classes.forEach((cls: any) => {
            const clsTuition = cls.tuition || 0;
            const clsCsat = cls.csat || 0;
            aoa.push([
              `--- LỚP: ${cls.class_name || ''}`,
              `${cls.session_count || 0} buổi`,
              '',
              '',
              `${compact ? 'Thù lao lớp' : 'Thực nhận lớp'}: ${formatVND(clsTuition - clsCsat)}`,
            ]);
            aoa.push(['Ngày Dạy', 'Số HS Có Mặt', compact ? 'Học phí đã chốt (₫)' : 'Học Phí Thu (₫)', 'Battle Pass CSAT (₫)', compact ? 'Thù lao buổi (₫)' : 'Thực Nhận Buổi (₫)']);
            const sortedSessions = (cls.sessions || []).slice().sort((a: any, b: any) => (a.date || '').localeCompare(b.date || ''));
            sortedSessions.forEach((sess: any) => {
              aoa.push([
                sess.date || '',
                sess.attended_count || 0,
                sess.tuition || 0,
                sess.csat || 0,
                sess.net || 0,
              ]);
            });
            aoa.push(['TỔNG LỚP', cls.session_count || 0, clsTuition, clsCsat, clsTuition - clsCsat]);
            aoa.push([]);
          });
        }
        aoa.push([]);
        aoa.push([`TỔNG KỲ ${period}`, '', tutor.tuition_collected || 0, tutor.csat_deducted || 0, tutor.salary || 0]);

        const ws = XLSX.utils.aoa_to_sheet(aoa);
        XLSX.utils.book_append_sheet(wb, ws, sheetName);
      });

      XLSX.writeFile(wb, `luong_gia_su_${safePeriod}.xlsx`);
    } catch (err: any) {
      void showAlert({title: 'Xuất Excel', description: 'Lỗi khi xuất file Excel Lương Gia Sư: ' + (err.message || String(err)), variant: 'error'});
    }
  };


  return (
    <Card>
      <AlertDialog />
      {compact ? (
        <div className={s.toolbar}>
          <input type="search" aria-label="Tìm bảng lương" placeholder="Gia sư, mã hoặc lớp" value={query}
            onChange={e => { search(e.target.value); setSalaryPage(1); }} />
          <small>{dataList.length} gia sư · Lương cả kỳ</small>
          <button disabled={loading || !dataList.length} onClick={exportTutorSalaries}>Xuất Excel</button>
        </div>
      ) : <CardHeader className="flex flex-row items-start justify-between">
        <div>
          <CardTitle className="flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-amber-500" />
            Phần 2: Lương Gia Sư
          </CardTitle>
          <CardDescription>
            {viewMode === 'preview' ? 'Dự kiến — bấm ▶ để xem chi tiết từng lớp và từng buổi' : 'Chi phí trả gia sư sau khi trừ Battle Pass CSAT'}
          </CardDescription>
        </div>
        <Button variant="outline" size="sm" onClick={exportTutorSalaries} className="ml-4 gap-2 border-border text-foreground">
          <FileSpreadsheet className="w-4 h-4 text-emerald-600" /> Xuất Excel
        </Button>
      </CardHeader>}
      <CardContent>
        {loading ? <p className="text-muted-foreground/70 text-sm">Đang tải...</p> : (
          <>
            {dataList.length === 0 ? (
              <p className="text-center py-6 text-muted-foreground/70 text-sm">{term ? 'Không tìm thấy bảng lương phù hợp' : 'Không có dữ liệu buổi dạy'}</p>
            ) : (
              <div className="space-y-2">
                {dataList
                  .slice((salaryPage - 1) * ITEMS_PER_PAGE, salaryPage * ITEMS_PER_PAGE)
                  .map((tutor: any) => {
                    const isExpanded = !!expandedTutors[tutor.tutor_id];
                    const hasDetail  = !!tutor.classes?.length;
                    return (
                      <div key={tutor.tutor_id} className="border border-border rounded-lg overflow-hidden">
                        <button type="button" aria-expanded={isExpanded} disabled={!hasDetail}
                          className={compact ? s.tutor : `w-full text-left flex items-center gap-3 px-4 py-3 ${hasDetail ? 'cursor-pointer hover:bg-secondary/50' : ''} bg-card`}
                          onClick={() => hasDetail && toggleTutor(tutor.tutor_id)}
                        >
                          {hasDetail ? (
                            isExpanded ? <ChevronDown className="w-4 h-4 text-muted-foreground/70 shrink-0" /> : <ChevronRight className="w-4 h-4 text-muted-foreground/70 shrink-0" />
                          ) : <span className="w-4" />}
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-foreground truncate">{tutor.name || 'Chưa rõ'}</span>
                              <span className="text-xs text-muted-foreground/70">ID: {tutor.tutor_id ? tutor.tutor_id.slice(0, 8) : '---'}</span>
                            </div>
                            <div className="text-xs text-muted-foreground mt-0.5">
                              {tutor.classes ? tutor.classes.reduce((acc: number, c: any) => acc + (c.session_count || 0), 0) : 0} buổi · {tutor.classes?.length || 0} lớp
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="font-bold text-amber-600">{formatVND(tutor.salary)}</div>
                            <div className="text-xs text-muted-foreground/70">{compact ? 'Thù lao đã chốt' : 'Thực nhận'}</div>
                          </div>
                        </button>

                        {viewMode === 'historical' && tutor.ledger && stats.period?.label === selectedHistoricalPeriod &&
                          <TutorPayoutLedger key={stats.period.period_id} periodId={stats.period.period_id} tutorId={tutor.tutor_id}
                            ledger={tutor.ledger} onUpdated={onUpdated} />}

                        {isExpanded && hasDetail && (
                          <div className="bg-secondary/50 border-t border-border divide-y divide-slate-100 px-4 py-2">
                            {tutor.classes.map((cls: any) => {
                              const clsKey = `${tutor.tutor_id}_${cls.class_id}`;
                              const isClsExpanded = !!expandedClasses[clsKey];
                              const hasSessions   = !!cls.sessions?.length;
                              return (
                                <div key={cls.class_id} className="py-2">
                                  <button type="button" aria-expanded={isClsExpanded} disabled={!hasSessions}
                                    className={`w-full min-h-10 text-left flex flex-wrap items-center justify-between text-sm ${hasSessions ? 'cursor-pointer hover:text-primary' : ''}`}
                                    onClick={() => hasSessions && toggleClass(clsKey)}
                                  >
                                    <div className="flex items-center gap-1.5 min-w-0">
                                      {hasSessions ? (
                                        isClsExpanded ? <ChevronDown className="w-3.5 h-3.5 text-muted-foreground/70 shrink-0" /> : <ChevronRight className="w-3.5 h-3.5 text-muted-foreground/70 shrink-0" />
                                      ) : <span className="w-3.5" />}
                                      <BookOpen className="w-3.5 h-3.5 text-muted-foreground/70 shrink-0" />
                                      <span className="font-medium text-foreground break-words">
                                        {cls.class_name || `Lớp #${cls.class_id}`}
                                      </span>
                                      <span className="text-xs text-muted-foreground/70 shrink-0">({cls.session_count} buổi)</span>
                                    </div>
                                    <div className="text-right shrink-0 ml-2">
                                      <span className="font-semibold text-foreground">{formatVND((cls.tuition || 0) - (cls.csat || 0))}</span>
                                    </div>
                                  </button>

                                  {isClsExpanded && hasSessions && (
                                    <div className={s.lessons + " mt-1.5 ml-6 space-y-1 text-xs bg-card rounded border border-border p-2"}>
                                      <div className="grid grid-cols-12 text-muted-foreground/70 font-medium pb-1 border-b border-border/60">
                                        <div className="col-span-3">Ngày học</div>
                                        <div className="col-span-3 text-right">{compact ? 'Học phí' : 'HP thu'}</div>
                                        <div className="col-span-3 text-right">Battle Pass CSAT</div>
                                        <div className="col-span-3 text-right font-semibold">GS nhận</div>
                                      </div>
                                      {cls.sessions.slice().sort((a: any, b: any) => (a.date || '').localeCompare(b.date || '')).map((sess: any, idx: number) => (
                                        <div key={idx} className="grid grid-cols-12 py-0.5 text-muted-foreground">
                                          <div className="col-span-3">{sess.date}</div>
                                          <div className="col-span-3 text-right">{formatVND(sess.tuition)}</div>
                                          <div className="col-span-3 text-right text-emerald-600">{sess.csat > 0 ? `-${formatVND(sess.csat)}` : '0 ₫'}</div>
                                          <div className="col-span-3 text-right font-semibold text-amber-600">{formatVND(sess.net)}</div>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}

                {dataList.length > ITEMS_PER_PAGE && (
                  <div className="flex items-center justify-between mt-4">
                    <span className="text-sm text-muted-foreground">Trang {salaryPage} / {Math.ceil(dataList.length / ITEMS_PER_PAGE)}</span>
                    <div className="flex gap-2">
                      <Button variant="outline" size="sm" disabled={salaryPage === 1} onClick={() => setSalaryPage(p => Math.max(1, p - 1))}>Trước</Button>
                      <Button variant="outline" size="sm" disabled={salaryPage >= Math.ceil(dataList.length / ITEMS_PER_PAGE)} onClick={() => setSalaryPage(p => p + 1)}>Sau</Button>
                    </div>
                  </div>
                )}

                <div className="hidden sm:flex text-xs text-muted-foreground/70 px-4 pt-2 gap-3">
                  <span className="flex-1"></span>
                  <span className="w-36 text-right">{compact ? 'Học phí đã chốt' : 'Học phí thu'}</span>
                  <span className="w-36 text-right">Battle Pass CSAT</span>
                  <span className="w-40 text-right font-semibold">{compact ? 'Thù lao đã chốt' : 'Thực nhận'}</span>
                </div>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
