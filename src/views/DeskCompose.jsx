'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { toast } from 'react-toastify';
import DeskLayout from '../components/DeskLayout';
import CoverImagePicker from '../components/CoverImagePicker';
import MalayalamField, { MalayalamTypingSwitch } from '../components/MalayalamField';
import StaffAuthorPicker from '../components/StaffAuthorPicker';
import PublishDialog, { coverStatus, languageStatus } from '../components/PublishDialog';
import { useAuth } from '../context/AuthContext';
import { useSiteSettings } from '../context/SiteSettingsContext';
import { capsAllow } from '@/lib/access-roles';
import { CATEGORIES } from '../config/feeds.config';
import { deskFetch } from '@/lib/desk-client';
import { isStoredPlaceholderImage } from '@/utils/articleImages';
import { storedCoverUrl } from '@/lib/public-cover';

const EMPTY = {
  title: '',
  summary: '',
  fullContent: '',
  category: 'india',
  categories: ['india'],
  language: 'en',
  author: 'Bharath News Desk',
  authorSlug: 'bharath-news-desk',
  authorPhotoUrl: '',
  authorTitle: 'Newsroom',
  tags: '',
  imageUrl: '',
  imageCredit: '',
  imageAlt: '',
  imageCaption: '',
  featured: false,
  sourceType: 'original',
  licenceReference: '',
  scheduledAt: '',
  skipEnglish: false,
  skipMalayalam: false,
  versions: {},
  correctionNote: '',
};

const contentCategories = CATEGORIES.filter(item => item.id !== 'all');

const DUBAI_OFFSET_MS = 4 * 60 * 60 * 1000;

/** UTC instant to a datetime-local value in Asia/Dubai (UTC+4, no daylight saving). */
function toDubaiInput(iso) {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return new Date(date.getTime() + DUBAI_OFFSET_MS).toISOString().slice(0, 16);
}

function dubaiInputToIso(value) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value || '')) return null;
  const when = new Date(`${value}:00+04:00`);
  return Number.isNaN(when.getTime()) ? null : when.toISOString();
}

function istLabel(value) {
  const iso = dubaiInputToIso(value);
  if (!iso) return '';
  return new Date(iso).toLocaleString('en-GB', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' });
}

const DeskCompose = () => {
  const { isAdmin, caps } = useAuth();
  const { settings } = useSiteSettings();
  const canPublish = capsAllow(caps, 'publish');
  const canCorrect = capsAllow(caps, 'correct');
  const languages = settings.newsroom.languages;
  const searchParams = useSearchParams();
  const draftId = searchParams.get('id') || '';
  const [form, setForm] = useState(EMPTY);
  const [malayalamTyping, setMalayalamTyping] = useState(true);
  const prepareGeneration = useRef(0);
  const [saving, setSaving] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [status, setStatus] = useState('draft');
  const [loadError, setLoadError] = useState('');
  const [revisions, setRevisions] = useState([]);
  const languageKey = languages.map(item => `${item.code}:${item.label}`).join('|');

  const set = (field, value) => setForm(prev => ({ ...prev, [field]: value }));

  const clearRevisions = async () => {
    if (!draftId) return;
    if (!window.confirm('Remove the earlier versions? The story you are editing stays.')) return;
    try {
      await deskFetch(`/api/desk/articles/${draftId}`, {
        method: 'PATCH',
        body: JSON.stringify({ action: 'clear_revisions' }),
      });
      setRevisions([]);
      toast.success('Earlier versions removed.');
    } catch (err) {
      toast.error(err.message || 'Could not remove the earlier versions.');
    }
  };

  useEffect(() => {
    if (!draftId) return;
    setLoadError('');
    deskFetch(`/api/desk/articles/${draftId}`)
      .then(({ article, revisions: history }) => {
        const codes = languages.map(item => item.code);
        const language = codes.includes(article.language) ? article.language : (codes[0] || 'en');
        const versions = {};
        for (const item of languages) {
          if (item.code === language) continue;
          const version = article.translations?.[item.code] || {};
          versions[item.code] = {
            title: version.title || '',
            summary: version.summary || '',
            fullContent: version.fullContent || version.full_content || '',
            sourceHash: version.sourceHash || '',
            provider: version.provider || '',
            ...(typeof version.machineAssisted === 'boolean' ? { machineAssisted: version.machineAssisted } : {}),
            reviewedAt: version.reviewedAt || '',
          };
        }
        setStatus(article.editorialStatus || 'draft');
        setRevisions(history || []);
        const cover = storedCoverUrl(article.imageUrl || article.image_url || '');
        setForm({
          title: article.title || '',
          summary: article.summary || '',
          fullContent: article.fullContent || article.full_content || '',
          category: (Array.isArray(article.categories) && article.categories[0]) || article.category || settings.newsroom.defaultCategory || 'india',
          categories: (Array.isArray(article.categories) && article.categories.length
            ? article.categories
            : [article.category || settings.newsroom.defaultCategory || 'india']
          ).filter(Boolean).slice(0, 4),
          language,
          author: article.author || 'Bharath News Desk',
          authorSlug: article.authorSlug || 'bharath-news-desk',
          authorPhotoUrl: article.authorPhotoUrl || '',
          authorTitle: article.authorTitle || '',
          tags: (article.topics || []).join(', '),
          imageUrl: cover && !isStoredPlaceholderImage(cover) ? cover : '',
          imageCredit: article.imageCredit || article.image_credit || '',
          imageAlt: article.imageAlt || article.image_alt || '',
          imageCaption: article.imageCaption || '',
          imageSourceUrl: article.imageSourceUrl || '',
          imageLicence: article.imageLicence || '',
          imageKind: article.imageKind || 'file_photo',
          scheduledAt: toDubaiInput(article._scheduledAtIso),
          featured: article.featured === true,
          sourceType: article.sourceType === 'licensed' ? 'licensed' : 'original',
          licenceReference: article.licenceReference || '',
          skipEnglish: article.skipEnglish === true && language !== 'en',
          skipMalayalam: article.skipMalayalam === true && language !== 'ml',
          versions,
          correctionNote: article.correctionNote || '',
        });
      })
      .catch(err => {
        const message = err.message || 'Could not open this draft.';
        setLoadError(message);
        toast.error(message);
      });
  }, [draftId, languageKey, languages, settings.newsroom.defaultCategory]);

  const payload = (publishNow = false, publishing = null) => {
    const skipEnglish = publishing && Object.prototype.hasOwnProperty.call(publishing, 'skipEnglish')
      ? publishing.skipEnglish === true
      : form.language !== 'en' && form.skipEnglish;
    const skipMalayalam = publishing && Object.prototype.hasOwnProperty.call(publishing, 'skipMalayalam')
      ? publishing.skipMalayalam === true
      : form.language !== 'ml' && form.skipMalayalam;
    const translations = { ...(form.versions || {}) };
    if (skipEnglish) delete translations.en;
    if (skipMalayalam) delete translations.ml;
    return {
      title: form.title,
      summary: form.summary,
      fullContent: form.fullContent,
    category: publishing?.categories?.[0] || publishing?.category || form.categories?.[0] || form.category,
    categories: publishing?.categories || form.categories || [form.category],
    publisherSlug: publishing?.publisherSlug || '',
      language: form.language,
      author: form.author,
      authorSlug: form.authorSlug,
      authorPhotoUrl: form.authorPhotoUrl,
      authorTitle: form.authorTitle,
      tags: form.tags,
      imageUrl: storedCoverUrl(form.imageUrl),
      imageCredit: form.imageCredit,
      imageAlt: form.imageAlt,
      imageCaption: form.imageCaption,
      imageSourceUrl: form.imageSourceUrl,
      imageLicence: form.imageLicence,
      imageKind: form.imageKind,
      skipEnglish,
      skipMalayalam,
      scheduledAt: dubaiInputToIso(form.scheduledAt),
      featured: form.featured === true,
      sourceType: form.sourceType === 'licensed' ? 'licensed' : 'original',
      licenceReference: form.sourceType === 'licensed' ? form.licenceReference : '',
      publishNow,
      translations,
    };
  };

  const save = async (publishNow = false, publishing = null) => {
    setSaving(true);
    try {
      let data;
      if (!draftId) {
        data = await deskFetch('/api/desk/articles', {
          method: 'POST',
          body: JSON.stringify(payload(publishNow, publishing)),
        });
      } else if (publishNow) {
        await deskFetch(`/api/desk/articles/${draftId}`, {
          method: 'PATCH',
          body: JSON.stringify({ action: 'update', ...payload(false, publishing) }),
        });
        data = await deskFetch(`/api/desk/articles/${draftId}`, {
          method: 'PATCH',
          body: JSON.stringify({
            action: 'publish',
            publisherSlug: publishing?.publisherSlug || '',
            category: publishing?.categories?.[0] || publishing?.category || form.categories?.[0] || form.category,
            categories: publishing?.categories || form.categories || [form.category],
            skipEnglish: publishing?.skipEnglish === true,
            skipMalayalam: publishing?.skipMalayalam === true,
          }),
        });
      } else {
        if (status === 'published' && String(form.correctionNote || '').trim().length < 8) {
          toast.error('Add a correction note readers can see.');
          setSaving(false);
          return;
        }
        if (status === 'published') {
          const cover = coverStatus({
            imageUrl: form.imageUrl,
            imageCredit: form.imageCredit,
            imageAlt: form.imageAlt,
            title: form.title,
          });
          if (!cover.ready) {
            toast.error(cover.issues[0] || 'Add a cover image with credit and alt text before saving.');
            setSaving(false);
            return;
          }
          const missing = languageStatus({
            language: form.language,
            title: form.title,
            fullContent: form.fullContent,
            translations: form.versions,
            catalog: languages,
          }).filter(item => {
            if (item.code === 'en' && form.language !== 'en' && form.skipEnglish) return false;
            if (item.code === 'ml' && form.language !== 'ml' && form.skipMalayalam) return false;
            return !item.ready;
          });
          if (missing.length) {
            toast.error(`Add the ${missing.map(item => item.label).join(' and ')} version before saving this correction.`);
            setSaving(false);
            return;
          }
        }
        data = await deskFetch(`/api/desk/articles/${draftId}`, {
          method: 'PATCH',
          body: JSON.stringify({
            action: status === 'published' ? 'correct' : 'update',
            correctionNote: form.correctionNote,
            ...payload(false),
          }),
        });
      }
      const stored = data?.article?.translations || {};
      setForm(prev => {
        const versions = { ...prev.versions };
        const apply = (code, skipped) => {
          const version = stored[code];
          if (!version || skipped || prev.language === code) return;
          versions[code] = {
            title: version.title || '',
            summary: version.summary || '',
            fullContent: version.fullContent || '',
            sourceHash: version.sourceHash || '',
            provider: version.provider || '',
            ...(typeof version.machineAssisted === 'boolean' ? { machineAssisted: version.machineAssisted } : {}),
            reviewedAt: version.reviewedAt || '',
          };
        };
        apply('en', prev.skipEnglish);
        apply('ml', prev.skipMalayalam);
        return { ...prev, versions };
      });
      setPublishOpen(false);
      toast.success(publishNow ? 'Published.' : status === 'published' ? 'Correction saved.' : 'Draft saved for review.');
      if (!draftId && data.article?.id && !publishNow) {
        window.history.replaceState(null, '', `/desk/compose?id=${data.article.id}`);
      }
      if (publishNow && data.article?.slug) {
        window.location.assign(`/article/${data.article.slug}`);
      }
    } catch (err) {
      toast.error(err.message || 'Could not save.');
    }
    setSaving(false);
  };

  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (!id.startsWith('version-')) return;
    const timer = setTimeout(() => {
      document.getElementById(id)?.scrollIntoView({ block: 'start' });
    }, 50);
    return () => clearTimeout(timer);
  }, [draftId, form.title, form.language]);

  const otherLanguages = languages.filter(item => item.code !== form.language);
  const primaryLanguage = languages.find(item => item.code === form.language) || { code: form.language, label: 'This language' };
  const versionState = languageStatus({
    language: form.language,
    title: form.title,
    fullContent: form.fullContent,
    translations: form.versions,
    catalog: languages,
  });
  const waiveEnglish = form.language !== 'en' && form.skipEnglish;
  const waiveMalayalam = form.language !== 'ml' && form.skipMalayalam;
  const liveNames = languages.filter(item => !((waiveEnglish && item.code === 'en') || (waiveMalayalam && item.code === 'ml'))).map(item => item.label);
  const versionLabel = liveNames.length < 2
    ? (liveNames[0] || 'this language')
    : `${liveNames.slice(0, -1).join(', ')} and ${liveNames[liveNames.length - 1]}`;
  const keptNames = languages.filter(item => item.code !== 'en').map(item => item.label);
  const keptLabel = keptNames.length < 2
    ? (keptNames[0] || 'The other language')
    : `${keptNames.slice(0, -1).join(', ')} and ${keptNames[keptNames.length - 1]}`;
  const changeLanguage = (nextCode) => {
    setForm(prev => {
      if (nextCode === prev.language) return prev;
      const versions = { ...(prev.versions || {}) };
      versions[prev.language] = {
        title: prev.title,
        summary: prev.summary,
        fullContent: prev.fullContent,
        sourceHash: '',
        provider: '',
      };
      const next = versions[nextCode] || { title: '', summary: '', fullContent: '' };
      delete versions[nextCode];
      return {
        ...prev,
        language: nextCode,
        title: next.title || '',
        summary: next.summary || '',
        fullContent: next.fullContent || '',
        skipEnglish: nextCode === 'en' ? false : prev.skipEnglish,
        skipMalayalam: nextCode === 'ml' ? false : prev.skipMalayalam,
        versions,
      };
    });
  };

  const setVersion = (code, field, value) => {
    setForm(prev => ({
      ...prev,
      versions: {
        ...prev.versions,
        [code]: { title: '', summary: '', fullContent: '', ...(prev.versions?.[code] || {}), [field]: value },
      },
    }));
  };

  const prepareLanguages = async (choice = {}) => {
    const generation = prepareGeneration.current + 1;
    prepareGeneration.current = generation;
    const data = await deskFetch('/api/desk/translate-draft', {
      method: 'POST',
      body: JSON.stringify({
        id: draftId || undefined,
        language: form.language,
        title: form.title,
        summary: form.summary,
        fullContent: form.fullContent,
        skipEnglish: choice.skipEnglish === true,
        skipMalayalam: choice.skipMalayalam === true,
        translations: form.versions || {},
      }),
    });
    if (generation !== prepareGeneration.current) return;
    const stored = data.translations || {};
    setForm(prev => {
      const skipEnglish = data.skipEnglish === true && prev.language !== 'en';
      const skipMalayalam = data.skipMalayalam === true && prev.language !== 'ml';
      const versions = { ...prev.versions };
      ['en', 'ml'].forEach(code => {
        if (code === prev.language) return;
        if ((code === 'en' && skipEnglish) || (code === 'ml' && skipMalayalam)) {
          delete versions[code];
          return;
        }
        const version = stored[code];
        if (!version) return;
        versions[code] = {
          title: version.title || '',
          summary: version.summary || '',
          fullContent: version.fullContent || '',
          sourceHash: version.sourceHash || '',
          provider: version.provider || '',
          ...(typeof version.machineAssisted === 'boolean' ? { machineAssisted: version.machineAssisted } : {}),
          reviewedAt: version.reviewedAt || '',
        };
      });
      return { ...prev, skipEnglish, skipMalayalam, versions };
    });
    if (!data.prepared) throw new Error(data.warning || 'The other language could not be prepared.');
  };

  return (
    <DeskLayout
      title={draftId ? (status === 'published' ? 'Edit published story' : status === 'unpublished' ? 'Edit unpublished story' : 'Edit draft') : 'Compose'}
      description="Paste the co-work draft here. It stays unpublished until someone approves it on the review queue."
      maxWidth="max-w-3xl"
    >
        {loadError && <p className="mb-4 text-sm text-red-600">{loadError}</p>}
        <form
          className="space-y-5"
          onSubmit={e => {
            e.preventDefault();
            save(false);
          }}
        >
          <div id={`version-${primaryLanguage.code}`} className="rounded-2xl border border-stone-200 dark:border-white/10 p-4 space-y-3 scroll-mt-24">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display font-bold">{primaryLanguage.label} version</h2>
              <p className="text-xs text-gray-500">
                {versionState.map(item => (
                  item.code === 'en' && waiveEnglish
                    ? 'English not required'
                    : item.code === 'ml' && waiveMalayalam
                      ? 'Malayalam not required'
                      : `${item.label} ${item.ready ? 'ready' : 'missing a title or full story'}`
                )).join(' · ')}
              </p>
            </div>
            <label className="block text-sm font-medium">
              Language of this version
              <select value={form.language} onChange={e => changeLanguage(e.target.value)} className="mt-1 w-full rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-dark-surface-1 px-4 py-3 text-sm">
                {languages.map(item => <option key={item.code} value={item.code}>{item.label}</option>)}
              </select>
            </label>
            {form.language === 'ml' && (
              <MalayalamTypingSwitch checked={malayalamTyping} onChange={setMalayalamTyping} />
            )}
            <MalayalamField
              label={`${primaryLanguage.label} title`}
              required
              value={form.title}
              onChange={value => set('title', value)}
              transliterate={form.language === 'ml' && malayalamTyping}
            />
            <MalayalamField
              label={`${primaryLanguage.label} summary`}
              multiline
              rows={3}
              value={form.summary}
              onChange={value => set('summary', value)}
              transliterate={form.language === 'ml' && malayalamTyping}
            />
            <MalayalamField
              label={`${primaryLanguage.label} full story`}
              multiline
              rows={14}
              required
              value={form.fullContent}
              onChange={value => set('fullContent', value)}
              transliterate={form.language === 'ml' && malayalamTyping}
              hint="Wrap a sentence in **double asterisks** to make it bold."
            />
          </div>
          {form.language === 'en' ? (
            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.skipMalayalam}
                onChange={e => set('skipMalayalam', e.target.checked)}
                className="mt-1"
              />
              <span>This story does not need a Malayalam version. English is still required.</span>
            </label>
          ) : (
            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.skipEnglish}
                onChange={e => set('skipEnglish', e.target.checked)}
                className="mt-1"
              />
              <span>This story does not need an English version. {keptLabel} {keptNames.length === 1 ? 'is' : 'are'} still required.</span>
            </label>
          )}
          {otherLanguages.map(item => {
            const version = form.versions?.[item.code] || {};
            const skipped = (item.code === 'en' && waiveEnglish) || (item.code === 'ml' && waiveMalayalam);
            const ready = versionState.find(entry => entry.code === item.code)?.ready;
            if (skipped) {
              return (
                <div key={item.code} id={`version-${item.code}`} className="rounded-2xl border border-stone-200 dark:border-white/10 p-4 scroll-mt-24">
                  <h2 className="font-display font-bold">{item.label} version</h2>
                  <p className="text-xs text-gray-500 mt-1">Not required for this story.</p>
                </div>
              );
            }
            return (
              <div key={item.code} id={`version-${item.code}`} className={`rounded-2xl border p-4 space-y-3 scroll-mt-24 ${ready ? 'border-stone-200 dark:border-white/10' : 'border-red-300 dark:border-red-800'}`}>
                <h2 className="font-display font-bold">{item.label} version</h2>
                <p className="text-xs text-gray-500">
                  {(version.provider === 'google-nmt' || version.provider === 'mymemory')
                    ? `Automatic ${item.label} draft for review. Edit any sentence that needs a change.`
                    : `${ready ? 'Ready.' : 'Missing a title or full story.'} This story goes live in ${versionLabel}.`}
                </p>
                {item.code === 'ml' && (
                  <MalayalamTypingSwitch checked={malayalamTyping} onChange={setMalayalamTyping} />
                )}
                <MalayalamField
                  value={version.title || ''}
                  onChange={value => setVersion(item.code, 'title', value)}
                  placeholder={`${item.label} title`}
                  transliterate={item.code === 'ml' && malayalamTyping}
                />
                <MalayalamField
                  multiline
                  rows={2}
                  value={version.summary || ''}
                  onChange={value => setVersion(item.code, 'summary', value)}
                  placeholder={`${item.label} summary`}
                  transliterate={item.code === 'ml' && malayalamTyping}
                />
                <MalayalamField
                  multiline
                  rows={8}
                  value={version.fullContent || ''}
                  onChange={value => setVersion(item.code, 'fullContent', value)}
                  placeholder={`${item.label} full story`}
                  transliterate={item.code === 'ml' && malayalamTyping}
                />
              </div>
            );
          })}
          <fieldset>
            <legend className="text-sm font-medium">Categories</legend>
            <p className="text-xs text-gray-500 mt-1">Tick every section this story belongs to. Up to four. The first one you tick is the main category.</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {contentCategories.map(item => {
                const selected = (form.categories || []).includes(item.id);
                return (
                  <label key={item.id} className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm ${selected ? 'border-brand-600 bg-brand-50 dark:bg-brand-950/40' : 'border-stone-200 dark:border-white/10'}`}>
                    <input
                      type="checkbox"
                      checked={selected}
                      onChange={() => {
                        setForm(prev => {
                          const current = prev.categories?.length ? prev.categories : [prev.category];
                          const next = current.includes(item.id)
                            ? current.filter(id => id !== item.id)
                            : [...current, item.id].slice(0, 4);
                          if (!next.length) return prev;
                          return { ...prev, categories: next, category: next[0] };
                        });
                      }}
                    />
                    {item.name}
                  </label>
                );
              })}
            </div>
          </fieldset>
          <div className="rounded-2xl border border-stone-200 dark:border-white/10 p-4 space-y-3">
            <StaffAuthorPicker
              value={form}
              onChange={next => setForm(prev => ({ ...prev, ...next }))}
            />
            {isAdmin && (
              <Link href="/admin/staff" className="inline-block text-xs text-brand-700 dark:text-brand-300">Manage editorial staff</Link>
            )}
          </div>
          <div className="rounded-2xl border border-stone-200 dark:border-white/10 p-4 space-y-3">
            <h2 className="font-display font-bold">Cover image</h2>
            <CoverImagePicker
              category={form.category}
              title={form.title}
              imageUrl={form.imageUrl}
              imageCredit={form.imageCredit}
              onChange={next => setForm(prev => ({ ...prev, ...next }))}
            />
            <label className="block text-sm font-medium">
              Image alt text (required to publish)
              <input
                value={form.imageAlt}
                onChange={e => set('imageAlt', e.target.value)}
                placeholder="Describe what is in the photo"
                className="mt-1 w-full rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-dark-surface-1 px-4 py-3 text-sm"
              />
            </label>
          </div>
          <label className="block text-sm font-medium">
            Tags
            <input value={form.tags} onChange={e => set('tags', e.target.value)} placeholder="gulf, kerala, gold" className="mt-1 w-full rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-dark-surface-1 px-4 py-3 text-sm" />
          </label>
          <label className="block text-sm font-medium">
            Schedule in Dubai time (GST), optional
            <input type="datetime-local" value={form.scheduledAt} onChange={e => set('scheduledAt', e.target.value)} className="mt-1 w-full rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-dark-surface-1 px-4 py-3 text-sm" />
            {form.scheduledAt && istLabel(form.scheduledAt) && (
              <span className="block mt-1 text-xs font-normal text-gray-500">India time: {istLabel(form.scheduledAt)} IST</span>
            )}
          </label>
          <label className="flex items-center gap-2 text-sm font-medium">
            <input type="checkbox" checked={form.featured === true} onChange={e => set('featured', e.target.checked)} />
            Feature this story at the top of the homepage and its section
          </label>
          <label className="block text-sm font-medium">
            Source
            <select
              value={form.sourceType === 'licensed' ? 'licensed' : 'original'}
              onChange={e => set('sourceType', e.target.value)}
              className="mt-1 w-full rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-dark-surface-1 px-4 py-3 text-sm"
            >
              <option value="original">Original reporting</option>
              <option value="licensed">Licensed</option>
            </select>
          </label>
          {form.sourceType === 'licensed' && (
            <label className="block text-sm font-medium">
              Licence reference
              <input
                value={form.licenceReference}
                onChange={e => set('licenceReference', e.target.value)}
                placeholder="Contract, wire code, or permission note"
                className="mt-1 w-full rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-dark-surface-1 px-4 py-3 text-sm"
              />
            </label>
          )}
          {revisions.length > 0 && (
            <div className="rounded-2xl border border-stone-200 dark:border-white/10 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <h2 className="font-display font-bold">Earlier versions</h2>
                <button type="button" onClick={clearRevisions} className="text-sm text-red-700 dark:text-red-300">Remove earlier versions</button>
              </div>
              <ul className="space-y-1 text-sm text-gray-600 dark:text-gray-300">
                {revisions.map(item => (
                  <li key={item.id}>
                    {item.reason || 'edit'} · {item.status || 'draft'} · {item.createdAt ? new Date(item.createdAt).toLocaleString() : ''}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {status === 'published' && (
            <label className="block text-sm font-medium">
              Correction note readers will see
              <textarea
                value={form.correctionNote}
                onChange={e => set('correctionNote', e.target.value)}
                rows={2}
                placeholder="What changed, in a sentence readers can see"
                className="mt-1 w-full rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-dark-surface-1 px-4 py-3 text-sm"
              />
              <span className="mt-1 block text-xs text-gray-500">At least 8 characters.</span>
            </label>
          )}
          <div className="flex flex-wrap gap-3">
            <button type="submit" disabled={saving || (status === 'published' && (!canCorrect || String(form.correctionNote || '').trim().length < 8))} className="btn-primary px-5 py-2.5 rounded-xl disabled:opacity-50">
              {status === 'published' ? 'Save correction' : 'Save draft'}
            </button>
            {canPublish && status !== 'published' && status !== 'rejected' && (
              <button type="button" disabled={saving} onClick={() => setPublishOpen(true)} className="btn-secondary px-5 py-2.5 rounded-xl disabled:opacity-50">Publish now</button>
            )}
            <Link href="/desk/review" className="px-5 py-2.5 text-sm text-gray-500">Review queue</Link>
          </div>
        </form>
        <PublishDialog
          open={publishOpen}
          title={form.title}
          category={form.category}
          categories={form.categories}
          authorSlug={form.authorSlug}
          storyLanguage={form.language}
          initialSkipEnglish={form.skipEnglish}
          initialSkipMalayalam={form.skipMalayalam}
          onPrepare={prepareLanguages}
          languages={languageStatus({
            language: form.language,
            title: form.title,
            fullContent: form.fullContent,
            translations: form.versions,
            catalog: languages,
          })}
          cover={coverStatus({
            imageUrl: form.imageUrl,
            imageCredit: form.imageCredit,
            imageAlt: form.imageAlt,
            title: form.title,
          })}
          busy={saving}
          onCancel={() => setPublishOpen(false)}
          onConfirm={publishing => save(true, publishing)}
        />
    </DeskLayout>
  );
};

export default DeskCompose;
