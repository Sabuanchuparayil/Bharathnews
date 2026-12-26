import { NextResponse } from 'next/server';
import {
  assertSignupAllowed,
  createReaderAccount,
  normalizeSignupInput,
  signupRedirectTo,
} from '@/lib/signup-server';

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  const parsed = normalizeSignupInput(body);
  if (parsed.error) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  try {
    assertSignupAllowed(request, parsed.value.email);
    await createReaderAccount(parsed.value, signupRedirectTo(request, parsed.value.next));
    return NextResponse.json({
      success: true,
      needsConfirmation: true,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err.message || 'Could not create the account.' },
      { status: err.status || 500 },
    );
  }
}
