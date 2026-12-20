import CategoryPageSchema from '@/components/CategoryPageSchema';
import SectionPageWithFeed from '@/components/SectionPageWithFeed';
import { categoryMetadata } from '@/lib/category-metadata';

export const metadata = categoryMetadata('gcc');

export default async function Page({ searchParams }) {
  const sp = await searchParams;
  return (
    <>
      <CategoryPageSchema title="GCC" path="/gcc" />
      <SectionPageWithFeed category="gcc" title="GCC News" searchParams={sp} />
    </>
  );
}