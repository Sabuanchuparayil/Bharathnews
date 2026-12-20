import CategoryPageSchema from '@/components/CategoryPageSchema';
import SectionPageWithFeed from '@/components/SectionPageWithFeed';
import { categoryMetadata } from '@/lib/category-metadata';

export const metadata = categoryMetadata('lifestyle');

export default async function Page({ searchParams }) {
  const sp = await searchParams;
  return (
    <>
      <CategoryPageSchema title="Lifestyle" path="/lifestyle" />
      <SectionPageWithFeed category="lifestyle" title="Lifestyle News" searchParams={sp} />
    </>
  );
}