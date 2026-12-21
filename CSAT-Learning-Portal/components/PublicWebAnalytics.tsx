'use client';

import { Analytics, type BeforeSendEvent } from '@vercel/analytics/next';
import { usePathname } from 'next/navigation';

export function PublicWebAnalytics({ publicPaths }: { publicPaths: string[] }) {
  const pathname = usePathname();
  if (!publicPaths.includes(pathname)) return null;

  function beforeSend(event: BeforeSendEvent) {
    if (event.type !== 'pageview') return null;

    const url = new URL(event.url, window.location.origin);
    // The SDK script can stay loaded after navigating away from a public page.
    if (url.origin !== window.location.origin || !publicPaths.includes(url.pathname)) return null;
    if (url.pathname !== window.location.pathname) return null;

    // The Next SDK can use a query key as a route label if its value matches the path.
    for (const value of new URLSearchParams(window.location.search).values()) {
      if (`${url.pathname}/`.includes(`/${value}/`)) return null;
    }

    return { ...event, url: `${url.origin}${url.pathname}` };
  }

  return <Analytics beforeSend={beforeSend} />;
}
