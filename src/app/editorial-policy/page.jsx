import { siteMetadata } from '@/lib/metadata';
import EditorialPolicy from '@/views/EditorialPolicy';

export const metadata = siteMetadata({
  title: 'Editorial Policy | The Bharath News',
  description: 'How The Bharath News sources, verifies, and corrects stories for readers in India and the GCC.',
  path: '/editorial-policy',
});

export default function EditorialPolicyPage() {
  return <EditorialPolicy />;
}