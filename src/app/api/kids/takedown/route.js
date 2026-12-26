import { NextResponse } from 'next/server';
import { verifyUserRequest } from '@/lib/session-auth';
import { getSupabaseAdmin } from '@/lib/supabase-server';

export async function POST(request) {
  const auth = await verifyUserRequest(request);
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON.' }, { status: 400 });
  }

  const id = typeof body?.id === 'string' ? body.id.trim() : '';
  if (!id) return NextResponse.json({ error: 'id is required.' }, { status: 400 });

  const supabase = getSupabaseAdmin();
  const { data: row } = await supabase
    .from('kids_submissions')
    .select('id, parent_user_id, status')
    .eq('id', id)
    .maybeSingle();

  if (!row || row.parent_user_id !== auth.uid) {
    return NextResponse.json({ error: 'Submission not found.' }, { status: 404 });
  }
  if (row.status !== 'published') {
    return NextResponse.json({ error: 'Only published work can be taken down.' }, { status: 400 });
  }

  const { error } = await supabase.from('kids_submissions').update({
    takedown_requested_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }).eq('id', id);

  if (error) {
    return NextResponse.json({ error: error.message || 'Could not request takedown.' }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}