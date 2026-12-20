import CategoryPage from '@/views/CategoryPage';
import { getSectionFeedServer, serializeFeedPage } from '@/lib/articles-list-server';

export default async function SectionPageWithFeed({
  sectionId = null,
  category = null,
  title = 'News',
  defaultSubcategory = null,
  layoutVariant = 'default',
  searchParams = {},
}) {
  const sub = searchParams?.sub || defaultSubcategory || 'all';
  const raw = await getSectionFeedServer({
    sectionId,
    legacyCategory: category,
    subcategoryId: sub,
    pageSize: 12,
    language: 'en',
  });
  const feed = serializeFeedPage(raw);
  const initialFeed = feed.articles.length ? feed : null;

  return (
    <CategoryPage
      sectionId={sectionId}
      category={category}
      title={title}
      defaultSubcategory={defaultSubcategory}
      layoutVariant={layoutVariant}
      initialFeed={initialFeed}
      initialSub={sub}
    />
  );
}