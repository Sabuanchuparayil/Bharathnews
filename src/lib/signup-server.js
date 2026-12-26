import { createClient } from '@supabase/supabase-js';
import { resolvePublicOrigin } from './site-url';
import { getSupabaseAdmin } from './supabase-server';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const WINDOW_MS = 15 * 60 * 1000;
const IP_LIMIT = 5;
const EMAIL_LIMIT = 3;
const attempts = new Map();

export function normalizeSignupInput(body) {
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body?.password === 'string' ? body.password : '';
  const displayName = typeof body?.displayName === 'string' ? body.displayName.trim().slice(0, 80) : '';

  if (!email || email.length > 254 || !EMAIL_RE.test(email)) {
    return { error: 'Please enter a valid email address.' };
  }
  if (password.length < 8) {
    return { error: 'Password must be at least 8 characters.' };
  }
  if (password.length > 72) {
    return { error: 'Password must be 72 characters or fewer.' };
  }

  const rawNext = typeof body?.next === 'string' ? body.next : '/dashboard';
  const next = (rawNext.startsWith('/') && !rawNext.startsWith('//') && !rawNext.includes('\\'))
    ? rawNext
    : '/dashboard';

  return {
    value: {
      email,
      password,
      displayName: displayName || email.split('@')[0],
      next,
    },
  };
}

function clientIp(request) {
  const forwarded = request.headers.get('x-forwarded-for')
    ?.split(',')
    .map(part => part.trim())
    .filter(Boolean);
  if (forwarded?.length) return forwarded[forwarded.length - 1];
  return request.headers.get('x-real-ip')?.trim() || 'unknown';
}

function prune(now) {
  for (const [key, hits] of attempts) {
    const recent = hits.filter(ts => now - ts < WINDOW_MS);
    if (recent.length) attempts.set(key, recent);
    else attempts.delete(key);
  }
}

function hit(key, limit, now) {
  const recent = (attempts.get(key) || []).filter(ts => now - ts < WINDOW_MS);
  if (recent.length >= limit) return false;
  recent.push(now);
  attempts.set(key, recent);
  return true;
}

export function assertSignupAllowed(request, email) {
  const now = Date.now();
  prune(now);
  const ip = clientIp(request);
  if (!hit(`ip:${ip}`, IP_LIMIT, now) || !hit(`email:${email}`, EMAIL_LIMIT, now)) {
    const err = new Error('Too many signup attempts. Try again in a few minutes.');
    err.status = 429;
    throw err;
  }
}

export function signupRedirectTo(request, next = '/dashboard') {
  const safeNext = (typeof next === 'string' && next.startsWith('/') && !next.startsWith('//') && !next.includes('\\'))
    ? next
    : '/dashboard';
  return `${resolvePublicOrigin(request)}/login?next=${encodeURIComponent(safeNext)}`;
}

function signupClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    const err = new Error('Authentication service unavailable.');
    err.status = 503;
    throw err;
  }

  // Implicit flow: the confirmation email is opened later, often in another browser,
  // so this request must not depend on a PKCE verifier.
  return createClient(url, key, {
    auth: {
      flowType: 'implicit',
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

function throwAuthError(error, fallback) {
  if (error?.status === 429) {
    const limited = new Error('Too many signup attempts. Try again in a few minutes.');
    limited.status = 429;
    throw limited;
  }
  if (/already registered|already exists|already been registered/i.test(error?.message || '')) {
    const exists = new Error('An account with this email already exists. Sign in instead.');
    exists.status = 409;
    throw exists;
  }
  const status = error?.status === 400 || error?.status === 422 ? 400 : 502;
  const failed = new Error(error?.message || fallback);
  failed.status = status;
  throw failed;
}

async function findAuthUserByEmail(email) {
  const admin = getSupabaseAdmin();
  const { data: rows, error } = await admin
    .from('users')
    .select('id, email')
    .ilike('email', email.replace(/[%_]/g, '\\$&'));
  if (error) {
    const failed = new Error('Could not create the account.');
    failed.status = 502;
    throw failed;
  }

  const match = (rows || []).find(row => (row.email || '').toLowerCase() === email);
  if (match?.id) {
    const { data, error: authError } = await admin.auth.admin.getUserById(match.id);
    if (authError) {
      const failed = new Error('Could not create the account.');
      failed.status = 502;
      throw failed;
    }
    return data?.user || null;
  }

  let page = 1;
  for (;;) {
    const { data, error: listError } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (listError) {
      const failed = new Error('Could not create the account.');
      failed.status = 502;
      throw failed;
    }
    const found = (data?.users || []).find(user => (user.email || '').toLowerCase() === email);
    if (found) return found;
    if (!data?.users?.length || data.users.length < 200) return null;
    page += 1;
  }
}

async function resendSignupConfirmation(client, email, redirectTo) {
  const { error } = await client.auth.resend({
    type: 'signup',
    email,
    options: { emailRedirectTo: redirectTo },
  });
  if (error) throwAuthError(error, 'Could not send the confirmation email.');
}

export async function createReaderAccount({ email, password, displayName }, redirectTo) {
  const existing = await findAuthUserByEmail(email);
  if (existing?.email_confirmed_at || existing?.confirmed_at) {
    const exists = new Error('An account with this email already exists. Sign in instead.');
    exists.status = 409;
    throw exists;
  }

  const client = signupClient();

  // Re-signing up an unconfirmed address must not replace the stored password.
  // Supabase signUp does that, and the mailbox owner's confirmation click would
  // then activate the later password.
  if (existing) {
    await resendSignupConfirmation(client, email, redirectTo);
    return {
      needsConfirmation: true,
      email,
    };
  }

  const admin = getSupabaseAdmin();
  const { error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: false,
    user_metadata: { full_name: displayName },
  });

  if (error) {
    if (/already registered|already exists|already been registered/i.test(error.message || '')) {
      const raced = await findAuthUserByEmail(email);
      if (raced?.email_confirmed_at || raced?.confirmed_at) {
        const exists = new Error('An account with this email already exists. Sign in instead.');
        exists.status = 409;
        throw exists;
      }
      if (raced) {
        await resendSignupConfirmation(client, email, redirectTo);
        return {
          needsConfirmation: true,
          email,
        };
      }
    }
    throwAuthError(error, 'Could not create the account.');
  }

  await resendSignupConfirmation(client, email, redirectTo);

  return {
    needsConfirmation: true,
    email,
  };
}
