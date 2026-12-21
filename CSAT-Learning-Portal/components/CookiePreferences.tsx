'use client';
import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { SpeedInsights } from '@vercel/speed-insights/next';
import { PublicWebAnalytics } from '@/components/PublicWebAnalytics';
import styles from './CookiePreferences.module.css';

const storageKey = 'csat.cookie-preferences.v1';
const settingsEvent = 'csat:cookie-settings';
type Preferences = { version: 1; seen: true; optional: boolean };
// Preserve the choice during navigation when browser storage is blocked.
let memory: Preferences | null = null;
export function readCookiePreferences(): Preferences | null {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(storageKey) || 'null');
    if (raw && typeof raw === 'object' && 'version' in raw && raw.version === 1 && 'seen' in raw && raw.seen === true && 'optional' in raw && typeof raw.optional === 'boolean') return raw as Preferences;
  } catch { /* Browser policy must not break login. */ }
  return memory;
}
function savePreferences(optional: boolean) {
  memory = { version: 1, seen: true, optional };
  try { localStorage.setItem(storageKey, JSON.stringify(memory)); } catch { /* Keep the memory choice. */ }
}
export function CookiePreferencesButton() {
  return <button type="button" className="underline underline-offset-4" onClick={() => window.dispatchEvent(new Event(settingsEvent))}>Tùy chọn cookie</button>;
}
export function CookiePreferences({ production, publicPaths }: { production: boolean; publicPaths: string[] }) {
  const pathname = usePathname();
  const initialized = useRef(false);
  const returnFocus = useRef<HTMLElement | null>(null);
  const [open, setOpen] = useState(false);
  const [optional, setOptional] = useState(true);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!initialized.current) {
      initialized.current = true;
      const prior = readCookiePreferences();
      setOptional(prior?.optional ?? true); setOpen(!prior);
      // Record display too: ignoring the notice must not show it again on reload.
      savePreferences(prior?.optional ?? true); setReady(true);
    }
    const sync = (event: StorageEvent) => {
      if (event.key !== storageKey && event.key !== null) return;
      memory = null; setOptional(readCookiePreferences()?.optional ?? true); setOpen(false);
    };
    const show = () => { returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null; setOpen(true); };
    window.addEventListener('storage', sync); window.addEventListener(settingsEvent, show);
    return () => { window.removeEventListener('storage', sync); window.removeEventListener(settingsEvent, show); };
  }, []);
  function changeOptional(value: boolean) { savePreferences(value); setOptional(value); }
  function finish(accepted: boolean) {
    if (!accepted) changeOptional(false); else savePreferences(optional);
    setOpen(false); returnFocus.current?.focus();
  }
  return <>
    {ready && production && <PublicWebAnalytics publicPaths={publicPaths} />}
    {ready && production && publicPaths.includes(pathname) && optional && <SpeedInsights beforeSend={event => {
      if (readCookiePreferences()?.optional === false) return null;
      const url = new URL(event.url, window.location.origin);
      if (url.origin !== window.location.origin || !publicPaths.includes(url.pathname) || url.pathname !== window.location.pathname) return null;
      return { ...event, url: url.origin + url.pathname, route: url.pathname };
    }} />}
    {open && <aside className={styles.notice} aria-labelledby="cookie-title" aria-describedby="cookie-description" data-cookie-notice>
      <p className={styles.brand}>CSAT TUTOR</p><h2 id="cookie-title">Cài đặt cookie</h2>
      <p id="cookie-description">Chúng tôi sử dụng cookie và bộ nhớ trình duyệt để duy trì đăng nhập, bảo mật và cải thiện trải nghiệm. Bạn có thể chọn các quyền bên dưới.</p>
      <div className={styles.choices}>
        <label className={styles.choice}><span><strong>Cookie cần thiết</strong><small>Luôn bật · Đăng nhập, bảo mật và Vercel Analytics cho lượt truy cập công khai.</small></span><input type="checkbox" role="switch" aria-label="Cookie cần thiết, luôn bật" checked disabled /></label>
        <label className={styles.choice}><span><strong>Cookie tùy chọn</strong><small>Vercel Speed Insights giúp đo hiệu năng trang công khai.</small></span><input type="checkbox" role="switch" aria-label="Cookie tùy chọn" checked={optional} onChange={event => changeOptional(event.target.checked)} /></label>
      </div>
      <p className={styles.detail}>Mặc định cả hai nhóm được bật. Từ chối chỉ tắt nhóm tùy chọn. <a href="/privacy-policy#portal-cookies">Tìm hiểu thêm</a></p>
      <div className={styles.actions}><button type="button" onClick={() => finish(false)}>Từ chối</button><button type="button" className={styles.accept} onClick={() => finish(true)}>Đồng ý</button></div>
    </aside>}
  </>;
}
