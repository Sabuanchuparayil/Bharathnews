import Link from 'next/link';
import Layout from '../components/Layout';

export default function UnpublishedStory({ article }) {
  const note = String(article?.correctionNote || '').trim();
  return (
    <Layout>
      <div className="max-w-2xl mx-auto px-4 py-16">
        <h1 className="font-display font-bold text-2xl text-stone-900 dark:text-white">This story is no longer published</h1>
        <p className="mt-4 text-gray-600 dark:text-gray-300">
          {note || 'The editorial team removed this article because it no longer met our standards.'}
        </p>
        <Link href="/" className="inline-block mt-8 text-brand-700 dark:text-brand-300">
          Back to the homepage
        </Link>
      </div>
    </Layout>
  );
}