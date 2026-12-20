import { Suspense } from 'react';
import Search from '@/views/Search';
import { siteMetadata } from '@/lib/metadata';

export const metadata = siteMetadata({
  title: 'Search India & GCC News in English and Malayalam',
  description: 'Search breaking news from India and Gulf countries. Find articles on politics, cricket, Bollywood, business and technology in English and Malayalam.',
  path: '/search',
  keywords: [
    'search India news', 'find news articles', 'India news search',
    'GCC news search', 'search Malayalam news',
  ],
});

export default function Page() {
  return (
    <Suspense fallback={<div className="min-h-[60vh] flex items-center justify-center"><div className="w-8 h-8 border-2 border-brand-600 border-t-transparent rounded-full animate-spin" /></div>}>
      <Search />
    </Suspense>
  );
}
