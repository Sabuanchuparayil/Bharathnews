'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import Link from 'next/link';
import { motion, useScroll, useTransform, useReducedMotion } from 'framer-motion';
import { ArrowLeft, Bookmark, Heart, Clock, MessageCircle, ExternalLink } from 'lucide-react';
import ShareButton from '../components/ShareButton';
import ArticleReadLanguage from '../components/ArticleReadLanguage';
import RelativeTime from '../components/RelativeTime';
import { toast } from 'react-toastify';
import Layout from '../components/Layout';
import AdSlot from '../components/AdSlot';
import ChannelFollowCTA from '../components/ChannelFollowCTA';
import ReadingProgress from '../components/ReadingProgress';
import ArticleFloatingBar from '../components/ArticleFloatingBar';
import ArticleRelated from '../components/ArticleRelated';
import NewsletterSignup from '../components/NewsletterSignup';
import { isStoredPlaceholderImage, resolveArticleImage } from '../utils/articleImages';
import { getCategoryColor, getCategoryLabel } from '../utils/categoryColors';
import { getArticleBySlug } from '../services/articles';
import { useAuth } from '../context/AuthContext';
import { useSiteSettings } from '../context/SiteSettingsContext';
import { editorialSourceName } from '@/lib/site-settings';
import { formatArticleDateDubai } from '@/utils/articleDates';
import { useInterests } from '../context/InterestContext';
import { getArticleSourceLang, getStoredTranslation, resolveArticleDisplay } from '../lib/article-translations';
import { isExcerptOnly, normalizeArticleBody } from '@/lib/article-content';
import Breadcrumbs, { categoryCrumb } from '../components/Breadcrumbs';
import ArticleText from '../components/ArticleText';
import { articleCategoryIds } from '@/config/category-taxonomy';

const Article = ({ slug: slugProp, initialArticle = null, publishedDates = null, viewLang = 'en' }) => {
  const slug = slugProp;
  const { user, isBookmarked, isLiked, toggleBookmark, toggleLike } = useAuth();
  const { settings } = useSiteSettings();
  const { trackRead, trackBookmark } = useInterests();
  const [article, setArticle] = useState(initialArticle);
  const [runtimeTranslations, setRuntimeTranslations] = useState({});
  const [enrichedContent, setEnrichedContent] = useState(null);
  const [contentLoading, setContentLoading] = useState(false);
  const [readLang, setReadLang] = useState(() => {
    const source = getArticleSourceLang(initialArticle);
    if (viewLang && viewLang !== source && getStoredTranslation(initialArticle, viewLang)) return viewLang;
    return source;
  });
  const [loading, setLoading] = useState(!initialArticle);
  const startTime = useRef(Date.now());
  const heroRef = useRef(null);
  const articleRef = useRef(null);
  const prefersReducedMotion = useReducedMotion();

  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });
  const imageScale = useTransform(scrollYProgress, [0, 1], prefersReducedMotion ? [1, 1] : [1, 1.15]);
  const imageY = useTransform(scrollYProgress, [0, 1], prefersReducedMotion ? [0, 0] : [0, 60]);

  useEffect(() => {
    if (initialArticle) {
      articleRef.current = initialArticle;
    }
  }, [initialArticle]);

  useEffect(() => {
    const slugToCount = article?.slug;
    if (!slugToCount || typeof window === 'undefined') return;
    const key = `bn-view:${slugToCount}`;
    if (window.sessionStorage.getItem(key)) return;
    window.sessionStorage.setItem(key, '1');
    fetch('/api/articles/view', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slug: slugToCount, referrer: document.referrer || '' }),
    }).catch(() => {});
  }, [article?.slug]);

  useEffect(() => {
    if (initialArticle) return undefined;
    const fetchArticle = async () => {
      const data = await getArticleBySlug(slug);
      if (data) {
        setArticle(data);
        articleRef.current = data;
      }
      setLoading(false);
    };
    fetchArticle();

    return () => {
      if (articleRef.current) {
        const duration = Math.floor((Date.now() - startTime.current) / 1000);
        trackRead(articleRef.current, duration);
      }
    };
  }, [slug]);

  useEffect(() => {
    if (!article?.slug) return;
    const source = getArticleSourceLang(article);
    if (viewLang && viewLang !== source && getStoredTranslation(article, viewLang)) {
      setReadLang(viewLang);
      return;
    }
    setReadLang(source);
  }, [article?.slug, viewLang]);

  useEffect(() => {
    if (!readLang) return;
    document.documentElement.lang = readLang === 'ml' ? 'ml' : 'en';
  }, [readLang]);

  useEffect(() => {
    if (!article?.slug) return undefined;
    const current = normalizeArticleBody(article.fullContent || article.summary || '');
    if (!isExcerptOnly(current, article.summary || '')) return undefined;

    let cancelled = false;
    setContentLoading(true);
    fetch(`/api/articles/${encodeURIComponent(article.slug)}/full-content`)
      .then(res => res.ok ? res.json() : null)
      .then(data => {
        if (!cancelled && data?.content && data.content.length > current.length) {
          setEnrichedContent(data.content);
        }
      })
      .catch(() => {})
      .finally(() => { if (!cancelled) setContentLoading(false); });

    return () => { cancelled = true; };
  }, [article?.slug, article?.fullContent, article?.summary]);

  const mergedArticle = useMemo(() => {
    if (!article) return null;
    return {
      ...article,
      translations: { ...(article.translations || {}), ...runtimeTranslations },
    };
  }, [article, runtimeTranslations]);

  const handleTranslationLoaded = (langCode, translation) => {
    setRuntimeTranslations(prev => ({ ...prev, [langCode]: translation }));
    setArticle(prev => prev ? {
      ...prev,
      translations: { ...(prev.translations || {}), [langCode]: translation },
    } : prev);
  };

  const handleBookmark = async () => {
    if (!user) { toast.info('Please sign in to bookmark articles'); return; }
    if (!article?.id) return;
    const nowBookmarked = await toggleBookmark(article.id);
    trackBookmark(article);
    toast.success(nowBookmarked ? 'Article bookmarked!' : 'Removed from bookmarks');
  };

  const handleLike = async () => {
    if (!user) { toast.info('Please sign in to like articles'); return; }
    if (!article?.id) return;
    await toggleLike(article.id);
  };

  if (loading) {
    return (
      <Layout>
        <div className="max-w-4xl mx-auto px-4 py-12">
          <div className="h-8 skeleton w-3/4 mb-4" />
          <div className="h-64 skeleton rounded-2xl mb-4" />
          <div className="space-y-3">
            <div className="h-4 skeleton" />
            <div className="h-4 skeleton w-5/6" />
            <div className="h-4 skeleton w-4/6" />
          </div>
        </div>
      </Layout>
    );
  }

  if (!article) {
    return (
      <Layout>
        <div className="max-w-4xl mx-auto px-4 py-12 text-center">
          <h1 className="font-display font-bold text-2xl text-gray-900 dark:text-white">Article not found</h1>
          <Link href="/" className="text-brand-600 dark:text-brand-400 mt-4 inline-block hover:text-brand-700 transition-colors">
            Back to home
          </Link>
        </div>
      </Layout>
    );
  }

  const readTime = article.readTime || Math.max(1, Math.ceil((article.fullContent?.length || 0) / 1000));
  const publishedDate = article.publishedAt?.seconds
    ? article.publishedAt.seconds * 1000
    : article.publishedAt;
  const correctedIso = article._correctedAtIso
    || (article.correctedAt?.seconds ? new Date(article.correctedAt.seconds * 1000).toISOString() : '');
  const correctedLabel = correctedIso ? formatArticleDateDubai(correctedIso).label.replace(' (Asia/Dubai)', '') : '';

  const resolved = resolveArticleDisplay(mergedArticle || article, readLang);
  const displayTitle = resolved?.title || article.title;
  const displaySummary = resolved?.summary || article.summary;
  const displayContent = resolved?.isTranslation
    ? resolved.fullContent
    : (enrichedContent || resolved?.fullContent || article.fullContent);
  const sourceUrl = article.sourceUrl || article.source_url;
  const showSourceLink = isExcerptOnly(displayContent, displaySummary) && sourceUrl;

  return (
    <Layout>
      <ReadingProgress readTimeMinutes={readTime} />
      <ArticleFloatingBar
        shareTitle={displayTitle}
        shareText={displaySummary}
        sharePath={`/article/${slug}`}
        onBookmark={handleBookmark}
        likes={article.likes || 0}
      />

      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="pt-6">
          <Breadcrumbs items={[
            { name: 'Home', href: '/' },
            categoryCrumb(article.category, getCategoryLabel(article.category)),
            { name: displayTitle },
          ]} />
        </div>
        <Link href="/"
          className="inline-flex items-center space-x-2 text-gray-600 dark:text-gray-400 hover:text-brand-700 dark:hover:text-brand-400 pb-6 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to news</span>
        </Link>

        <div className="lg:grid lg:grid-cols-[minmax(0,720px)_280px] lg:gap-10 lg:justify-center items-start">
        <article className="min-w-0">
          <header className="mb-6">
            <div className="flex flex-wrap gap-2 mb-4">
              {articleCategoryIds(article).map(id => (
                <span key={id} className={`inline-block px-3 py-1 rounded-full text-sm font-medium ${getCategoryColor(id)}`}>
                  {getCategoryLabel(id)}
                </span>
              ))}
            </div>
            <h1 className="font-display font-bold text-3xl md:text-4xl lg:text-5xl text-gray-900 dark:text-white mb-4 leading-tight text-balance">
              <ArticleText text={displayTitle} />
            </h1>
            {displaySummary && (
              <p className="text-lg text-gray-600 dark:text-gray-300 mb-4 leading-relaxed">
                <ArticleText text={displaySummary} />
              </p>
            )}
            <div className="flex items-center flex-wrap gap-x-4 gap-y-2 text-sm text-gray-500 dark:text-gray-400">
              {(() => {
                const isEditorial = article.source === editorialSourceName(settings);
                const hasStaffByline = Boolean(article.authorPhotoUrl || article.authorTitle);
                const authorHref = article.authorSlug
                  ? (isEditorial || hasStaffByline
                    ? `/authors/${article.authorSlug}`
                    : `/@${article.authorSlug}`)
                  : null;
                const byline = (
                  <span className="inline-flex items-center gap-2 min-w-0">
                    {article.authorPhotoUrl ? (
                      <img src={article.authorPhotoUrl} alt="" className="w-8 h-8 rounded-full object-cover" />
                    ) : null}
                    <span className="min-w-0">
                      <span className="block font-medium text-gray-700 dark:text-gray-300 truncate">{article.author}</span>
                      {article.authorTitle ? (
                        <span className="block text-xs text-gray-500 dark:text-gray-400 truncate">{article.authorTitle}</span>
                      ) : null}
                    </span>
                  </span>
                );
                return authorHref ? (
                  <Link href={authorHref} className="hover:text-brand-700">{byline}</Link>
                ) : byline;
              })()}
              {publishedDates}
              <span className="flex items-center space-x-1">
                <Clock className="w-4 h-4" aria-hidden />
                <span className="sr-only">Relative time: </span>
                <RelativeTime date={publishedDate} />
              </span>
              <span className="text-brand-600 dark:text-brand-400 font-medium">{readTime} min read</span>
              {article.source && <span>Source: {article.source}</span>}
            </div>
          </header>

          {mergedArticle && (
            <ArticleReadLanguage
              article={mergedArticle}
              readLang={readLang}
              onReadLangChange={setReadLang}
              onTranslationLoaded={handleTranslationLoaded}
            />
          )}

          <div ref={heroRef} className="relative h-64 md:h-96 rounded-2xl overflow-hidden mb-8">
            <motion.img
              src={resolveArticleImage(article)}
              alt={article.imageAlt || article.title}
              style={{ scale: imageScale, y: imageY }}
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/30 to-transparent pointer-events-none" />
          </div>
          {(!article.imageUrl || resolveArticleImage(article) !== article.imageUrl || isStoredPlaceholderImage(article.imageUrl)) ? (
            <p className="text-xs text-gray-500 -mt-6 mb-8">Illustrative photo. This is not a picture of the story.</p>
          ) : (article.imageCaption || article.imageCredit) ? (
            <p className="text-xs text-gray-500 -mt-6 mb-8">
              {article.imageCaption ? <span>{article.imageCaption} </span> : null}
              {article.imageCredit || null}
            </p>
          ) : null}
          <AdSlot className="mb-8" />

          <div className="article-drop-cap prose prose-lg dark:prose-invert max-w-[720px] mx-auto text-stone-800 dark:text-gray-300 leading-[1.75] mb-8">
            {contentLoading && isExcerptOnly(displayContent, displaySummary) && (
              <div className="space-y-3 mb-4">
                <div className="h-4 skeleton rounded" />
                <div className="h-4 skeleton rounded w-5/6" />
                <div className="h-4 skeleton rounded w-4/6" />
              </div>
            )}
            {displayContent?.split(/\n+/).filter(Boolean).map((paragraph, i) => (
              <p key={i}><ArticleText text={paragraph} /></p>
            ))}
            {showSourceLink && (
              <a
                href={sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 mt-6 px-4 py-3 rounded-xl bg-brand-50 dark:bg-brand-950/40 text-brand-700 dark:text-brand-300 font-medium hover:bg-brand-100 dark:hover:bg-brand-950/60 transition-colors"
              >
                <ExternalLink className="w-4 h-4" />
                Read the complete story at {article.source || 'original source'}
              </a>
            )}
          </div>

          {article.correctionNote && (
            <p className="max-w-[720px] mx-auto mb-8 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-100">
              <span className="font-semibold">
                {correctedLabel ? `Corrected ${correctedLabel}: ` : 'Correction: '}
              </span>
              {article.correctionNote}
            </p>
          )}

          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between py-4 border-t border-b border-gray-200 dark:border-gray-800 mb-8">
            <div className="flex flex-wrap items-center gap-2 sm:gap-4">
              <ShareButton
                title={displayTitle}
                text={displaySummary}
                path={`/article/${slug}`}
                contentType="article"
                showLabel
                size="lg"
              />
              <button onClick={handleBookmark} className={`touch-target flex items-center space-x-2 transition-colors ${article.id && isBookmarked(article.id) ? 'text-brand-600 dark:text-brand-400' : 'text-gray-600 dark:text-gray-400 hover:text-brand-700 dark:hover:text-brand-400'}`}>
                <Bookmark className={`w-5 h-5 ${article.id && isBookmarked(article.id) ? 'fill-current' : ''}`} />
                <span>{article.id && isBookmarked(article.id) ? 'Saved' : 'Bookmark'}</span>
              </button>
              <button onClick={handleLike} className={`touch-target flex items-center space-x-2 transition-colors ${article.id && isLiked(article.id) ? 'text-accent-rose' : 'text-gray-600 dark:text-gray-400 hover:text-accent-rose'}`}>
                <Heart className={`w-5 h-5 ${article.id && isLiked(article.id) ? 'fill-current' : ''}`} />
                <span>Like</span>
              </button>
            </div>
            <div className="flex items-center space-x-4 text-sm text-gray-500 dark:text-gray-400">
              <span className="flex items-center space-x-1">
                <Heart className="w-4 h-4" />
                <span>{article.likes || 0}</span>
              </span>
              <span className="flex items-center space-x-1">
                <MessageCircle className="w-4 h-4" />
                <span>{article.comments || 0}</span>
              </span>
            </div>
          </div>

          <div className="lg:hidden mt-8 rounded-2xl border border-stone-200 dark:border-white/10 p-4">
            <h2 className="font-display font-bold text-sm">Write for Pravasi Jaalakam</h2>
            <p className="text-sm text-gray-500 mt-1">Stories and poems from Malayalis in the Gulf.</p>
            <Link href="/creator/apply" className="inline-block mt-2 text-sm font-medium text-brand-700 dark:text-brand-300">Send a piece</Link>
          </div>
          <ChannelFollowCTA />
          <ArticleRelated category={article.category} currentSlug={slug} />
          <AdSlot className="mt-8" />
        </article>
        <aside className="hidden lg:block">
          <div className="sticky top-28 space-y-4">
            <NewsletterSignup />
            <div className="rounded-2xl border border-stone-200 dark:border-white/10 p-4">
              <h2 className="font-display font-bold text-sm text-stone-900 dark:text-white">For life in the Gulf</h2>
              <ul className="mt-2 space-y-2 text-sm">
                <li><Link href="/guides" className="text-brand-700 dark:text-brand-300 hover:underline">NRI guides</Link></li>
                <li><Link href="/money/gold-rate-today" className="text-brand-700 dark:text-brand-300 hover:underline">Gold rate today</Link></li>
                <li><Link href="/pravasi" className="text-brand-700 dark:text-brand-300 hover:underline">Pravasi Jaalakam</Link></li>
                <li><Link href="/creator/apply" className="text-brand-700 dark:text-brand-300 hover:underline">Write for Pravasi Jaalakam</Link></li>
                <li><Link href="/events" className="text-brand-700 dark:text-brand-300 hover:underline">Gulf events</Link></li>
              </ul>
            </div>
          </div>
        </aside>
        </div>
      </div>
    </Layout>
  );
};

export default Article;
