import { createHash, randomBytes, timingSafeEqual } from 'crypto';
import { getSupabaseAdmin } from '@/lib/supabase-server';

function hashKey(value) {
  return createHash('sha256').update(String(value || '')).digest('hex');
}

function safeEqual(a, b) {
  const left = Buffer.from(String(a || ''));
  const right = Buffer.from(String(b || ''));
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

export async function deskKeyMatches(token) {
  const secret = process.env.DESK_INGEST_SECRET || '';
  if (secret && safeEqual(token, secret)) return { ok: true, keyId: null };

  const hash = hashKey(token);
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('desk_api_keys')
    .select('id, key_hash, revoked_at')
    .eq('key_hash', hash)
    .maybeSingle();
  if (error || !data || data.revoked_at) return { ok: false };
  await supabase.from('desk_api_keys').update({ last_used_at: new Date().toISOString() }).eq('id', data.id);
  return { ok: true, keyId: data.id };
}

export async function listDeskApiKeys() {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('desk_api_keys')
    .select('id, name, key_prefix, created_at, revoked_at, last_used_at')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data || [];
}

export async function createDeskApiKey(name, createdBy) {
  const label = String(name || '').trim().slice(0, 60) || 'Desk key';
  const secret = `bn_${randomBytes(24).toString('hex')}`;
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase.from('desk_api_keys').insert({
    name: label,
    key_prefix: secret.slice(0, 10),
    key_hash: hashKey(secret),
    created_by: createdBy || null,
  }).select('id, name, key_prefix, created_at').single();
  if (error) throw error;
  return { ...data, secret };
}

export async function revokeDeskApiKey(id) {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('desk_api_keys')
    .update({ revoked_at: new Date().toISOString() })
    .eq('id', id)
    .is('revoked_at', null)
    .select('id')
    .maybeSingle();
  if (error) throw error;
  return Boolean(data);
}
