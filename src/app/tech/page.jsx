import CategoryPageSchema from '@/components/CategoryPageSchema';
import SectionPageWithFeed from '@/components/SectionPageWithFeed';
import { categoryMetadata } from '@/lib/category-metadata';

export const metadata = categoryMetadata('tech');

export default async function Page({ searchParams }) {
  const sp = await searchParams;
  return (
    <>
      <CategoryPageSchema title="Tech & Science" path="/tech" />
      <SectionPageWithFeed sectionId="tech" title="Tech & Science" searchParams={sp} />
    </>
  );
}