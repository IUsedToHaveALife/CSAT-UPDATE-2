'use client';
import { LoadingSpinner } from '@/components/ui/LoadingStatus';
import { useState } from 'react';
import { useLoginVerification } from './LoginCaptcha';
export function ParentLoginForm() {
  const verification = useLoginVerification();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function login(event: React.FormEvent) {
    event.preventDefault(); if (busy || !verification.ready) return;
    setBusy(true); setError('');
    try {
      const response = await fetch('/api/parents/auth', { method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(20000), headers: { 'Content-Type': 'application/json', ...verification.headers }, body: JSON.stringify({}) });
      const data = await response.json();
      if (data.code === 'LOGIN_VERIFICATION_REQUIRED') verification.invalidate();
      if (!response.ok || !data.url) throw new Error(data.error || 'Chưa mở được đăng nhập Google.');
      window.location.assign(data.url);
    } catch (e) { setError(e instanceof Error ? e.message : 'Chưa mở được đăng nhập.'); setBusy(false); }
  }
  return <form onSubmit={login} className="space-y-4">
    <p className="text-sm text-muted-foreground">Đăng nhập Google, sau đó nhập số điện thoại đã đăng ký với CSAT để liên kết hồ sơ của con.</p>
    <button className="parent-google-button" disabled={busy || !verification.ready} type="submit" aria-busy={busy}>
      {/* Official Google sign-in asset; decorative alongside the visible label. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {busy ? <LoadingSpinner compact /> : <img src="/images/auth/google-g.png" width={20} height={20} alt="" aria-hidden="true" />}
      <span>{busy ? 'Đang mở Google…' : 'Đăng nhập bằng Google'}</span>
    </button>
    {error && <p role="alert" className="rounded-lg border border-destructive p-3 text-destructive">{error}</p>}
  </form>;
}
