import { NextResponse } from 'next/server';
import { verifyDeskIngestRequest } from '@/lib/desk-ingest-auth';
import {
  getEditorialArticle,
  mergeCorrectionBody,
  reviewEditorialArticle,
  updateEditorialArticle,
  validateEditorialInput,
  validatePublishInput,
} from '@/lib/editorial-articles';
import { getSupabaseAdmin } from '@/lib/supabase-server';
import { readSiteSettings } from '@/lib/site-settings';

export const dynamic = 'force-dynamic';

function jsonError(err) {
  return NextResponse.json(
    { error: err.hint ? `${err.message} ${err.hint}` : (err.message || 'Request failed.') },
    { status: err.status || 500 },
  );
}

export async function POST(request) {
  const auth = await verifyDeskIngestRequest(request);
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  const id = String(body.id || '').trim();
  const action = String(body.action || '').trim();
  if (!id) return NextResponse.json({ error: 'Send the story id.' }, { status: 400 });
  if (!['schedule', 'publish', 'correct', 'unpublish'].includes(action)) {
    return NextResponse.json({ error: 'Action must be schedule, publish, correct, or unpublish.' }, { status: 400 });
  }

  try {
    if (action === 'schedule') {
      const when = new Date(body.scheduledAt);
      if (Number.isNaN(when.getTime()) || when.getTime() <= Date.now()) {
        return NextResponse.json({ error: 'Send a future scheduledAt time.' }, { status: 400 });
      }
      const supabase = getSupabaseAdmin();
      const existing = await supabase.from('articles').select('id, editorial_status').eq('id', id).maybeSingle();
      if (existing.error) return NextResponse.json({ error: existing.error.message }, { status: 500 });
      if (!existing.data) return NextResponse.json({ error: 'Story not found.' }, { status: 404 });
      if (!['draft', 'scheduled', 'needs_revision'].includes(existing.data.editorial_status)) {
        return NextResponse.json({ error: 'Only a draft can be scheduled.' }, { status: 409 });
      }
      const { data, error } = await supabase
        .from('articles')
        .update({ scheduled_at: when.toISOString(), editorial_status: 'scheduled' })
        .eq('id', id)
        .in('editorial_status', ['draft', 'scheduled', 'needs_revision'])
        .select('id, slug, editorial_status, scheduled_at')
        .maybeSingle();
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      if (!data) return NextResponse.json({ error: 'Only a draft can be scheduled.' }, { status: 409 });
      return NextResponse.json({ article: data });
    }

    if (action === 'correct') {
      const correctionNote = String(body.correctionNote || body.notes || '').trim();
      if (correctionNote.length < 8) {
        return NextResponse.json({ error: 'Add a correction note readers can see.' }, { status: 400 });
      }
      const existing = await getEditorialArticle(id);
      if (!existing) return NextResponse.json({ error: 'Story not found.' }, { status: 404 });
      const settings = await readSiteSettings(getSupabaseAdmin());
      const parsed = validateEditorialInput(mergeCorrectionBody(existing, body), {
        languages: settings.newsroom.languages,
        defaultCategory: settings.newsroom.defaultCategory,
      });
      if (parsed.error) return NextResponse.json({ error: parsed.error }, { status: 400 });
      const article = await updateEditorialArticle(id, {
        ...parsed.value,
        correctionNote,
      }, { actorId: null, allowPublished: true });
      return NextResponse.json({ article });
    }

    let publishing = null;
    if (action === 'publish') {
      const checked = validatePublishInput(body);
      if (checked.error) return NextResponse.json({ error: checked.error }, { status: 400 });
      publishing = checked.value;
    }
    const article = await reviewEditorialArticle(id, {
      action,
      notes: typeof body.notes === 'string' ? body.notes.slice(0, 1000) : '',
      correctionNote: typeof body.correctionNote === 'string' ? body.correctionNote : '',
      publishing,
      actorId: null,
    });
    return NextResponse.json({ article });
  } catch (err) {
    return jsonError(err);
  }
}
