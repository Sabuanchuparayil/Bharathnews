import { NextResponse } from 'next/server';
import { verifyDeskIngestRequest } from '@/lib/desk-ingest-auth';

export const dynamic = 'force-dynamic';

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

  return NextResponse.json({
    error: 'API keys create drafts only. Schedule, publish, correct, and unpublish from the newsroom desk.',
  }, { status: 403 });
}
