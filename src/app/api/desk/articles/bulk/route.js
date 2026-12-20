import { NextResponse } from 'next/server';
import { verifyEditorialRequest } from '@/lib/editorial-auth';
import { capsAllow } from '@/lib/access-roles';
import { bulkReviewArticles, validateBulkPublishInput } from '@/lib/editorial-articles';

export const maxDuration = 60;

export async function POST(request) {
  const auth = await verifyEditorialRequest(request);
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });
  if (!capsAllow(auth.caps, 'publish')) {
    return NextResponse.json({ error: 'Review actions are limited to editors.' }, { status: 403 });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  try {
    let publishing = null;
    if (body.action === 'publish') {
      const checked = validateBulkPublishInput(body);
      if (checked.error) return NextResponse.json({ error: checked.error }, { status: 400 });
      publishing = checked.value;
    }
    const result = await bulkReviewArticles(body.ids, {
      action: body.action,
      notes: typeof body.notes === 'string' ? body.notes.slice(0, 1000) : '',
      actorId: auth.uid,
      publishing,
      assignTo: body.assignTo || null,
      idempotencyKey: typeof body.idempotencyKey === 'string' ? body.idempotencyKey : '',
    });
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err.hint ? `${err.message} ${err.hint}` : (err.message || 'Request failed.') },
      { status: err.status || 500 },
    );
  }
}
