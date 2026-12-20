import CategoryPageSchema from '@/components/CategoryPageSchema';
import SectionPageWithFeed from '@/components/SectionPageWithFeed';
import { categoryMetadata } from '@/lib/category-metadata';

export const metadata = categoryMetadata('education');

export default async function Page({ searchParams }) {
  const sp = await searchParams;
  return (
    <>
      <CategoryPageSchema title="Education" path="/education" />
      <SectionPageWithFeed category="education" title="Education News" searchParams={sp} />
    </>
  );
}