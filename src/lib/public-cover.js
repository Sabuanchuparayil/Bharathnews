/** Rewrite stored Supabase cover URLs onto the site domain. */

const STORAGE_PREFIX = '/storage/v1/object/public/';
const DEFAULT_WIDTH = 1200;
const ALLOWED_WIDTHS = [320, 640, 828, 1200];

function supabaseHost() {
  try {
    return new URL(process.env.NEXT_PUBLIC_SUPABASE_URL || '').hostname;
  } catch {
    return '';
  }
}

export function clampCoverWidth(value) {
  const width = Number.parseInt(String(value || DEFAULT_WIDTH), 10);
  if (!Number.isFinite(width)) return DEFAULT_WIDTH;
  return ALLOWED_WIDTHS.reduce((best, candidate) => (
    Math.abs(candidate - width) < Math.abs(best - width) ? candidate : best
  ), DEFAULT_WIDTH);
}

export function isStoredCoverUrl(value) {
  try {
    const parsed = new URL(String(value || ''));
    const host = supabaseHost();
    if (parsed.protocol !== 'https:') return false;
    if (host && parsed.hostname !== host) return false;
    if (!host && !parsed.hostname.endsWith('.supabase.co')) return false;
    return parsed.pathname.startsWith(STORAGE_PREFIX);
  } catch {
    return false;
  }
}

/** Recover the stored image URL from a site cover-proxy path. */
export function storedCoverUrl(url) {
  if (!url || typeof url !== 'string') return url || '';
  if (!url.startsWith('/api/cover?')) return url;
  try {
    const parsed = new URL(url, 'https://www.thebharathnews.com');
    return parsed.searchParams.get('src') || url;
  } catch {
    return url;
  }
}

export function publicCoverPath(url, width = DEFAULT_WIDTH) {
  if (!url || typeof url !== 'string') return url;
  if (url.startsWith('/api/cover?')) return url;
  if (!isStoredCoverUrl(url)) return url;
  const params = new URLSearchParams({
    src: url,
    w: String(clampCoverWidth(width)),
  });
  return `/api/cover?${params.toString()}`;
}

export function publicCoverAbsoluteUrl(url, siteUrl = '') {
  const path = publicCoverPath(url);
  if (!path || typeof path !== 'string') return path;
  if (!path.startsWith('/')) return path;
  const base = String(siteUrl || '').replace(/\/$/, '');
  return base ? `${base}${path}` : path;
}
