import CategoryPageSchema from '@/components/CategoryPageSchema';
import SectionPageWithFeed from '@/components/SectionPageWithFeed';
import { categoryMetadata } from '@/lib/category-metadata';

export const metadata = categoryMetadata('world');

export default async function Page({ searchParams }) {
  const sp = await searchParams;
  return (
    <>
      <CategoryPageSchema title="World News" path="/world" />
      <SectionPageWithFeed sectionId="world" title="World News" layoutVariant="world" searchParams={sp} />
    </>
  );
}