import CategoryPageSchema from '@/components/CategoryPageSchema';
import SectionPageWithFeed from '@/components/SectionPageWithFeed';
import { categoryMetadata } from '@/lib/category-metadata';

export const metadata = categoryMetadata('money');

export default async function Page({ searchParams }) {
  const sp = await searchParams;
  return (
    <>
      <CategoryPageSchema title="Money & Markets" path="/money" />
      <SectionPageWithFeed sectionId="money" title="Money & Markets" layoutVariant="money" searchParams={sp} />
    </>
  );
}