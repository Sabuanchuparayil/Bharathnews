import { Suspense } from 'react';
import KidsCorner from '@/views/KidsCorner';
import { siteMetadata } from '@/lib/metadata';
import { KIDS_AGE_BANDS, KIDS_WORK_TYPES } from '@/lib/kids-fields';
import { listPublishedKidsSubmissions } from '@/services/kids-server';

export const dynamic = 'force-dynamic';

export const metadata = siteMetadata({
  title: 'Kids Corner — young creators in the community',
  description: 'Art, poems, stories, and projects from children. Parents submit work; every piece is reviewed before it is published.',
  path: '/kids',
  keywords: ['Kids Corner', 'children art Gulf', 'young creators India diaspora'],
});

function pickFilter(value, allowed) {
  const ids = new Set(allowed.map(item => item.id));
  return typeof value === 'string' && ids.has(value) ? value : '';
}

export default async function KidsPage({ searchParams }) {
  const params = await searchParams;
  const ageBand = pickFilter(params?.age, KIDS_AGE_BANDS);
  const workType = pickFilter(params?.type, KIDS_WORK_TYPES);
  const posts = await listPublishedKidsSubmissions({
    limit: 36,
    ageBand: ageBand || null,
    workType: workType || null,
  });

  return (
    <Suspense fallback={<div className="min-h-[40vh] flex items-center justify-center"><div className="w-8 h-8 border-2 border-brand-600 border-t-transparent rounded-full animate-spin" /></div>}>
      <KidsCorner posts={posts} initialAgeBand={ageBand} initialWorkType={workType} />
    </Suspense>
  );
}