import {
  formatArticleDateDubai,
  articleModifiedIso,
  articlePublishedIso,
} from '@/utils/articleDates';

/**
 * Server-friendly visible publish and correction times (Asia/Dubai).
 */
export default function ArticleDates({ article }) {
  const publishedIso = articlePublishedIso(article);
  const modifiedIso = articleModifiedIso(article);
  const showUpdated = modifiedIso && publishedIso && modifiedIso !== publishedIso;

  if (!publishedIso) return null;

  const published = formatArticleDateDubai(publishedIso);
  const updated = showUpdated ? formatArticleDateDubai(modifiedIso) : null;

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-gray-600 dark:text-gray-400">
      <time dateTime={published.iso} suppressHydrationWarning>
        Published {published.label}
      </time>
      {updated ? (
        <time dateTime={updated.iso} suppressHydrationWarning>
          Updated {updated.label}
        </time>
      ) : null}
    </div>
  );
}