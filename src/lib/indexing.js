import { editorialSourceName, readSiteSettings } from '@/lib/site-settings';

const DEFAULT_EDITORIAL_SOURCE = 'Bharath News Editorial';

export function aggregatorIndexable() {
  const raw = String(process.env.AGGREGATOR_INDEXABLE || '').trim().toLowerCase();
  return raw === 'true' || raw === '1' || raw === 'yes';
}

/** Infer source_type before migration backfill or when the column is missing from a select. */
export function resolveSourceType(article, editorialSource = DEFAULT_EDITORIAL_SOURCE) {
  const explicit = article?.sourceType ?? article?.source_type;
  if (explicit === 'original' || explicit === 'licensed' || explicit === 'aggregated') {
    return explicit;
  }
  const src = String(article?.source || '').trim();
  if (src && src === editorialSource) return 'original';
  return 'aggregated';
}

export function isLicensedIndexable(article) {
  const ref = String(article?.licenceReference ?? article?.licence_reference ?? '').trim();
  return ref.length >= 4;
}

/** Whether this story may appear in sitemaps and carry index robots. */
export function isIndexable(article, editorialSource = DEFAULT_EDITORIAL_SOURCE) {
  const type = resolveSourceType(article, editorialSource);
  if (type === 'original') return true;
  if (type === 'licensed') return isLicensedIndexable(article);
  return aggregatorIndexable();
}

export function robotsForArticle(article, editorialSource = DEFAULT_EDITORIAL_SOURCE) {
  if (isIndexable(article, editorialSource)) return undefined;
  return { index: false, follow: true };
}

export function hasMalayalamEdition(article) {
  if (String(article?.language || '').toLowerCase() === 'ml') return true;
  const tr = article?.translations?.ml;
  return Boolean(tr && typeof tr === 'object' && cleanHeadline(tr.title).length >= 4);
}

export function malayalamHeadline(article) {
  if (String(article?.language || '').toLowerCase() === 'ml') {
    return cleanHeadline(article.title);
  }
  return cleanHeadline(article?.translations?.ml?.title);
}

export function englishHeadline(article) {
  if (String(article?.language || '').toLowerCase() === 'en') {
    return cleanHeadline(article.title);
  }
  const fromTr = cleanHeadline(article?.translations?.en?.title);
  if (fromTr) return fromTr;
  return String(article?.language || '').toLowerCase() === 'ml' ? '' : cleanHeadline(article?.title);
}

function cleanHeadline(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

export async function readEditorialSourceForIndexing(supabase) {
  try {
    const settings = await readSiteSettings(supabase);
    return editorialSourceName(settings);
  } catch {
    return DEFAULT_EDITORIAL_SOURCE;
  }
}