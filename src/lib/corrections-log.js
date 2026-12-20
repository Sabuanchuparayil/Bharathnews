import { getSupabaseAdmin } from '@/lib/supabase-server';
import { rowsToApp } from '@/lib/db-mapper';

export async function listPublicCorrections(limit = 80) {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('audit_events')
    .select('id, summary, detail, created_at, entity_id')
    .eq('action', 'correct')
    .eq('entity_type', 'article')
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) return [];
  return rowsToApp(data || []);
}