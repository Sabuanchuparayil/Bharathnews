import KidsSubmit from '@/views/KidsSubmit';
import { siteMetadata } from '@/lib/metadata';

export const metadata = siteMetadata({
  title: 'Submit to Kids Corner',
  description: 'Parents and guardians can submit a child\'s creative work for review and publication on Kids Corner.',
  path: '/kids/submit',
  robots: { index: false, follow: false },
});

export default function KidsSubmitPage() {
  return <KidsSubmit />;
}