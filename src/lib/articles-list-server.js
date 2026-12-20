import { getSupabaseAdmin } from '@/lib/supabase-server';
import { rowToApp, rowsToApp } from '@/lib/db-mapper';
import { getLegacyCategoriesForSection } from '@/config/category-taxonomy';
import { filterBySubcategory } from '@/utils/subcategoryMatcher';
import { resolveSourceType, readEditorialSourceForIndexing } from '@/lib/indexing';

const LIST_COLUMNS =
  'id,slug,title,summary,image_url,category,categories,subcategory,source,source_type,source_url,author,language,views,likes,published_at,created_at,score,featured';
const LEGACY_COLUMNS = LIST_COLUMNS.replace(',source_type', '').replace(',featured', '');
const PUBLISHED = 'editorial_status.eq.published,editorial_status.is.null';

let legacyColumns = false;

function safeCategoryId(value) {
  return /^[a-z0-9-]+$/.test(String(value || '')) ? String(value) : '';
}

function listQuery(supabase, includeCategories = false) {
  const base = legacyColumns ? LEGACY_COLUMNS : LIST_COLUMNS;
  return supabase
    .from('articles')
    .select(includeCategories ? base : base.replace(',categories', ''))
    .or(PUBLISHED)
    .order('published_at', { ascending: false });
}

function missingNewColumn(error) {
  return /source_type|featured/i.test(error?.message || '');
}

async function runList(supabase, build) {
  let rich = await build(listQuery(supabase, true), true);
  if (rich.error && missingNewColumn(rich.error) && !legacyColumns) {
    legacyColumns = true;
    rich = await build(listQuery(supabase, true), true);
  }
  if (rich.error && /categories/i.test(rich.error.message || '')) {
    return build(listQuery(supabase, false), false);
  }
  return rich;
}

function paginate(query, offset, pageSize) {
  if (offset) return query.range(offset, offset + pageSize - 1);
  return query.limit(pageSize);
}

function applyLanguageFilter(query, language) {
  if (language && language !== 'all') return query.eq('language', language);
  return query;
}

function dedupeSlugs(articles, language) {
  const seen = new Set();
  return articles.filter(a => {
    if (!a?.slug || seen.has(a.slug)) return false;
    if (language && language !== 'all' && (a.language || 'en') !== language) return false;
    seen.add(a.slug);
    return true;
  });
}

function publishedMs(article) {
  const iso = article?._publishedAtIso || article?._createdAtIso;
  if (iso) return new Date(iso).getTime();
  const sec = article?.publishedAt?.seconds ?? article?.createdAt?.seconds;
  return sec ? sec * 1000 : 0;
}

export function sortOriginalsFirst(articles, editorialSource) {
  return [...articles].sort((a, b) => {
    const ff = (a.featured ? 1 : 0) - (b.featured ? 1 : 0);
    if (ff !== 0) return -ff;
    const ao = resolveSourceType(a, editorialSource) === 'original' ? 1 : 0;
    const bo = resolveSourceType(b, editorialSource) === 'original' ? 1 : 0;
    if (ao !== bo) return bo - ao;
    return publishedMs(b) - publishedMs(a);
  });
}

async function editorialSource() {
  return readEditorialSourceForIndexing(getSupabaseAdmin());
}

export async function getArticlesPageServerList(category = null, offset = 0, pageSize = 20, language = null) {
  const supabase = getSupabaseAdmin();
  const srcName = await editorialSource();

  if (category === 'breaking') {
    const cutoff = new Date(Date.now() - 72 * 60 * 60 * 1000).toISOString();
    const { data, error } = await runList(supabase, (query) => (
      paginate(applyLanguageFilter(query.gte('published_at', cutoff), language), offset, pageSize)
    ));
    if (error) {
      console.error('[articles-list-server] breaking:', error.message);
      return { articles: [], lastDoc: null, hasMore: false };
    }
    const articles = sortOriginalsFirst(dedupeSlugs(rowsToApp(data || []), language), srcName);
    const nextOffset = offset + (data?.length || 0);
    return {
      articles,
      lastDoc: (data?.length || 0) === pageSize ? { _offset: nextOffset } : null,
      hasMore: (data?.length || 0) === pageSize,
    };
  }

  const safeCategory = safeCategoryId(category);
  const { data, error } = await runList(supabase, (query, extra) => {
    let next = applyLanguageFilter(query, language);
    if (safeCategory && category !== 'all') {
      next = extra
        ? next.or(`category.eq.${safeCategory},categories.cs.{${safeCategory}}`)
        : next.eq('category', safeCategory);
    }
    return paginate(next, offset, pageSize);
  });

  if (error) {
    console.error('[articles-list-server] list:', error.message);
    return { articles: [], lastDoc: null, hasMore: false };
  }

  const articles = sortOriginalsFirst(dedupeSlugs(rowsToApp(data || []), language), srcName);
  const nextOffset = offset + (data?.length || 0);
  return {
    articles,
    lastDoc: (data?.length || 0) === pageSize ? { _offset: nextOffset } : null,
    hasMore: (data?.length || 0) === pageSize,
  };
}

export async function getSectionArticlesPageServer(
  sectionId,
  subcategoryId = 'all',
  offset = 0,
  pageSize = 20,
  language = null,
) {
  const supabase = getSupabaseAdmin();
  const srcName = await editorialSource();

  if (sectionId === 'top-stories') {
    if (subcategoryId === 'breaking') {
      return getArticlesPageServerList('breaking', offset, pageSize, language);
    }
    const fetchSize = subcategoryId && subcategoryId !== 'all' ? pageSize * 4 : pageSize;
    const { data, error } = await runList(supabase, (query) => (
      paginate(applyLanguageFilter(query, language), offset, fetchSize)
    ));
    if (error) return { articles: [], lastDoc: null, hasMore: false };
    let articles = sortOriginalsFirst(dedupeSlugs(rowsToApp(data || []), language), srcName);
    articles = filterBySubcategory(articles, sectionId, subcategoryId).slice(0, pageSize);
    const nextOffset = offset + (data?.length || 0);
    return {
      articles,
      lastDoc: (data?.length || 0) >= fetchSize ? { _offset: nextOffset } : null,
      hasMore: (data?.length || 0) >= fetchSize,
    };
  }

  const legacyCategories = getLegacyCategoriesForSection(sectionId, subcategoryId);
  if (!legacyCategories?.length) {
    return getArticlesPageServerList(null, offset, pageSize, language);
  }

  const fetchSize = subcategoryId && subcategoryId !== 'all' ? pageSize * 3 : pageSize;
  const safeCategories = legacyCategories.map(safeCategoryId).filter(Boolean);
  const { data, error } = await runList(supabase, (query, extra) => {
    const list = safeCategories.join(',');
    let next = extra && list
      ? query.or(`category.in.(${list}),categories.ov.{${list}}`)
      : query.in('category', safeCategories.length ? safeCategories : legacyCategories);
    next = applyLanguageFilter(next, language);
    return paginate(next, offset, fetchSize);
  });
  if (error) return { articles: [], lastDoc: null, hasMore: false };

  let articles = sortOriginalsFirst(dedupeSlugs(rowsToApp(data || []), language), srcName);
  articles = filterBySubcategory(articles, sectionId, subcategoryId).slice(0, pageSize);
  const nextOffset = offset + (data?.length || 0);
  return {
    articles,
    lastDoc: (data?.length || 0) >= fetchSize ? { _offset: nextOffset } : null,
    hasMore: (data?.length || 0) >= fetchSize,
  };
}

export async function getHomeFeedServer(pageSize = 16, language = 'en') {
  return getArticlesPageServerList(null, 0, pageSize, language);
}

export async function getSectionFeedServer({
  sectionId = null,
  legacyCategory = null,
  subcategoryId = 'all',
  pageSize = 12,
  language = 'en',
}) {
  const breaking = legacyCategory === 'breaking' && !sectionId;
  if (breaking) return getArticlesPageServerList('breaking', 0, pageSize, language);
  if (sectionId) return getSectionArticlesPageServer(sectionId, subcategoryId, 0, pageSize, language);
  if (legacyCategory) return getArticlesPageServerList(legacyCategory, 0, pageSize, language);
  return getArticlesPageServerList(null, 0, pageSize, language);
}

/** Feed shape safe to pass from server components into client views. */
export function serializeFeedPage(page) {
  return {
    articles: page?.articles || [],
    lastDoc: page?.lastDoc || null,
    hasMore: Boolean(page?.hasMore),
  };
}