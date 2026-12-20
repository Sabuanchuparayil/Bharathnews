import { getSupabaseAdmin } from '@/lib/supabase-server';

export async function rememberSlugRedirect(articleId, oldSlug) {
  const slug = String(oldSlug || '').trim();
  if (!articleId || !slug) return;
  const supabase = getSupabaseAdmin();
  const { error } = await supabase.from('article_slug_redirects').upsert({
    old_slug: slug,
    article_id: articleId,
  });
  if (error && !/article_slug_redirects|does not exist|schema cache/i.test(error.message || '')) {
    console.error('[slug-redirect]', error.message);
  }
}

export async function slugForRedirect(oldSlug) {
  const slug = String(oldSlug || '').trim();
  if (!slug) return '';
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('article_slug_redirects')
    .select('article_id')
    .eq('old_slug', slug)
    .maybeSingle();
  if (error || !data?.article_id) return '';
  const article = await supabase.from('articles').select('slug').eq('id', data.article_id).maybeSingle();
  const next = article.data?.slug || '';
  return next && next !== slug ? next : '';
}

export async function slugIsReserved(slug, ignoreId) {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('article_slug_redirects')
    .select('article_id')
    .eq('old_slug', slug)
    .maybeSingle();
  if (error || !data) return false;
  return data.article_id !== ignoreId;
}
