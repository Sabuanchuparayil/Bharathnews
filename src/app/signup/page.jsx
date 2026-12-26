import { Suspense } from 'react';
import Signup from '@/views/Signup';
import { siteMetadata } from '@/lib/metadata';

export const metadata = siteMetadata({
  title: 'Create account',
  description: 'Create a Bharath News account with email or Google.',
  path: '/signup',
});

export default function SignupPage() {
  return (
    <Suspense fallback={
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-brand-600 border-t-transparent rounded-full animate-spin" />
      </div>
    }>
      <Signup />
    </Suspense>
  );
}
