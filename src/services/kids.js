'use client';

import { getSupabaseBrowser } from '@/lib/supabase-client';
import { rowToKidsSubmission, rowsToKidsSubmissions } from '@/lib/kids-mapper';

function sb() {
  const client = getSupabaseBrowser();
  if (!client) throw new Error('Database unavailable');
  return client;
}

export async function getMyKidsSubmissions(userId) {
  const { data, error } = await sb()
    .from('kids_submissions')
    .select('*')
    .eq('parent_user_id', userId)
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) throw error;
  return rowsToKidsSubmissions(data || []);
}

export async function submitKidsWork(accessToken, payload) {
  const res = await fetch('/api/kids/submit', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Could not submit.');
  return rowToKidsSubmission(data.submission);
}

export async function requestKidsTakedown(accessToken, submissionId) {
  const res = await fetch('/api/kids/takedown', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ id: submissionId }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Could not request takedown.');
  return data;
}