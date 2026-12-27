'use client';
import { useEffect, useState } from 'react';
import { Mail, MessagesSquare } from 'lucide-react';
import { EmailOperations } from '@/components/learning/EmailOperations';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { useConfirm } from '@/components/ui/use-dialog';
import { useLearningSettings } from '@/components/learning/useLearningSettings';
import { centerContactUrl } from '@/lib/public-contact';

export default function AdminSettings() {
  const [tab, setTab] = useState('settings');
  const [sending, setSending] = useState(false);
  const { confirm, ConfirmDialog } = useConfirm();
  const {
    settings,
    saved,
    edit,
    save,
    busy,
    canSave,
    changed,
    errors,
    error,
    notice,
    latest,
    resolve,
    check,
    retry,
    generation,
    configured,
    deliveryAllowed,
  } = useLearningSettings();
  const loaded = !!settings;
  useEffect(() => {
    function goToEmail() {
      if (location.hash !== '#email') return;
      if (!loaded) return;
      setTab('settings');
      requestAnimationFrame(() => document.getElementById('email')?.scrollIntoView({ block: 'nearest' }));
    }
    goToEmail();
    window.addEventListener('hashchange', goToEmail);
    return () => window.removeEventListener('hashchange', goToEmail);
  }, [loaded]);
  const url = centerContactUrl(settings?.contact_url.trim() || '');
  const count = settings?.admin_emails.filter((x) => x.trim()).length;
  const card = 'min-w-0 space-y-4 rounded-2xl border bg-card p-4 shadow-sm sm:p-5';
  const hint = 'text-sm leading-relaxed text-muted-foreground';
  const issue = 'block text-sm font-medium text-destructive';
  const lock = busy || !!check || !!latest;
  return (
    <section className="mx-auto max-w-6xl space-y-4 pb-4">
      <h1 className="text-2xl font-black tracking-tight sm:text-3xl">Cài đặt chung</h1>
      <Tabs
        value={tab}
        onValueChange={(value) => {
          if (value !== 'settings' && location.hash === '#email')
            history.replaceState(history.state, '', location.pathname + location.search);
          setTab(String(value));
        }}
        className="min-w-0 gap-4"
      >
        <TabsList aria-label="Cài đặt chung" className="w-full group-data-horizontal/tabs:h-12 sm:w-auto">
          {Object.entries({ settings: 'Cấu hình', runs: 'Đợt nhắc', log: 'Nhật ký' }).map(
            ([value, label]) => (
              <TabsTrigger key={value} value={value} className="font-semibold sm:min-w-32">
                {label}
              </TabsTrigger>
            ),
          )}
        </TabsList>
        <TabsContent value="settings" keepMounted className="min-w-0">
          {!settings ? (
            error ? (
              <div role="alert">
                {error}{' '}
                <Button onClick={retry} variant="outline">
                  Tải lại cấu hình
                </Button>
              </div>
            ) : (
              <p>Đang tải cấu hình…</p>
            )
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!sending) void save();
              }}
              noValidate
              className="space-y-4"
            >
              <div className="grid gap-4 lg:grid-cols-2">
                <fieldset disabled={lock} className={card}>
                  <h2 className="flex items-center gap-2 text-lg font-bold">
                    <MessagesSquare className="size-5 shrink-0 text-primary" />
                    Liên hệ trung tâm
                  </h2>
                  <p className={hint}>
                    Phụ huynh có thể liên hệ CSAT từ hồ sơ của từng con. Để trống đường dẫn để ẩn nút.
                  </p>
                  <label className="block space-y-1.5 font-semibold">
                    Tên nút liên hệ
                    <Input
                      id="contact_label"
                      className="min-h-11 font-normal"
                      maxLength={100}
                      placeholder="Liên hệ CSAT"
                      value={settings.contact_label}
                      onChange={(e) => edit({ ...settings, contact_label: e.target.value })}
                    />
                    {errors.contact_label && <span className={issue}>{errors.contact_label}</span>}
                  </label>
                  <label className="block space-y-1.5 font-semibold">
                    Đường dẫn HTTPS
                    <Input
                      id="contact_url"
                      className="min-h-11 font-normal"
                      type="url"
                      placeholder="https://zalo.me/…"
                      value={settings.contact_url}
                      onChange={(e) => edit({ ...settings, contact_url: e.target.value })}
                      aria-invalid={!!errors.contact_url}
                    />
                    {errors.contact_url && <span className={issue}>{errors.contact_url}</span>}
                  </label>
                  <div className="rounded-xl bg-muted/60 p-3">
                    {url && !errors.contact_url ? (
                      <>
                        <p className="mb-2 text-muted-foreground">Phụ huynh sẽ thấy</p>
                        <a
                          className="csat-btn inline-block max-w-full whitespace-normal [overflow-wrap:anywhere]"
                          href={url}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          {settings.contact_label.trim() || 'Liên hệ CSAT'}
                        </a>
                        <p className="mt-2 break-all text-xs text-muted-foreground">{url}</p>
                      </>
                    ) : (
                      <p>
                        {url
                          ? 'Chưa thể xem trước nút liên hệ.'
                          : saved?.contact_url
                            ? 'Lưu thay đổi sẽ ẩn nút liên hệ trên tất cả hồ sơ.'
                            : 'Nút liên hệ đang ẩn vì chưa có đường dẫn.'}
                      </p>
                    )}
                  </div>
                </fieldset>
                <fieldset id="email" disabled={lock} className={card + ' scroll-mt-24'}>
                  <h2 className="flex items-center gap-2 text-lg font-bold">
                    <Mail className="size-5 shrink-0 text-primary" />
                    Email nhắc việc cuối tháng
                  </h2>
                  <p className={hint}>
                    Nhắc gia sư theo lớp, gửi tổng hợp cho Admin. Phụ huynh xem nhận xét trên Portal.
                  </p>
                  <label className="flex min-h-11 cursor-pointer items-center gap-3">
                    <input
                      id="email_enabled"
                      type="checkbox"
                      className="size-5 shrink-0 accent-primary"
                      checked={settings.email_enabled}
                      onChange={(e) => edit({ ...settings, email_enabled: e.target.checked })}
                    />
                    <span>
                      <strong>Bật email cuối tháng</strong>
                      <span className="block text-muted-foreground">Ngày 28, dự kiến 08:00 giờ Việt Nam</span>
                    </span>
                  </label>
                  <label className="block space-y-1.5">
                    <span className="flex justify-between gap-2 font-semibold">
                      Email Admin nhận tổng hợp <span className="text-muted-foreground">{count}/20</span>
                    </span>
                    <Textarea
                      id="admin_emails"
                      className="min-h-20 field-sizing-fixed"
                      rows={3}
                      placeholder="admin@example.org"
                      value={settings.admin_emails.join('\n')}
                      onChange={(e) => edit({ ...settings, admin_emails: e.target.value.split('\n') })}
                      aria-invalid={!!errors.admin_emails}
                    />
                    {errors.admin_emails ? (
                      <span className={issue}>{errors.admin_emails}</span>
                    ) : (
                      <span className="block text-xs text-muted-foreground">
                        Mỗi dòng một địa chỉ. Khi tắt email, hệ thống cũng dừng xử lý thư chờ.
                      </span>
                    )}
                  </label>
                  <p className={errors.email_enabled ? issue : hint}>
                    {errors.email_enabled ||
                      (!configured
                        ? 'Máy chủ chưa đủ cấu hình gửi email.'
                        : 'Máy chủ đã có cấu hình. Cần xác minh tên miền gửi trước khi bật.')}
                  </p>
                </fieldset>
              </div>
              {latest && (
                <div className={card} role="alert">
                  <h2 className="font-bold">Cấu hình đã thay đổi trên máy chủ</h2>
                  <p>
                    So sánh bản nháp bên trên với bản mới dưới đây. Khi giữ nháp, chỉ các trường bạn sửa sẽ
                    được ghép vào bản mới.
                  </p>
                  <div className="break-all rounded-lg bg-muted p-3">
                    <p>
                      {latest.contact_label || 'Liên hệ CSAT'} · {latest.contact_url || 'Đang ẩn'}
                    </p>
                    <p>
                      Email {latest.email_enabled ? 'đang bật' : 'đang tắt'} ·{' '}
                      {latest.admin_emails.join(', ') || 'Chưa có địa chỉ'}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" variant="outline" onClick={() => resolve(false)}>
                      Dùng bản mới
                    </Button>
                    <Button type="button" onClick={() => resolve(true)}>
                      Giữ phần tôi sửa
                    </Button>
                  </div>
                </div>
              )}
              {error && (
                <div role="alert" className={issue}>
                  {error}{' '}
                  {check && (
                    <Button type="button" disabled={busy} variant="outline" onClick={retry}>
                      Tải lại cấu hình
                    </Button>
                  )}
                </div>
              )}
              {!latest && !check && (
                <div
                  className={
                    'flex flex-wrap items-center justify-end gap-2 rounded-xl border bg-card p-2 shadow-sm sm:p-3 ' +
                    (changed ? 'sticky bottom-2 z-10' : '')
                  }
                >
                  <p role="status" className="mr-auto w-full px-1 text-muted-foreground sm:w-auto">
                    {busy
                      ? 'Đang lưu…'
                      : sending
                        ? 'Đang xử lý email…'
                        : notice || (changed ? 'Đã sửa ' + changed : 'Chưa có thay đổi')}
                  </p>
                  <Button
                    type="button"
                    className="min-h-11"
                    variant="outline"
                    disabled={!changed || busy}
                    onClick={async () => {
                      if (
                        await confirm({
                          title: 'Bỏ thay đổi?',
                          description: 'Khôi phục liên hệ và email theo bản đã lưu.',
                          confirmText: 'Bỏ thay đổi',
                        })
                      )
                        edit(null);
                    }}
                  >
                    Bỏ thay đổi
                  </Button>
                  <Button type="submit" className="min-h-11" disabled={!canSave || sending}>
                    Lưu cấu hình
                  </Button>
                </div>
              )}
            </form>
          )}
        </TabsContent>
        <EmailOperations
          setSending={setSending}
          onLog={() => {
            setTab('log');
            requestAnimationFrame(() =>
              document.querySelector<HTMLElement>('[role=tab][aria-selected=true]')?.focus(),
            );
          }}
          generation={generation}
          blocked={lock}
          enabled={saved?.email_enabled}
          configured={configured}
          deliveryAllowed={deliveryAllowed}
        />
      </Tabs>
      <ConfirmDialog />
    </section>
  );
}
