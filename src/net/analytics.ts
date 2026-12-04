/**
 * Visitor counts without cookies: Vercel Web Analytics while Vercel hosts the site, Cloudflare Web Analytics once it
 * moves to Cloudflare Pages (see vite.config.ts). Never on local builds or on itch.io, which counts its own visitors.
 */
import { inject } from '@vercel/analytics';

export function countVisits(): void {
  if (__BUILD__ === 'dev') return;
  if (__ANALYTICS__ === 'vercel') inject({ mode: 'production' });
  else if (__ANALYTICS__ === 'cloudflare' && __CF_BEACON__) {
    const s = document.createElement('script');
    s.defer = true;
    s.src = 'https://static.cloudflareinsights.com/beacon.min.js';
    s.dataset.cfBeacon = JSON.stringify({ token: __CF_BEACON__ });
    document.head.append(s);
  }
}
