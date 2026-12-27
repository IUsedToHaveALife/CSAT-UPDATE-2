'use client';
import { useAlert } from '@/components/ui/use-dialog';

import s from './Period.module.css';
import { simplify } from '../funds';
import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Users, FileSpreadsheet, AlertTriangle } from 'lucide-react';
import { formatVND } from '@/lib/utils';

interface StudentTuitionTableProps {
  stats: any;
  payments: any[];
  viewMode: 'preview' | 'historical';
  loading: boolean;
  selectedHistoricalPeriod: string;
  startDate: string;
  endDate: string;
  ITEMS_PER_PAGE: number;
  handleMarkAsPaid: (id: string) => Promise<void>;
}

export function StudentTuitionTable({
  stats,
  payments: allPayments,
  viewMode,
  loading,
  selectedHistoricalPeriod,
  startDate,
  endDate,
  ITEMS_PER_PAGE,
  handleMarkAsPaid,
}: StudentTuitionTableProps) {
  const compact = process.env.NEXT_PUBLIC_CSAT_LOCAL_LESSONS === '1' && viewMode === 'historical';
  const [query, search] = useState('');
  const term = simplify(query);
  const { alert: showAlert, AlertDialog } = useAlert();
  const [requestedPage, setPaymentPage] = useState(1);
  const [unpaidOnly, setUnpaidOnly] = useState(false);

  const sessionCountMap: Record<string, number> = {};
  (stats?.studentInvoicePreview || []).forEach((inv: any) => {
    sessionCountMap[`${inv.student_id}|${inv.class_id}`] = inv.session_count || 0;
  });

  const unpaid = allPayments.filter(p => p.balance > 0);
  const payments = (unpaidOnly ? unpaid : allPayments).filter(p =>
    !term || simplify([p.students?.name, p.classes?.name, 'HP' + p.payment_id.replaceAll('-', '').slice(-12)].join(' ')).includes(term)
  );
  const pages = Math.max(1, Math.ceil(payments.length / ITEMS_PER_PAGE));
  const paymentPage = Math.min(requestedPage, pages);
  const counted = compact ? payments : allPayments;
  const unpaidCount = counted.filter(p => p.balance > 0).length;
  const paidCount = counted.filter(p => p.balance === 0).length;
  const refundCount = counted.length - unpaidCount - paidCount;

  const exportCustomerPayments = async () => {
    try {
      const XLSX = await import('xlsx');
      if (viewMode === 'preview') {
        const list = stats?.studentInvoicePreview || [];
        if (!list.length) { void showAlert({title: 'Xuất Excel', description: 'Không có dữ liệu dự kiến hóa đơn để xuất!', variant: 'error'}); return; }
        const ws = XLSX.utils.json_to_sheet(list.map((inv: any) => ({
          'Tên Học Sinh': inv.student_name || '---',
          'Lớp Học': inv.class_name || '---',
          'Số Buổi Dự Kiến': inv.session_count || 0,
          'Học Phí Dự Kiến (₫)': inv.total_amount || 0,
          'Học Phí TB/Buổi (₫)': inv.session_count > 0 ? Math.round(inv.total_amount / inv.session_count) : 0,
          'Trạng Thái': 'Dự kiến (Chưa chốt)',
          'Kỳ': `Dự kiến từ ${startDate} đến ${endDate}`,
        })));
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'Dự Kiến Hóa Đơn');
        const safeStart = String(startDate || '').replace(/[\[\]*?/\\:|<>"]/g, '_');
        const safeEnd = String(endDate || '').replace(/[\[\]*?/\\:|<>"]/g, '_');
        XLSX.writeFile(wb, `du_kien_hoc_phi_${safeStart}_${safeEnd}.xlsx`);
        return;
      }

      if (!payments.length) { void showAlert({title: 'Xuất Excel', description: 'Không có dữ liệu học phí học viên để xuất!', variant: 'error'}); return; }
      const ws = XLSX.utils.json_to_sheet(payments.map(p => {
        const key = `${p.student_id}|${p.class_id}`;
        const sessCount = sessionCountMap[key] ?? '---';
        const avg = typeof sessCount === 'number' && sessCount > 0
          ? Math.round((Number(p.amount) + Number(p.adjustment_amount ?? 0)) / sessCount)
          : '---';
        return {
          'Tên Học Sinh': p.students?.name || '---',
          'Lớp Học': p.classes?.name || '---',
          'Số Buổi Tính Phí': sessCount,
          'Học Phí Gốc (₫)': p.amount || 0,
          'Điều Chỉnh (₫)': p.adjustment_amount || 0,
          'Công Nợ Ròng (₫)': p.balance,
          'Học Phí TB/Buổi (₫)': avg,
          'Trạng Thái': p.balance < 0 ? 'Cần hoàn' : p.balance === 0 ? 'Đã quyết toán' : 'Còn phải thu',
          'Kỳ Hóa Đơn': selectedHistoricalPeriod || '---',
        };
      }));
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Học Phí Học Viên');
      const safePeriod = String(selectedHistoricalPeriod || 'historical').replace(/[\[\]*?/\\:|<>"]/g, '_');
      XLSX.writeFile(wb, `hoc_phi_hoc_vien_${safePeriod}.xlsx`);
    } catch (err: any) {
      void showAlert({title: 'Xuất Excel', description: 'Lỗi khi xuất file Excel Hóa Đơn: ' + (err.message || String(err)), variant: 'error'});
    }
  };

  return (
    <Card>
      <AlertDialog />
      {compact ? (
        <div className={s.toolbar}>
          <input type="search" aria-label="Tìm hóa đơn" placeholder="Học viên, lớp, mã HP" value={query}
            onChange={e => { search(e.target.value); setPaymentPage(1); }} />
          <small>
            {payments.length} dòng · {unpaidCount} chưa thu · {paidCount} đã thu
            {refundCount > 0 && ' · ' + refundCount + ' cần hoàn'}
          </small>
          <button aria-pressed={unpaidOnly} onClick={() => { setUnpaidOnly(!unpaidOnly); setPaymentPage(1); }}>
            {unpaidOnly ? 'Chỉ chưa thu' : 'Lọc chưa thu'}
          </button>
          <button disabled={loading || !payments.length} onClick={exportCustomerPayments}>Xuất Excel</button>
        </div>
      ) : <CardHeader className="flex flex-col items-start gap-3 md:flex-row md:flex-wrap md:justify-between">
        <div>
          <CardTitle className="flex items-center gap-2">
            <Users className="w-5 h-5 text-blue-500" />
            Phần 1: {viewMode === 'preview' ? 'Dự Kiến Hóa Đơn Học Sinh' : 'Học Phí Khách Hàng (Học Sinh)'}
          </CardTitle>
          <CardDescription>
            {viewMode === 'preview'
              ? 'Tổng hợp từ buổi học đã điểm danh, chưa chốt sổ'
              : 'Các hóa đơn đã được tạo sau khi chốt sổ'}
          </CardDescription>
        </div>
        <div className="flex max-w-full flex-wrap items-center gap-2">
          {viewMode === 'historical' && (
            <>
              {unpaidCount > 0 && <Badge variant="destructive" className="text-xs">{unpaidCount} chưa thu</Badge>}
              {paidCount > 0 && <Badge className="bg-green-600 text-xs">{paidCount} đã thu</Badge>}
              <Button
                variant={unpaidOnly ? 'default' : 'outline'}
                size="sm"
                className={unpaidOnly ? 'bg-amber-500 hover:bg-amber-600' : 'border-amber-300 text-amber-700'}
                onClick={() => { setUnpaidOnly(v => !v); setPaymentPage(1); }}
              >
                {unpaidOnly ? '✔ Chỉ chưa thu' : '💰 Lọc chưa thu'}
              </Button>
            </>
          )}
          <Button variant="outline" size="sm" onClick={exportCustomerPayments} className="gap-2 border-border text-foreground">
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" /> Xuất Excel
          </Button>
        </div>
      </CardHeader>}
      <CardContent>
        {loading ? <p className="text-muted-foreground/70 text-sm">Đang tải...</p> : (
          <>
            {viewMode === 'preview' && (
              <>
                {(!stats?.studentInvoicePreview || stats.studentInvoicePreview.length === 0) ? (
                  <p className="text-center py-6 text-muted-foreground/70 italic text-sm">Không có buổi học nào chưa chốt sổ trong khoảng thời gian này.</p>
                ) : (
                  <>
                    {stats.studentInvoicePreview.some((s: any) => s.total_amount === 0) && (
                      <div className="mb-3 flex items-start gap-2 text-amber-800 dark:text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded-lg p-3 text-sm">
                        <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-amber-600 dark:text-amber-400" />
                        <div>
                          <strong>Cảnh báo:</strong> Các học sinh sau có học phí = 0đ và sẽ KHÔNG được tạo hóa đơn:{' '}
                          <strong>{stats.studentInvoicePreview.filter((s: any) => s.total_amount === 0).map((s: any) => s.student_name).join(', ')}</strong>.
                          Vui lòng kiểm tra lại điểm danh và học phí.
                        </div>
                      </div>
                    )}
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Học Sinh</TableHead>
                          <TableHead>Lớp</TableHead>
                          <TableHead className="text-center">Số Buổi</TableHead>
                          <TableHead className="text-right">Tổng Tiền</TableHead>
                          <TableHead className="text-right">TB/Buổi</TableHead>
                          <TableHead className="text-center">Trạng Thái</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {stats.studentInvoicePreview.map((inv: any) => (
                          <TableRow key={`${inv.student_id}|${inv.class_id}`} className={inv.total_amount === 0 ? 'bg-amber-500/10 dark:bg-amber-950/20' : ''}>
                            <TableCell className="font-medium">{inv.student_name}</TableCell>
                            <TableCell className="text-muted-foreground">{inv.class_name}</TableCell>
                            <TableCell className="text-center">
                              <Badge variant="secondary">{inv.session_count} buổi</Badge>
                            </TableCell>
                            <TableCell className="text-right font-bold text-primary">
                              {formatVND(inv.total_amount)}
                            </TableCell>
                            <TableCell className="text-right text-muted-foreground text-sm">
                              {inv.session_count > 0 ? formatVND(Math.round(inv.total_amount / inv.session_count)) : '---'}
                            </TableCell>
                            <TableCell className="text-center">
                              {inv.total_amount === 0
                                ? <Badge className="bg-amber-500 text-xs">⚠ Phí = 0</Badge>
                                : <Badge variant="outline" className="text-muted-foreground text-xs">Sẽ tạo HĐ</Badge>
                              }
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </>
                )}
              </>
            )}

            {viewMode === 'historical' && (
              <>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Học Sinh</TableHead>
                      <TableHead>Lớp</TableHead>
                      <TableHead className="text-center">Số Buổi</TableHead>
                      <TableHead className="text-right">Tổng Tiền</TableHead>
                      <TableHead className="text-right">TB/Buổi</TableHead>
                      <TableHead>Trạng Thái</TableHead>
                      <TableHead className="text-right">Thao tác</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {payments
                      .slice((paymentPage - 1) * ITEMS_PER_PAGE, paymentPage * ITEMS_PER_PAGE)
                      .map(p => {
                        const mapKey = `${p.student_id}|${p.class_id}`;
                        const sessCount = sessionCountMap[mapKey];
                        const sessDisplay = loading ? '...' : (sessCount != null ? sessCount : '---');
                        const avgDisplay = typeof sessCount === 'number' && sessCount > 0
                          ? formatVND(Math.round((Number(p.amount) + Number(p.adjustment_amount ?? 0)) / sessCount))
                          : '---';
                        return (
                          <TableRow key={p.payment_id}>
                            <TableCell className="font-medium">{p.students?.name || '---'}</TableCell>
                            <TableCell className="text-muted-foreground">{p.classes?.name || '---'}</TableCell>
                            <TableCell className="text-center">
                              <Badge variant="secondary">{sessDisplay} buổi</Badge>
                            </TableCell>
                            <TableCell className="text-right text-sm"><div>Gốc: {formatVND(p.amount)}</div><div>Điều chỉnh: {formatVND(p.adjustment_amount ?? 0)}</div><div className="font-bold text-primary">{p.balance < 0 ? "Cần hoàn: " : "Còn phải thu: "}{formatVND(Math.abs(p.balance))}</div></TableCell>
                            <TableCell className="text-right text-muted-foreground text-sm">{avgDisplay}</TableCell>
                            <TableCell>
                              {p.balance < 0 ? <Badge variant="outline">Cần hoàn tiền</Badge> : p.balance === 0 ? <Badge className="bg-green-600">Đã quyết toán</Badge> : <Badge variant="destructive">Còn phải thu</Badge>}
                            </TableCell>
                            <TableCell className="text-right">
                              {p.balance !== 0 && (
                                process.env.NEXT_PUBLIC_CSAT_LOCAL_LESSONS==='1'?<a href={'/admin/billing?view=fees&focus='+p.payment_id}>{p.balance<0?'Hoàn tiền':'Thu tiền'}</a>:<Button variant="outline" size="sm" onClick={() => handleMarkAsPaid(p.payment_id)}>
                                  {p.balance < 0 ? 'Ghi nhận đã hoàn' : 'Ghi nhận đã thu'}
                                </Button>
                              )}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    {payments.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={7} className="text-center py-4 text-muted-foreground/70">{term ? 'Không tìm thấy hóa đơn phù hợp' : unpaidOnly ? 'Không còn hóa đơn chưa thu' : 'Chưa có dữ liệu học phí'}</TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
                {payments.length > ITEMS_PER_PAGE && (
                  <div className="flex items-center justify-between mt-4">
                    <span className="text-sm text-muted-foreground">Trang {paymentPage} / {pages}</span>
                    <div className="flex gap-2">
                      <Button variant="outline" size="sm" disabled={paymentPage === 1} onClick={() => setPaymentPage(paymentPage - 1)}>Trước</Button>
                      <Button variant="outline" size="sm" disabled={paymentPage >= pages} onClick={() => setPaymentPage(paymentPage + 1)}>Sau</Button>
                    </div>
                  </div>
                )}
              </>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
