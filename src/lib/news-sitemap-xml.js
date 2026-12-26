import { getSupabaseAdmin } from '@/lib/supabase-server';
import { SITE_URL } from '@/lib/site-url';
import {
  englishHeadline,
  hasMalayalamEdition,
  aggregatorIndexable,
  isIndexable,
  malayalamHeadline,
  readEditorialSourceForIndexing,
} from '@/lib/indexing';
import { formatArticleDateDubai } from '@/utils/articleDates';
import { articleEditionPath } from '@/lib/metadata';
import { getArticleSourceLang } from '@/lib/article-translations';

export const PUBLICATION_NAME = 'The Bharath News';
export const MAX_ITEMS = 1000;
export const HOURS_WINDOW = 48;

function escapeXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function toIsoDate(row) {
  const raw = row.published_at || row.created_at;
  if (!raw) return new Date().toISOString();
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
}

function rowAsArticle(row) {
  return {
    title: row.title,
    language: row.language,
    translations: row.translations,
    source: row.source,
    sourceType: row.source_type,
    licenceReference: row.licence_reference,
  };
}

/**
 * @param {'en'|'ml'} edition
 */
export async function buildNewsSitemapXml(edition) {
  let rows = [];
  const editorialSource = await readEditorialSourceForIndexing(getSupabaseAdmin());
  try {
    const supabase = getSupabaseAdmin();
    const since = new Date(Date.now() - HOURS_WINDOW * 60 * 60 * 1000).toISOString();
    const query = (columns, originalsOnly) => {
      let next = supabase
        .from('articles')
        .select(columns)
        .or('editorial_status.eq.published,editorial_status.is.null')
        .gte('published_at', since)
        .order('published_at', { ascending: false })
        .limit(MAX_ITEMS * 2);
      if (originalsOnly) next = next.in('source_type', ['original', 'licensed']);
      return next;
    };
    const originalsOnly = !aggregatorIndexable();
    let { data, error } = await query('slug, title, published_at, created_at, language, translations, source, source_type, licence_reference', originalsOnly);
    if (error && /source_type|licence_reference/i.test(error.message || '')) {
      ({ data, error } = await query('slug, title, published_at, created_at, language, translations, source', false));
    }
    if (error) throw error;

    rows = (data || []).filter(row => {
      if (!row.slug) return false;
      const article = rowAsArticle(row);
      if (!isIndexable(article, editorialSource)) return false;
      if (edition === 'en') return englishHeadline(article).length >= 4;
      if (edition === 'ml') return hasMalayalamEdition(article) && malayalamHeadline(article).length >= 4;
      return false;
    }).slice(0, MAX_ITEMS);
  } catch (err) {
    console.error(`[news-sitemap-${edition}]`, err.message);
  }

  const newsLang = edition === 'ml' ? 'ml' : 'en';
  const items = rows.map(row => {
    const article = rowAsArticle(row);
    const headline = edition === 'ml' ? malayalamHeadline(article) : englishHeadline(article);
    const loc = `${SITE_URL}${articleEditionPath(row.slug, getArticleSourceLang(article), edition === 'ml' ? 'ml' : 'en')}`;
    return `
  <url>
    <loc>${escapeXml(loc)}</loc>
    <news:news>
      <news:publication>
        <news:name>${escapeXml(PUBLICATION_NAME)}</news:name>
        <news:language>${newsLang}</news:language>
      </news:publication>
      <news:publication_date>${escapeXml(formatArticleDateDubai(toIsoDate(row)).iso)}</news:publication_date>
      <news:title>${escapeXml(headline)}</news:title>
    </news:news>
  </url>`;
  }).join('');

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">${items}
</urlset>`;
}

export function newsSitemapResponse(xml) {
  return new Response(xml, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=60, s-maxage=60, stale-while-revalidate=120',
    },
  });
}