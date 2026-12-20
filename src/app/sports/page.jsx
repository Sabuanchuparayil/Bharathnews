import CategoryPageSchema from '@/components/CategoryPageSchema';
import SectionPageWithFeed from '@/components/SectionPageWithFeed';
import { categoryMetadata } from '@/lib/category-metadata';

export const metadata = categoryMetadata('sports');

export default async function Page({ searchParams }) {
  const sp = await searchParams;
  return (
    <>
      <CategoryPageSchema title="Sports" path="/sports" />
      <SectionPageWithFeed category="sports" title="Sports News" searchParams={sp} />
    </>
  );
}