import { getSupabaseAdmin, getSupabaseServer } from '@/lib/supabase-server';
import { rowToKidsSubmission } from '@/lib/kids-mapper';

function serializeDoc(doc) {
  if (!doc || typeof doc !== 'object') return doc;
  const out = { ...doc };
  for (const key of Object.keys(out)) {
    if (out[key] && typeof out[key] === 'object' && 'seconds' in out[key]) {
      out[key] = new Date(out[key].seconds * 1000).toISOString();
    }
  }
  return out;
}

export async function listPublishedKidsSubmissions({ limit = 24, ageBand = null, workType = null } = {}) {
  try {
    const supabase = getSupabaseAdmin();
    let query = supabase
      .from('kids_submissions')
      .select('*')
      .eq('status', 'published')
      .is('takedown_requested_at', null)
      .order('published_at', { ascending: false })
      .limit(limit);
    if (ageBand) query = query.eq('age_band', ageBand);
    if (workType) query = query.eq('work_type', workType);
    const { data, error } = await query;
    if (error) return [];
    return (data || []).map(row => serializeDoc(rowToKidsSubmission(row)));
  } catch {
    return [];
  }
}

export async function getPublishedKidsSubmissionBySlug(slug) {
  const safe = decodeURIComponent(slug || '').trim().slice(0, 120);
  if (!/^[a-z0-9-]+$/.test(safe)) return null;
  try {
    const supabase = getSupabaseAdmin();
    const { data } = await supabase
      .from('kids_submissions')
      .select('*')
      .eq('slug', safe)
      .eq('status', 'published')
      .is('takedown_requested_at', null)
      .maybeSingle();
    if (!data) return null;
    return serializeDoc(rowToKidsSubmission(data));
  } catch {
    return null;
  }
}

export async function listKidsSubmissionsForParentServer(parentUserId) {
  const supabase = await getSupabaseServer();
  const { data, error } = await supabase
    .from('kids_submissions')
    .select('*')
    .eq('parent_user_id', parentUserId)
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) return [];
  return (data || []).map(row => serializeDoc(rowToKidsSubmission(row)));
}