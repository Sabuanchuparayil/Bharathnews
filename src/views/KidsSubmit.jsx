'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { toast } from 'react-toastify';
import Layout from '../components/Layout';
import ProfileCoverPicker from '../components/ProfileCoverPicker';
import { useAuth } from '../context/AuthContext';
import { getSupabaseBrowser } from '@/lib/supabase-client';
import {
  KIDS_AGE_BANDS,
  KIDS_WORK_TYPES,
  kidsAgeBandLabel,
  kidsPublicPath,
  kidsWorkTypeLabel,
} from '@/lib/kids-fields';
import { getMyKidsSubmissions, requestKidsTakedown, submitKidsWork } from '@/services/kids';

const fieldClass = 'w-full rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-dark-surface-1 px-4 py-3 text-sm';

const STATUS_LABEL = {
  pending: 'Under review',
  published: 'Published',
  rejected: 'Not published',
  unpublished: 'Taken down',
};

export default function KidsSubmit() {
  const { user, loading, loginWithGoogle, userProfile } = useAuth();
  const [myPieces, setMyPieces] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    childFirstName: '',
    ageBand: '6-8',
    workType: 'art',
    title: '',
    description: '',
    body: '',
    imageUrl: '',
    videoUrl: '',
    language: 'en',
    parentConsent: false,
  });

  const loadMine = async () => {
    if (!user) return;
    const uid = user.id || user.uid;
    try {
      const rows = await getMyKidsSubmissions(uid);
      setMyPieces(rows);
    } catch {
      setMyPieces([]);
    }
  };

  useEffect(() => {
    if (user) loadMine();
  }, [user]);

  const onChange = (key, value) => setForm(prev => ({ ...prev, [key]: value }));

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!user) return;
    const supabase = getSupabaseBrowser();
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) {
      toast.error('Sign in again to submit.');
      return;
    }
    setSubmitting(true);
    try {
      await submitKidsWork(session.access_token, form);
      toast.success('Submitted! We will review it before publishing.');
      setForm({
        childFirstName: '',
        ageBand: '6-8',
        workType: 'art',
        title: '',
        description: '',
        body: '',
        imageUrl: '',
        videoUrl: '',
        language: 'en',
        parentConsent: false,
      });
      await loadMine();
    } catch (err) {
      toast.error(err.message || 'Could not submit.');
    }
    setSubmitting(false);
  };

  const handleTakedown = async (id) => {
    const supabase = getSupabaseBrowser();
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) return;
    try {
      await requestKidsTakedown(session.access_token, id);
      toast.success('Takedown requested. Our team will review shortly.');
      await loadMine();
    } catch (err) {
      toast.error(err.message || 'Could not request takedown.');
    }
  };

  if (loading) {
    return (
      <Layout>
        <div className="min-h-[60vh] flex items-center justify-center">
          <div className="w-8 h-8 border-2 border-brand-600 border-t-transparent rounded-full animate-spin" />
        </div>
      </Layout>
    );
  }

  if (!user) {
    return (
      <Layout mainClassName="max-w-xl mx-auto px-4 py-12 text-center">
        <h1 className="font-display font-bold text-2xl mb-3">Kids Corner submissions</h1>
        <p className="text-gray-600 dark:text-gray-400 mb-6">Parents sign in to submit creative work on a child&apos;s behalf.</p>
        <button type="button" onClick={loginWithGoogle} className="btn-primary px-6 py-2.5 rounded-xl">Sign in</button>
      </Layout>
    );
  }

  const profileReady = userProfile?.profileComplete === true;

  return (
    <Layout mainClassName="max-w-2xl mx-auto px-4 py-12">
      <h1 className="font-display font-bold text-3xl text-gray-900 dark:text-white mb-2">Submit to Kids Corner</h1>
      <p className="text-gray-600 dark:text-gray-400 mb-6">
        Share your child&apos;s art, writing, or project. We publish first names and age ranges only—never school addresses or phone numbers.
      </p>
      {!profileReady && (
        <p className="mb-6 text-sm text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 rounded-xl p-4">
          <Link href="/complete-profile" className="font-medium underline">Complete your profile</Link> before submitting (parents must be 13 or older).
        </p>
      )}
      <form onSubmit={handleSubmit} className="glass-card-solid rounded-2xl p-6 space-y-4 mb-10">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="child-name" className="block text-sm font-medium mb-1.5">Child&apos;s first name</label>
            <input id="child-name" required maxLength={32} value={form.childFirstName} onChange={e => onChange('childFirstName', e.target.value)} className={fieldClass} />
          </div>
          <div>
            <label htmlFor="age-band" className="block text-sm font-medium mb-1.5">Age band</label>
            <select id="age-band" value={form.ageBand} onChange={e => onChange('ageBand', e.target.value)} className={fieldClass}>
              {KIDS_AGE_BANDS.map(b => <option key={b.id} value={b.id}>{b.label}</option>)}
            </select>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="work-type" className="block text-sm font-medium mb-1.5">Type of work</label>
            <select id="work-type" value={form.workType} onChange={e => onChange('workType', e.target.value)} className={fieldClass}>
              {KIDS_WORK_TYPES.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="language" className="block text-sm font-medium mb-1.5">Language</label>
            <select id="language" value={form.language} onChange={e => onChange('language', e.target.value)} className={fieldClass}>
              <option value="en">English</option>
              <option value="ml">Malayalam</option>
            </select>
          </div>
        </div>
        <div>
          <label htmlFor="title" className="block text-sm font-medium mb-1.5">Title</label>
          <input id="title" required maxLength={120} value={form.title} onChange={e => onChange('title', e.target.value)} className={fieldClass} />
        </div>
        <div>
          <label htmlFor="description" className="block text-sm font-medium mb-1.5">Short description</label>
          <textarea id="description" rows={3} maxLength={500} value={form.description} onChange={e => onChange('description', e.target.value)} className={fieldClass} />
        </div>
        <div>
          <label htmlFor="body" className="block text-sm font-medium mb-1.5">Poem or story text (optional)</label>
          <textarea id="body" rows={6} maxLength={8000} value={form.body} onChange={e => onChange('body', e.target.value)} className={fieldClass} />
        </div>
        <div>
          <p className="block text-sm font-medium mb-1.5">Photo of the work</p>
          <ProfileCoverPicker imageUrl={form.imageUrl} onChange={value => onChange('imageUrl', value)} />
        </div>
        <div>
          <label htmlFor="video-url" className="block text-sm font-medium mb-1.5">Video link (YouTube / Instagram, optional)</label>
          <input id="video-url" type="url" value={form.videoUrl} onChange={e => onChange('videoUrl', e.target.value)} className={fieldClass} placeholder="https://youtube.com/..." />
        </div>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" checked={form.parentConsent} onChange={e => onChange('parentConsent', e.target.checked)} className="mt-1" required />
          <span>I am the parent or guardian and I agree to publish this work on Kids Corner with the child&apos;s first name and age band.</span>
        </label>
        <button type="submit" disabled={submitting || !profileReady} className="btn-primary px-8 py-3 rounded-xl disabled:opacity-50">
          {submitting ? 'Submitting…' : 'Submit for review'}
        </button>
      </form>

      <h2 className="font-display font-bold text-xl mb-4">Your submissions</h2>
      {myPieces.length === 0 && <p className="text-gray-500 text-sm">Nothing submitted yet.</p>}
      <ul className="space-y-3">
        {myPieces.map(piece => (
          <li key={piece.id} className="glass-card-solid rounded-xl p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-xs uppercase text-brand-600">{STATUS_LABEL[piece.status] || piece.status}</p>
                <h3 className="font-medium text-gray-900 dark:text-white">{piece.title}</h3>
                <p className="text-xs text-gray-500 mt-1">
                  {piece.childFirstName} · {kidsWorkTypeLabel(piece.workType)} · {kidsAgeBandLabel(piece.ageBand)}
                </p>
                {piece.moderationFeedback && piece.status === 'rejected' && (
                  <p className="text-xs text-amber-700 dark:text-amber-300 mt-2">{piece.moderationFeedback}</p>
                )}
                {piece.takedownRequestedAt && piece.status === 'published' && (
                  <p className="text-xs text-amber-700 mt-2">Takedown requested — waiting for review.</p>
                )}
              </div>
              <div className="flex flex-col gap-2 items-end">
                {piece.status === 'published' && piece.slug && (
                  <Link href={kidsPublicPath(piece.slug)} className="text-sm text-brand-600 hover:underline">View public page</Link>
                )}
                {piece.status === 'published' && !piece.takedownRequestedAt && (
                  <button type="button" onClick={() => handleTakedown(piece.id)} className="text-xs text-red-600 hover:underline">
                    Request takedown
                  </button>
                )}
              </div>
            </div>
          </li>
        ))}
      </ul>
    </Layout>
  );
}