/** Never fall through to a validation site or an unconfigured GitHub Pages API. */
export function parseReportEndpoint(raw: string | undefined): string | null {
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash ||
      url.pathname !== '/api/naga-report') return null;
    return url.href;
  } catch {
    return null;
  }
}
const productionOrigin = 'https://salsnoah.github.io';
const productionEndpoint = 'https://mj-study-naga-import.sals-noah-contact.chatgpt.site/api/naga-report';
export function productionReportEndpoint(location: Pick<Location, 'origin' | 'pathname'>): string | null {
  return location.origin === productionOrigin && location.pathname.startsWith('/mj_study/')
    ? productionEndpoint : null;
}
export function reportEndpoint(): string | null {
  if (import.meta.env.MODE === 'test') return '/api/naga-report';
  return productionReportEndpoint(window.location)
    ?? (import.meta.env.DEV ? parseReportEndpoint(import.meta.env.VITE_NAGA_REPORT_ENDPOINT) : null);
}
