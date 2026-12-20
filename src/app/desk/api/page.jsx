import DeskApiKeys from '@/views/DeskApiKeys';

export const metadata = {
  title: 'Desk API',
  robots: { index: false, follow: false },
};

export default function Page() {
  return <DeskApiKeys />;
}
