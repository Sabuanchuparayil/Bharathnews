import CategoryPageSchema from '@/components/CategoryPageSchema';
import SectionPageWithFeed from '@/components/SectionPageWithFeed';
import { categoryMetadata } from '@/lib/category-metadata';

export const metadata = categoryMetadata('entertainment');

export default async function Page({ searchParams }) {
  const sp = await searchParams;
  return (
    <>
      <CategoryPageSchema title="Entertainment" path="/entertainment" />
      <SectionPageWithFeed category="entertainment" title="Entertainment News" searchParams={sp} />
    </>
  );
}