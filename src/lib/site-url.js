/** Canonical production hosts — www is the live Railway custom domain. */
export const SITE_APEX_HOST = 'thebharathnews.com';
export const SITE_CANONICAL_HOST = 'www.thebharathnews.com';
export const DEFAULT_SITE_URL = `https://${SITE_CANONICAL_HOST}`;

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1']);
const PUBLIC_HOSTS = new Set([SITE_APEX_HOST, SITE_CANONICAL_HOST]);

export function getSiteUrl() {
  const url = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, '');
  return url || DEFAULT_SITE_URL;
}

/** Resolved at build time from NEXT_PUBLIC_SITE_URL or www default. */
export const SITE_URL = getSiteUrl();

/** Vanity creator portfolio URL on the apex domain (301s to /@slug on www). */
export function creatorVanityOrigin(slug) {
  const handle = String(slug || '').trim();
  if (!handle) return '';
  return `https://${handle}.${SITE_APEX_HOST}`;
}

function firstHeader(request, name) {
  return request.headers.get(name)?.split(',')[0]?.trim() || '';
}

function hostnameOf(host) {
  if (!host) return '';
  return host.replace(/:\d+$/, '').toLowerCase();
}

/**
 * Public origin for redirects. Railway/Next bind to 0.0.0.0, so request.url
 * cannot be trusted after Google OAuth returns to /auth/callback.
 */
export function resolvePublicOrigin(request) {
  const forwardedHost = firstHeader(request, 'x-forwarded-host');
  const hostHeader = firstHeader(request, 'host');
  const rawHost = forwardedHost || hostHeader;
  const hostname = hostnameOf(rawHost);

  if (LOCAL_HOSTS.has(hostname)) {
    const proto = firstHeader(request, 'x-forwarded-proto') || 'http';
    return `${proto}://${rawHost}`;
  }

  if (PUBLIC_HOSTS.has(hostname)) {
    return `https://${hostname}`;
  }

  return DEFAULT_SITE_URL;
}
