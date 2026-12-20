import { deskKeyMatches } from '@/lib/desk-api-keys';

export async function verifyDeskIngestRequest(request) {
  const authHeader = request.headers.get('authorization') || '';
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const apiKey = (request.headers.get('x-api-key') || '').trim();
  const token = bearer || apiKey;
  if (!token) return { error: 'Unauthorized.', status: 401 };

  const matched = await deskKeyMatches(token);
  if (!matched.ok) {
    const configured = Boolean(process.env.DESK_INGEST_SECRET);
    return {
      error: configured ? 'Unauthorized.' : 'Desk ingest is not configured. Create a desk API key or set DESK_INGEST_SECRET.',
      status: configured ? 401 : 503,
    };
  }

  return {
    uid: null,
    role: 'content_writer',
    displayName: 'Claude Cowork',
    email: 'cowork@thebharathnews.com',
    caps: ['editorial', 'publish', 'correct'],
  };
}
