const EMAIL_SESSION_TYPES = new Set(['signup', 'invite', 'magiclink', 'email']);

/** Confirmation and invite emails use implicit flow, so the session arrives in the URL hash. */
export function readEmailSessionHash(hash) {
  if (typeof hash !== 'string' || hash.length < 2) return null;
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const description = params.get('error_description');
  if (description || params.get('error')) {
    return { error: description || 'This confirmation link is invalid or has expired.' };
  }
  if (!EMAIL_SESSION_TYPES.has(params.get('type'))) return null;
  const accessToken = params.get('access_token');
  const refreshToken = params.get('refresh_token');
  if (!accessToken || !refreshToken) return null;
  return { accessToken, refreshToken };
}
