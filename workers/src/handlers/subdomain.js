/**
 * Subdomain routing handler for creator profiles.
 * Resolves username.thebharathnews.com -> www.thebharathnews.com/@username
 */

const RESERVED_SUBDOMAINS = new Set([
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

export const handleSubdomainRedirect = (request, env) => {
  const url = new URL(request.url);
  const hostname = url.hostname.toLowerCase();
  const mainHost = env.MAIN_SITE_HOST || 'thebharathnews.com';

  if (hostname === mainHost || hostname === `www.${mainHost}` || hostname === 'localhost') {
    return null;
  }

  const parts = hostname.split('.');
  const mainParts = mainHost.split('.');

  if (parts.length < mainParts.length + 1) return null;

  const subdomain = parts[0];
  if (RESERVED_SUBDOMAINS.has(subdomain)) return null;
  if (!/^[a-z0-9][a-z0-9-]{0,62}$/.test(subdomain)) return null;

  const mainSiteUrl = env.MAIN_SITE_URL || `https://www.${mainHost}`;
  const redirectUrl = `${mainSiteUrl}/@${subdomain}${url.pathname === '/' ? '' : url.pathname}${url.search}`;

  return Response.redirect(redirectUrl, 301);
};