import { getSupabaseAdmin } from './supabase-server';
import { articleSlug, slugify } from '@/utils/slugify';
import { rememberSlugRedirect, slugIsReserved } from '@/lib/slug-redirects';
import { storeCoverImage } from '@/lib/store-cover-image';
import { storedCoverUrl } from '@/lib/public-cover';
import { rowToApp, rowsToApp } from '@/lib/db-mapper';
import { onArticlePublished } from '@/lib/on-article-published';
import { resolveStaffAuthor } from '@/lib/staff-profiles';
import { SOURCE_CATEGORY_IDS } from '@/config/category-taxonomy';
import { readSiteSettings } from '@/lib/site-settings';
import { revalidatePath } from 'next/cache';
import { recordAudit, snapshotArticle } from '@/lib/audit-log';
import { findOpenImage } from '@/lib/open-images';
import { publicationLanguage, withAutomaticPartner } from '@/lib/english-draft';
import { translationMatchesTarget } from '../../shared/publication-lang.mjs';

const OPTIONAL_COLUMNS = [
  'is_ai_assisted', 'editor_notes', 'revision_count', 'scheduled_at', 'submitted_by',
  'image_credit', 'author_photo_url', 'author_title',
  'assigned_to', 'assigned_at', 'correction_note', 'unpublished_at', 'skip_english',
  'skip_malayalam', 'categories', 'source_type', 'licence_reference',
  'image_alt', 'image_caption', 'image_source_url', 'image_licence', 'image_kind', 'corrected_at', 'featured',
];

const CATEGORIES = new Set(SOURCE_CATEGORY_IDS);

async function newsroomContext() {
  const supabase = getSupabaseAdmin();
  const settings = await readSiteSettings(supabase);
  const languages = settings.newsroom.languages;
  return {
    supabase,
    source: settings.newsroom.editorialSource,
    languages,
    names: Object.fromEntries(languages.map(item => [item.code, item.label])),
    pageSize: settings.newsroom.reviewPageSize,
    defaultCategory: settings.newsroom.defaultCategory,
  };
}

function cleanText(value, max) {
  return String(value || '').replace(/\s+/g, ' ').trim().slice(0, max);
}

function badRequest(message) {
  const err = new Error(message);
  err.status = 400;
  return err;
}

function refreshPublicPages() {
  try {
    for (const path of ['/', '/gcc', '/sitemap.xml', '/sitemap-news-en.xml', '/sitemap-news-ml.xml']) {
      revalidatePath(path);
    }
  } catch (err) {
    console.error('[editorial] revalidate failed:', err?.message || err);
  }
}

function assertPublishImage(article) {
  const url = cleanText(storedCoverUrl(article.image_url ?? article.imageUrl), 500);
  const credit = cleanText(article.image_credit ?? article.imageCredit, 180);
  const alt = cleanText(article.image_alt ?? article.imageAlt, 200);
  const title = cleanText(article.title, 200);
  if (!url || !/^https?:\/\//i.test(url)) {
    throw badRequest('Add a cover image with credit and alt text before publishing.');
  }
  if (credit.length < 4) throw badRequest('Add an image credit line before publishing.');
  if (alt.length < 8) throw badRequest('Add descriptive alt text for the cover image.');
  if (alt.toLowerCase() === title.toLowerCase()) {
    throw badRequest('Alt text must describe the photo, not repeat the headline.');
  }
}

function deskSourceType(value) {
  return value === 'licensed' ? 'licensed' : 'original';
}

function assertPublishLicence(article) {
  const type = deskSourceType(article.source_type ?? article.sourceType);
  if (type !== 'licensed') return;
  const ref = cleanText(article.licence_reference ?? article.licenceReference, 200);
  if (ref.length < 4) throw badRequest('Add the licence reference before publishing a licensed story.');
}

function publishSourceFields(article) {
  const sourceType = deskSourceType(article.source_type ?? article.sourceType);
  return {
    source_type: sourceType,
    licence_reference: sourceType === 'licensed'
      ? cleanText(article.licence_reference ?? article.licenceReference, 200)
      : '',
  };
}

/** Checked on every publish: the board member signs it off and confirms the category. */
export function validatePublishInput(body) {
  const publisherSlug = slugify(body?.publisherSlug || '');
  const categories = chosenCategories(body, '');
  if (!publisherSlug) return { error: 'Choose the editorial board member publishing this story.' };
  if (!categories.length) return { error: 'Confirm a valid category before publishing.' };
  const skipEnglish = body && Object.prototype.hasOwnProperty.call(body, 'skipEnglish')
    ? body.skipEnglish === true
    : null;
  const skipMalayalam = body && Object.prototype.hasOwnProperty.call(body, 'skipMalayalam')
    ? body.skipMalayalam === true
    : null;
  return { value: { publisherSlug, category: categories[0], categories, skipEnglish, skipMalayalam } };
}

/** Bulk publish keeps each story's own category; only the board member is shared. */
export function validateBulkPublishInput(body) {
  const publisherSlug = slugify(body?.publisherSlug || '');
  if (!publisherSlug) return { error: 'Choose the editorial board member publishing these stories.' };
  return { value: { publisherSlug, category: '', categories: [], skipEnglish: null, skipMalayalam: null } };
}

function chosenCategories(body, fallback) {
  const raw = Array.isArray(body?.categories) ? body.categories : [];
  const picked = raw.map(item => cleanText(item, 40)).filter(item => CATEGORIES.has(item));
  const single = cleanText(body?.category, 40);
  const list = [...new Set(picked.length ? picked : (CATEGORIES.has(single) ? [single] : []))];
  if (!list.length && CATEGORIES.has(fallback)) list.push(fallback);
  return list.slice(0, 4);
}

async function resolveBoardMember(supabase, slug) {
  const { data, error } = await supabase
    .from('staff_profiles')
    .select('*')
    .eq('slug', slug)
    .eq('is_active', true)
    .maybeSingle();
  if (error) throw new Error(error.message || 'Could not load the editorial board.');
  if (!data) throw badRequest('That editorial board member is not active. Pick someone else.');
  const profile = rowToApp(data);
  return {
    author: profile.displayName,
    author_slug: profile.slug,
    author_photo_url: profile.photoURL || '',
    author_title: profile.title || '',
  };
}

/** Required languages must be complete and in the right script. Either language can be waived when it is not the story's own language. */
function missingLanguages(article, languages = []) {
  const codes = languages.length ? languages : [{ code: 'en', label: 'English' }, { code: 'ml', label: 'Malayalam' }];
  const tagged = String(article.language || '').trim().toLowerCase();
  const detected = publicationLanguage(article);
  const primary = codes.some(item => item.code === detected)
    ? detected
    : (codes.some(item => item.code === tagged) ? tagged : codes[0].code);
  const waiveEnglish = article.skipEnglish === true && primary !== 'en';
  const waiveMalayalam = article.skipMalayalam === true && primary !== 'ml';
  const missing = [];
  for (const item of codes) {
    if (item.code === 'en' && waiveEnglish) continue;
    if (item.code === 'ml' && waiveMalayalam) continue;
    if (item.code === primary) {
      if (cleanText(article.title, 200).length < 4 || String(article.fullContent || '').trim().length < 40) missing.push(item.label);
      continue;
    }
    const version = article.translations?.[item.code] || {};
    const title = cleanText(version.title, 200);
    const body = String(version.fullContent || version.full_content || '').trim();
    if (title.length < 4 || body.length < 40 || !translationMatchesTarget(version.title, body, item.code)) {
      missing.push(item.label);
    }
  }
  return missing;
}

function assertBilingual(article, languages) {
  const missing = missingLanguages(article, languages);
  if (!missing.length) return;
  const primary = publicationLanguage(article);
  const waitingForDraft = missing.length === 1 && (
    (missing[0] === 'English' && primary === 'ml' && article.skipEnglish !== true)
    || (missing[0] === 'Malayalam' && primary === 'en' && article.skipMalayalam !== true)
  );
  if (waitingForDraft) {
    throw badRequest(`The ${missing[0]} draft could not be prepared. Save the story again in a moment, or publish without that version.`);
  }
  throw badRequest(`Add the ${missing.join(' and ')} version (title and full story) before publishing.`);
}

function dropWaived(translations, { skipEnglish = false, skipMalayalam = false } = {}) {
  const out = { ...(translations || {}) };
  if (skipEnglish) delete out.en;
  if (skipMalayalam) delete out.ml;
  return out;
}

function resolveSkipFlags(story, requested, existing = {}) {
  const primary = publicationLanguage({
    language: story?.language ?? existing.language,
    title: story?.title ?? existing.title,
    summary: story?.summary ?? existing.summary,
    fullContent: story?.fullContent || story?.full_content || existing.fullContent || existing.full_content,
  });
  const skipEnglish = (requested.skipEnglish === null || requested.skipEnglish === undefined
    ? existing.skip_english === true
    : requested.skipEnglish === true) && primary !== 'en';
  const skipMalayalam = (requested.skipMalayalam === null || requested.skipMalayalam === undefined
    ? existing.skip_malayalam === true
    : requested.skipMalayalam === true) && primary !== 'ml';
  return { skipEnglish, skipMalayalam };
}

/** Board sign-off means a complete translation was checked by a person. */
function markTranslationsReviewed(translations, languages = [], flags = {}) {
  const out = dropWaived(translations, flags);
  const codes = languages.length ? languages.map(item => item.code) : ['en', 'ml'];
  for (const code of codes) {
    const version = out[code];
    if (!version) continue;
    const title = String(version.title || '').trim();
    const body = String(version.fullContent || version.full_content || '').trim();
    if (title.length < 4 || body.length < 40) continue;
    out[code] = { ...version, machineAssisted: false, reviewedAt: new Date().toISOString() };
  }
  return out;
}

function asTags(value) {
  const list = Array.isArray(value) ? value : String(value || '').split(',');
  return list.map(tag => cleanText(tag, 32)).filter(Boolean).slice(0, 8);
}

export function validateEditorialInput(body, { partial = false, languages = null, defaultCategory = 'india' } = {}) {
  const allowed = new Set((languages || [{ code: 'en' }, { code: 'ml' }]).map(item => item.code));
  const title = cleanText(body.title, 200);
  const summary = cleanText(body.summary, 500);
  const fullContent = String(body.fullContent || body.full_content || '').trim().slice(0, 50000);
  const categories = chosenCategories(body, defaultCategory);
  const category = categories[0] || defaultCategory;
  const requested = cleanText(body.language, 8);
  const language = allowed.has(requested) ? requested : (allowed.has('en') ? 'en' : [...allowed][0]);
  const author = cleanText(body.author, 80);
  const authorSlug = slugify(body.authorSlug || '') || null;
  const authorPhotoUrl = cleanText(body.authorPhotoUrl || body.author_photo_url, 500);
  const authorTitle = cleanText(body.authorTitle || body.author_title, 80);
  const imageUrl = cleanText(storedCoverUrl(body.imageUrl || body.image_url), 500);
  const imageCredit = cleanText(body.imageCredit || body.image_credit, 180);
  const imageAlt = cleanText(body.imageAlt || body.image_alt, 200);
  const imageCaption = cleanText(body.imageCaption || body.image_caption, 280);
  const imageSourceUrl = cleanText(body.imageSourceUrl || body.image_source_url, 500);
  const imageLicence = cleanText(body.imageLicence || body.image_licence, 120);
  const imageKind = body.imageKind === 'illustrative' || body.image_kind === 'illustrative' ? 'illustrative' : 'file_photo';
  const featured = typeof body.featured === 'boolean' ? body.featured : null;
  const hasSource = body.sourceType !== undefined || body.source_type !== undefined;
  const sourceType = deskSourceType(body.sourceType || body.source_type);
  const licenceReference = cleanText(body.licenceReference || body.licence_reference, 200);
  const other = body.translation && typeof body.translation === 'object' ? body.translation : null;

  if (!partial || body.title !== undefined) {
    if (title.length < 8) return { error: 'Title must be at least 8 characters.' };
  }
  if (!partial || body.fullContent !== undefined || body.full_content !== undefined) {
    if (fullContent.length < 40) return { error: 'Full content must be at least 40 characters.' };
  }
  if (!CATEGORIES.has(category)) return { error: 'Choose a valid category.' };
  if (!partial || body.author !== undefined) {
    if (author.length < 2) return { error: 'Add an author name.' };
  }
  if (imageUrl && !/^https?:\/\//i.test(imageUrl)) return { error: 'Cover image must be an http(s) URL.' };
  if (sourceType === 'licensed' && licenceReference.length < 4) {
    return { error: 'Add the licence reference for a licensed story.' };
  }

  let scheduledAt = null;
  if (body.scheduledAt) {
    const when = new Date(body.scheduledAt);
    if (Number.isNaN(when.getTime())) return { error: 'Schedule date is invalid.' };
    scheduledAt = when.toISOString();
  }

  const otherCode = [...allowed].find(code => code !== language) || [...allowed][0];
  const requestedOther = cleanText(other?.lang, 8);
  const translation = other && (other.title || other.fullContent || other.full_content)
    ? {
      lang: allowed.has(requestedOther) ? requestedOther : otherCode,
      title: cleanText(other.title, 200),
      summary: cleanText(other.summary, 500),
      fullContent: String(other.fullContent || other.full_content || '').trim().slice(0, 50000),
    }
    : null;
  const translations = {};
  if (body.translations && typeof body.translations === 'object' && !Array.isArray(body.translations)) {
    for (const [code, version] of Object.entries(body.translations)) {
      if (!allowed.has(code) || code === language || !version || typeof version !== 'object') continue;
      const sourceHash = String(version.sourceHash || '');
      translations[code] = {
        title: cleanText(version.title, 200),
        summary: cleanText(version.summary, 500),
        fullContent: String(version.fullContent || version.full_content || '').trim().slice(0, 50000),
        sourceHash: /^[a-f0-9]{16}$/.test(sourceHash) ? sourceHash : '',
        provider: version.provider === 'google-nmt' || version.provider === 'mymemory' ? version.provider : '',
        ...(version.machineAssisted === false || version.machineAssisted === true
          ? { machineAssisted: version.machineAssisted }
          : {}),
        reviewedAt: typeof version.reviewedAt === 'string' ? version.reviewedAt : '',
      };
    }
  }

  return {
    value: {
      title,
      summary,
      fullContent,
      category,
      categories,
      language,
      author,
      authorSlug,
      authorPhotoUrl: authorPhotoUrl && /^https?:\/\//i.test(authorPhotoUrl) ? authorPhotoUrl : '',
      authorTitle,
      imageUrl,
      imageCredit,
      imageAlt,
      imageCaption,
      imageSourceUrl,
      imageLicence,
      imageKind,
      ...(featured === null ? {} : { featured }),
      ...(hasSource || !partial ? {
        sourceType,
        licenceReference: sourceType === 'licensed' ? licenceReference : '',
      } : {}),
      skipEnglish: body && Object.prototype.hasOwnProperty.call(body, 'skipEnglish')
        ? body.skipEnglish === true && language !== 'en'
        : null,
      skipMalayalam: body && Object.prototype.hasOwnProperty.call(body, 'skipMalayalam')
        ? body.skipMalayalam === true && language !== 'ml'
        : null,
      tags: asTags(body.tags),
      scheduledAt,
      translation,
      translations,
    },
  };
}

async function withResolvedStaffAuthor(input) {
  const resolved = await resolveStaffAuthor({
    author: input.author,
    authorSlug: input.authorSlug,
  });
  return {
    ...input,
    author: resolved.author || input.author,
    authorSlug: resolved.authorSlug || input.authorSlug,
    authorPhotoUrl: input.authorPhotoUrl || resolved.authorPhotoUrl || '',
    authorTitle: input.authorTitle || resolved.authorTitle || '',
  };
}

async function uniqueSlug(supabase, title, ignoreId) {
  const base = articleSlug(title) || `desk-${Date.now()}`;
  let candidate = base;
  for (let n = 2; n < 40; n += 1) {
    const { data } = await supabase.from('articles').select('id').eq('slug', candidate).maybeSingle();
    const reserved = await slugIsReserved(candidate, ignoreId);
    if ((!data || data.id === ignoreId) && !reserved) return candidate;
    candidate = `${base}-${n}`.slice(0, 130);
  }
  return `${base}-${Date.now()}`.slice(0, 130);
}

function translationMap(primaryLang, translation, extras = null) {
  const out = {};
  const add = (lang, version) => {
    if (!lang || lang === primaryLang || !version) return;
    const body = version.fullContent || version.full_content || '';
    if (!body && !version.title) return;
    const reviewed = version.machineAssisted === false || Boolean(version.reviewedAt);
    out[lang] = {
      title: version.title || '',
      summary: version.summary || '',
      fullContent: body,
      machineAssisted: reviewed ? false : true,
      provider: version.provider === 'google-nmt' || version.provider === 'mymemory' ? version.provider : 'claude-cowork',
      sourceHash: /^[a-f0-9]{16}$/.test(String(version.sourceHash || '')) ? version.sourceHash : '',
      ...(reviewed && version.reviewedAt ? { reviewedAt: version.reviewedAt } : {}),
      updatedAt: new Date().toISOString(),
    };
  };
  if (translation?.fullContent || translation?.title) {
    const lang = translation.lang && translation.lang !== primaryLang ? translation.lang : '';
    if (lang) add(lang, translation);
  }
  if (extras && typeof extras === 'object') {
    for (const [lang, version] of Object.entries(extras)) add(lang, version);
  }
  return out;
}

async function writeRow(supabase, mode, payload, id, matchRevision) {
  let row = { ...payload };
  delete row.updated_at;
  let compare = matchRevision;
  for (let attempt = 0; attempt < OPTIONAL_COLUMNS.length + 2; attempt += 1) {
    let query = mode === 'insert'
      ? supabase.from('articles').insert(row).select('*').single()
      : supabase.from('articles').update(row).eq('id', id);
    const comparing = mode !== 'insert' && compare !== undefined;
    if (comparing) {
      query = compare === null ? query.is('revision_count', null) : query.eq('revision_count', compare);
    }
    if (mode !== 'insert') query = comparing ? query.select('*') : query.select('*').single();
    const { data, error } = await query;
    if (!error) return comparing ? (data?.[0] || null) : data;
    const message = error.message || '';
    if (/updated_at/i.test(message) && /schema cache|does not exist/i.test(message)) {
      delete row.updated_at;
      continue;
    }
    if (comparing && /revision_count/i.test(message) && /schema cache|does not exist/i.test(message)) {
      compare = undefined;
      delete row.revision_count;
      continue;
    }
    const missing = OPTIONAL_COLUMNS.find(col => error.message?.includes(col) && col in row);
    if (missing === 'skip_english' && row.skip_english === true) {
      const err = new Error('Skipping English needs the skip_english column.');
      err.hint = 'Run supabase/migrations/20261124160000_skip_english.sql in the Supabase SQL editor.';
      err.status = 500;
      throw err;
    }
    if (missing === 'skip_malayalam' && row.skip_malayalam === true) {
      const err = new Error('Publishing in English only needs the skip_malayalam column.');
      err.hint = 'Run supabase/migrations/20261124180000_skip_malayalam.sql in the Supabase SQL editor.';
      err.status = 500;
      throw err;
    }
    if (missing === 'categories' && Array.isArray(row.categories) && row.categories.length > 1) {
      const err = new Error('More than one category needs the categories column.');
      err.hint = 'Run supabase/migrations/20261124170000_article_categories.sql in the Supabase SQL editor.';
      err.status = 500;
      throw err;
    }
    if (!missing) {
      const err = new Error(error.message || 'Could not save the article.');
      if (/column .* does not exist/i.test(error.message || '')) {
        err.hint = 'Run supabase/migrations/20261109000000_editorial_desk.sql in the Supabase SQL editor.';
      }
      throw err;
    }
    const next = { ...row };
    delete next[missing];
    row = next;
  }
  throw new Error('Could not save the article.');
}

export async function createEditorialArticle(input, editor, { publishNow = false, autoAssign = false, publishing = null } = {}) {
  const { supabase, source, languages } = await newsroomContext();
  const resolved = await withResolvedStaffAuthor(input);
  const flags = resolveSkipFlags(resolved, resolved, {});
  let translations = await withAutomaticPartner({
    language: resolved.language,
    title: resolved.title,
    summary: resolved.summary,
    fullContent: resolved.fullContent,
    ...flags,
    translations: dropWaived(
      translationMap(resolved.language, resolved.translation, resolved.translations),
      flags,
    ),
  });
  let byline = {
    author: resolved.author,
    author_slug: resolved.authorSlug,
    author_photo_url: resolved.authorPhotoUrl || '',
    author_title: resolved.authorTitle || '',
  };
  let categories = resolved.categories?.length ? resolved.categories : [resolved.category];
  let category = categories[0];
  if (publishNow) {
    if (!publishing) throw badRequest('Choose the editorial board member and confirm the category before publishing.');
    assertPublishImage({
      ...resolved,
      image_url: resolved.imageUrl || '',
      image_credit: resolved.imageCredit || '',
      image_alt: resolved.imageAlt || '',
    });
    assertPublishLicence(resolved);
    assertBilingual({ ...resolved, translations, ...flags }, languages);
    byline = await resolveBoardMember(supabase, publishing.publisherSlug);
    categories = publishing.categories?.length ? publishing.categories : [publishing.category];
    category = categories[0];
    translations = markTranslationsReviewed(translations, languages, flags);
  }
  let imageUrl = resolved.imageUrl || '';
  let imageCredit = resolved.imageCredit || '';
  if (!imageUrl) {
    const open = await findOpenImage({ title: resolved.title, category, timeoutMs: 2500, fallback: false });
    if (open?.url) {
      imageUrl = open.url;
      imageCredit = imageCredit || open.credit;
    }
  }
  if (imageUrl) imageUrl = await storeCoverImage(imageUrl);
  const slug = await uniqueSlug(supabase, resolved.title);
  const now = new Date().toISOString();

  // Auto-assign to an editor based on category + topic mapping.
  let assignedTo = null;
  let assignedAt = null;
  if (!publishNow && autoAssign) {
    try {
      assignedTo = await resolveAssignee(resolved.category);
      if (assignedTo) assignedAt = now;
    } catch {
      // Assignment is best-effort; don't block the draft.
    }
  }

  const data = await writeRow(supabase, 'insert', {
    title: resolved.title,
    slug,
    summary: resolved.summary || resolved.fullContent.slice(0, 220),
    full_content: resolved.fullContent,
    image_url: imageUrl,
    image_credit: imageCredit,
    image_alt: resolved.imageAlt || '',
    image_caption: resolved.imageCaption || '',
    image_source_url: resolved.imageSourceUrl || '',
    image_licence: resolved.imageLicence || '',
    image_kind: resolved.imageKind || 'file_photo',
    skip_english: flags.skipEnglish,
    skip_malayalam: flags.skipMalayalam,
    category,
    categories,
    source,
    ...publishSourceFields(resolved),
    featured: resolved.featured === true,
    ...byline,
    language: resolved.language,
    topics: resolved.tags,
    editorial_status: publishNow
      ? 'published'
      : (resolved.scheduledAt && new Date(resolved.scheduledAt).getTime() > Date.now() ? 'scheduled' : 'draft'),
    published_at: publishNow ? now : null,
    is_citizen_content: false,
    is_ai_assisted: false,
    editor_notes: '',
    revision_count: 0,
    scheduled_at: resolved.scheduledAt,
    submitted_by: editor.uid,
    assigned_to: assignedTo,
    assigned_at: assignedAt,
    translations,
    views: 0,
    likes: 0,
    shares: 0,
    comments: 0,
    score: 6,
  });

  const article = rowToApp(data);
  if (publishNow) await onArticlePublished({ ...article, editorialStatus: 'published' });
  await recordAudit({
    actorId: editor.uid,
    action: publishNow ? 'publish' : 'draft',
    entityType: 'article',
    entityId: article.id,
    summary: article.title,
  }, supabase);
  return article;
}

function present(body, ...keys) {
  return keys.some(key => body && Object.prototype.hasOwnProperty.call(body, key) && body[key] !== undefined && body[key] !== null);
}

function translationBody(version) {
  return String(version?.fullContent || version?.full_content || '').trim();
}

/** Keep review metadata when a saved translation is unchanged. */
function preserveReviewedTranslations(existing, next) {
  const out = { ...(next || {}) };
  for (const [code, version] of Object.entries(out)) {
    const prev = existing?.[code];
    if (!prev || !version) continue;
    const same = String(prev.title || '').trim() === String(version.title || '').trim()
      && translationBody(prev) === translationBody(version);
    if (!same) continue;
    out[code] = {
      ...prev,
      ...version,
      fullContent: translationBody(version) || translationBody(prev),
      machineAssisted: prev.machineAssisted === false || Boolean(prev.reviewedAt)
        ? false
        : (prev.machineAssisted === true || version.machineAssisted === true),
      reviewedAt: prev.reviewedAt || version.reviewedAt || '',
      provider: version.provider || prev.provider || '',
      sourceHash: version.sourceHash || prev.sourceHash || '',
    };
  }
  for (const [code, prev] of Object.entries(existing || {})) {
    if (out[code] || !prev || typeof prev !== 'object') continue;
    out[code] = {
      ...prev,
      fullContent: translationBody(prev),
    };
  }
  return out;
}

/** Keep live fields the correction request did not send. */
export function mergeCorrectionBody(existing, body = {}) {
  const source = body && typeof body === 'object' ? body : {};
  const merged = { ...source };
  if (!present(source, 'title')) merged.title = existing.title || '';
  if (!present(source, 'summary')) merged.summary = existing.summary || '';
  if (!present(source, 'fullContent', 'full_content')) merged.fullContent = existing.fullContent || existing.full_content || '';
  if (!present(source, 'category')) merged.category = existing.category || '';
  if (!present(source, 'categories')) merged.categories = Array.isArray(existing.categories) ? existing.categories : [];
  if (!present(source, 'language')) merged.language = existing.language || '';
  if (!present(source, 'author')) merged.author = existing.author || '';
  if (!present(source, 'authorSlug', 'author_slug')) merged.authorSlug = existing.authorSlug || existing.author_slug || '';
  if (!present(source, 'authorPhotoUrl', 'author_photo_url')) merged.authorPhotoUrl = existing.authorPhotoUrl || existing.author_photo_url || '';
  if (!present(source, 'authorTitle', 'author_title')) merged.authorTitle = existing.authorTitle || existing.author_title || '';
  if (!present(source, 'sourceType', 'source_type')) merged.sourceType = existing.sourceType || existing.source_type || 'original';
  if (!present(source, 'licenceReference', 'licence_reference')) {
    merged.licenceReference = existing.licenceReference || existing.licence_reference || '';
  }
  if (!present(source, 'tags', 'topics')) merged.tags = existing.topics || existing.tags || [];
  if (!present(source, 'imageUrl', 'image_url')) merged.imageUrl = existing.imageUrl || existing.image_url || '';
  if (!present(source, 'imageCredit', 'image_credit')) merged.imageCredit = existing.imageCredit || existing.image_credit || '';
  if (!present(source, 'imageAlt', 'image_alt')) merged.imageAlt = existing.imageAlt || existing.image_alt || '';
  if (!present(source, 'imageCaption', 'image_caption')) merged.imageCaption = existing.imageCaption || existing.image_caption || '';
  if (!present(source, 'imageSourceUrl', 'image_source_url')) merged.imageSourceUrl = existing.imageSourceUrl || existing.image_source_url || '';
  if (!present(source, 'imageLicence', 'image_licence')) merged.imageLicence = existing.imageLicence || existing.image_licence || '';
  if (!present(source, 'imageKind', 'image_kind')) merged.imageKind = existing.imageKind || existing.image_kind || 'file_photo';
  return merged;
}

export async function updateEditorialArticle(id, input, { actorId = null, allowPublished = false } = {}) {
  const { supabase, languages } = await newsroomContext();
  const { data: existing } = await supabase.from('articles').select('*').eq('id', id).maybeSingle();
  if (!existing) {
    const err = new Error('Article not found.');
    err.status = 404;
    throw err;
  }
  if (existing.editorial_status === 'published' && !allowPublished) {
    const err = new Error('Published articles stay as they are. Save a correction instead.');
    err.status = 409;
    throw err;
  }
  if (allowPublished && existing.editorial_status !== 'published') {
    const err = new Error('Corrections are for published stories.');
    err.status = 409;
    throw err;
  }
  if (allowPublished) {
    if (cleanText(input.correctionNote, 500).length < 8) {
      throw badRequest('Add a correction note readers can see.');
    }
    await snapshotArticle(existing, { actorId, reason: 'correct' }, supabase);
  }

  const resolved = await withResolvedStaffAuthor(input);
  if (allowPublished && !resolved.imageUrl) {
    resolved.imageUrl = existing.image_url || '';
    resolved.imageCredit = resolved.imageCredit || existing.image_credit || '';
    resolved.imageAlt = resolved.imageAlt || existing.image_alt || '';
    resolved.imageCaption = resolved.imageCaption || existing.image_caption || '';
    resolved.imageSourceUrl = resolved.imageSourceUrl || existing.image_source_url || '';
    resolved.imageLicence = resolved.imageLicence || existing.image_licence || '';
    resolved.imageKind = resolved.imageKind || existing.image_kind || 'file_photo';
  }
  if (resolved.imageUrl) resolved.imageUrl = await storeCoverImage(resolved.imageUrl);
  const slug = allowPublished || !resolved.title ? existing.slug : await uniqueSlug(supabase, resolved.title, id);
  if (slug !== existing.slug) await rememberSlugRedirect(id, existing.slug);
  const language = resolved.language || existing.language;
  const futureSchedule = Boolean(resolved.scheduledAt) && new Date(resolved.scheduledAt).getTime() > Date.now();
  let nextStatus = existing.editorial_status;
  if (!allowPublished) {
    if (futureSchedule && ['draft', 'scheduled', 'needs_revision'].includes(existing.editorial_status)) nextStatus = 'scheduled';
    else if (!futureSchedule && existing.editorial_status === 'scheduled') nextStatus = 'draft';
  }
  const correctionNote = allowPublished ? cleanText(input.correctionNote, 500) : '';
  const flags = resolveSkipFlags({ ...resolved, language }, resolved, existing);
  let translations = dropWaived(preserveReviewedTranslations(existing.translations, {
    ...(existing.translations || {}),
    ...translationMap(language, resolved.translation, resolved.translations),
  }), flags);
  if (allowPublished) {
    assertPublishImage({
      ...resolved,
      title: resolved.title,
      image_url: resolved.imageUrl || '',
      image_credit: resolved.imageCredit || '',
      image_alt: resolved.imageAlt || '',
    });
    assertPublishLicence(resolved);
    assertBilingual({
      language,
      title: resolved.title,
      fullContent: resolved.fullContent,
      translations,
      ...flags,
    }, languages);
    translations = markTranslationsReviewed(translations, languages, flags);
  } else {
    translations = await withAutomaticPartner({
      language,
      title: resolved.title,
      summary: resolved.summary,
      fullContent: resolved.fullContent,
      ...flags,
      translations,
    });
  }
  const data = await writeRow(supabase, 'update', {
    title: resolved.title,
    slug,
    summary: resolved.summary || resolved.fullContent.slice(0, 220),
    full_content: resolved.fullContent,
    image_url: resolved.imageUrl || '',
    image_credit: resolved.imageCredit || '',
    image_alt: resolved.imageAlt || '',
    image_caption: resolved.imageCaption || '',
    image_source_url: resolved.imageSourceUrl || '',
    image_licence: resolved.imageLicence || '',
    image_kind: resolved.imageKind || 'file_photo',
    ...(typeof input.featured === 'boolean' ? { featured: input.featured } : {}),
    ...(input.sourceType ? publishSourceFields(input) : {}),
    skip_english: flags.skipEnglish,
    skip_malayalam: flags.skipMalayalam,
    category: resolved.category,
    categories: resolved.categories?.length ? resolved.categories : [resolved.category],
    author: resolved.author,
    author_slug: resolved.authorSlug,
    author_photo_url: resolved.authorPhotoUrl || '',
    author_title: resolved.authorTitle || '',
    language: resolved.language,
    topics: resolved.tags,
    is_ai_assisted: false,
    scheduled_at: allowPublished ? existing.scheduled_at : resolved.scheduledAt,
    translations,
    revision_count: (existing.revision_count || 0) + 1,
    ...(nextStatus !== existing.editorial_status ? { editorial_status: nextStatus } : {}),
    ...(allowPublished ? { correction_note: correctionNote, corrected_at: new Date().toISOString() } : {}),
  }, id);
  const article = rowToApp(data);
  if (allowPublished) {
    refreshPublicPages();
    await recordAudit({
      actorId,
      action: 'correct',
      entityType: 'article',
      entityId: id,
      summary: article.title,
      detail: { notes: correctionNote, slug: article.slug },
    }, supabase);
  }
  return article;
}

const DESK_STATUSES = ['draft', 'needs_revision', 'scheduled', 'held_sensitive', 'published', 'rejected', 'unpublished'];
const DESK_LIST_COLUMNS = [
  'id', 'title', 'slug', 'summary', 'author', 'author_slug', 'language', 'category',
  'categories', 'editorial_status', 'image_url', 'assigned_to', 'created_at',
  'published_at', 'scheduled_at', 'skip_english', 'skip_malayalam', 'submitted_by',
  'editor_notes', 'correction_note', 'translations', 'views', 'image_credit', 'image_alt',
];
const DESK_LIST_OPTIONAL = [
  'categories', 'skip_english', 'skip_malayalam', 'assigned_to', 'scheduled_at',
  'submitted_by', 'editor_notes', 'correction_note', 'views', 'image_credit', 'image_alt',
];

function statusesForList(status) {
  if (status === 'queue') return ['draft', 'needs_revision', 'scheduled'];
  if (!status || status === 'all') return DESK_STATUSES;
  return [status];
}

async function selectDeskList(makeQuery) {
  let columns = [...DESK_LIST_COLUMNS];
  for (let attempt = 0; attempt <= DESK_LIST_OPTIONAL.length; attempt += 1) {
    const result = await makeQuery(columns.join(','));
    if (!result.error) return result.data || [];
    const missing = DESK_LIST_OPTIONAL.find(column => result.error.message?.includes(column) && columns.includes(column));
    if (!missing) throw result.error;
    columns = columns.filter(column => column !== missing);
  }
  throw new Error('Could not load the desk.');
}

export async function listEditorialArticles({
  status = 'draft',
  mine = null,
  assignedTo = null,
  unassigned = false,
  limit = 40,
  offset = 0,
  since = null,
  until = null,
  language = null,
  category = null,
  search = '',
} = {}) {
  const { supabase, source, pageSize } = await newsroomContext();
  const size = Math.min(Math.max(limit || pageSize, 1), 100);
  const start = Math.max(offset || 0, 0);
  let statuses = statusesForList(status);
  if (mine) statuses = statuses.filter(item => item !== 'published');
  const rows = await selectDeskList(columns => {
    let query = supabase.from('articles').select(columns).eq('source', source);
    query = statuses.length === 1
      ? query.eq('editorial_status', statuses[0])
      : query.in('editorial_status', statuses);
    query = query.order('created_at', { ascending: false }).range(start, start + size - 1);
    if (mine) query = query.eq('submitted_by', mine);
    if (assignedTo) query = query.eq('assigned_to', assignedTo);
    if (unassigned) query = query.is('assigned_to', null);
    if (since) query = query.gte('created_at', since);
    if (until) query = query.lt('created_at', until);
    if (language) query = query.eq('language', language);
    if (category) query = query.eq('category', category);
    const term = String(search || '').replace(/[%_,]/g, ' ').trim().slice(0, 80);
    if (term) query = query.ilike('title', `%${term}%`);
    return query;
  });
  return rowsToApp(rows).map(article => ({
    ...article,
    translations: normalizeStoredTranslations(article.translations),
  }));
}

function normalizeStoredTranslations(translations) {
  if (!translations || typeof translations !== 'object' || Array.isArray(translations)) return translations || {};
  const out = {};
  for (const [code, version] of Object.entries(translations)) {
    if (!version || typeof version !== 'object') {
      out[code] = version;
      continue;
    }
    out[code] = {
      ...version,
      fullContent: version.fullContent || version.full_content || '',
    };
  }
  return out;
}

export async function getEditorialArticle(id) {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase.from('articles').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const article = rowToApp(data);
  return {
    ...article,
    imageUrl: storedCoverUrl(article.imageUrl) || article.imageUrl || '',
    translations: normalizeStoredTranslations(article.translations),
  };
}

function partnerIsReady(language, translations, flags) {
  const primary = String(language || '').trim().toLowerCase();
  const code = primary === 'en' ? 'ml' : primary === 'ml' ? 'en' : '';
  if (!code) return true;
  if ((code === 'en' && flags.skipEnglish) || (code === 'ml' && flags.skipMalayalam)) return true;
  const version = translations?.[code] || {};
  const body = String(version.fullContent || version.full_content || '').trim();
  return cleanText(version.title, 200).length >= 4
    && body.length >= 40
    && translationMatchesTarget(version.title, body, code);
}

/** Fill the missing partner language for a draft. Saves it when the draft already exists. */
export async function prepareEditorialTranslation(input, id = null) {
  const title = cleanText(input.title, 200);
  const summary = cleanText(input.summary, 500);
  const fullContent = String(input.fullContent || '').trim().slice(0, 50000);
  const language = publicationLanguage({ language: input.language, title, summary, fullContent });
  const flags = {
    skipEnglish: input.skipEnglish === true && language !== 'en',
    skipMalayalam: input.skipMalayalam === true && language !== 'ml',
  };
  const partner = language === 'en' ? 'Malayalam' : 'English';
  if (title.length < 4 || fullContent.length < 40) {
    return {
      translations: input.translations || {},
      prepared: false,
      warning: 'Add a title and full story before preparing the other language.',
    };
  }

  const supabase = getSupabaseAdmin();
  let existing = null;
  if (id) {
    const { data, error } = await supabase.from('articles').select('*').eq('id', id).maybeSingle();
    if (error) throw error;
    if (!data) {
      const err = new Error('Article not found.');
      err.status = 404;
      throw err;
    }
    existing = data;
  }

  const translations = await withAutomaticPartner({
    language,
    title,
    summary,
    fullContent,
    ...flags,
    force: input.force === true,
    translations: dropWaived({
      ...(existing?.translations || {}),
      ...(input.translations && typeof input.translations === 'object' ? input.translations : {}),
    }, flags),
  });

  let storedTranslations = dropWaived(translations, flags);
  let storedFlags = flags;
  if (existing && ['draft', 'needs_revision'].includes(existing.editorial_status)) {
    const { data: fresh, error: freshError } = await supabase.from('articles').select('*').eq('id', id).maybeSingle();
    if (freshError) throw freshError;
    if (fresh && ['draft', 'needs_revision'].includes(fresh.editorial_status)) {
      const changedDuringPrepare = [
        existing.revision_count ?? '',
        existing.title || '',
        existing.summary || '',
        existing.full_content || '',
        existing.language || '',
        existing.skip_english === true,
        existing.skip_malayalam === true,
      ].join('\u0001') !== [
        fresh.revision_count ?? '',
        fresh.title || '',
        fresh.summary || '',
        fresh.full_content || '',
        fresh.language || '',
        fresh.skip_english === true,
        fresh.skip_malayalam === true,
      ].join('\u0001');
      const storyChanged = changedDuringPrepare && (
        fresh.title !== existing.title
        || (fresh.summary || '') !== (existing.summary || '')
        || (fresh.full_content || '') !== (existing.full_content || '')
        || fresh.language !== existing.language
      );
      if (storyChanged) {
        const freshLanguage = publicationLanguage({
          language: fresh.language,
          title: fresh.title,
          summary: fresh.summary,
          fullContent: fresh.full_content,
        });
        storedFlags = {
          skipEnglish: fresh.skip_english === true && freshLanguage !== 'en',
          skipMalayalam: fresh.skip_malayalam === true && freshLanguage !== 'ml',
        };
        storedTranslations = fresh.translations || {};
      } else {
        const keepHandwritten = (saved, draft, activeFlags) => {
          const merged = { ...(saved || {}), ...dropWaived(draft, activeFlags) };
          for (const code of ['en', 'ml']) {
            if ((code === 'en' && activeFlags.skipEnglish) || (code === 'ml' && activeFlags.skipMalayalam)) continue;
            const previous = saved?.[code];
            const machine = previous?.provider === 'google-nmt' || previous?.provider === 'mymemory';
            const handwritten = previous
              && !machine
              && cleanText(previous.title, 200).length >= 4
              && String(previous.fullContent || '').trim().length >= 40
              && translationMatchesTarget(previous.title, previous.fullContent, code);
            if (handwritten) merged[code] = previous;
          }
          return dropWaived(merged, activeFlags);
        };
        const flagsFrom = (row, fallback) => {
          const rowLanguage = row
            ? publicationLanguage({
              language: row.language,
              title: row.title,
              summary: row.summary,
              fullContent: row.full_content,
            })
            : language;
          return {
            skipEnglish: (row ? row.skip_english === true : fallback.skipEnglish) && rowLanguage !== 'en',
            skipMalayalam: (row ? row.skip_malayalam === true : fallback.skipMalayalam) && rowLanguage !== 'ml',
          };
        };
        const storyMoved = (row) => row.title !== existing.title
          || (row.summary || '') !== (existing.summary || '')
          || (row.full_content || '') !== (existing.full_content || '')
          || row.language !== existing.language;
        const sourceRow = changedDuringPrepare ? fresh : null;
        storedFlags = flagsFrom(sourceRow, flags);
        storedTranslations = keepHandwritten(sourceRow?.translations, translations, storedFlags);
        const revisionToken = (row) => (row && Object.prototype.hasOwnProperty.call(row, 'revision_count')
          ? (row.revision_count ?? null)
          : undefined);
        const preparedPatch = (token) => {
          const patch = {
            translations: storedTranslations,
            skip_english: storedFlags.skipEnglish,
            skip_malayalam: storedFlags.skipMalayalam,
          };
          if (token !== undefined) patch.revision_count = (token || 0) + 1;
          return patch;
        };
        const freshToken = revisionToken(fresh);
        let written = await writeRow(supabase, 'update', preparedPatch(freshToken), id, freshToken);
        if (!written) {
          const { data: latest, error: latestError } = await supabase.from('articles').select('*').eq('id', id).maybeSingle();
          if (latestError) throw latestError;
          if (latest && ['draft', 'needs_revision'].includes(latest.editorial_status) && !storyMoved(latest)) {
            storedFlags = flagsFrom(latest, flags);
            storedTranslations = keepHandwritten(latest.translations, translations, storedFlags);
            const latestToken = revisionToken(latest);
            written = await writeRow(supabase, 'update', preparedPatch(latestToken), id, latestToken);
          }
          if (!written && latest) {
            storedFlags = flagsFrom(latest, flags);
            storedTranslations = latest.translations || {};
          }
        }
      }
    }
  }

  const prepared = partnerIsReady(language, storedTranslations, storedFlags);
  return {
    translations: storedTranslations,
    skipEnglish: storedFlags.skipEnglish,
    skipMalayalam: storedFlags.skipMalayalam,
    prepared,
    warning: prepared ? '' : `The ${partner} draft could not be prepared. You can publish without that version.`,
  };
}

export async function reviewEditorialArticle(id, { action, notes, publishing = null, actorId = null, correctionNote = '', batchId = '' }) {
  const { supabase, languages } = await newsroomContext();
  const { data: existing, error } = await supabase.from('articles').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  if (!existing) {
    const err = new Error('Article not found.');
    err.status = 404;
    throw err;
  }

  const now = new Date().toISOString();
  let patch = { editor_notes: notes || existing.editor_notes || '' };

  if (action === 'publish') {
    if (!publishing) throw badRequest('Choose the editorial board member and confirm the category before publishing.');
    assertPublishImage(existing);
    assertPublishLicence(existing);
    const storedCover = existing.image_url ? await storeCoverImage(existing.image_url) : '';
    const flags = resolveSkipFlags(existing, publishing, existing);
    const translations = await withAutomaticPartner({
      language: existing.language,
      title: existing.title,
      summary: existing.summary,
      fullContent: existing.full_content,
      ...flags,
      translations: dropWaived(existing.translations || {}, flags),
    });
    assertBilingual({
      language: existing.language,
      title: existing.title,
      fullContent: existing.full_content,
      translations,
      ...flags,
    }, languages);
    const byline = await resolveBoardMember(supabase, publishing.publisherSlug);
    patch = {
      ...patch,
      ...byline,
      skip_english: flags.skipEnglish,
      skip_malayalam: flags.skipMalayalam,
      category: publishing.categories?.[0] || publishing.category || existing.category,
      categories: publishing.categories?.length
        ? publishing.categories
        : (existing.categories?.length ? existing.categories : [existing.category]),
      is_ai_assisted: false,
      translations: markTranslationsReviewed(translations, languages, flags),
      editorial_status: 'published',
      published_at: existing.published_at || now,
      ...(storedCover && storedCover !== existing.image_url ? { image_url: storedCover } : {}),
      ...publishSourceFields(existing),
    };
  } else if (action === 'needs_revision') {
    patch = { ...patch, editorial_status: 'needs_revision', revision_count: (existing.revision_count || 0) + 1 };
  } else if (action === 'reject') {
    if (existing.editorial_status === 'published') throw badRequest('Unpublish a live story instead of rejecting it.');
    if (existing.editorial_status === 'rejected') throw badRequest('This story is already rejected.');
    if (cleanText(notes, 1000).length < 8) throw badRequest('Add a short note explaining why this story is rejected.');
    patch = { ...patch, editorial_status: 'rejected', editor_notes: cleanText(notes, 1000) };
  } else if (action === 'restore') {
    if (existing.editorial_status !== 'rejected') throw badRequest('Only a rejected story can be restored.');
    patch = { ...patch, editorial_status: 'draft' };
  } else if (action === 'unpublish') {
    if (existing.editorial_status !== 'published') throw badRequest('Only a published story can be unpublished.');
    const readerNote = cleanText(correctionNote || notes, 500);
    patch = {
      ...patch,
      editorial_status: 'unpublished',
      unpublished_at: now,
      ...(readerNote.length >= 8 ? { correction_note: readerNote } : {}),
    };
  } else if (action === 'correct') {
    if (existing.editorial_status !== 'published') throw badRequest('Corrections are for published stories.');
    const note = cleanText(correctionNote || notes, 500);
    if (note.length < 8) throw badRequest('Add a correction note readers can see.');
    patch = { ...patch, correction_note: note, corrected_at: now };
  } else if (action === 'hold_sensitive') {
    if (existing.editorial_status === 'published') throw badRequest('Unpublish a live story before moving it to the sensitive hold.');
    patch = { ...patch, editorial_status: 'held_sensitive', editor_notes: cleanText(notes, 1000) };
  } else if (action === 'release_hold') {
    if (existing.editorial_status !== 'held_sensitive') throw badRequest('This story is not on the sensitive hold list.');
    patch = { ...patch, editorial_status: 'draft' };
  } else {
    const err = new Error('Unknown review action.');
    err.status = 400;
    throw err;
  }

  await snapshotArticle(existing, { actorId, reason: action }, supabase);
  const saved = await writeRow(supabase, 'update', patch, id);
  const article = rowToApp(saved);
  if (action === 'publish') await onArticlePublished({ ...article, editorialStatus: 'published' });
  if (['publish', 'unpublish', 'correct'].includes(action)) refreshPublicPages();
  const detail = batchId ? { batchId, notes: cleanText(notes, 1000) } : {};
  if (action === 'correct') Object.assign(detail, { notes: patch.correction_note, slug: article.slug });
  await recordAudit({
    actorId,
    action,
    entityType: 'article',
    entityId: id,
    summary: article.title,
    detail,
  }, supabase);
  return article;
}

export async function bulkReviewArticles(ids, {
  action,
  notes,
  actorId = null,
  publishing = null,
  assignTo = null,
  idempotencyKey = '',
}) {
  const unique = [...new Set((Array.isArray(ids) ? ids : []).map(id => String(id || '').trim()).filter(Boolean))];
  if (!unique.length) throw badRequest('Select at least one story.');
  if (unique.length > 40) throw badRequest('Select 40 stories or fewer at a time.');
  if (!['reject', 'restore', 'needs_revision', 'publish', 'assign'].includes(action)) {
    throw badRequest('That bulk action is not available.');
  }
  if ((action === 'reject' || action === 'needs_revision') && cleanText(notes, 1000).length < 8) {
    throw badRequest('Add a short note for every selected story.');
  }
  if (action === 'publish' && !publishing) {
    throw badRequest('Choose the editorial board member and category before bulk publish.');
  }
  const key = /^[0-9a-f-]{36}$/i.test(String(idempotencyKey || '')) ? String(idempotencyKey).toLowerCase() : '';
  if (key) {
    const { data: prior } = await getSupabaseAdmin()
      .from('audit_events')
      .select('id')
      .contains('detail', { batchId: key })
      .limit(1);
    if (prior?.length) return { batchId: key, results: [], failed: 0, replayed: true };
  }
  const batchId = key || crypto.randomUUID();
  const results = [];
  for (const id of unique) {
    try {
      let article;
      if (action === 'assign') {
        article = await assignArticle(id, assignTo || null, { actorId, batchId });
        if (!article) throw badRequest('Could not assign this story.');
      } else {
        article = await reviewEditorialArticle(id, {
          action,
          notes,
          actorId,
          batchId,
          publishing: action === 'publish' ? publishing : null,
        });
      }
      results.push({ id, ok: true, title: article.title, status: article.editorialStatus });
    } catch (err) {
      results.push({ id, ok: false, error: err.message || 'Could not update this story.' });
    }
  }
  return { batchId, results, failed: results.filter(item => !item.ok).length };
}

export async function publishDueDrafts() {
  const { supabase, source, languages } = await newsroomContext();
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from('articles')
    .select('*')
    .eq('source', source)
    .in('editorial_status', ['draft', 'scheduled'])
    .lte('scheduled_at', now)
    .limit(20);
  if (error) {
    if (/scheduled_at/.test(error.message || '')) {
      const missing = new Error('Scheduled publishing needs the scheduled_at column. Run supabase/migrations/20261124140000_newsroom_controls.sql.');
      missing.status = 500;
      throw missing;
    }
    throw error;
  }

  const published = [];
  const skipped = [];
  for (const row of data || []) {
    const flags = resolveSkipFlags(row, {}, row);
    const translations = await withAutomaticPartner({
      language: row.language,
      title: row.title,
      summary: row.summary,
      fullContent: row.full_content,
      ...flags,
      translations: dropWaived(row.translations || {}, flags),
    });
    const missing = missingLanguages({
      language: row.language,
      title: row.title,
      fullContent: row.full_content,
      translations,
      ...flags,
    }, languages);
    if (missing.length) {
      skipped.push({ id: row.id, title: row.title, reason: `Missing the ${missing.join(' and ')} version.` });
      continue;
    }
    let byline;
    try {
      byline = row.author_slug ? await resolveBoardMember(supabase, row.author_slug) : null;
    } catch {
      byline = null;
    }
    if (!byline) {
      skipped.push({ id: row.id, title: row.title, reason: 'The byline is not an active editorial board member.' });
      continue;
    }
    try {
      assertPublishImage(row);
      assertPublishLicence(row);
    } catch (err) {
      skipped.push({ id: row.id, title: row.title, reason: err.message });
      continue;
    }
    const storedCover = row.image_url ? await storeCoverImage(row.image_url) : '';
    const saved = await writeRow(supabase, 'update', {
      ...byline,
      is_ai_assisted: false,
      translations: markTranslationsReviewed(translations, languages, flags),
      editorial_status: 'published',
      published_at: now,
      ...(storedCover && storedCover !== row.image_url ? { image_url: storedCover } : {}),
      ...publishSourceFields(row),
    }, row.id);
    const article = rowToApp(saved);
    await onArticlePublished({ ...article, editorialStatus: 'published' });
    refreshPublicPages();
    await recordAudit({
      action: 'publish',
      entityType: 'article',
      entityId: article.id,
      summary: article.title,
      detail: { scheduled: true },
    }, supabase);
    published.push(article);
  }
  return { published, skipped };
}

// ── Content assignment ──

/**
 * Find the least-loaded editor whose assigned topics include this category.
 * Drafts with no matching editor stay unassigned.
 */
export async function resolveAssignee(category) {
  const supabase = getSupabaseAdmin();
  const { data: editors, error } = await supabase
    .from('staff_profiles')
    .select('user_id, assigned_topics')
    .eq('is_active', true)
    .not('user_id', 'is', null);
  if (error || !editors?.length) return null;

  // Filter empty topic lists in JS. PostgREST array equality filters do not reliably match TEXT[].
  const withTopics = editors.filter(editor => Array.isArray(editor.assigned_topics) && editor.assigned_topics.length > 0);
  const matching = withTopics.filter(editor => editor.assigned_topics.includes(category));
  if (!matching.length) return null;
  const pool = matching;

  // Round-robin: pick the editor with the fewest unfinished assignments.
  const userIds = pool.map(e => e.user_id);
  const { data: counts } = await supabase
    .from('articles')
    .select('assigned_to')
    .in('assigned_to', userIds)
    .in('editorial_status', ['draft', 'needs_revision']);

  const load = new Map(userIds.map(id => [id, 0]));
  for (const row of counts || []) {
    if (row.assigned_to) load.set(row.assigned_to, (load.get(row.assigned_to) || 0) + 1);
  }

  let best = userIds[0];
  let min = load.get(best) ?? 0;
  for (const uid of userIds) {
    const n = load.get(uid) ?? 0;
    if (n < min) { best = uid; min = n; }
  }
  return best;
}

export async function assignArticle(articleId, userId, { actorId = null, batchId = '' } = {}) {
  const supabase = getSupabaseAdmin();
  const now = userId ? new Date().toISOString() : null;
  const { data, error } = await supabase
    .from('articles')
    .update({ assigned_to: userId || null, assigned_at: now })
    .eq('id', articleId)
    .select('*')
    .single();
  if (error) {
    if (/assigned_to|assigned_at/.test(error.message || '')) return null;
    throw new Error(error.message || 'Could not assign article.');
  }
  await recordAudit({
    actorId,
    action: 'assign',
    entityType: 'article',
    entityId: articleId,
    summary: userId || 'unassigned',
    detail: batchId ? { batchId } : {},
  }, supabase);
  return rowToApp(data);
}

async function loadWeeklyReferrers(supabase, sinceDay) {
  const rows = [];
  const pageSize = 1000;
  for (let from = 0; from < 50000; from += pageSize) {
    const { data, error } = await supabase
      .from('article_referrers')
      .select('article_id, host, hits')
      .gte('day', sinceDay)
      .order('id', { ascending: true })
      .range(from, from + pageSize - 1);
    if (error) return { error, rows: [] };
    rows.push(...(data || []));
    if (!data || data.length < pageSize) break;
  }
  return { error: null, rows };
}

async function mostViewedThisWeek(supabase, hitsByArticle) {
  const top = [...hitsByArticle.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8);
  if (!top.length) return [];
  const { data, error } = await supabase
    .from('articles')
    .select('id, title, slug, views, language')
    .in('id', top.map(([id]) => id));
  if (error) return [];
  const byId = new Map((data || []).map(row => [row.id, row]));
  return top
    .map(([id, weekViews]) => {
      const row = byId.get(id);
      if (!row) return null;
      return { ...rowToApp(row), views: weekViews };
    })
    .filter(Boolean);
}

export async function editorialStats() {
  const { supabase, source } = await newsroomContext();
  const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const sinceDay = since.slice(0, 10);
  const [queue, publishedWeek, weeklyTraffic, ...recentBatches] = await Promise.all([
    supabase.from('articles').select('id', { count: 'exact', head: true }).eq('source', source).in('editorial_status', statusesForList('queue')),
    supabase.from('articles').select('id', { count: 'exact', head: true }).eq('source', source).eq('editorial_status', 'published').gte('published_at', since),
    loadWeeklyReferrers(supabase, sinceDay),
    ...DESK_STATUSES.map(status => supabase.from('articles')
      .select('id, title, slug, author, editorial_status, language, published_at, created_at, views')
      .eq('source', source)
      .eq('editorial_status', status)
      .order('created_at', { ascending: false })
      .limit(8)),
  ]);
  const recent = recentBatches.flatMap(result => result.data || []);
  recent.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  const hitsByArticle = new Map();
  let viewsWeek = 0;
  let visitorsWeek = 0;
  if (!weeklyTraffic.error) {
    for (const row of weeklyTraffic.rows) {
      const hits = Number(row.hits) || 0;
      viewsWeek += hits;
      if (row.host && row.host !== 'direct') visitorsWeek += hits;
      if (row.article_id) hitsByArticle.set(row.article_id, (hitsByArticle.get(row.article_id) || 0) + hits);
    }
  }
  return {
    queue: queue.count || 0,
    publishedWeek: publishedWeek.count || 0,
    viewsWeek,
    visitorsWeek,
    mostViewed: weeklyTraffic.error ? [] : await mostViewedThisWeek(supabase, hitsByArticle),
    recent: rowsToApp(recent.slice(0, 8)),
  };
}

// ── Cowork ingest logging ──

export async function logCoworkIngest({ articleCount, errorCount, source = 'cowork', details = {} }) {
  const supabase = getSupabaseAdmin();
  const { error } = await supabase.from('cowork_ingest_log').insert({
    article_count: articleCount,
    error_count: errorCount,
    source,
    details,
  });
  if (error) console.error('cowork_ingest_log:', error.message);
}

export async function getCoworkIngestActivity() {
  const supabase = getSupabaseAdmin();
  const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const since7d = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

  const [recent, day, week] = await Promise.all([
    supabase.from('cowork_ingest_log').select('*').order('received_at', { ascending: false }).limit(5),
    supabase.from('cowork_ingest_log').select('article_count, error_count').gte('received_at', since24h),
    supabase.from('cowork_ingest_log').select('article_count, error_count').gte('received_at', since7d),
  ]);

  const failed = [recent.error, day.error, week.error].find(Boolean);
  if (failed) throw new Error(failed.message || 'Could not load cowork activity.');

  const sumField = (rows, field) => (rows || []).reduce((acc, r) => acc + (r[field] || 0), 0);

  const recentEntries = rowsToApp(recent.data || []);
  const lastReceived = recent.data?.[0]?.received_at || null;

  return {
    lastReceived,
    today: { articles: sumField(day.data, 'article_count'), errors: sumField(day.data, 'error_count'), batches: (day.data || []).length },
    week: { articles: sumField(week.data, 'article_count'), errors: sumField(week.data, 'error_count'), batches: (week.data || []).length },
    recent: recentEntries,
  };
}
