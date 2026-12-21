'use client';

import { useEffect, useRef, useState } from 'react';

type Turnstile = {
  render: (container: HTMLElement, options: Record<string, unknown>) => string;
  remove: (id: string) => void;
};
declare global { interface Window { turnstile?: Turnstile } }
let scriptPromise: Promise<Turnstile> | undefined;

function loadTurnstile() {
  if (scriptPromise) return scriptPromise;
  scriptPromise = new Promise<Turnstile>((resolve, reject) => {
    const script = document.createElement('script');
    const timer = window.setTimeout(fail, 12000);
    function fail() {
      window.clearTimeout(timer); script.remove(); scriptPromise = undefined;
      reject(new Error('Verification unavailable'));
    }
    function ready() {
      const api = window.turnstile;
      if (!api) { fail(); return; }
      // The script load event already guarantees the API is available.
      // Turnstile.ready() rejects scripts loaded with async/defer.
      window.clearTimeout(timer); resolve(api);
    }
    if (window.turnstile) { ready(); return; }
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.async = true; script.defer = true; script.onload = ready; script.onerror = fail;
    document.head.append(script);
  });
  return scriptPromise;
}

export function TurnstileWidget({ siteKey, action, onToken }: {
  siteKey: string; action: 'login_page' | 'consultation_submit'; onToken: (token: string) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const [retry, setRetry] = useState(0);
  const [message, setMessage] = useState('Đang tải xác minh bảo mật…');
  const [failed, setFailed] = useState(false);
  const [supportCode, setSupportCode] = useState('');
  useEffect(() => {
    let disposed = false, widget: string | undefined, api: Turnstile | undefined;
    let observer: ResizeObserver | undefined;
    let size: 'compact' | 'flexible' | undefined;
    const loggedCodes = new Set<string>();
    onToken('');
    setFailed(false);
    setSupportCode('');
    setMessage('Đang tải xác minh bảo mật…');
    const fail = (code: string) => {
      if (disposed) return;
      onToken(''); setFailed(true);
      setSupportCode(code);
      setMessage(`Chưa xác minh được. Vui lòng thử lại hoặc gửi mã hỗ trợ ${code} cho CSAT.`);
      if (!loggedCodes.has(code)) {
        // Only allowlisted codes reach this logger; never log callback payloads or credentials.
        console.warn('[CSAT Turnstile]', { code, action });
        loggedCodes.add(code);
      }
    };
    if (!siteKey) fail('CSAT-CONFIG');
    else loadTurnstile().then(value => {
      if (disposed || !container.current) return;
      api = value;
      const render = () => {
        if (disposed || !container.current || !api) return;
        const nextSize = container.current.clientWidth < 300 ? 'compact' : 'flexible';
        if (widget !== undefined && nextSize === size) return;
        if (widget !== undefined) api.remove(widget);
        onToken(''); size = nextSize; setMessage('Vui lòng hoàn tất xác minh bảo mật.');
        widget = api.render(container.current, {
        sitekey: siteKey, action, language: 'vi', theme: 'auto',
        size,
        'response-field': false,
        callback: (token: string) => { if (!disposed) { onToken(token); setMessage(''); setFailed(false); } },
        'expired-callback': () => { if (!disposed) { onToken(''); setMessage('Xác minh đã hết hạn. Vui lòng xác minh lại.'); } },
        'timeout-callback': () => fail('CSAT-TIMEOUT'),
        'error-callback': (code: unknown) => {
          // Cloudflare client codes have six digits. Reject arbitrary text from external scripts.
          fail(typeof code === 'string' && /^\d{6}$/.test(code) ? `CF-${code}` : 'CSAT-WIDGET');
          return true;
        },
        });
      };
      try { render(); } catch { fail('CSAT-RENDER'); return; }
      observer = new ResizeObserver(() => { try { render(); } catch { fail('CSAT-RENDER'); } });
      observer.observe(container.current);
    }).catch(() => fail('CSAT-LOAD'));
    return () => { disposed = true; observer?.disconnect(); if (widget !== undefined) api?.remove(widget); };
  }, [siteKey, action, onToken, retry]);

  return <div className="space-y-2" data-login-captcha={action === 'login_page' || undefined}>
    <div ref={container} className="min-h-16 w-full" aria-label="Xác minh bảo mật Cloudflare" />
    <p role="status" aria-live="polite" className="text-xs text-muted-foreground">{message}</p>
    {failed && siteKey && <button type="button" className="text-sm font-semibold text-primary underline underline-offset-4" onClick={() => setRetry(value => value + 1)}>Thử lại xác minh</button>}
    {failed && action === 'login_page' && <SupportCopy key={supportCode} code={supportCode} stage="widget" />}
  </div>;
}

export function SupportCopy({ code, stage, requestId }: { code: string; stage: string; requestId?: string }) {
  const [copied, setCopied] = useState(false);
  const [info, setInfo] = useState('');
  async function copy() {
    const text = JSON.stringify({ code, stage, requestId, time: new Date().toISOString(), page: location.origin + location.pathname, version: 'login-verification-v2' }, null, 2);
    try { await navigator.clipboard.writeText(text); setCopied(true); }
    catch { setInfo(text); }
  }
  return <div><button type="button" className="text-sm underline underline-offset-4" onClick={copy}>{copied ? 'Đã sao chép' : 'Sao chép thông tin hỗ trợ'}</button>{info && <textarea readOnly aria-label="Thông tin hỗ trợ" className="w-full text-xs" value={info} onFocus={event => event.currentTarget.select()} />}</div>;
}
