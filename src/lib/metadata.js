import { SITE_URL } from '@/lib/site-url';
import { isStoredPlaceholderImage } from '@/utils/articleImages';
import { publicCoverAbsoluteUrl } from '@/lib/public-cover';
import { articleModifiedIso, articlePublishedIso, formatArticleDateDubai } from '@/utils/articleDates';
const SITE_NAME = 'The Bharath News';

const DEFAULT_OG_IMAGE = `${SITE_URL}/og-default.png`;

function getAccessibleImageUrl(imageUrl) {
  if (!imageUrl) return DEFAULT_OG_IMAGE;
  if (imageUrl.includes('/api/og?') || imageUrl.endsWith('/api/og')) {
    return imageUrl.startsWith('http') ? imageUrl : `${SITE_URL}${imageUrl.startsWith('/') ? imageUrl : `/${imageUrl}`}`;
  }
  if (isStoredPlaceholderImage(imageUrl)) return DEFAULT_OG_IMAGE;
  if (imageUrl.startsWith(SITE_URL)) return imageUrl;
  if (imageUrl.startsWith('/')) return `${SITE_URL}${imageUrl}`;
  // Direct HTTPS URL for social crawlers (Facebook/Telegram) — avoids Next.js proxy cache collisions
  if (imageUrl.startsWith('https://')) return publicCoverAbsoluteUrl(imageUrl, SITE_URL);
  if (imageUrl.startsWith('http://')) return imageUrl.replace(/^http:\/\//, 'https://');
  return DEFAULT_OG_IMAGE;
}

export function siteMetadata({ title, description, path = '', image, type = 'website', keywords, publishedTime, modifiedTime, section }) {
  const url = languageUrl(path || '/').toString();
  const ogImage = image ? getAccessibleImageUrl(image) : DEFAULT_OG_IMAGE;
  const meta = {
    title: title || SITE_NAME,
    description: description || 'Breaking news from India and the Gulf for Malayali NRIs, in English and Malayalam.',
    alternates: {
      canonical: url,
      languages: metadataLanguageAlternates(path),
    },
    openGraph: {
      title: title || SITE_NAME,
      description: description || 'Breaking news from India and the Gulf for Malayali NRIs, in English and Malayalam.',
      url,
      siteName: SITE_NAME,
      type,
      locale: 'en_IN',
      images: [{ url: ogImage, width: 1200, height: 630, alt: title || SITE_NAME }],
    },
    twitter: {
      card: 'summary_large_image',
      title: title || SITE_NAME,
      description: description || 'Breaking news from India and the Gulf for Malayali NRIs, in English and Malayalam.',
      images: [ogImage],
    },
  };
  if (keywords?.length) meta.keywords = keywords;
  if (type === 'article') {
    if (publishedTime) meta.openGraph.publishedTime = publishedTime;
    if (modifiedTime) meta.openGraph.modifiedTime = modifiedTime;
    if (section) meta.openGraph.section = section;
    meta.openGraph.authors = ['The Bharath News'];
    if (keywords?.length) {
      meta.other = { news_keywords: keywords.join(', ') };
    }
  }
  return meta;
}

const LANG_MAP = { en: 'en', hi: 'hi', ml: 'ml', ta: 'ta', kn: 'kn', te: 'te', bn: 'bn', ur: 'ur' };

function hasStoredTranslation(translations, code) {
  const tr = translations?.[code];
  return Boolean(tr && typeof tr === 'object' && (tr.title || tr.summary || tr.fullContent));
}

function languageUrl(pathname, lang) {
  const url = new URL(pathname || '/', SITE_URL);
  if (lang) url.searchParams.set('lang', lang);
  return url;
}

export function siteLanguageAlternates(path = '') {
  const suffix = path.startsWith('/') ? path : path ? `/${path}` : '/';
  const url = languageUrl(suffix);
  return {
    'en-IN': url,
    'ml-IN': languageUrl(suffix, 'ml'),
    'x-default': url,
  };
}

/**
 * Next.js 15 replaces an alternate whose pathname is "/" with the bare origin,
 * which drops `?lang=ml`. Callers render that homepage link from
 * siteLanguageAlternates() instead of passing the broken value through metadata.
 */
function metadataLanguageAlternates(path = '') {
  const languages = siteLanguageAlternates(path);
  const malayalam = languages['ml-IN'];
  if (malayalam instanceof URL && malayalam.pathname === '/' && malayalam.search) {
    const { 'ml-IN': _homepageMalayalam, ...rest } = languages;
    return rest;
  }
  return languages;
}

export function articleLanguageAlternates(slug, language = 'en', translations = null) {
  const pathname = `/article/${slug}`;
  const url = languageUrl(pathname);
  const source = LANG_MAP[language] ? language : 'en';
  const englishUrl = source === 'en' || hasStoredTranslation(translations, 'en')
    ? (source === 'en' ? url : languageUrl(pathname, 'en'))
    : url;
  const malayalamUrl = source === 'ml'
    ? url
    : hasStoredTranslation(translations, 'ml')
      ? languageUrl(pathname, 'ml')
      : null;

  const languages = {
    'en-IN': englishUrl,
    'x-default': englishUrl,
  };
  if (malayalamUrl) languages['ml-IN'] = malayalamUrl;

  return {
    canonical: url,
    languages,
  };
}

export function articleOgImageUrl({ title, category, language, imageUrl }) {
  const params = new URLSearchParams({
    title: String(title || 'The Bharath News').slice(0, 140),
    cat: String(category || 'News').slice(0, 40),
    lang: language === 'ml' ? 'ml' : 'en',
  });
  if (imageUrl && !isStoredPlaceholderImage(imageUrl)) {
    params.set('img', getAccessibleImageUrl(imageUrl));
  }
  return `${SITE_URL}/api/og?${params.toString()}`;
}

const LANG_REGION_MAP = {
  en: 'India, GCC, UAE, Global',
  hi: 'India, North India, Hindi Belt',
  ml: 'Kerala, Gulf Malayali, UAE, Saudi Arabia',
  ta: 'Tamil Nadu, Sri Lanka, Singapore',
  te: 'Andhra Pradesh, Telangana',
  kn: 'Karnataka, Bengaluru',
  bn: 'West Bengal, Bangladesh',
  ur: 'India, Pakistan',
};

function capHeadline(text) {
  const value = String(text || '').trim();
  if (value.length <= 110) return value;
  return `${value.slice(0, 107)}...`;
}

export function articleJsonLd(article, options = {}) {
  const viewLang = options.viewLang === 'ml' ? 'ml' : (LANG_MAP[article.language] || 'en');
  const publishedIso = articlePublishedIso(article) || new Date().toISOString();
  const modifiedIso = articleModifiedIso(article) || publishedIso;
  const publishDate = formatArticleDateDubai(publishedIso).iso;
  const modifiedDate = formatArticleDateDubai(modifiedIso).iso;
  const authorName = (article.author || '').trim();
  const authorSlug = String(article.authorSlug || '').trim();
  const storedImage = String(article.imageUrl || '');
  const heroUrl = storedImage
    ? getAccessibleImageUrl(publicCoverAbsoluteUrl(storedImage, SITE_URL) || storedImage)
    : `${SITE_URL}/og-default.png`;
  const imageObject = {
    '@type': 'ImageObject',
    url: heroUrl,
    ...(article.imageCredit ? { creditText: article.imageCredit } : {}),
    ...(article.imageCaption ? { caption: article.imageCaption } : {}),
  };
  const personAuthor = authorName && authorSlug && !/news ai/i.test(authorName);
  return {
    '@context': 'https://schema.org',
    '@type': 'NewsArticle',
    headline: capHeadline(article.title),
    description: article.summary,
    url: `${SITE_URL}/article/${article.slug}${viewLang === 'ml' ? '?lang=ml' : ''}`,
    image: [imageObject],
    datePublished: publishDate,
    dateModified: modifiedDate,
    author: personAuthor
      ? {
        '@type': 'Person',
        name: authorName,
        url: `${SITE_URL}/authors/${authorSlug}`,
        ...(article.authorTitle ? { jobTitle: article.authorTitle } : {}),
      }
      : {
        '@type': 'Organization',
        name: article.source || 'The Bharath News',
        url: SITE_URL,
      },
    publisher: {
      '@type': 'NewsMediaOrganization',
      name: 'The Bharath News',
      url: SITE_URL,
      logo: { '@type': 'ImageObject', url: `${SITE_URL}/icons/icon-512x512.png`, width: 512, height: 512 },
    },
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': `${SITE_URL}/article/${article.slug}${viewLang === 'ml' ? '?lang=ml' : ''}`,
    },
    articleSection: article.category || 'News',
    inLanguage: viewLang,
    isAccessibleForFree: true,
    keywords: article.tags?.join(', ') || undefined,
    contentLocation: {
      '@type': 'Place',
      name: LANG_REGION_MAP[article.language] || 'India',
    },
    about: {
      '@type': 'Thing',
      name: article.category || 'News',
    },
  };
}

export function breadcrumbJsonLd(items) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: item.name,
      item: item.url ? `${SITE_URL}${item.url}` : undefined,
    })),
  };
}

export function safeJsonLd(data) {
  return JSON.stringify(data).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
}
