'use client';
import { useEffect, useState } from 'react';
import { z } from 'zod';

export type Settings = {
  revision: number;
  contact_label: string;
  contact_url: string;
  admin_emails: string[];
  email_enabled: boolean;
};
type ResponseData = { settings: Settings; emailConfigured: boolean; deliveryAllowed: boolean };
type Check = 'saved' | 'unknown' | 'conflict';

function clean(s: Settings) {
  return {
    revision: s.revision,
    email_enabled: s.email_enabled,
    contact_label: s.contact_label.trim(),
    contact_url: s.contact_url.trim(),
    admin_emails: s.admin_emails.map((x) => x.trim()).filter(Boolean),
  };
}
function changes(a: Settings, b: Settings) {
  const contact = a.contact_url !== b.contact_url || a.contact_label !== b.contact_label;
  const email =
    a.email_enabled !== b.email_enabled || a.admin_emails.join('\n') !== b.admin_emails.join('\n');
  return [contact && 'liên hệ', email && 'email'].filter(Boolean).join(' và ');
}
function validate(s: Settings, configured: boolean) {
  const errors: Partial<Record<keyof Settings, string>> = {};
  const url = s.contact_url.trim();
  if (url && (!url.startsWith('https://') || !z.url().safeParse(url).success))
    errors.contact_url = 'Nhập đường dẫn HTTPS hợp lệ hoặc để trống.';
  if (s.contact_label.trim().length > 100) errors.contact_label = 'Tên nút tối đa 100 ký tự.';
  const seen = new Set<string>();
  for (const [i, line] of s.admin_emails.entries()) {
    const addr = line.trim();
    if (!addr) continue;
    const issue = !z.regexes.email.test(addr)
      ? 'địa chỉ chưa hợp lệ'
      : seen.has(addr.toLowerCase())
        ? 'địa chỉ bị trùng'
        : seen.size >= 20
          ? 'tối đa 20 địa chỉ'
          : '';
    if (issue) {
      errors.admin_emails = 'Dòng ' + (i + 1) + ' · ' + issue + '.';
      break;
    }
    seen.add(addr.toLowerCase());
  }
  if (s.email_enabled) {
    if (!seen.size && !errors.admin_emails) errors.admin_emails = 'Cần ít nhất một email Admin để bật.';
    if (!configured)
      errors.email_enabled =
        'Máy chủ thiếu cấu hình gửi. Hãy hoàn tất cấu hình hoặc tắt email trước khi lưu.';
  }
  return errors;
}
async function readSettings(signal?: AbortSignal): Promise<ResponseData> {
  const r = await fetch('/api/admin/learning?scope=settings', { cache: 'no-store', signal });
  if (!r.ok) throw Error();
  const data = await r.json();
  if (!data.settings) throw Error();
  return data;
}

export function useLearningSettings() {
  const [data, setData] = useState<ResponseData | null>(null);
  const [draft, setDraft] = useState<Settings | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [check, setCheck] = useState<Check | null>(null);
  const [latest, setLatest] = useState<ResponseData | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [generation, setGeneration] = useState(0);
  const saved = data?.settings;
  const settings = draft ?? saved;
  const changed = saved && settings ? changes(clean(settings), saved) : '';
  const errors = settings ? validate(settings, !!data?.emailConfigured) : {};
  const canSave = !!changed && !busy && !check && !latest && !Object.keys(errors).length;

  useEffect(() => {
    const ctrl = new AbortController();
    readSettings(ctrl.signal)
      .then((value) => {
        if (!ctrl.signal.aborted) setData(value);
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setError('Chưa tải được cấu hình.');
      });
    return () => ctrl.abort();
  }, [attempt]);

  function edit(next: Settings | null) {
    setDraft(next);
    setNotice('');
    setError('');
  }
  function resolve(keep: boolean) {
    if (!latest || !settings || !saved) return;
    const next = latest.settings;
    // Only carry fields actually edited. Preserve the other Admin's unrelated changes.
    const current = clean(settings);
    const merged = { ...next };
    if (current.contact_label !== saved.contact_label) merged.contact_label = current.contact_label;
    if (current.contact_url !== saved.contact_url) merged.contact_url = current.contact_url;
    if (current.email_enabled !== saved.email_enabled) merged.email_enabled = current.email_enabled;
    if (current.admin_emails.join('\n') !== saved.admin_emails.join('\n'))
      merged.admin_emails = current.admin_emails;
    setData(latest);
    edit(keep ? merged : null);
    setLatest(null);
    setNotice(
      keep ? 'Đã ghép các trường bạn sửa. Kiểm tra lại trước khi lưu.' : 'Đang dùng cấu hình mới nhất.',
    );
  }
  async function verify(mode: Check) {
    if (!settings) return;
    setBusy(true);
    setError('');
    try {
      const result = await readSettings();
      setCheck(null);
      if (!changes(clean(settings), result.settings)) {
        setData(result);
        setDraft(null);
        setNotice('Đã lưu cập nhật.');
      } else if (mode === 'unknown' && result.settings.revision === settings.revision) {
        setData(result);
        setError('Máy chủ chưa ghi nhận thay đổi. Bạn có thể lưu lại.');
      } else {
        setLatest(result);
      }
    } catch {
      setCheck(mode);
      setError(
        mode === 'saved'
          ? 'Đã lưu. Chưa tải được bản mới.'
          : mode === 'conflict'
            ? 'Cấu hình đã thay đổi. Chưa tải được bản mới.'
            : 'Chưa rõ kết quả lưu. Hãy kiểm tra bản trên máy chủ.',
      );
    } finally {
      setBusy(false);
    }
  }
  async function save() {
    if (!settings || !canSave) return;
    setBusy(true);
    setError('');
    setNotice('');
    setGeneration((n) => n + 1);
    try {
      const response = await fetch('/api/admin/learning', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...clean(settings), action: 'settings' }),
      });
      if (response.ok) return await verify('saved');
      if (response.status === 409) return await verify('conflict');
      if (response.status >= 500) return await verify('unknown');
      const result = await response.json();
      setError(result.error || 'Chưa lưu được cấu hình.');
      if (response.status === 422)
        requestAnimationFrame(() => document.getElementById(result.field || 'admin_emails')?.focus());
    } catch {
      await verify('unknown');
    } finally {
      setBusy(false);
    }
  }
  return {
    saved,
    settings,
    edit,
    save,
    busy,
    canSave,
    changed,
    errors,
    error,
    notice,
    latest: latest?.settings,
    resolve,
    check,
    generation,
    configured: data?.emailConfigured,
    deliveryAllowed: data?.deliveryAllowed,
    retry: () => {
      if (check) void verify(check);
      else {
        setError('');
        setAttempt((a) => a + 1);
      }
    },
  };
}
