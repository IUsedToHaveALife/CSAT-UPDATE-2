'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { TabsContent } from '@/components/ui/tabs';
import { useConfirm, useAlert } from '@/components/ui/use-dialog';
import {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogTitle,
  DialogHeader,
  DialogDescription,
} from '@/components/ui/dialog';
import { EmailLog, type LogData, vnTime } from './EmailLog';

type Run = {
  month: string;
  created_at: string;
  total: number;
  accepted: number;
  pending: number;
  needs_review: number;
  digest_missing: boolean;
};
type Overview = { month: string; recovery_month: string; missing_run: boolean; runs: Run[] };
type Preview = {
  month: string;
  token: string;
  allowed: boolean;
  existing: boolean;
  disabled: boolean;
  previewed_at: string;
  tutor_classes?: {
    class_id: string;
    class_name: string;
    tutor_id: string;
    tutor_name: string;
    email: string | null;
  }[];
  queue: {
    class_id: string;
    student_id: string;
    student_name: string;
    class_name: string;
    tutor_name: string | null;
    status: string;
    actionable: boolean;
  }[];
};
const endpoint = '/api/admin/learning/emails';
const card = 'min-w-0 space-y-3 rounded-2xl border bg-card p-4 shadow-sm sm:p-5';

function useEmailData<T>(url: string, message: string) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const version = useRef(0);
  const reload = useCallback(async () => {
    const id = ++version.current;
    setLoading(true);
    try {
      const response = await fetch(url, { cache: 'no-store' });
      if (!response.ok) throw Error();
      const value = await response.json();
      if (id !== version.current) return false;
      setData(value);
      setError('');
      return true;
    } catch {
      if (id === version.current) setError(message);
      return false;
    } finally {
      if (id === version.current) setLoading(false);
    }
  }, [url, message]);
  useEffect(() => {
    void reload();
    return () => {
      version.current++;
    };
  }, [reload]);
  return { data, error, loading, reload };
}

function PreviewLists({ preview: p }: { preview: Preview }) {
  const classes = p.tutor_classes ?? [];
  const tutors = new Set(classes.map((x) => x.tutor_id));
  const missing = new Set(classes.filter((x) => !x.email?.trim()).map((x) => x.tutor_id));
  return (
    <div className="space-y-3 border-t pt-3">
      <h3 className="font-bold">Danh sách hiện tại · {p.month}</h3>
      {p.tutor_classes && (
        <>
          <h4 className="font-semibold">Gia sư nhận nhắc công việc cuối tháng</h4>
          <p>
            {tutors.size} gia sư · {classes.length} lớp hoạt động. Nhắc điểm danh và gửi nhận xét tháng.
          </p>
          <p className="text-muted-foreground">
            Gộp lớp đang hoạt động tại ngày lập danh sách theo từng gia sư. {missing.size} gia sư thiếu email.
          </p>
        </>
      )}
      <p>
        {p.queue.length} lượt học sinh theo lớp ·{' '}
        {p.queue.filter((x) => x.status !== 'published' && x.actionable).length} nhận xét cần nhắc.
      </p>
      <div className="flex flex-wrap gap-2">
        {(['classes', 'queue'] as const).map((type) => {
          const byClass = type === 'classes';
          if (byClass && !p.tutor_classes) return null;
          const title = byClass ? 'Gia sư và lớp' : 'Danh sách nhận xét';
          return (
            <Dialog key={type}>
              <DialogTrigger render={<Button variant="outline" className="min-h-11" />}>
                {title}
              </DialogTrigger>
              <DialogContent className="min-w-0 grid-rows-[auto_minmax(0,1fr)] overflow-hidden sm:max-w-2xl">
                <DialogHeader>
                  <DialogTitle>{title}</DialogTitle>
                  <DialogDescription>
                    {byClass ? 'Phân công đang hoạt động' : 'Nhận xét tháng ' + p.month}
                    {p.previewed_at && ' · ' + vnTime(p.previewed_at)}
                  </DialogDescription>
                </DialogHeader>
                <div className="min-h-0 divide-y overflow-y-auto [overflow-wrap:anywhere]">
                  {byClass
                    ? classes.map((x) => (
                        <p className="py-3" key={x.class_id}>
                          {x.class_name} · {x.tutor_name} ·{' '}
                          {x.email || 'Chưa có email — cần bổ sung trước khi gửi'}
                        </p>
                      ))
                    : p.queue.map((x) => (
                        <p className="py-3" key={x.class_id + x.student_id}>
                          {x.student_name} · {x.class_name} · {x.tutor_name || 'Chưa phân gia sư'} ·{' '}
                          {!x.actionable
                            ? 'Cần kiểm tra phân công'
                            : x.status === 'published'
                              ? 'Đã công bố'
                              : x.status === 'draft'
                                ? 'Bản nháp'
                                : 'Chưa viết'}
                        </p>
                      ))}
                  {!(byClass ? classes : p.queue).length && <p>Danh sách trống.</p>}
                </div>
              </DialogContent>
            </Dialog>
          );
        })}
      </div>
    </div>
  );
}

function RunRow({ run: r, onLog }: { run: Run; onLog: () => void }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-muted/50 p-3">
      <div className="space-y-1">
        <strong>
          {r.month} ·{' '}
          {r.needs_review ? 'Cần kiểm tra' : r.pending || r.digest_missing ? 'Đang xử lý' : 'Đã xử lý hết'}
        </strong>
        <p>
          Đã tiếp nhận {r.accepted}/{r.total} · Đang chờ {r.pending} · Cần kiểm tra {r.needs_review}
        </p>
        <p className="text-xs text-muted-foreground">
          {vnTime(r.created_at)} · {r.digest_missing ? 'Chưa đủ tổng hợp Admin' : 'Đã lập tổng hợp Admin'}
        </p>
      </div>
      <Button className="min-h-11" variant="outline" onClick={onLog}>
        Xem nhật ký
      </Button>
    </div>
  );
}

type Props = {
  setSending: (busy: boolean) => void;
  onLog: () => void;
  generation: number;
  blocked: boolean;
  enabled?: boolean;
  configured?: boolean;
  deliveryAllowed?: boolean;
};
export function EmailOperations({
  setSending,
  onLog,
  generation,
  blocked,
  enabled,
  configured,
  deliveryAllowed,
}: Props) {
  const log = useEmailData<LogData>('/api/admin/learning?scope=email', 'Chưa tải được nhật ký email.');
  const overview = useEmailData<Overview>(endpoint, 'Chưa tải được tổng quan đợt nhắc.');
  const [selected, setSelected] = useState<string>();
  const [filter, setFilter] = useState('');
  const [result, setResult] = useState<{ preview: Preview; generation: number; requestId: string }>();
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [lastAction, setLastAction] = useState('');
  const [uncertain, setUncertain] = useState(false);
  const request = useRef(0);
  const { confirm, ConfirmDialog } = useConfirm();
  const { alert, AlertDialog } = useAlert();
  const info = overview.data;
  const month = selected ?? info?.recovery_month ?? '';
  const run = info?.runs.find((x) => x.month === month);
  const preview =
    result?.generation === generation && result.preview.month === month ? result.preview : undefined;
  const legacy = log.data?.emailOperationsReady === false;
  const reason = legacy
    ? 'Cần nâng cấp công cụ email trước khi gửi.'
    : blocked || enabled === undefined
      ? 'Cần kiểm tra lại cấu hình đã lưu.'
      : !deliveryAllowed
        ? 'Môi trường này chỉ cho phép xem trước.'
        : !configured
          ? 'Máy chủ chưa đủ cấu hình gửi email.'
          : !enabled
            ? 'Email cuối tháng đang tắt.'
            : uncertain || overview.error || log.error
              ? 'Hãy tải lại tổng quan và nhật ký trước khi gửi.'
              : !log.data || overview.loading || log.loading
                ? 'Đang kiểm tra trạng thái…'
                : '';
  function openLog(m: string) {
    setFilter(m);
    onLog();
  }
  async function refresh() {
    const ok = await Promise.all([overview.reload(), log.reload()]);
    if (ok.every(Boolean)) {
      setUncertain(false);
      if (uncertain) setError('');
    }
  }
  async function act(action: 'preview' | 'prepare' | 'drain') {
    if (busy || legacy) return;
    if (action !== 'preview' && reason) return;
    if (
      action === 'prepare' &&
      (!preview || !result || preview.existing || run || !preview.allowed || preview.disabled)
    )
      return;
    if (
      action === 'drain' &&
      !(await confirm({
        title: 'Xử lý thư chờ của tất cả các tháng?',
        description: 'Hệ thống có thể gửi tối đa 35 thư đủ điều kiện ở mọi tháng trong lượt này.',
        confirmText: 'Gửi thư chờ',
      }))
    )
      return;
    const id = ++request.current;
    setLastAction(action);
    if (action !== 'preview') setSending(true);
    setBusy(action);
    setError('');
    setNotice('');
    if (action === 'preview') setResult(undefined);
    try {
      const body =
        action === 'drain'
          ? { action }
          : action === 'preview'
            ? { action, month }
            : { action, month: preview?.month, token: preview?.token, request_id: result?.requestId };
      const r = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const p = await r.json();
      if (id !== request.current) return;
      if (!r.ok) {
        if (r.status === 409) setResult(undefined);
        if (r.status >= 500 && action !== 'preview') throw Error();
        setError(p.error || 'Chưa xử lý được yêu cầu.');
        return;
      }
      if (action === 'preview') {
        if (p.month !== month || !p.token || !Array.isArray(p.queue)) throw Error();
        setResult({ preview: p, generation, requestId: crypto.randomUUID() });
      } else {
        setResult(undefined);
        setNotice(
          p.disabled
            ? 'Email đang tắt. Chưa xử lý hàng đợi.'
            : action === 'prepare'
              ? p.existing
                ? 'Đợt đã tồn tại. Không tạo lại.'
                : 'Đã tạo đợt. Thư đang chờ xử lý.'
              : 'Nhà cung cấp tiếp nhận ' +
                p.accepted +
                ' thư. Có ' +
                p.failed +
                ' lần gửi lỗi. Xem chi tiết trong Nhật ký.',
        );
        await refresh();
      }
    } catch {
      if (id !== request.current) return;
      if (action === 'preview') setError('Chưa xem trước được đợt nhắc. Hãy thử lại.');
      else {
        setUncertain(true);
        const message =
          'Chưa xác định được kết quả. Tải lại tổng quan và nhật ký để kiểm tra trước khi thử lại.';
        setError(message);
        void alert({ title: 'Cần kiểm tra kết quả', description: message, variant: 'warning' });
      }
    } finally {
      if (action !== 'preview') setSending(false);
      if (id === request.current) setBusy('');
    }
  }
  const feedback = (
    <>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="font-semibold">
          {notice}
        </p>
      )}
    </>
  );
  const prepareReason =
    preview?.existing || run
      ? 'Đợt đã tồn tại. Không tạo lại.'
      : preview?.disabled
        ? 'Email cuối tháng đang tắt. Bật trong Cấu hình để tạo đợt.'
        : !preview?.allowed
          ? 'Chỉ phục hồi từ 08:00 ngày 28 đến cuối tháng hoặc tháng trước trong ngày 1–7.'
          : reason;
  return (
    <>
      <TabsContent keepMounted value="runs" className="min-w-0">
        <div className="grid items-start gap-4 lg:grid-cols-[1.6fr_1fr]">
          <section className={card}>
            <h2 className="text-lg font-bold">Đợt nhắc cuối tháng</h2>
            <p className="text-muted-foreground">
              Dự kiến 08:00–08:59 ngày 28, giờ Việt Nam. Xem trước dùng cấu hình đã lưu.
            </p>
            <div className="flex flex-wrap items-end gap-3">
              <label className="grid min-w-0 gap-1 font-medium">
                Tháng cần kiểm tra
                <Input
                  className="min-h-11"
                  type="month"
                  value={month}
                  disabled={!!busy && busy !== 'preview'}
                  onChange={(e) => {
                    request.current++;
                    setBusy('');
                    setSelected(e.target.value);
                    setResult(undefined);
                    setNotice('');
                    setError('');
                  }}
                />
              </label>
              <Button
                className="min-h-11"
                disabled={legacy || !!busy || !month || blocked}
                onClick={() => void act('preview')}
              >
                {busy === 'preview' ? 'Đang tải…' : 'Xem trước đợt nhắc'}
              </Button>
            </div>
            {enabled === false && <p>Email cuối tháng đang tắt. Bạn vẫn có thể xem trước.</p>}
            {info?.missing_run && enabled && (
              <p role="status">
                Sau 09:00 chưa có đợt nhắc tháng {info.month}. Xem trước để phục hồi nếu đủ điều kiện.
              </p>
            )}
            {overview.error && (
              <p role="alert" className="text-destructive">
                {overview.error}
              </p>
            )}
            {lastAction !== 'drain' && feedback}
            {run && <RunRow run={run} onLog={() => openLog(run.month)} />}
            {preview && (
              <>
                <PreviewLists preview={preview} />
                <p>
                  {prepareReason ||
                    'Danh sách được kiểm tra lại khi tạo đợt. Tạo đợt chỉ đưa thư vào hàng đợi.'}
                </p>
                {!preview.existing && !run && (
                  <Button
                    className="min-h-11"
                    disabled={!!busy || !!prepareReason}
                    onClick={() => void act('prepare')}
                  >
                    Xác nhận tạo đợt {preview.month}
                  </Button>
                )}
              </>
            )}
            {!!info?.runs.some((x) => x.month !== month) && (
              <details>
                <summary className="min-h-11 cursor-pointer py-3 font-semibold">
                  Các đợt khác · tối đa 24 đợt gần nhất
                </summary>
                <div className="space-y-2">
                  {info.runs
                    .filter((x) => x.month !== month)
                    .map((x) => (
                      <RunRow key={x.month} run={x} onLog={() => openLog(x.month)} />
                    ))}
                </div>
              </details>
            )}
          </section>
          <section className={card}>
            <h2 className="text-lg font-bold">Thư chờ của tất cả các tháng</h2>
            <p>Mỗi lượt xử lý tối đa 35 thư đủ điều kiện, kể cả thư ngoài tháng đang xem.</p>
            {reason && <p className="text-muted-foreground">{reason}</p>}
            <Button
              className="min-h-11"
              variant="outline"
              disabled={!!busy || !!reason}
              onClick={() => void act('drain')}
            >
              Xử lý thư đang chờ
            </Button>
            {lastAction === 'drain' && feedback}
            <div>
              <Button
                className="min-h-11 whitespace-normal"
                variant="ghost"
                disabled={!!busy || overview.loading || log.loading}
                onClick={() => void refresh()}
              >
                Tải lại tổng quan và nhật ký
              </Button>
            </div>
          </section>
        </div>
      </TabsContent>
      <TabsContent keepMounted value="log" className="min-w-0">
        <EmailLog {...log} month={filter} setMonth={setFilter} onSaved={refresh} />
      </TabsContent>
      <ConfirmDialog />
      <AlertDialog />
    </>
  );
}
