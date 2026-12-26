import { generateMultilingualArticle } from '../lib/llama.js';
import { resolveArticlePicture, isCategoryFallbackImage } from '../lib/image-resolver.js';
import { runQuery, insertRow, patchRawArticle } from '../lib/supabase-rest.js';
import { findDeskOriginal } from '../lib/desk-original.js';
import { loadSiteSettings } from '../lib/sources-loader.js';
import { onArticlePublished } from '../lib/on-article-published.js';
import { getOpenImageBudget } from '../lib/cf-limits.js';

const BATCH_SIZE = 8;

export async function handleAIProcess(env) {
  const settings = await loadSiteSettings(env);
  const allowed = new Set(['en', 'ml']);
  const rawLangs = Array.isArray(settings.targetLanguages)
    ? settings.targetLanguages
    : String(settings.targetLanguages || 'ml').split(',');
  const targetLangs = [...new Set(
    rawLangs.map(item => String(item || '').trim().toLowerCase()).filter(code => allowed.has(code)),
  )];
  const langs = targetLangs.length ? targetLangs : ['ml'];
  const processed = [];

  const stuck = await runQuery(env, {
    from: [{ collectionId: 'raw_articles' }],
    where: {
      fieldFilter: {
        field: { fieldPath: 'status' },
        op: 'EQUAL',
        value: { stringValue: 'processing' },
      },
    },
    orderBy: [{ field: { fieldPath: 'createdAt' }, direction: 'ASCENDING' }],
    limit: 5,
  }, null);

  for (const doc of stuck) {
    await patchRawArticle(env, doc.slug || doc.id, { status: 'classified' }).catch(() => {});
  }
  if (stuck.length) console.log(`Recovered ${stuck.length} stuck processing articles`);

  const docs = await runQuery(env, {
    from: [{ collectionId: 'raw_articles' }],
    where: {
      fieldFilter: {
        field: { fieldPath: 'status' },
        op: 'EQUAL',
        value: { stringValue: 'classified' },
      },
    },
    orderBy: [{ field: { fieldPath: 'createdAt' }, direction: 'ASCENDING' }],
    limit: BATCH_SIZE,
  }, null);

  console.log(`AI process: found ${docs.length} classified articles`);
  const openBudget = getOpenImageBudget(env);

  for (const raw of docs) {
    try {
      const result = await processOneArticle(env, raw, langs, settings, openBudget);
      if (result?.deferred) break;
      if (result) processed.push(result);
    } catch (err) {
      console.error('AI process error:', err.message);
      const slug = raw.slug || raw.id;
      await patchRawArticle(env, slug, { status: 'classified' }).catch(() => {});
    }
  }

  console.log(`AI process complete: ${processed.length} articles published`);
  return { processed: processed.length, remaining: Math.max(0, docs.length - processed.length) };
}

async function processOneArticle(env, raw, targetLangs, settings, openBudget = null) {
  const slug = raw.slug || raw.id;

  const existingOriginal = await findDeskOriginal(env, {
    slug,
    title: raw.title,
    sourceUrl: raw.sourceUrl || raw.source_url || raw.link || '',
  });
  if (existingOriginal) {
    await patchRawArticle(env, slug, { status: 'rejected', editorial_status: 'rejected', reject_reason: 'desk_original' });
    return null;
  }

  await patchRawArticle(env, slug, { status: 'processing' });

  const title = raw.title || '';
  const description = raw.description || '';
  const source = raw.source || '';
  const category = raw.category || 'india';
  const region = raw.region || 'india';
  let imageUrl = raw.imageUrl || '';
  let imageCredit = '';
  if (!imageUrl || isCategoryFallbackImage(imageUrl)) {
    const picture = await resolveArticlePicture({
      imageUrl: '',
      sourceUrl: raw.sourceUrl || raw.link || '',
      category,
      title,
      openBudget,
    });
    if (picture.deferred) {
      await patchRawArticle(env, slug, { status: 'classified' });
      return { deferred: true };
    }
    imageUrl = picture.url;
    imageCredit = picture.credit;
  }
  const topics = raw.topics || [category];
  const qualityScore = raw.qualityScore || 6;
  const language = raw.language || raw.detectedLanguage || 'en';
  const isNative = language !== 'en';

  let parsed;
  if (isNative) {
    parsed = {
      title,
      summary: description.slice(0, 300) || title,
      fullContent: description || title,
      topics,
      score: qualityScore,
      translations: {},
    };
  } else {
    try {
      parsed = await generateMultilingualArticle(env, {
        title, description, source, category, topics, targetLangs,
      });
    } catch (err) {
      console.error(`Generation failed for "${title.slice(0, 40)}":`, err.message);
      parsed = {
        title,
        summary: description.slice(0, 200) || title,
        fullContent: description || title,
        topics,
        score: qualityScore,
        translations: {},
      };
    }
  }

  const translations = parsed.translations || {};
  const finalTitle = parsed.title || title || slug.replace(/-/g, ' ');
  if (!finalTitle.trim()) {
    console.error(`Skipping article with no title: ${slug}`);
    await patchRawArticle(env, slug, { status: 'rejected' });
    return null;
  }

  const rewrittenOriginal = await findDeskOriginal(env, {
    slug,
    title: finalTitle,
    sourceUrl: raw.sourceUrl || raw.source_url || raw.link || '',
  });
  if (rewrittenOriginal) {
    await patchRawArticle(env, slug, { status: 'rejected', editorial_status: 'rejected', reject_reason: 'desk_original' });
    return null;
  }

  let articleRow;
  try {
    const article = {
      title: finalTitle,
      slug,
      summary: parsed.summary || '',
      full_content: parsed.fullContent || '',
      translations,
      image_url: imageUrl,
      category,
      subcategory: raw.subcategory || null,
      region,
      language,
      source,
      author: 'The Bharath News',
      quality_score: qualityScore,
      score: parsed.score || qualityScore,
      editorial_status: 'published',
      cluster_id: raw.clusterId || '',
      views: 0,
      likes: 0,
      comments: 0,
      shares: 0,
      topics: parsed.topics || topics,
      published_at: new Date().toISOString(),
      distributed: { telegram: false, facebook: false, whatsapp: false },
    };
    if (imageCredit) article.image_credit = imageCredit;
    articleRow = await insertRow(env, 'articles', article);
  } catch (err) {
    console.error(`Failed to publish "${title.slice(0, 40)}":`, err.message);
    await patchRawArticle(env, slug, { status: 'classified' });
    return null;
  }

  await patchRawArticle(env, slug, { status: 'processed' });

  const articleId = articleRow?.id;
  if (articleId) {
    await onArticlePublished(env, {
      id: articleId,
      title: finalTitle,
      slug,
      summary: parsed.summary || '',
      editorialStatus: 'published',
      score: parsed.score || qualityScore,
      qualityScore,
    }, null, settings);
  }

  return parsed.title || title;
}
