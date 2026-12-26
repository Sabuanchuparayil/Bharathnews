'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { LogIn, AlertCircle, Mail } from 'lucide-react';
import Layout from '../components/Layout';
import { useAuth } from '../context/AuthContext';
import { EMAIL_VERIFICATION_ENABLED } from '@/lib/email-verification';

export default function Signup() {
  const {
    user, userProfile, loading, accessReady, loginWithGoogle, signUpWithEmail, isStaff, isEmailVerified, isProfileComplete,
  } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [confirmationSent, setConfirmationSent] = useState(false);

  const rawNext = searchParams.get('next') || '/dashboard';
  const next = (rawNext.startsWith('/') && !rawNext.startsWith('//')) ? rawNext : '/dashboard';
  const loginHref = `/login?next=${encodeURIComponent(next)}`;

  useEffect(() => {
    if (loading || !user || !accessReady) return;

    if (!userProfile) {
      setError('Could not load your account. Refresh and try again.');
      return;
    }

    if (EMAIL_VERIFICATION_ENABLED && !isEmailVerified) {
      router.replace(`/verify-email?next=${encodeURIComponent(next)}`);
      return;
    }
    if (!isProfileComplete && !isStaff) {
      router.replace(`/complete-profile?next=${encodeURIComponent(next)}`);
      return;
    }
    router.replace(next);
  }, [loading, user, userProfile, accessReady, isEmailVerified, isProfileComplete, isStaff, next, router]);

  const handleGoogleSignIn = async () => {
    setError('');
    setSubmitting(true);
    try {
      await loginWithGoogle(next);
    } catch (err) {
      setError(err?.message || 'Sign up failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleEmailSignUp = async (e) => {
    e.preventDefault();
    setError('');
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      await signUpWithEmail(email, password, displayName, next);
      setConfirmationSent(true);
    } catch (err) {
      setError(err?.message || 'Could not create the account.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Layout showBottomNav={false} showChatbot={false}>
      <div className="min-h-[70vh] flex items-center justify-center px-4 py-12">
        <div className="glass-card-solid rounded-2xl p-8 sm:p-10 max-w-md w-full">
          <div className="text-center mb-6">
            <img
              src="/logo-mark.png"
              alt="The Bharath News"
              width={64}
              height={64}
              className="w-16 h-16 rounded-2xl mx-auto mb-6 shadow-lg"
            />
            <h1 className="font-display font-bold text-3xl text-gray-900 dark:text-white mb-2">
              Create account
            </h1>
            <p className="text-gray-600 dark:text-gray-400">
              {confirmationSent
                ? 'Check your email to confirm the account, then sign in.'
                : 'Sign up with email or Google to apply as a creator and save your reading.'}
            </p>
          </div>

          {confirmationSent ? (
            <div className="space-y-4">
              <p className="text-sm text-gray-600 dark:text-gray-400 text-center">
                We sent a confirmation link to <strong>{email}</strong>. Open it to prove you own that address, then sign in.
              </p>
              <Link href={loginHref} className="btn-primary w-full flex items-center justify-center py-3 rounded-xl">
                Go to sign in
              </Link>
            </div>
          ) : (
            <>
              {error && (
                <div className="mb-4 flex items-start gap-2 text-left text-sm text-red-600 bg-red-50 dark:bg-red-950/30 rounded-xl p-3">
                  <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={handleEmailSignUp} className="space-y-3 mb-4">
                <div>
                  <label htmlFor="signup-name" className="sr-only">Name</label>
                  <input
                    id="signup-name"
                    type="text"
                    autoComplete="name"
                    placeholder="Your name"
                    value={displayName}
                    onChange={e => setDisplayName(e.target.value)}
                    className="w-full px-4 py-3 rounded-xl border border-gray-200 dark:border-gray-700 bg-transparent text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="signup-email" className="sr-only">Email</label>
                  <input
                    id="signup-email"
                    type="email"
                    autoComplete="email"
                    placeholder="Email address"
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    required
                    className="w-full px-4 py-3 rounded-xl border border-gray-200 dark:border-gray-700 bg-transparent text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="signup-password" className="sr-only">Password</label>
                  <input
                    id="signup-password"
                    type="password"
                    autoComplete="new-password"
                    placeholder="Password (at least 8 characters)"
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    required
                    minLength={8}
                    className="w-full px-4 py-3 rounded-xl border border-gray-200 dark:border-gray-700 bg-transparent text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="signup-confirm" className="sr-only">Confirm password</label>
                  <input
                    id="signup-confirm"
                    type="password"
                    autoComplete="new-password"
                    placeholder="Confirm password"
                    value={confirmPassword}
                    onChange={e => setConfirmPassword(e.target.value)}
                    required
                    minLength={8}
                    className="w-full px-4 py-3 rounded-xl border border-gray-200 dark:border-gray-700 bg-transparent text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={submitting || loading}
                  className="btn-primary w-full flex items-center justify-center gap-2 py-3 rounded-xl disabled:opacity-60"
                >
                  <Mail className="w-5 h-5" />
                  {submitting ? 'Creating account…' : 'Create account'}
                </button>
              </form>

              <div className="relative my-6">
                <div className="absolute inset-0 flex items-center"><div className="w-full border-t border-gray-200 dark:border-gray-700" /></div>
                <div className="relative flex justify-center text-xs uppercase"><span className="bg-white dark:bg-gray-900 px-2 text-gray-500">or</span></div>
              </div>

              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={submitting || loading}
                className="btn-secondary w-full flex items-center justify-center gap-2 py-3 rounded-xl disabled:opacity-60"
              >
                <LogIn className="w-5 h-5" />
                Continue with Google
              </button>

              <p className="text-sm text-gray-500 mt-6 text-center">
                Already have an account?{' '}
                <Link href={loginHref} className="text-brand-600 hover:underline">Sign in</Link>
              </p>

              <p className="text-xs text-gray-500 mt-4 text-center">
                By creating an account you agree to our{' '}
                <Link href="/terms" className="text-brand-600 hover:underline">Terms</Link>
                {' '}and{' '}
                <Link href="/privacy" className="text-brand-600 hover:underline">Privacy Policy</Link>.
              </p>
            </>
          )}
        </div>
      </div>
    </Layout>
  );
}
