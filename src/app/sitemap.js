import { getSupabaseAdmin } from '@/lib/supabase-server';
import { SITE_URL } from '@/lib/site-url';
import { aggregatorIndexable, isIndexable, readEditorialSourceForIndexing } from '@/lib/indexing';
import { SECTIONS, CATEGORY_ROUTES } from '@/config/category-taxonomy';
import { GUIDES } from '@/data/guides';

const LEGACY_CATEGORIES = Object.keys(CATEGORY_ROUTES);

export const revalidate = 60;

const LANGUAGES = ['en', 'ml'];

export default async function sitemap() {
  const sectionPages = Object.values(SECTIONS)
    .filter(s => s.path !== '/')
    .map(s => ({
      url: `${SITE_URL}${s.path}`,
      lastModified: new Date(),
      changeFrequency: 'hourly',
      priority: 0.95,
    }));

  const staticPages = [
    { url: SITE_URL, lastModified: new Date(), changeFrequency: 'hourly', priority: 1.0 },
    { url: `${SITE_URL}/videos`, lastModified: new Date(), changeFrequency: 'hourly', priority: 0.8 },
    { url: `${SITE_URL}/explore`, lastModified: new Date(), changeFrequency: 'daily', priority: 0.8 },
    { url: `${SITE_URL}/community`, lastModified: new Date(), changeFrequency: 'daily', priority: 0.6 },
    { url: `${SITE_URL}/search`, lastModified: new Date(), changeFrequency: 'weekly', priority: 0.5 },
    { url: `${SITE_URL}/about`, lastModified: new Date(), changeFrequency: 'monthly', priority: 0.5 },
    { url: `${SITE_URL}/privacy`, lastModified: new Date(), changeFrequency: 'monthly', priority: 0.3 },
    { url: `${SITE_URL}/terms`, lastModified: new Date(), changeFrequency: 'monthly', priority: 0.3 },
    { url: `${SITE_URL}/editorial-policy`, lastModified: new Date(), changeFrequency: 'monthly', priority: 0.3 },
    { url: `${SITE_URL}/corrections`, lastModified: new Date(), changeFrequency: 'weekly', priority: 0.35 },
    { url: `${SITE_URL}/team`, lastModified: new Date(), changeFrequency: 'monthly', priority: 0.5 },
    { url: `${SITE_URL}/contact`, lastModified: new Date(), changeFrequency: 'monthly', priority: 0.4 },
    { url: `${SITE_URL}/money/gold-rate-today`, lastModified: new Date(), changeFrequency: 'hourly', priority: 0.9 },
    { url: `${SITE_URL}/guides`, lastModified: new Date(), changeFrequency: 'monthly', priority: 0.8 },
    { url: `${SITE_URL}/pravasi`, lastModified: new Date(), changeFrequency: 'weekly', priority: 0.6 },
    { url: `${SITE_URL}/kids`, lastModified: new Date(), changeFrequency: 'weekly', priority: 0.55 },
    { url: `${SITE_URL}/events`, lastModified: new Date(), changeFrequency: 'weekly', priority: 0.6 },
  ];

  const sectionUrls = new Set(sectionPages.map(page => page.url));
  const legacyCategoryPages = LEGACY_CATEGORIES.map(cat => {
    const route = CATEGORY_ROUTES[cat];
    return {
      url: `${SITE_URL}${route.path}`,
      lastModified: new Date(),
      changeFrequency: 'hourly',
      priority: 0.85,
    };
  }).filter(page => !sectionUrls.has(page.url));

  const subcategoryPages = Object.values(SECTIONS).flatMap(section =>
    section.subcategories
      .filter(sub => sub.id !== 'all')
      .map(sub => ({
        url: `${SITE_URL}${section.path}?sub=${sub.id}`,
        lastModified: new Date(),
        changeFrequency: 'hourly',
        priority: 0.75,
      }))
  );

  const feedPages = [
    { url: `${SITE_URL}/feed.xml`, lastModified: new Date(), changeFrequency: 'always', priority: 0.6 },
    ...LANGUAGES.map(lang => ({
      url: `${SITE_URL}/feed.xml?lang=${lang}`,
      lastModified: new Date(),
      changeFrequency: 'always',
      priority: 0.5,
    })),
    ...LANGUAGES.map(lang => ({
      url: `${SITE_URL}/${lang}/feed.xml`,
      lastModified: new Date(),
      changeFrequency: 'always',
      priority: 0.5,
    })),
  ];

  let articlePages = [];
  try {
    const supabase = getSupabaseAdmin();
    const editorialSource = await readEditorialSourceForIndexing(supabase);
    const query = (columns, originalsOnly) => {
      let next = supabase
        .from('articles')
        .select(columns)
        .or('editorial_status.eq.published,editorial_status.is.null')
        .in('language', LANGUAGES)
        .order('published_at', { ascending: false })
        .limit(2000);
      if (originalsOnly) next = next.in('source_type', ['original', 'licensed']);
      return next;
    };
    const originalsOnly = !aggregatorIndexable();
    let { data, error } = await query('slug, published_at, language, source, source_type, licence_reference', originalsOnly);
    if (error && /source_type|licence_reference/i.test(error.message || '')) {
      ({ data, error } = await query('slug, published_at, language, source', false));
    }

    if (error) {
      console.error('[sitemap] article query failed:', error.message);
    }

    articlePages = (data || [])
      .filter(row => row.slug && isIndexable(row, editorialSource))
      .map(row => ({
        url: `${SITE_URL}/article/${row.slug}`,
        lastModified: row.published_at ? new Date(row.published_at) : new Date(),
        changeFrequency: 'daily',
        priority: 0.8,
      }));
  } catch (err) {
    console.error('[sitemap] Failed to fetch articles:', err.message);
  }

  let pravasiPages = [];
  try {
    const supabase = getSupabaseAdmin();
    const { data } = await supabase
      .from('creator_posts')
      .select('slug, author_slug, published_at')
      .eq('status', 'published')
      .or('visibility.eq.public,visibility.is.null')
      .order('published_at', { ascending: false })
      .limit(500);
    pravasiPages = (data || [])
      .filter(row => row.slug)
      .map(row => ({
        url: `${SITE_URL}/pravasi/${row.author_slug ? `${row.author_slug}-` : ''}${row.slug}`,
        lastModified: row.published_at ? new Date(row.published_at) : new Date(),
        changeFrequency: 'weekly',
        priority: 0.6,
      }));
  } catch (err) {
    console.error('[sitemap] Failed to fetch Pravasi posts:', err.message);
  }

  let kidsPages = [];
  try {
    const supabase = getSupabaseAdmin();
    const { data } = await supabase
      .from('kids_submissions')
      .select('slug, published_at')
      .eq('status', 'published')
      .is('takedown_requested_at', null)
      .order('published_at', { ascending: false })
      .limit(500);
    kidsPages = (data || [])
      .filter(row => row.slug)
      .map(row => ({
        url: `${SITE_URL}/kids/${row.slug}`,
        lastModified: row.published_at ? new Date(row.published_at) : new Date(),
        changeFrequency: 'weekly',
        priority: 0.5,
      }));
  } catch (err) {
    console.error('[sitemap] Failed to fetch Kids Corner pieces:', err.message);
  }

  let creatorPages = [];
  try {
    const supabase = getSupabaseAdmin();
    const { data } = await supabase
      .from('creator_profiles')
      .select('slug, updated_at')
      .limit(500);
    creatorPages = (data || [])
      .filter(row => row.slug)
      .map(row => ({
        url: `${SITE_URL}/@${row.slug}`,
        lastModified: row.updated_at ? new Date(row.updated_at) : new Date(),
        changeFrequency: 'weekly',
        priority: 0.5,
      }));
  } catch (err) {
    console.error('[sitemap] Failed to fetch creator profiles:', err.message);
  }

  let staffPages = [];
  try {
    const supabase = getSupabaseAdmin();
    const { data } = await supabase
      .from('staff_profiles')
      .select('slug, updated_at')
      .eq('is_active', true)
      .limit(200);
    staffPages = (data || [])
      .filter(row => row.slug)
      .map(row => ({
        url: `${SITE_URL}/authors/${row.slug}`,
        lastModified: row.updated_at ? new Date(row.updated_at) : new Date(),
        changeFrequency: 'weekly',
        priority: 0.55,
      }));
  } catch (err) {
    console.error('[sitemap] Failed to fetch staff profiles:', err.message);
  }

  const guidePages = GUIDES.map(guide => ({
    url: `${SITE_URL}/guides/${guide.slug}`,
    lastModified: new Date(),
    changeFrequency: 'monthly',
    priority: 0.7,
  }));

  return [
    ...staticPages,
    ...sectionPages,
    ...legacyCategoryPages,
    ...subcategoryPages,
    ...feedPages,
    ...guidePages,
    ...pravasiPages,
    ...kidsPages,
    ...creatorPages,
    ...staffPages,
    ...articlePages,
  ];
}
