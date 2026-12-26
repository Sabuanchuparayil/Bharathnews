import { NextResponse } from 'next/server';
import { verifyModerationRequest } from '@/lib/supabase-admin';
import { getSupabaseAdmin } from '@/lib/supabase-server';
import { mapKidsRows, mapRows, moderateKidsSubmission, moderatePost, reviewApplication, unpublishPost } from '@/lib/admin-content';

export async function GET(request) {
  const auth = await verifyModerationRequest(request);
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const supabase = getSupabaseAdmin();
  const [applications, posts, publishedPosts, kids] = await Promise.all([
    supabase.from('role_applications').select('*').eq('status', 'pending').order('created_at', { ascending: false }).limit(50),
    supabase.from('creator_posts').select('*').eq('status', 'pending').order('created_at', { ascending: false }).limit(50),
    supabase.from('creator_posts').select('*').eq('status', 'published').order('published_at', { ascending: false }).limit(50),
    supabase.from('kids_submissions').select('*').eq('status', 'pending').order('created_at', { ascending: false }).limit(50),
  ]);
  if (applications.error) {
    return NextResponse.json({ error: applications.error.message || 'Could not load applications.' }, { status: 500 });
  }
  if (posts.error) {
    return NextResponse.json({ error: posts.error.message || 'Could not load posts.' }, { status: 500 });
  }
  if (publishedPosts.error) {
    return NextResponse.json({ error: publishedPosts.error.message || 'Could not load published posts.' }, { status: 500 });
  }
  if (kids.error) {
    return NextResponse.json({ error: kids.error.message || 'Could not load Kids Corner queue.' }, { status: 500 });
  }

  const takedownRows = await supabase
    .from('kids_submissions')
    .select('*')
    .eq('status', 'published')
    .not('takedown_requested_at', 'is', null)
    .order('takedown_requested_at', { ascending: false })
    .limit(30);

  return NextResponse.json({
    applications: mapRows(applications.data),
    posts: mapRows(posts.data),
    publishedPosts: mapRows(publishedPosts.data),
    kidsSubmissions: mapKidsRows(kids.data),
    kidsTakedowns: mapKidsRows(takedownRows.data),
  });
}

export async function POST(request) {
  const auth = await verifyModerationRequest(request);
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  const kind = body?.kind;
  const id = typeof body?.id === 'string' ? body.id.trim() : '';
  const approved = body?.approved === true;
  const unpublish = body?.unpublish === true;
  const feedback = typeof body?.feedback === 'string' ? body.feedback.trim().slice(0, 1000) : '';
  if (!id) return NextResponse.json({ error: 'id is required.' }, { status: 400 });
  if (!['application', 'post', 'kids'].includes(kind)) {
    return NextResponse.json({ error: 'kind must be application, post, or kids.' }, { status: 400 });
  }

  try {
    const supabase = getSupabaseAdmin();
    let result;
    if (kind === 'application') {
      result = await reviewApplication(supabase, { id, approved, feedback });
    } else if (kind === 'kids') {
      result = await moderateKidsSubmission(supabase, { id, approved, feedback, unpublish });
    } else if (unpublish) {
      result = await unpublishPost(supabase, { id, feedback });
    } else {
      result = await moderatePost(supabase, { id, approved, feedback });
    }

    if (result.notify) {
      const notifyUrl = new URL('/api/articles/telegram-notify', request.url);
      await fetch(notifyUrl, {
        method: 'POST',
        headers: {
          Authorization: request.headers.get('authorization') || '',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(result.notify),
      }).catch(() => null);
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: err.message || 'Could not save the review.' }, { status: err.status || 500 });
  }
}
