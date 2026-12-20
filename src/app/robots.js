import { SITE_URL } from '@/lib/site-url';

const DISALLOW = [
  '/admin/',
  '/dashboard/',
  '/settings/',
  '/bookmarks/',
  '/verify-email',
  '/complete-profile',
  '/api/',
  '/search?',
  '/*?utm_',
  '/*?fbclid=',
];

// Crawlers obey only the most specific group that names them, so every named
// group must repeat the disallow list.
const NAMED_CRAWLERS = [
  'Googlebot',
  'Google-Extended',
  'Bingbot',
  'Applebot',
  'Applebot-Extended',
  'DuckDuckBot',
  'YandexBot',
  'GPTBot',
  'ChatGPT-User',
  'OAI-SearchBot',
  'anthropic-ai',
  'ClaudeBot',
  'Claude-Web',
  'PerplexityBot',
  'Bytespider',
  'CCBot',
  'cohere-ai',
  'Meta-ExternalAgent',
  'Meta-ExternalFetcher',
  'FacebookBot',
  'Amazonbot',
  'YouBot',
  'GeminiBot',
];

export default function robots() {
  return {
    rules: [
      { userAgent: '*', allow: '/', disallow: DISALLOW },
      { userAgent: NAMED_CRAWLERS, allow: '/', disallow: DISALLOW },
    ],
    sitemap: [
      `${SITE_URL}/sitemap.xml`,
      `${SITE_URL}/sitemap-news-en.xml`,
      `${SITE_URL}/sitemap-news-ml.xml`,
    ],
    host: SITE_URL,
  };
}
