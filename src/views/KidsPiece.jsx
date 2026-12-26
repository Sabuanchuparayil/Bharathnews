'use client';

import React from 'react';
import Link from 'next/link';
import ShareButton from '../components/ShareButton';
import Layout from '../components/Layout';
import Breadcrumbs from '../components/Breadcrumbs';
import { kidsAgeBandLabel, kidsPublicPath, kidsWorkTypeLabel } from '@/lib/kids-fields';

const extractYouTubeId = (url) => {
  const match = (url || '').match(/(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
  return match ? match[1] : null;
};

export default function KidsPiece({ piece }) {
  const path = kidsPublicPath(piece.slug);
  const youtubeId = extractYouTubeId(piece.videoUrl);

  return (
    <Layout>
      <article className="max-w-3xl mx-auto px-4 sm:px-6 py-8">
        <Breadcrumbs items={[
          { name: 'Home', href: '/' },
          { name: 'Kids Corner', href: '/kids' },
          { name: piece.title },
        ]} />
        {piece.imageUrl && (
          <img src={piece.imageUrl} alt="" className="w-full max-h-[28rem] object-contain rounded-2xl mb-6 bg-stone-100 dark:bg-dark-surface-1" />
        )}
        <p className="text-xs font-semibold uppercase tracking-wide text-brand-700 dark:text-brand-300">
          {kidsWorkTypeLabel(piece.workType)} · Ages {kidsAgeBandLabel(piece.ageBand)}
        </p>
        <h1 className="font-display font-bold text-3xl sm:text-4xl text-stone-900 dark:text-white mt-1">{piece.title}</h1>
        <p className="text-sm text-gray-500 mt-2">By {piece.childFirstName}</p>
        {piece.description && (
          <p className="mt-4 text-gray-700 dark:text-gray-300 leading-relaxed">{piece.description}</p>
        )}
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <ShareButton
            title={piece.title}
            text={piece.description || `Creative work from ${piece.childFirstName}`}
            path={path}
            contentType="kids_piece"
            showLabel
            size="lg"
          />
        </div>
        {youtubeId && (
          <div className="relative aspect-video rounded-2xl overflow-hidden mt-6">
            <iframe
              src={`https://www.youtube.com/embed/${youtubeId}`}
              title={piece.title}
              className="w-full h-full"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          </div>
        )}
        {piece.body && (
          <div className={`mt-8 space-y-4 ${piece.workType === 'poem' ? 'italic' : ''}`}>
            {piece.body.split('\n').filter(line => line.trim()).map((line, index) => (
              <p key={index} className="text-gray-800 dark:text-gray-200 leading-relaxed">{line}</p>
            ))}
          </div>
        )}
        <p className="mt-8 text-xs text-gray-500">
          Submitted by a parent or guardian. We show first names and age ranges only—never full contact details.
        </p>
        <p className="mt-4">
          <Link href="/kids" className="text-sm font-medium text-brand-700 dark:text-brand-300 hover:underline">Back to Kids Corner</Link>
        </p>
      </article>
    </Layout>
  );
}