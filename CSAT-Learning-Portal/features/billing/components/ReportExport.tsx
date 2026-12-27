import { useLayoutEffect, useRef, useState } from 'react';
import { Download, FileJson, FileSpreadsheet } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { date, post } from '@/features/students/components/studentModel';
import {
  amounts,
  rates,
  codes,
  delta,
  mon,
  reportKeys,
  sections,
  titles,
  labels,
  opsLabels,
  type Cell,
  type Report,
  type Table,
  type View,
} from './reportModel';
import { analysisFile, rowCounts, selectRows, type Scope } from './reportAnalysis';
import s from './Reports.module.css';
import css from './Operations.module.css';

type Props = { data?: Report; tab: number; month: string; compare: string; view: View; result: Table[] };
export function ReportExport({ data, tab, month, compare, view, result }: Props) {
  const [open, setOpen] = useState(false);
  const [excel, setExcel] = useState(false);
  const [scope, setScope] = useState<Scope>('page');
  const [busy, setBusy] = useState(false);
  const [error, warn] = useState('');
  const attempt = useRef(0);
  // Ignore a late authorization or Excel import after navigation, cancellation or reload.
  useLayoutEffect(
    () => () => {
      attempt.current++;
    },
    [],
  );
  const table = result[view.table];
  const filtered = !!(view.mode || view.owner || view.query.trim());
  const counts = data && open && !excel ? rowCounts(selectRows(data, tab, table, scope)) : [];
  const empty = !excel && scope === 'filtered' && !table?.rows.length;
  const label = tab === 2 ? labels[view.mode] : opsLabels[view.mode];
  function toggle(next: boolean) {
    attempt.current++;
    setOpen(next);
    setBusy(false);
    warn('');
    if (next) {
      setExcel(false);
      setScope(filtered ? 'filtered' : 'page');
    }
  }
  async function download() {
    if (!data || busy || (!excel && empty)) return;
    const token = ++attempt.current;
    const cancelled = () => token !== attempt.current;
    warn('');
    setBusy(true);
    try {
      const access = await post<{ authorized: boolean }>(
        { op: 'journal', action: 'reportAccess' },
        'operations',
      );
      if (cancelled()) return;
      if (access.authorized !== true) throw Error();
      if (excel) {
        const keys = codes[tab];
        const x = await import('xlsx');
        if (cancelled()) return;
        const wb = x.utils.book_new();
        function sheet(name: string, lines: Cell[][]) {
          const ws = x.utils.aoa_to_sheet(lines);
          ws['!cols'] = lines[0].map((h, i) => ({
            wch: Math.min(52, Math.max(15, ...lines.slice(0, 100).map((r) => String(r[i] ?? '').length + 3))),
          }));
          x.utils.book_append_sheet(wb, ws, name);
        }
        sheet('So sánh', [
          ['Chỉ số', mon(month), mon(compare), 'Thay đổi'],
          ...keys.map((k) => [
            titles[k] + (amounts.includes(k) ? ' (đ)' : rates.includes(k) ? ' (%)' : ''),
            data.metrics[k],
            data.prior[k],
            delta(k, data.metrics[k], data.prior[k]),
          ]),
        ]);
        for (const t of result)
          sheet(t.title, [
            t.headers.concat('Chi tiết'),
            ...t.rows.map((r) => [...r.cells, r.details?.join('\n') || '']),
          ]);
        x.writeFile(wb, 'CSAT_' + sections[tab] + '_' + month + '.xlsx');
      } else {
        const file = analysisFile(data, tab, month, compare, view, table, scope);
        const link = document.createElement('a');
        link.href = URL.createObjectURL(
          new Blob([JSON.stringify(file, null, 2)], { type: 'application/json;charset=utf-8' }),
        );
        link.download =
          'CSAT_Codex_' +
          (scope === 'all' ? 'all' : reportKeys[tab]) +
          '_' +
          month +
          (scope === 'filtered' ? '_filtered' : '') +
          '.json';
        try {
          link.click();
        } finally {
          window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
        }
      }
      toggle(false);
    } catch (e) {
      if (!cancelled()) {
        const status = (e as { status?: number })?.status;
        warn(
          status === 403 || status === 401
            ? 'Phiên Admin không còn hiệu lực. Hãy đăng nhập lại.'
            : 'Chưa thể tải tệp. Kiểm tra kết nối và thử lại.',
        );
        setBusy(false);
      }
    }
  }
  return (
    <Dialog open={open} onOpenChange={toggle}>
      <DialogTrigger disabled={!data || busy} render={<button className={css.primary} />}>
        <Download size={16} />
        Xuất dữ liệu
      </DialogTrigger>
      {data && (
        <DialogContent className={s.exportBox}>
          <DialogHeader>
            <DialogTitle>Xuất dữ liệu</DialogTitle>
            <DialogDescription>
              {sections[tab]} · {mon(month)} so với {mon(compare)}
              <br />
              Đến {date(data.cut)} · {data.oj ? 'Đã kết nối CSATOJ' : 'Thiếu dữ liệu CSATOJ'}
            </DialogDescription>
          </DialogHeader>
          <div className={s.exportBody}>
            <div className={s.formats}>
              <button
                disabled={busy}
                aria-pressed={!excel}
                onClick={() => {
                  setExcel(false);
                  warn('');
                }}
              >
                <FileJson size={17} />
                Codex (.json)
              </button>
              <button
                disabled={busy}
                aria-pressed={excel}
                onClick={() => {
                  setExcel(true);
                  warn('');
                }}
              >
                <FileSpreadsheet size={17} />
                Excel
              </button>
            </div>
            {excel ? (
              <>
                <p>Gồm trang So sánh toàn trung tâm và các bảng dưới đây. Excel giữ tên và thông tin gốc.</p>
                <ul>
                  {result.map((t, i) => (
                    <li key={t.kind}>
                      <span>
                        {t.title}
                        {view.query.trim() ? ' · Tìm kiếm' : ''}
                        {i === view.table && label ? ' · ' + label : ''}
                        {i === view.table && view.owner ? ' · Đã chọn' : ''}
                        {tab === 2 && i !== view.table && label ? ' · ' + label : ''}
                      </span>
                      <b>{t.rows.length}</b>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <>
                <label>
                  Phạm vi
                  <select
                    className={css.input}
                    value={scope}
                    disabled={busy}
                    onChange={(e) => {
                      setScope(e.target.value as Scope);
                      warn('');
                    }}
                  >
                    {filtered && <option value="filtered">Kết quả lọc · {table.title}</option>}
                    <option value="page">Cả trang {sections[tab]}</option>
                    <option value="all">Toàn bộ 5 trang</option>
                  </select>
                </label>
                {scope === 'filtered' && (
                  <small>
                    {[label, view.query.trim() ? 'Có tìm kiếm' : '', view.owner ? 'Đối tượng đã chọn' : '']
                      .filter(Boolean)
                      .join(' · ')}
                  </small>
                )}
                {scope === 'all' ? (
                  <p className={s.caution}>Bỏ mọi bộ lọc, gồm cả tài chính và lương gia sư.</p>
                ) : scope === 'page' && filtered ? (
                  <p className={s.caution}>Bỏ bộ lọc của trang này.</p>
                ) : null}
                <ul>
                  {counts.map((c) => (
                    <li key={c.key}>
                      <span>{c.name}</span>
                      <b>{c.count}</b>
                    </li>
                  ))}
                </ul>
                {empty ? (
                  <p role="status">Không có dòng phù hợp. Hãy đổi phạm vi hoặc bộ lọc.</p>
                ) : (
                  <p>Kèm tổng và xu hướng 6 tháng toàn trung tâm.</p>
                )}
                <small>
                  Dùng mã thay tên, bỏ liên hệ, tài khoản OJ và ghi chú. Nhóm nhỏ hoặc số tiền có thể gợi danh
                  tính.
                </small>
              </>
            )}
            {error && (
              <p role="alert" className={css.danger}>
                {error}
              </p>
            )}
          </div>
          <DialogFooter className={s.exportFooter}>
            <button className={css.btn} onClick={() => toggle(false)}>
              Hủy
            </button>
            <button className={css.primary} disabled={busy || empty} onClick={download}>
              {busy ? 'Đang chuẩn bị…' : excel ? 'Tải Excel' : 'Tải JSON'}
            </button>
          </DialogFooter>
        </DialogContent>
      )}
    </Dialog>
  );
}
