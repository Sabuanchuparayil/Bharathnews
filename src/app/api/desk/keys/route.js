import { NextResponse } from 'next/server';
import { verifyEditorialRequest } from '@/lib/editorial-auth';
import { capsAllow } from '@/lib/access-roles';
import { createDeskApiKey, listDeskApiKeys, revokeDeskApiKey } from '@/lib/desk-api-keys';

export const dynamic = 'force-dynamic';

async function requireKeyManager(request) {
  const auth = await verifyEditorialRequest(request);
  if (auth.error) return { error: NextResponse.json({ error: auth.error }, { status: auth.status }) };
  if (!capsAllow(auth.caps, 'admin') && !capsAllow(auth.caps, 'publish')) {
    return { error: NextResponse.json({ error: 'Only an editor can manage desk API keys.' }, { status: 403 }) };
  }
  return { auth };
}

export async function GET(request) {
  const gate = await requireKeyManager(request);
  if (gate.error) return gate.error;
  try {
    const keys = await listDeskApiKeys();
    return NextResponse.json({ keys, envKeyConfigured: Boolean(process.env.DESK_INGEST_SECRET) });
  } catch (err) {
    return NextResponse.json({ error: err.message || 'Could not load keys.' }, { status: 500 });
  }
}

export async function POST(request) {
  const gate = await requireKeyManager(request);
  if (gate.error) return gate.error;
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }
  try {
    const key = await createDeskApiKey(body.name, gate.auth.uid);
    return NextResponse.json({ key }, { status: 201 });
  } catch (err) {
    const missing = /desk_api_keys|does not exist|schema cache/i.test(err.message || '');
    return NextResponse.json({
      error: missing
        ? 'Run supabase/migrations/2026122101_slug_redirects_and_desk_keys.sql in the Supabase SQL editor.'
        : (err.message || 'Could not create the key.'),
    }, { status: 500 });
  }
}

export async function DELETE(request) {
  const gate = await requireKeyManager(request);
  if (gate.error) return gate.error;
  const id = new URL(request.url).searchParams.get('id') || '';
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: 'Choose a key to revoke.' }, { status: 400 });
  try {
    const revoked = await revokeDeskApiKey(id);
    if (!revoked) return NextResponse.json({ error: 'Key not found.' }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: err.message || 'Could not revoke the key.' }, { status: 500 });
  }
}
