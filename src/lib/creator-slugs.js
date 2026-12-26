/** Handles that cannot be creator profiles or vanity subdomains. */
export const RESERVED_CREATOR_SLUGS = new Set([
  'www',
  'api',
  'bharathnews-api',
  'admin',
  'desk',
  'mail',
  'kids',
  'community',
  'pravasi',
  'login',
  'signup',
  'auth',
  'article',
  'articles',
  'profile',
  'creator',
  'employer',
  'dashboard',
  'settings',
  'search',
  'explore',
  'events',
  'guides',
  'classifieds',
  'jobs',
  'videos',
  'team',
  'contact',
  'privacy',
  'terms',
  'feed',
  'sitemap',
  'robots',
  'static',
  '_next',
]);

export function isReservedCreatorSlug(slug) {
  const normalized = String(slug || '').trim().toLowerCase();
  if (!normalized || normalized.length > 64) return true;
  return RESERVED_CREATOR_SLUGS.has(normalized);
}

/** e.g. sam-dean.thebharathnews.com → sam-dean */
export function parseCreatorVanityHost(host, apexHost = 'thebharathnews.com') {
  const h = String(host || '').toLowerCase().split(':')[0];
  const suffix = `.${apexHost}`;
  if (!h.endsWith(suffix) || h === apexHost) return null;
  const slug = h.slice(0, -suffix.length);
  if (!slug || slug.includes('.')) return null;
  if (!/^[a-z0-9][a-z0-9-]{0,62}$/.test(slug)) return null;
  if (isReservedCreatorSlug(slug)) return null;
  return slug.toLowerCase();
}