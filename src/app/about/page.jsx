import About from '@/views/About';
import { siteMetadata } from '@/lib/metadata';

export const metadata = siteMetadata({
  title: 'About The Bharath News — India & GCC News in English and Malayalam',
  description:
    'Learn about The Bharath News — English and Malayalam news for India and the Gulf diaspora, operated by Seeglob Services LLP.',
  path: '/about',
});

export default function Page() {
  return <About />;
}
