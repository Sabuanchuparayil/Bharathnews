import CategoryPageSchema from '@/components/CategoryPageSchema';
import SectionPageWithFeed from '@/components/SectionPageWithFeed';
import { categoryMetadata } from '@/lib/category-metadata';

export const metadata = categoryMetadata('jobs');

export default async function Page({ searchParams }) {
  const sp = await searchParams;
  return (
    <>
      <CategoryPageSchema title="Jobs" path="/jobs" />
      <SectionPageWithFeed category="jobs" title="Jobs & Careers" searchParams={sp} />
    </>
  );
}