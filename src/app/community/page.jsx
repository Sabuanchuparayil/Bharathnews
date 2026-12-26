import Community from '@/views/Community';
import { siteMetadata } from '@/lib/metadata';
import { listFeaturedCreators } from '@/services/articles-server';

export const dynamic = 'force-dynamic';

export const metadata = siteMetadata({
  title: 'Community',
  description: 'Join The Bharath News community. Share your perspectives, engage with creators, and participate in discussions about India and GCC news.',
  path: '/community',
});

export default async function Page() {
  const featuredCreators = await listFeaturedCreators(6);
  return <Community featuredCreators={featuredCreators} />;
}
