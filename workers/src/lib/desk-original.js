import { selectRows, supabaseBase, supabaseHeaders } from './supabase-rest.js';

const DESK_SELECT = 'id,slug,title,source,source_type,editorial_status,source_url,translations';

export function isDeskOriginal(row) {
  return Boolean(
    row
    && (row.sourceType === 'original' || row.source_type === 'original' || row.source === 'Bharath News Editorial'),
  );
}

function normalizeTitle(title) {
  return String(title || '').replace(/\s+/g, ' ').trim().toLowerCase();
}

function workerSlugStem(slug) {
  const value = String(slug || '').trim().toLowerCase();
  const match = value.match(/^(.*)-([a-z0-9]{4,8})$/);
  return match?.[1] || '';
}

function escapeLike(value) {
  return String(value || '').replace(/\\/g, '\\\\').replace(/%/g, '\\%').replace(/_/g, '\\_');
}

function translationTitles(row) {
  const translations = row?.translations;
  if (!translations || typeof translations !== 'object') return [];
  return ['en', 'ml']
    .map(code => translations[code]?.title)
    .filter(Boolean);
}

function titlesMatch(row, title) {
  const wanted = normalizeTitle(title);
  if (!wanted) return false;
  if (normalizeTitle(row?.title) === wanted) return true;
  return translationTitles(row).some(item => normalizeTitle(item) === wanted);
}

async function selectWhere(env, filters, { limit = 12 } = {}) {
  const params = new URLSearchParams();
  params.set('select', DESK_SELECT);
  for (const [key, value] of Object.entries(filters)) {
    params.set(key, value);
  }
  params.set('limit', String(limit));
  const res = await fetch(`${supabaseBase(env)}/articles?${params}`, {
    headers: supabaseHeaders(env),
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Supabase select articles failed: ${res.status} ${err.slice(0, 200)}`);
  }
  return res.json();
}

async function deskMatches(env, filters, limit = 12) {
  const rows = await selectWhere(env, filters, { limit });
  return (rows || []).filter(isDeskOriginal);
}

/** Skip RSS publish/overwrite when a desk original already owns this slug, stem, title, or source URL. */
export async function findDeskOriginal(env, { slug, title, sourceUrl } = {}) {
  if (slug) {
    const [bySlug] = await selectRows(env, 'articles', {
      filters: { slug },
      limit: 1,
      select: DESK_SELECT,
    });
    if (isDeskOriginal(bySlug)) return bySlug;

    const stem = workerSlugStem(slug);
    if (stem) {
      const [byStem] = await selectRows(env, 'articles', {
        filters: { slug: stem },
        limit: 1,
        select: DESK_SELECT,
      });
      if (isDeskOriginal(byStem)) return byStem;

      const prefix = await deskMatches(env, {
        slug: `like.${escapeLike(stem)}%`,
        or: '(source_type.eq.original,source.eq."Bharath News Editorial")',
      });
      if (prefix[0]) return prefix[0];
    }
  }

  const cleanTitle = String(title || '').replace(/\s+/g, ' ').trim();
  if (cleanTitle) {
    const byTitle = await deskMatches(env, {
      title: `ilike.${escapeLike(cleanTitle)}`,
      or: '(source_type.eq.original,source.eq."Bharath News Editorial")',
    });
    const titleHit = byTitle.find(row => titlesMatch(row, cleanTitle));
    if (titleHit) return titleHit;

    for (const code of ['en', 'ml']) {
      const byTranslation = await deskMatches(env, {
        [`translations->${code}->>title`]: `ilike.${escapeLike(cleanTitle)}`,
        or: '(source_type.eq.original,source.eq."Bharath News Editorial")',
      });
      const translationHit = byTranslation.find(row => titlesMatch(row, cleanTitle));
      if (translationHit) return translationHit;
    }
  }

  const cleanSource = String(sourceUrl || '').trim();
  if (cleanSource) {
    const bySource = await deskMatches(env, {
      source_url: `eq.${cleanSource}`,
      or: '(source_type.eq.original,source.eq."Bharath News Editorial")',
    });
    if (bySource[0]) return bySource[0];
  }

  return null;
}
