import AdminModeration from '@/views/AdminModeration';

export const metadata = {
  title: 'Community moderation',
  robots: { index: false, follow: false },
};

export default function Page() {
  return <AdminModeration workspace="desk" />;
}
