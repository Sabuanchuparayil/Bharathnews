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

const LEAD_LIMIT = 8;

function categoryFilter(query, extra, categories) {
  const safeCategories = (categories || []).map(safeCategoryId).filter(Boolean);
  if (safeCategories.length === 1) {
    return extra
      ? query.or(`category.eq.${safeCategories[0]},categories.cs.{${safeCategories[0]}}`)
      : query.eq('category', safeCategories[0]);
  }
  if (safeCategories.length > 1) {
    const list = safeCategories.join(',');
    return extra
      ? query.or(`category.in.(${list}),categories.ov.{${list}}`)
      : query.in('category', safeCategories);
  }
  return query;
}

async function fetchWindow(supabase, { language, categories, offset, limit, originalsOnly = false }) {
  return runList(supabase, (query, extra) => {
    let next = applyLanguageFilter(query, language);
    if (originalsOnly && !legacyColumns) next = next.in('source_type', ['original', 'licensed']);
    next = categoryFilter(next, extra, categories);
    return paginate(next, offset, limit);
  });
}

function articleAllowed(article, language, seen, match) {
  if (!article?.slug || seen.has(article.slug)) return false;
  if (language && language !== 'all' && (article.language || 'en') !== language) return false;
  if (match && !match(article)) return false;
  return true;
}

async function loadLeadOriginals(supabase, language, categories, srcName, match) {
  const collected = [];
  const seen = new Set();
  let offset = 0;
  for (let step = 0; step < 4 && collected.length < LEAD_LIMIT; step += 1) {
    const { data, error } = await fetchWindow(supabase, {
      language,
      categories,
      offset,
      limit: 24,
      originalsOnly: true,
    });
    if (error || !data?.length) break;
    for (const row of data) {
      const article = rowToApp(row);
      if (!articleAllowed(article, language, seen, match)) continue;
      seen.add(article.slug);
      collected.push(article);
      if (collected.length >= LEAD_LIMIT) break;
    }
    if (data.length < 24) break;
    offset += data.length;
  }
  return sortOriginalsFirst(collected, srcName).slice(0, LEAD_LIMIT);
}

async function collectChrono(supabase, {
  language,
  categories,
  offset,
  want,
  exclude,
  match,
}) {
  if (want <= 0) {
    const probe = await collectChrono(supabase, {
      language,
      categories,
      offset,
      want: 1,
      exclude,
      match,
    });
    return {
      articles: [],
      cursor: offset,
      hasMore: probe.articles.length > 0 || probe.hasMore,
    };
  }

  const articles = [];
  const seen = new Set(exclude);
  let cursor = offset;
  let hasMore = false;
  const windowSize = Math.min(40, Math.max(want * 3, want));

  for (let step = 0; step < 12 && articles.length < want; step += 1) {
    const { data, error } = await fetchWindow(supabase, {
      language,
      categories,
      offset: cursor,
      limit: windowSize,
    });
    if (error) {
      console.error('[articles-list-server] list:', error.message);
      return { articles, cursor, hasMore: false };
    }
    if (!data?.length) {
      hasMore = false;
      break;
    }

    let walked = 0;
    for (const row of data) {
      walked += 1;
      const article = rowToApp(row);
      if (!articleAllowed(article, language, seen, match)) continue;
      seen.add(article.slug);
      articles.push(article);
      if (articles.length >= want) break;
    }
    cursor += walked;
    if (articles.length >= want) {
      hasMore = walked < data.length || data.length === windowSize;
      break;
    }
    if (data.length < windowSize) {
      hasMore = false;
      break;
    }
    hasMore = true;
  }

  return { articles, cursor, hasMore };
}

async function buildLedPage({
  supabase,
  srcName,
  language,
  categories,
  offset,
  pageSize,
  skipLead,
  match = null,
  leadSlugs = [],
}) {
  const firstPage = !skipLead && !offset;
  const carriedLeads = [...new Set((leadSlugs || []).map(slug => String(slug || '').trim()).filter(Boolean))].slice(0, LEAD_LIMIT);
  let shownLeads = [];
  let pageLeads = carriedLeads;
  if (firstPage) {
    const leadPool = await loadLeadOriginals(supabase, language, categories, srcName, match);
    const shownLeadCount = pageSize >= LEAD_LIMIT ? leadPool.length : Math.min(pageSize, leadPool.length);
    shownLeads = leadPool.slice(0, shownLeadCount);
    pageLeads = shownLeads.map(article => article.slug).filter(Boolean);
  }
  const exclude = new Set(pageLeads);
  const want = Math.max(pageSize - shownLeads.length, 0);
  const chrono = await collectChrono(supabase, {
    language,
    categories,
    offset: firstPage ? 0 : offset,
    want,
    exclude,
    match,
  });
  const articles = sortOriginalsFirst([...shownLeads, ...chrono.articles], srcName).slice(0, pageSize);
  return {
    articles,
    lastDoc: chrono.hasMore ? { _offset: chrono.cursor, _led: true, _leads: pageLeads } : null,
    hasMore: chrono.hasMore,
  };
}

export async function getArticlesPageServerList(category = null, offset = 0, pageSize = 20, language = null, skipLead = false, leadSlugs = []) {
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
  return buildLedPage({
    supabase,
    srcName,
    language,
    categories: safeCategory && category !== 'all' ? [safeCategory] : [],
    offset,
    pageSize,
    skipLead,
    leadSlugs,
  });
}

export async function getSectionArticlesPageServer(
  sectionId,
  subcategoryId = 'all',
  offset = 0,
  pageSize = 20,
  language = null,
  skipLead = false,
  leadSlugs = [],
) {
  const supabase = getSupabaseAdmin();
  const srcName = await editorialSource();

  if (sectionId === 'top-stories') {
    if (subcategoryId === 'breaking') {
      return getArticlesPageServerList('breaking', offset, pageSize, language, skipLead, leadSlugs);
    }
    const match = subcategoryId && subcategoryId !== 'all'
      ? (article) => filterBySubcategory([article], sectionId, subcategoryId).length > 0
      : null;
    return buildLedPage({
      supabase,
      srcName,
      language,
      categories: [],
      offset,
      pageSize,
      skipLead,
      match,
      leadSlugs,
    });
  }

  const legacyCategories = getLegacyCategoriesForSection(sectionId, subcategoryId);
  if (!legacyCategories?.length) {
    return getArticlesPageServerList(null, offset, pageSize, language, skipLead, leadSlugs);
  }

  const safeCategories = legacyCategories.map(safeCategoryId).filter(Boolean);
  const match = subcategoryId && subcategoryId !== 'all'
    ? (article) => filterBySubcategory([article], sectionId, subcategoryId).length > 0
    : null;
  return buildLedPage({
    supabase,
    srcName,
    language,
    categories: safeCategories,
    offset,
    pageSize,
    skipLead,
    match,
    leadSlugs,
  });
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