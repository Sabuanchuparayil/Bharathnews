'use client';

import React from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import Layout from '../components/Layout';
import Breadcrumbs from '../components/Breadcrumbs';
import ShareButton from '../components/ShareButton';
import { KIDS_AGE_BANDS, KIDS_WORK_TYPES, kidsAgeBandLabel, kidsPublicPath, kidsWorkTypeLabel } from '@/lib/kids-fields';

export default function KidsCorner({ posts = [], initialAgeBand = '', initialWorkType = '' }) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const setFilter = (key, value) => {
    const next = new URLSearchParams(searchParams?.toString() || '');
    if (value) next.set(key, value);
    else next.delete(key);
    const qs = next.toString();
    router.push(qs ? `/kids?${qs}` : '/kids');
  };

  return (
    <Layout>
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8">
        <Breadcrumbs items={[{ name: 'Home', href: '/' }, { name: 'Kids Corner' }]} />
        <p className="text-sm font-semibold tracking-wide text-brand-700 dark:text-brand-300">Kids Corner</p>
        <h1 className="font-display font-bold text-3xl sm:text-4xl text-stone-900 dark:text-white mt-1">
          Young creators
        </h1>
        <p className="mt-3 text-gray-600 dark:text-gray-300 leading-relaxed">
          Art, poems, stories, and school projects from children in our community. Parents submit work; our team reviews every piece before it appears here.
        </p>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Link href="/kids/submit" className="btn-primary">Submit your child&apos;s work</Link>
          <Link href="/community" className="btn-secondary">Community</Link>
          <ShareButton
            title="Kids Corner on The Bharath News"
            text="See creative work from young readers in the India–GCC community."
            path="/kids"
            contentType="kids_corner"
            showLabel
          />
        </div>

        <div className="mt-8 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => router.push('/kids')}
            className={`px-3 py-1.5 rounded-xl text-sm ${!initialAgeBand && !initialWorkType ? 'bg-brand-600 text-white' : 'bg-surface-2 dark:bg-dark-surface-2'}`}
          >
            All
          </button>
          {KIDS_AGE_BANDS.map(band => (
            <button
              key={band.id}
              type="button"
              onClick={() => setFilter('age', band.id)}
              className={`px-3 py-1.5 rounded-xl text-sm ${initialAgeBand === band.id ? 'bg-brand-600 text-white' : 'bg-surface-2 dark:bg-dark-surface-2'}`}
            >
              {band.label}
            </button>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {KIDS_WORK_TYPES.map(type => (
            <button
              key={type.id}
              type="button"
              onClick={() => setFilter('type', type.id)}
              className={`px-3 py-1.5 rounded-xl text-sm ${initialWorkType === type.id ? 'bg-brand-600 text-white' : 'bg-surface-2 dark:bg-dark-surface-2'}`}
            >
              {type.label}
            </button>
          ))}
        </div>

        <h2 className="font-display font-bold text-2xl mt-10 text-stone-900 dark:text-white">Gallery</h2>
        {posts.length === 0 && (
          <p className="mt-3 text-gray-500">No published work yet in this filter. Be the first family to share something wonderful.</p>
        )}
        <ul className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
          {posts.map(post => (
            <li key={post.id}>
              <Link href={kidsPublicPath(post.slug)} className="block rounded-2xl border border-stone-200 dark:border-white/10 overflow-hidden hover:border-brand-600 card-lift">
                {post.imageUrl && (
                  <img src={post.imageUrl} alt="" className="w-full h-40 object-cover" loading="lazy" />
                )}
                <div className="p-4">
                  <p className="text-xs uppercase text-brand-700 dark:text-brand-300">
                    {kidsWorkTypeLabel(post.workType)} · {kidsAgeBandLabel(post.ageBand)}
                  </p>
                  <h3 className="font-display font-bold text-lg text-stone-900 dark:text-white">{post.title}</h3>
                  <p className="text-sm text-gray-500 mt-1">{post.childFirstName}</p>
                  {post.description && (
                    <p className="text-sm text-gray-600 dark:text-gray-300 mt-2 line-clamp-2">{post.description}</p>
                  )}
                </div>
              </Link>
            </li>
          ))}
        </ul>

        <h2 className="font-display font-bold text-2xl mt-10 text-stone-900 dark:text-white">What you can share</h2>
        <ul className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          {KIDS_WORK_TYPES.map(type => (
            <li key={type.id} className="rounded-2xl border border-stone-200 dark:border-white/10 p-4">
              <h3 className="font-display font-bold text-lg text-stone-900 dark:text-white">{type.label}</h3>
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">{type.description}</p>
            </li>
          ))}
        </ul>
      </div>
    </Layout>
  );
}