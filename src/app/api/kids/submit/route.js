import { NextResponse } from 'next/server';
import { verifyUserRequest } from '@/lib/session-auth';
import { getSupabaseAdmin } from '@/lib/supabase-server';
import { validateKidsSubmission } from '@/lib/kids-fields';
import { rowToKidsSubmission } from '@/lib/kids-mapper';

export async function POST(request) {
  const auth = await verifyUserRequest(request);
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON.' }, { status: 400 });
  }

  const parsed = validateKidsSubmission(body);
  if (parsed.error) return NextResponse.json({ error: parsed.error }, { status: 400 });

  const supabase = getSupabaseAdmin();
  const { data: account } = await supabase
    .from('users')
    .select('profile_complete, date_of_birth')
    .eq('id', auth.uid)
    .maybeSingle();
  if (!account?.profile_complete) {
    return NextResponse.json({ error: 'Complete your profile before submitting Kids Corner work.' }, { status: 403 });
  }

  const v = parsed.value;
  const now = new Date().toISOString();
  const { data, error } = await supabase.from('kids_submissions').insert({
    parent_user_id: auth.uid,
    child_first_name: v.childFirstName,
    age_band: v.ageBand,
    work_type: v.workType,
    title: v.title,
    description: v.description,
    body: v.body,
    image_url: v.imageUrl,
    video_url: v.videoUrl,
    language: v.language,
    status: 'pending',
    parent_consent_at: now,
    created_at: now,
    updated_at: now,
  }).select('*').single();

  if (error) {
    return NextResponse.json({ error: error.message || 'Could not save the submission.' }, { status: 500 });
  }

  return NextResponse.json({ submission: rowToKidsSubmission(data) });
}