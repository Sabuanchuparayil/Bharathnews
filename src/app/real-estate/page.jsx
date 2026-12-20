import CategoryPageSchema from '@/components/CategoryPageSchema';
import SectionPageWithFeed from '@/components/SectionPageWithFeed';
import { categoryMetadata } from '@/lib/category-metadata';

export const metadata = categoryMetadata('real-estate');

export default async function Page({ searchParams }) {
  const sp = await searchParams;
  return (
    <>
      <CategoryPageSchema title="Real Estate" path="/real-estate" />
      <SectionPageWithFeed category="real-estate" title="Real Estate News" searchParams={sp} />
    </>
  );
}