import CategoryPageSchema from '@/components/CategoryPageSchema';
import SectionPageWithFeed from '@/components/SectionPageWithFeed';
import { categoryMetadata } from '@/lib/category-metadata';

export const metadata = categoryMetadata('life');

export default async function Page({ searchParams }) {
  const sp = await searchParams;
  return (
    <>
      <CategoryPageSchema title="Life & Culture" path="/life" />
      <SectionPageWithFeed sectionId="life" title="Life & Culture" layoutVariant="life" searchParams={sp} />
    </>
  );
}