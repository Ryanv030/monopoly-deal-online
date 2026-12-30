// Only fixed labels cross the wire. Never include room codes, search terms,
// full referrers, account details or arbitrary paths in the traffic report.
const pages = new Map([
  ['/', 'home'],
  ['/how-to-play', 'rules'],
  ['/two-player', 'two-player'],
  ['/just-say-no', 'just-say-no'],
  ['/rent-calculator', 'rent-calculator'],
]);
const sources = ['google', 'bing', 'duckduckgo', 'other', 'unknown'] as const;

export function trafficLabel(path: string, origin: string, referrer: string) {
  const page = pages.get(path.length > 1 ? path.replace(/\/$/, '') : path);
  if (!page) return;
  if (!referrer) return page + '.unknown';
  try {
    const url = new URL(referrer);
    if (url.origin === origin) return;
    const host = url.hostname.replace(/^www\./, '');
    if (/^google\.(com|[a-z]{2}|(?:com|co)\.[a-z]{2})$/.test(host)) return page + '.google';
    if (host === 'bing.com') return page + '.bing';
    if (host === 'duckduckgo.com') return page + '.duckduckgo';
  } catch {
    return page + '.unknown';
  }
  return page + '.other';
}

const valid = new Set([...pages.values()].flatMap(page => sources.map(source => page + '.' + source)));
export function isTrafficLabel(value: unknown): value is string {
  return typeof value === 'string' && valid.has(value);
}
