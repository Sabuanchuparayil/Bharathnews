import Article from '@/views/Article';
import ArticleDates from '@/components/ArticleDates';
import UnpublishedStory from '@/views/UnpublishedStory';
import { getArticleBySlugAdmin } from '@/services/articles-server';
import { readEditorialSourceForIndexing, robotsForArticle } from '@/lib/indexing';
import { getSupabaseAdmin } from '@/lib/supabase-server';
import { getArticleSourceLang } from '@/lib/article-translations';
import {
  siteMetadata,
  articleJsonLd,
  breadcrumbJsonLd,
  safeJsonLd,
  articleLanguageAlternates,
  articleOgImageUrl,
  articleEditionPath,
  resolveArticleViewLang,
} from '@/lib/metadata';
import { articleModifiedIso, articlePublishedIso, formatArticleDateDubai } from '@/utils/articleDates';
import { notFound, permanentRedirect } from 'next/navigation';
import { CATEGORY_ROUTES } from '@/config/category-taxonomy';

export const dynamic = 'force-dynamic';

function redirectPath(article, viewLang) {
  return articleEditionPath(article.slug, getArticleSourceLang(article), viewLang);
}

export async function generateMetadata({ params, searchParams }) {
  const { slug } = await params;
  const query = await searchParams;
  const raw = await getArticleBySlugAdmin(slug);
  if (!raw) notFound();
  const viewLang = resolveArticleViewLang(raw, query?.lang);
  if (raw.redirectedFrom) {
    permanentRedirect(redirectPath(raw, viewLang));
  }
  if (raw.editorialStatus === 'unpublished') {
    return {
      title: 'Story removed | The Bharath News',
      robots: { index: false, follow: true },
    };
  }
  const article = raw.editorialStatus === 'published' || !raw.editorialStatus ? raw : null;
  if (!article) notFound();

  const publishedIso = articlePublishedIso(article);
  const modifiedIso = articleModifiedIso(article) || publishedIso;
  const publishedTime = publishedIso ? formatArticleDateDubai(publishedIso).iso : undefined;
  const modifiedTime = modifiedIso ? formatArticleDateDubai(modifiedIso).iso : publishedTime;
  const sourceLang = getArticleSourceLang(article);
  const metadataPath = articleEditionPath(slug, sourceLang, viewLang);

  const supabase = getSupabaseAdmin();
  const editorialSource = await readEditorialSourceForIndexing(supabase);
  const robots = robotsForArticle(article, editorialSource);

  const meta = {
    ...siteMetadata({
      title: article.seo?.metaTitle || article.title,
      description: article.seo?.metaDescription || article.summary,
      path: metadataPath,
      image: articleOgImageUrl({
        title: article.seo?.metaTitle || article.title,
        category: article.category,
        language: viewLang === 'ml' ? 'ml' : 'en',
        imageUrl: article.imageUrl,
      }),
      type: 'article',
      keywords: article.tags,
      publishedTime,
      modifiedTime,
      section: CATEGORY_ROUTES[(article.category || '').toLowerCase()]?.title || article.category || 'News',
    }),
    alternates: articleLanguageAlternates(slug, sourceLang || article.language || 'en', article.translations, viewLang),
  };
  if (robots) meta.robots = robots;
  return meta;
}

export default async function ArticlePage({ params, searchParams }) {
  const { slug } = await params;
  const query = await searchParams;
  const raw = await getArticleBySlugAdmin(slug);
  if (!raw) notFound();
  const viewLang = resolveArticleViewLang(raw, query?.lang);
  if (raw.redirectedFrom) {
    permanentRedirect(redirectPath(raw, viewLang));
  }
  if (raw.editorialStatus === 'unpublished') {
    return <UnpublishedStory article={raw} />;
  }
  const article = raw.editorialStatus === 'published' || !raw.editorialStatus ? raw : null;
  if (!article) notFound();

  const jsonLd = articleJsonLd(article, { viewLang });
  const categoryKey = (article.category || '').toLowerCase();
  const categoryRoute = CATEGORY_ROUTES[categoryKey];
  const breadcrumb = breadcrumbJsonLd([
    { name: 'Home', url: '/' },
    ...(categoryKey ? [{
      name: categoryRoute?.title || categoryKey.charAt(0).toUpperCase() + categoryKey.slice(1),
      url: categoryRoute?.path || `/${categoryKey}`,
    }] : []),
    { name: article.title, url: `/article/${slug}` },
  ]);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd([jsonLd, breadcrumb]) }}
      />
      <Article slug={slug} initialArticle={article} publishedDates={<ArticleDates article={article} />} viewLang={viewLang} />
    </>
  );
}
