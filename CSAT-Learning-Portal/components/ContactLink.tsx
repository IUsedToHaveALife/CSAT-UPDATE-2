import { ExternalLink } from 'lucide-react';

export function contactUrl(value: string) {
  const raw = value.trim();
  if (!raw || /\s/.test(raw) || (/^[a-z][a-z0-9+.-]*:/i.test(raw) && !/^https?:\/\//i.test(raw))) return;
  try {
    const url = new URL(/^https?:\/\//i.test(raw) ? raw : 'https://' + raw);
    if (!url.hostname.includes('.') || url.username || url.password || !/^https?:$/.test(url.protocol)) return;
    return url;
  } catch {
    return;
  }
}

export function ContactLink({ value }: { value: string }) {
  const url = contactUrl(value);
  if (!url) return <span className="break-all">{value}</span>;
  const host = url.hostname.replace(/^www\./, '');
  const label = /(^|\.)(facebook\.com|fb\.com|fb\.me)$/.test(host)
    ? 'Facebook'
    : /(^|\.)(messenger\.com|m\.me)$/.test(host)
      ? 'Messenger'
      : host === 'zalo.me'
        ? 'Zalo'
        : host;
  return (
    <a
      href={url.href}
      target="_blank"
      rel="noopener noreferrer"
      title={url.href}
      className="inline-flex max-w-full items-center gap-1 align-middle font-medium text-primary hover:underline"
    >
      <span className="truncate">{label}</span>
      <ExternalLink size={13} className="shrink-0" />
    </a>
  );
}
