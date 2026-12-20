import Link from 'next/link';
import Layout from '@/components/Layout';
import { siteMetadata } from '@/lib/metadata';
import { listPublicCorrections } from '@/lib/corrections-log';
import { formatArticleDateDubai } from '@/utils/articleDates';

export const dynamic = 'force-dynamic';

export const metadata = siteMetadata({
  title: 'Corrections | The Bharath News',
  description: 'Corrections and clarifications published by The Bharath News editorial team.',
  path: '/corrections',
});

function entryIso(entry) {
  if (entry._createdAtIso) return entry._createdAtIso;
  return entry.createdAt?.seconds ? new Date(entry.createdAt.seconds * 1000).toISOString() : '';
}

export default async function CorrectionsPage() {
  const entries = (await listPublicCorrections(100)).filter(entry => entry.detail?.notes);

  return (
    <Layout>
      <div className="max-w-3xl mx-auto px-4 py-12">
        <h1 className="font-display font-bold text-3xl text-stone-900 dark:text-white">Corrections</h1>
        <p className="mt-3 text-gray-600 dark:text-gray-300">
          When we get something wrong, we say so here and on the story itself. To report an error, use our{' '}
          <Link href="/contact" className="text-brand-700 dark:text-brand-300">contact page</Link>. Our approach is set out in the{' '}
          <Link href="/editorial-policy" className="text-brand-700 dark:text-brand-300">editorial policy</Link>.
        </p>
        <ul className="mt-10 space-y-6">
          {entries.map(entry => {
            const iso = entryIso(entry);
            const when = iso ? formatArticleDateDubai(iso) : null;
            return (
              <li key={entry.id} className="border-b border-stone-200 dark:border-white/10 pb-4">
                {when && <time dateTime={when.iso} className="text-sm text-gray-500">{when.label}</time>}
                {entry.detail.slug ? (
                  <Link href={`/article/${entry.detail.slug}`} className="block mt-1 font-medium text-stone-900 dark:text-white hover:text-brand-700">
                    {entry.summary}
                  </Link>
                ) : (
                  <p className="mt-1 font-medium text-stone-900 dark:text-white">{entry.summary}</p>
                )}
                <p className="mt-1 text-gray-700 dark:text-gray-300">{entry.detail.notes}</p>
              </li>
            );
          })}
          {!entries.length && (
            <li className="text-gray-500">No corrections have been published yet.</li>
          )}
        </ul>
      </div>
    </Layout>
  );
}